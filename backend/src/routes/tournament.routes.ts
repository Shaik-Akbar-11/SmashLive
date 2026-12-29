import express, { Request, Response, NextFunction } from 'express';
import { tournamentController } from '../controllers/tournament.controller';
import { protect, optionalProtect } from '../middlewares/auth.middleware';
import { Tournament } from '../models/Tournament';
import { Participant } from '../models/Participant';
import { TournamentAnnouncement } from '../models/TournamentAnnouncement';
import { toMatchSummary, toPublicParticipant, toPublicTournamentSummary } from '../utils/publicDto';
import { isTournamentManagerDoc } from '../middlewares/owner.middleware';
import { notifyManyUsers, sendUserNotification } from '../services/notification.service';
import { detectScheduleConflicts, extractPlayerUserIds } from '../utils/scheduling';

const router = express.Router();

// Strips privileged participant fields for public/guest registration while preserving verified req.user._id
const sanitizeRegistration = (req: any, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    delete req.body.user_id;
    delete req.body.partner_user_id;
    delete req.body.seed;
    delete req.body.status;
  }
  if (req.user?._id) {
    req.body = { ...req.body, user_id: req.user._id };
  }
  next();
};

// ── Unified creator / delegated organizer guard ───────────────────────────────
const requireCreator = async (req: any, res: Response, next: NextFunction) => {
  try {
    const t = await Tournament.findById(req.params.id).select('creatorId createdBy delegatedOrganizers').lean();
    if (!t) return res.status(404).json({ message: 'Tournament not found' });
    if (!isTournamentManagerDoc(t, String(req.user._id), req.user.role)) {
      return res.status(403).json({ message: 'Only the tournament organizer can perform this action' });
    }
    next();
  } catch (e: any) {
    res.status(400).json({ message: e.message });
  }
};

