import express, { Request, Response, NextFunction } from 'express';
import { tournamentController } from '../controllers/tournament.controller';
import { protect, optionalProtect } from '../middlewares/auth.middleware';
import { Tournament } from '../models/Tournament';
import { toMatchSummary } from '../utils/publicDto';

const router = express.Router();

// Strips privileged participant fields for public/guest registration while preserving verified req.user._id
const sanitizeRegistration = (req: any, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    delete req.body.user_id;
    delete req.body.seed;
    delete req.body.status;
  }
  if (req.user?._id) {
    req.body = { ...req.body, user_id: req.user._id };
  }
  next();
};

// ── Creator-only guard ────────────────────────────────────────────────────────
// Attaches to any route that needs to verify the requester is the tournament creator.
const requireCreator = async (req: any, res: Response, next: NextFunction) => {
  try {
    const t = await Tournament.findById(req.params.id).select('creatorId').lean();
    if (!t) return res.status(404).json({ message: 'Tournament not found' });
    if (!t.creatorId) {
      return res.status(403).json({ message: 'Only the tournament creator can perform this action' });
    }
    if (String(t.creatorId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the tournament creator can perform this action' });
    }
    next();
  } catch (e: any) {
    res.status(400).json({ message: e.message });
  }
};

// ── Public routes ─────────────────────────────────────────────────────────────
router.get('/',    tournamentController.getAll);
router.get('/:id', tournamentController.getById);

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
    slot.scheduledAt = parsedDate;
    if (court) slot.court = court;

    // Create or update a linked Match document so it appears in the matches feed
    const { Participant } = await import('../models/Participant');
    const { Match } = await import('../models/Match');

    const pA = await Participant.findById(slot.participantA).lean();
    const pB = await Participant.findById(slot.participantB).lean();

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
      match_type: tournament.category === 'doubles' ? 'doubles' as const : 'singles' as const,
      category: 'competitive' as const,
      tournamentId: tournament._id,
      scheduledAt: new Date(scheduledAt),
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
    if (slot.matchId) {
      linkedMatch = await Match.findByIdAndUpdate(slot.matchId, { scheduledAt: new Date(scheduledAt), court }, { returnDocument: 'after' });
    } else {
      linkedMatch = await Match.create(matchData);
      slot.matchId = linkedMatch._id;
    }

    tournament.markModified('bracket');
    await tournament.save();

    res.json({ message: 'Match scheduled', match: toMatchSummary(linkedMatch), slot });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