// ── My Tournaments (MUST come before /:id!) ───────────────────────────────────
// Supports ?scope=organized (default for backward compat) | participating | all
router.get('/mine', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const scope = String(req.query.scope || 'organized').toLowerCase();
    const statusFilter = typeof req.query.status === 'string' && req.query.status !== 'all'
      ? req.query.status
      : undefined;

    // Always fetch user's own participant docs (by user_id/partner_user_id and smashId for legacy/doubles entries)
    const mySmashId = typeof req.user.smashId === 'string' ? req.user.smashId.trim() : '';
    const partOr: any[] = [{ user_id: uid }, { partner_user_id: uid }];
    if (mySmashId) {
      partOr.push({ smash_id: mySmashId }, { partner_smash_id: mySmashId });
    }
    const myPartDocs = await Participant.find({
      $or: partOr,
    })
      .select('tournament_id status seed partner_name waitlistPosition rejectionReason infoRequestNote createdAt')
      .lean();
    const partByTourney = new Map<string, any>();
    myPartDocs.forEach((p: any) => partByTourney.set(String(p.tournament_id), p));
    const participatingIds = Array.from(partByTourney.keys());

    const filter: any = {};
    if (scope === 'participating') {
      if (participatingIds.length === 0) return res.json({ tournaments: [] });
      filter._id = { $in: participatingIds };
    } else if (scope === 'all') {
      filter.$or = [
        { creatorId: uid },
        { createdBy: uid },
        { delegatedOrganizers: uid },
        ...(participatingIds.length > 0 ? [{ _id: { $in: participatingIds } }] : []),
      ];
    } else {
      filter.$or = [{ creatorId: uid }, { createdBy: uid }, { delegatedOrganizers: uid }];
    }
    if (statusFilter) filter.status = statusFilter;

    const list = await Tournament.find(filter)
      .select('-organizerContact.officialEmail -organizerContact.officialPhone -organizerContact.whatsappNumber')
      .sort({ createdAt: -1 })
      .lean();

    const ids = list.map((t) => t._id);
    const agg = ids.length
      ? await Participant.aggregate([
          { $match: { tournament_id: { $in: ids } } },
          {
            $group: {
              _id: '$tournament_id',
              total: { $sum: { $cond: [{ $in: ['$status', ['rejected', 'withdrawn']] }, 0, 1] } },
              pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
            },
          },
        ])
      : [];
    const counts = new Map<string, { total: number; pending: number }>();
    for (const row of agg as any[]) {
      counts.set(String(row._id), { total: row.total || 0, pending: row.pending || 0 });
    }

    res.json({
      tournaments: list.map((t: any) => {
        const c = counts.get(String(t._id)) || { total: 0, pending: 0 };
        const bracket = Array.isArray(t.bracket) ? t.bracket : [];
        const myReg = partByTourney.get(String(t._id));
        const isOrganizer = isTournamentManagerDoc(t, String(uid), req.user.role);
        return {
          ...toPublicTournamentSummary({
            ...t,
            participantCount: c.total,
            pendingCount: c.pending,
            matchCount: bracket.filter((b: any) => b.status !== 'bye').length,
            completedMatchCount: bracket.filter((b: any) => b.status === 'completed').length,
          }),
          isOrganizer,
          isParticipant: Boolean(myReg),
          ...(myReg ? {
            myRegistration: {
              _id: myReg._id,
              status: myReg.status,
              seed: myReg.seed,
              partner_name: myReg.partner_name,
              waitlistPosition: myReg.waitlistPosition,
              rejectionReason: myReg.rejectionReason,
              infoRequestNote: myReg.infoRequestNote,
              registeredAt: myReg.createdAt,
            },
          } : {}),
        };
      }),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Public routes ─────────────────────────────────────────────────────────────
router.get('/',    tournamentController.getAll);
router.get('/:id', optionalProtect, tournamentController.getById);

// ── Participants (public POST — authenticated users bind user_id authoritatively) ──
router.get ('/:id/participants', optionalProtect, tournamentController.getParticipants);
router.post('/:id/participants', optionalProtect, sanitizeRegistration, tournamentController.register);

// ── Bracket & standings (public) ─────────────────────────────────────────────
router.get('/:id/bracket',   tournamentController.getBracket);
router.get('/:id/matches',   tournamentController.getMatches);
router.get('/:id/standings', tournamentController.getStandings);

// ── Creator-only management ───────────────────────────────────────────────────
router.post  ('/',    protect, tournamentController.create);          // create — stores creatorId
router.patch ('/:id', protect, requireCreator, tournamentController.update);
router.delete('/:id', protect, requireCreator, tournamentController.remove);

router.post('/:id/draw',               protect, requireCreator, tournamentController.generateDraw);
router.post('/:id/result',             protect, requireCreator, tournamentController.recordResult);
router.post('/:id/close-registration', protect, requireCreator, tournamentController.closeRegistration);
router.patch('/:id/participants/:participantId/approve', protect, requireCreator, tournamentController.approveParticipant);
router.patch('/:id/participants/:participantId/reject',  protect, requireCreator, tournamentController.rejectParticipant);

// POST /:id/bracket/:matchId/bye — participant forfeits; opponent advances (auth required)
router.post('/:id/bracket/:matchId/bye', protect, tournamentController.byeMatch);

// POST /:id/bracket/:matchId/walkover — organizer declares walkover on a bracket match
router.post('/:id/bracket/:matchId/walkover', protect, requireCreator, async (req: any, res) => {
  try {
    const { winnerParticipantId, reason } = req.body || {};
    if (!winnerParticipantId) {
      return res.status(400).json({ message: 'winnerParticipantId is required' });
    }
    const { TournamentService } = await import('../services/tournament.service');
    const saved = await TournamentService.declareBracketWalkover(
      req.params.id,
      req.params.matchId,
      String(winnerParticipantId),
      typeof reason === 'string' ? reason.trim().slice(0, 300) : undefined
    );
    res.json(saved);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// POST /:id/bracket/:matchId/schedule — creator schedules a bracket match
router.post('/:id/bracket/:matchId/schedule', protect, requireCreator, async (req: any, res) => {
  try {
    const { scheduledAt, court } = req.body;
    if (!scheduledAt) return res.status(400).json({ message: 'scheduledAt is required' });

    const tournament = await Tournament.findById(req.params.id);
    if (!tournament) return res.status(404).json({ message: 'Tournament not found' });

    const bracket = tournament.bracket as any[];
    const slot = bracket.find(m => String(m._id) === req.params.matchId);
    if (!slot) return res.status(404).json({ message: 'Bracket match not found' });
    if (!slot.participantA || !slot.participantB) {
      return res.status(400).json({ message: 'Cannot schedule — participants not yet determined' });
    }

    const parsedDate = new Date(scheduledAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: 'Invalid scheduledAt date' });
    }

    // Create or update a linked Match document so it appears in the matches feed
    const { Match } = await import('../models/Match');

    const pA = await Participant.findById(slot.participantA).lean();
    const pB = await Participant.findById(slot.participantB).lean();

    const slotPlayerIds = [pA?.user_id, pA?.partner_user_id, pB?.user_id, pB?.partner_user_id]
      .filter(Boolean)
      .map(String);

    // Run scheduling conflict check (overlapping courts, overlapping players, date bounds)
    const otherSlots = bracket
      .filter((m) => String(m._id) !== String(slot._id) && m.scheduledAt)
      .map((m) => ({
        id: String(m._id),
        name: `R${m.round} M${m.matchIndex + 1}`,
        scheduledAt: m.scheduledAt,
        court: m.court,
        status: m.status,
      }));
    const conflicts = detectScheduleConflicts(
      { id: String(slot._id), scheduledAt: parsedDate, court, playerIds: slotPlayerIds },
      otherSlots,
      { start_date: tournament.start_date, end_date: tournament.end_date }
    );

    slot.scheduledAt = parsedDate;
    if (court) slot.court = court;

    const playersObj = tournament.category === 'doubles'
      ? {
          sideA: [
            { name: pA?.name || 'TBD', id: pA?.user_id || undefined, smashId: pA?.smash_id || undefined },
            { name: pA?.partner_name || 'Partner A', smashId: pA?.partner_smash_id || undefined },
          ],
          sideB: [
            { name: pB?.name || 'TBD', id: pB?.user_id || undefined, smashId: pB?.smash_id || undefined },
            { name: pB?.partner_name || 'Partner B', smashId: pB?.partner_smash_id || undefined },
          ],
        }
      : {
          p1: { name: pA?.name || 'TBD', id: pA?.user_id || undefined, smashId: pA?.smash_id || undefined },
          p2: { name: pB?.name || 'TBD', id: pB?.user_id || undefined, smashId: pB?.smash_id || undefined },
        };

    const matchData = {
      name: `${tournament.name} — R${slot.round} M${slot.matchIndex + 1}`,
      players: playersObj,
      playerIds: slotPlayerIds.length ? slotPlayerIds : extractPlayerUserIds(playersObj),
      match_type: tournament.category === 'doubles' ? 'doubles' as const : 'singles' as const,
      category: 'competitive' as const,
      tournamentId: tournament._id,
      organizerId: tournament.creatorId || req.user._id,
      venue: tournament.venue || '',
      city: tournament.city || '',
      timezone: tournament.timezone || 'Asia/Kolkata',
      scheduledAt: parsedDate,
      court: court || undefined,
      createdBy: req.user._id,
      status: 'scheduled' as const,
      current_score: [0, 0],
      sets_won: [0, 0],
      game_scores: [],
      current_game: 1,
      serving: 1,
    };

    let linkedMatch: any;
    const isReschedule = Boolean(slot.matchId);
    if (slot.matchId) {
      linkedMatch = await Match.findByIdAndUpdate(
        slot.matchId,
        {
          scheduledAt: parsedDate,
          court,
          playerIds: matchData.playerIds,
          reminded30: false,
          reminded5: false,
          remindedNow: false,
        },
        { returnDocument: 'after' }
      );
    } else {
      linkedMatch = await Match.create(matchData);
      slot.matchId = linkedMatch._id;
    }

    tournament.markModified('bracket');
    await tournament.save();

    if (slotPlayerIds.length) {
      await notifyManyUsers(slotPlayerIds, {
        type: isReschedule ? 'match_rescheduled' : 'match_scheduled',
        title: isReschedule ? 'Match Schedule Updated' : 'Tournament Match Scheduled',
        message: isReschedule
          ? `Your match in "${tournament.name}" (R${slot.round}) was rescheduled${court ? ` to Court ${court}` : ''}.`
          : `Your match in "${tournament.name}" (R${slot.round}) is scheduled${court ? ` on Court ${court}` : ''}.`,
        link: `/match/${linkedMatch._id}`,
        dedupeKey: `t_sched:${tournament._id}:${slot._id}:${parsedDate.toISOString()}:${court || ''}`,
        metadata: { tournamentId: String(tournament._id), matchId: String(linkedMatch._id), court: court || undefined },
      });
    }

    res.json({ message: 'Match scheduled', match: toMatchSummary(linkedMatch), slot, conflicts });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Organizer Announcements (scoped to registered participants) ───────────────
router.get('/:id/announcements', async (req, res) => {
  try {
    const items = await TournamentAnnouncement.find({ tournamentId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ announcements: items });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/announcements', protect, requireCreator, async (req: any, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const message = String(req.body?.message || '').trim();
    const ALLOWED_TYPES = ['general', 'registration', 'schedule', 'court_assignment', 'reminder', 'venue_change', 'postponement', 'cancellation', 'results'] as const;
    const rawType = String(req.body?.type || 'general');
    const type: (typeof ALLOWED_TYPES)[number] = (ALLOWED_TYPES as readonly string[]).includes(rawType)
      ? (rawType as (typeof ALLOWED_TYPES)[number])
      : 'general';
    if (!title || !message) {
      return res.status(400).json({ message: 'Title and message are required.' });
    }

    const tournament = await Tournament.findById(req.params.id).select('name').lean();
    if (!tournament) return res.status(404).json({ message: 'Tournament not found.' });

    const participants = await Participant.find({
      tournament_id: req.params.id,
      status: { $in: ['pending', 'registered', 'accepted', 'waitlisted', 'confirmed'] },
      user_id: { $exists: true, $ne: null },
    }).select('user_id').lean();
    const recipientIds = Array.from(new Set(participants.map((p: any) => String(p.user_id))));

    const announcement: any = await TournamentAnnouncement.create({
      tournamentId: req.params.id,
      authorId: req.user._id,
      authorName: req.user.name || 'Organizer',
      type,
      title: title.slice(0, 120),
      message: message.slice(0, 1500),
      sentCount: recipientIds.length,
    });

    if (recipientIds.length) {
      await notifyManyUsers(recipientIds, {
        type: 'tournament_announcement',
        title: `${tournament.name}: ${title.slice(0, 60)}`,
        message: message.slice(0, 300),
        link: `/tournament/${req.params.id}`,
        metadata: { tournamentId: String(req.params.id), announcementId: String(announcement._id) },
      });
    }

    res.status(201).json({ announcement });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── In-app Organizer Inquiry (does NOT expose organizer's private email/phone) ─
router.post('/:id/inquire', protect, async (req: any, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    if (message.length < 5) {
      return res.status(400).json({ message: 'Please enter a short message (at least 5 characters).' });
    }
    const tournament: any = await Tournament.findById(req.params.id).select('name creatorId createdBy').lean();
    if (!tournament) return res.status(404).json({ message: 'Tournament not found.' });
    const ownerId = tournament.creatorId || tournament.createdBy;
    if (!ownerId) {
      return res.status(400).json({ message: 'This tournament does not have an assigned organizer account.' });
    }

    await sendUserNotification({
      userId: String(ownerId),
      type: 'organizer_inquiry',
      title: `Inquiry: ${tournament.name}`,
      message: `${req.user.name || 'A player'} asked: ${message.slice(0, 350)}`,
      link: `/tournament/${tournament._id}`,
      metadata: { tournamentId: String(tournament._id), fromUserId: String(req.user._id) },
    });

    res.status(201).json({ message: 'Inquiry sent to the organizer without sharing your private contact details.' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Participant Waitlist / Withdraw / Request Info ────────────────────────────
router.patch('/:id/participants/:participantId/waitlist', protect, requireCreator, async (req: any, res) => {
  try {
    const p: any = await Participant.findOneAndUpdate(
      { _id: req.params.participantId, tournament_id: req.params.id },
      {
        $set: { status: 'waitlisted' },
        $push: { history: { status: 'waitlisted', changedBy: req.user._id, note: String(req.body?.note || '').slice(0, 300), changedAt: new Date() } },
      },
      { returnDocument: 'after' }
    );
    if (!p) return res.status(404).json({ message: 'Participant not found.' });
    if (p.user_id) {
      await sendUserNotification({
        userId: String(p.user_id),
        type: 'registration_waitlisted',
        title: 'Added to Waitlist',
        message: 'Your tournament registration has been moved to the waitlist.',
        link: `/tournament/${req.params.id}`,
      });
    }
    res.json({ participant: toPublicParticipant(p.toObject ? p.toObject() : p, p.contactConsent === true) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.patch('/:id/participants/:participantId/request-info', protect, requireCreator, async (req: any, res) => {
  try {
    const note = String(req.body?.note || '').trim();
    if (!note) return res.status(400).json({ message: 'Please specify what information is needed.' });
    const p: any = await Participant.findOneAndUpdate(
      { _id: req.params.participantId, tournament_id: req.params.id },
      {
        $set: { infoRequestNote: note.slice(0, 500) },
        $push: { history: { status: 'info_requested', changedBy: req.user._id, note: note.slice(0, 300), changedAt: new Date() } },
      },
      { returnDocument: 'after' }
    );
    if (!p) return res.status(404).json({ message: 'Participant not found.' });
    if (p.user_id) {
      await sendUserNotification({
        userId: String(p.user_id),
        type: 'tournament_registration',
        title: 'Additional Info Requested',
        message: `Organizer requested info: ${note.slice(0, 250)}`,
        link: `/tournament/${req.params.id}`,
      });
    }
    res.json({ message: 'Info request sent.', participant: toPublicParticipant(p.toObject ? p.toObject() : p, p.contactConsent === true) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/participants/:participantId/withdraw', protect, async (req: any, res) => {
  try {
    const p: any = await Participant.findOne({ _id: req.params.participantId, tournament_id: req.params.id });
    if (!p) return res.status(404).json({ message: 'Participant not found.' });
    if (!p.user_id || String(p.user_id) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only withdraw your own registration.' });
    }
    p.status = 'withdrawn';
    p.withdrawnAt = new Date();
    p.history = p.history || [];
    p.history.push({ status: 'withdrawn', changedBy: req.user._id, note: 'Player withdrew', changedAt: new Date() });
    await p.save();
    res.json({ message: 'Registration withdrawn.', participant: toPublicParticipant(p.toObject ? p.toObject() : p, p.contactConsent === true) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
