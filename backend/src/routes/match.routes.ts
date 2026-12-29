import express from 'express';
import mongoose from 'mongoose';
import { matchController } from '../controllers/match.controller';
import { protect, optionalProtect } from '../middlewares/auth.middleware';
import { matchOwner, matchAdmin, matchParticipant } from '../middlewares/owner.middleware';
import { Match } from '../models/Match';
import { MatchInvitation } from '../models/MatchInvitation';
import { ResultConfirmation } from '../models/ResultConfirmation';
import { ResultDispute } from '../models/ResultDispute';
import { updateRankingsForMatch } from '../services/ranking.service';
import { notifyManyUsers } from '../services/notification.service';
import { MATCH_SUMMARY_PROJECTION, toMatchSummary } from '../utils/publicDto';
import { canTransitionMatch, extractPlayerUserIds } from '../utils/scheduling';

const router = express.Router();

// ── My Matches (auth required — MUST come before /:id!) ───────────────────────
router.get('/mine', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const scope = String(req.query.scope || 'all');
    const uidStr = String(uid);
    const idVals = [uid, uidStr];
    const mySmashId = typeof req.user.smashId === 'string' ? req.user.smashId.trim() : '';

    const participatingClauses: any[] = [
      { playerIds: uid },
      { 'players.p1._id': { $in: idVals } },
      { 'players.p1.id': { $in: idVals } },
      { 'players.p1.userId': { $in: idVals } },
      { 'players.p2._id': { $in: idVals } },
      { 'players.p2.id': { $in: idVals } },
      { 'players.p2.userId': { $in: idVals } },
      { 'players.sideA': { $elemMatch: { _id: { $in: idVals } } } },
      { 'players.sideA': { $elemMatch: { id: { $in: idVals } } } },
      { 'players.sideA': { $elemMatch: { userId: { $in: idVals } } } },
      { 'players.sideB': { $elemMatch: { _id: { $in: idVals } } } },
      { 'players.sideB': { $elemMatch: { id: { $in: idVals } } } },
      { 'players.sideB': { $elemMatch: { userId: { $in: idVals } } } },
    ];
    if (mySmashId) {
      participatingClauses.push(
        { 'players.p1.smashId': mySmashId },
        { 'players.p2.smashId': mySmashId },
        { 'players.sideA': { $elemMatch: { smashId: mySmashId } } },
        { 'players.sideB': { $elemMatch: { smashId: mySmashId } } }
      );
    }

    const filter: any =
      scope === 'created'
        ? { $or: [{ createdBy: uid }, { organizerId: uid }] }
        : scope === 'scoring'
          ? { scorerId: uid }
          : scope === 'participating'
            ? { $or: participatingClauses }
            : { $or: [{ createdBy: uid }, { organizerId: uid }, { scorerId: uid }, ...participatingClauses] };

    if (typeof req.query.status === 'string' && req.query.status !== 'all') {
      if (req.query.status === 'upcoming') {
        filter.status = { $in: ['scheduled', 'confirmed', 'invitation_pending'] };
      } else if (req.query.status === 'completed') {
        filter.status = { $in: ['completed', 'verified', 'walkover', 'retired'] };
      } else {
        filter.status = req.query.status;
      }
    }

    const matches = await Match.find(filter)
      .select(MATCH_SUMMARY_PROJECTION)
      .sort({ completedAt: -1, scheduledAt: -1, updatedAt: -1 })
      .limit(500)
      .lean();
    res.json({ matches: matches.map((m) => toMatchSummary(m, uidStr, req.user.role)) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Public reads (optionalProtect adds authoritative per-user capabilities when signed in) ──
router.get('/',    optionalProtect, matchController.getAll);
router.get('/:id', optionalProtect, matchController.getById);

// ── Match creation (auth required) ────────────────────────────────────────────
router.post('/',   protect, matchController.create);

// ── Scoring (creator + assigned scorer + referee/admin) ───────────────────────
router.post('/:id/start',          protect, matchOwner, matchController.start);
router.post('/:id/score',          protect, matchOwner, matchController.scorePoint);
router.post('/:id/undo',           protect, matchOwner, matchController.undoPoint);
router.post('/:id/correct-score',  protect, matchOwner, matchController.correctScore);

// ── Penalty / fault (scorer + referee/admin) ──────────────────────────────────
router.post('/:id/penalty',        protect, matchOwner, matchController.addPenalty);
router.get('/:id/penalties',       matchController.getPenalties);

// ── Scorer management (creator + referee/admin only) ──────────────────────────
router.post('/:id/transfer-scorer', protect, matchAdmin, matchController.transferScorer);

// ── Break management (scorer + referee/admin) ─────────────────────────────────
router.post('/:id/break/start',    protect, matchOwner, matchController.startBreak);
router.post('/:id/break/end',      protect, matchOwner, matchController.endBreak);

// ── Court & ends (creator + referee/admin) ────────────────────────────────────
router.post('/:id/court',          protect, matchAdmin, matchController.changeCourt);
router.post('/:id/change-ends',    protect, matchAdmin, matchController.changeEnds);

// ── Match management (creator + referee/admin) ────────────────────────────────
router.post('/:id/end',            protect, matchAdmin, matchController.endMatch);
router.post('/:id/abandon',        protect, matchAdmin, matchController.abandonMatch);
router.post('/:id/walkover',       protect, matchAdmin, matchController.declareWalkover);
router.post('/:id/retire',         protect, matchAdmin, matchController.recordRetirement);
router.post('/:id/disqualify',     protect, matchAdmin, matchController.recordDisqualification);
router.patch('/:id/settings',      protect, matchAdmin, matchController.updateSettings);

// ── Audit log (creator / referee / admin only) ────────────────────────────────
router.get('/:id/audit',           protect, matchAdmin, matchController.getAuditLog);

// ── Reschedule match (preserves scheduleHistory & resets competitive confirmation) ─
router.post('/:id/reschedule', protect, matchAdmin, async (req: any, res) => {
  try {
    const { scheduledAt, court, venue, reason } = req.body;
    const match: any = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ message: 'Match not found.' });
    if (['completed', 'verified', 'cancelled', 'abandoned'].includes(match.status)) {
      return res.status(400).json({ message: `Cannot reschedule a ${match.status} match.` });
    }

    const prevScheduledAt = match.scheduledAt || null;
    const prevCourt = match.court || null;
    const prevVenue = match.venue || null;

    if (scheduledAt) {
      const dt = new Date(scheduledAt);
      if (Number.isNaN(dt.getTime())) {
        return res.status(400).json({ message: 'Invalid scheduledAt date.' });
      }
      match.scheduledAt = dt;
    }
    if (court !== undefined) match.court = String(court).trim();
    if (venue !== undefined) match.venue = String(venue).trim();

    match.scheduleHistory = match.scheduleHistory || [];
    match.scheduleHistory.push({
      previousScheduledAt: prevScheduledAt,
      newScheduledAt: match.scheduledAt || null,
      previousCourt: prevCourt,
      newCourt: match.court || null,
      previousVenue: prevVenue,
      newVenue: match.venue || null,
      changedBy: req.user._id,
      changedByName: req.user.name || 'Organizer',
      reason: String(reason || '').slice(0, 300),
      changedAt: new Date(),
    });

    // Reset reminder flags for new time
    match.reminded30 = false;
    match.reminded5 = false;
    match.remindedNow = false;

    // Require renewed participant confirmation if competitive match details changed
    if (match.category === 'competitive' && !match.tournamentId) {
      await MatchInvitation.updateMany(
        { matchId: match._id, status: 'accepted' },
        { $set: { status: 'reschedule_requested', respondedAt: null } }
      );
      match.status = 'invitation_pending';
    }

    match.audit_log.push({
      actionType: 'settings_change',
      performedBy: req.user._id,
      performedByName: req.user.name || 'Organizer',
      previousValue: { scheduledAt: prevScheduledAt, court: prevCourt, venue: prevVenue },
      newValue: { scheduledAt: match.scheduledAt, court: match.court, venue: match.venue },
      reason: String(reason || 'Match rescheduled').slice(0, 300),
    });

    await match.save();

    const recipients = Array.from(new Set([...extractPlayerUserIds(match.players), ...(match.playerIds || []).map(String)]))
      .filter((id) => id !== String(req.user._id));
    if (recipients.length) {
      await notifyManyUsers(recipients, {
        type: 'match_rescheduled',
        title: 'Match Rescheduled',
        message: `"${match.name || 'A match'}" schedule was updated${reason ? `: ${reason}` : '.'}`,
        link: `/my-matches`,
        metadata: { matchId: String(match._id) },
      });
    }

    res.json({ message: 'Match rescheduled.', match: toMatchSummary(match) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Cancel match ──────────────────────────────────────────────────────────────
router.post('/:id/cancel', protect, matchAdmin, async (req: any, res) => {
  try {
    const match: any = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ message: 'Match not found.' });
    if (!canTransitionMatch(match.status, 'cancelled')) {
      return res.status(400).json({ message: `Cannot cancel a match in "${match.status}" state.` });
    }
    match.status = 'cancelled';
    match.cancelledAt = new Date();
    match.cancellationReason = String(req.body?.reason || '').slice(0, 300);
    await match.save();

    await MatchInvitation.updateMany(
      { matchId: match._id, status: { $in: ['pending', 'reschedule_requested'] } },
      { $set: { status: 'cancelled', respondedAt: new Date() } }
    );

    const recipients = Array.from(new Set([...extractPlayerUserIds(match.players), ...(match.playerIds || []).map(String)]))
      .filter((id) => id !== String(req.user._id));
    if (recipients.length) {
      await notifyManyUsers(recipients, {
        type: 'match_cancelled',
        title: 'Match Cancelled',
        message: `"${match.name || 'A match'}" has been cancelled.`,
        link: `/my-matches`,
        metadata: { matchId: String(match._id) },
      });
    }

    res.json({ message: 'Match cancelled.', match: toMatchSummary(match) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Competitive Result Confirmation ───────────────────────────────────────────
router.get('/:id/verification', protect, matchParticipant, async (req: any, res) => {
  try {
    const [confirmations, disputes] = await Promise.all([
      ResultConfirmation.find({ matchId: req.params.id }).lean(),
      ResultDispute.find({ matchId: req.params.id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ confirmations, disputes });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/confirm-result', protect, matchParticipant, async (req: any, res) => {
  try {
    const match: any = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ message: 'Match not found.' });
    if (!['completed', 'result_pending', 'walkover', 'retired'].includes(match.status)) {
      return res.status(400).json({ message: 'Result confirmation is only available after the match ends.' });
    }

    const uid = String(req.user._id);
    const isOfficial = req.user.role === 'admin' || req.user.role === 'referee';

    if (isOfficial) {
      match.verificationStatus = 'verified';
      match.status = 'verified';
      match.verifiedBy = req.user._id;
      match.resultConfirmedAt = new Date();
      await match.save();
      await updateRankingsForMatch(String(match._id));
      return res.json({ message: 'Result officially verified.', match: toMatchSummary(match) });
    }

    // Determine which side this user belongs to
    const p = match.players || {};
    const sideAStr = JSON.stringify(p.p1 || p.sideA || '').toLowerCase();
    const side: 1 | 2 = sideAStr.includes(uid.toLowerCase()) ? 1 : 2;

    await ResultConfirmation.findOneAndUpdate(
      { matchId: match._id, userId: req.user._id },
      { $set: { side, decision: 'confirmed', note: String(req.body?.note || '').slice(0, 300), respondedAt: new Date() } },
      { upsert: true, returnDocument: 'after' }
    );

    const confirmations = await ResultConfirmation.find({ matchId: match._id, decision: 'confirmed' }).lean();
    const sidesConfirmed = new Set(confirmations.map((c) => c.side));
    if (sidesConfirmed.has(1) && sidesConfirmed.has(2)) {
      match.verificationStatus = 'verified';
      match.status = 'verified';
      match.resultConfirmedAt = new Date();
      await match.save();
      await updateRankingsForMatch(String(match._id));
      return res.json({ message: 'Result verified by both sides! Rankings updated.', verified: true, match: toMatchSummary(match) });
    }

    if (match.verificationStatus !== 'disputed') {
      match.verificationStatus = 'pending';
      await match.save();
    }

    res.json({ message: 'Confirmation recorded. Waiting for opponent confirmation.', verified: false, match: toMatchSummary(match) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Raise & Resolve Result Dispute ────────────────────────────────────────────
router.post('/:id/dispute', protect, matchParticipant, async (req: any, res) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) {
      return res.status(400).json({ message: 'Please provide a clear dispute reason (at least 5 characters).' });
    }
    const match: any = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ message: 'Match not found.' });
    if (!['completed', 'result_pending', 'walkover', 'retired', 'verified'].includes(match.status)) {
      return res.status(400).json({ message: 'Disputes can only be raised for concluded matches.' });
    }

    const dispute = await ResultDispute.create({
      matchId: match._id,
      raisedBy: req.user._id,
      reason: reason.slice(0, 200),
      explanation: String(req.body?.explanation || '').slice(0, 1500),
      evidenceNote: String(req.body?.evidenceNote || '').slice(0, 1000),
      status: 'open',
    });

    match.verificationStatus = 'disputed';
    match.status = 'disputed';
    match.audit_log.push({
      actionType: 'settings_change',
      performedBy: req.user._id,
      performedByName: req.user.name || 'Participant',
      reason: `Dispute raised: ${reason.slice(0, 160)}`,
    });
    await match.save();

    const recipients = Array.from(new Set([
      ...(match.createdBy ? [String(match.createdBy)] : []),
      ...(match.organizerId ? [String(match.organizerId)] : []),
    ])).filter((id) => id !== String(req.user._id));
    if (recipients.length) {
      await notifyManyUsers(recipients, {
        type: 'result_dispute',
        title: 'Result Dispute Raised',
        message: `A participant disputed the result of "${match.name || 'a match'}".`,
        link: `/match/${match._id}`,
        metadata: { matchId: String(match._id), disputeId: String(dispute._id) },
      });
    }

    res.status(201).json({ message: 'Dispute submitted. Ranking updates are paused until reviewed.', dispute });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/resolve-dispute', protect, async (req: any, res) => {
  try {
    if (!['admin', 'referee'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only a referee or admin can resolve match disputes.' });
    }
    const { disputeId, resolution, resolutionNote } = req.body;
    if (!mongoose.isValidObjectId(disputeId)) {
      return res.status(400).json({ message: 'Valid disputeId is required.' });
    }
    const validRes = ['resolved_upheld', 'resolved_corrected', 'dismissed'];
    if (!validRes.includes(resolution)) {
      return res.status(400).json({ message: 'Invalid resolution status.' });
    }

    const dispute = await ResultDispute.findOneAndUpdate(
      { _id: disputeId, matchId: req.params.id },
      {
        $set: {
          status: resolution,
          resolvedBy: req.user._id,
          resolutionNote: String(resolutionNote || '').slice(0, 1000),
          resolvedAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    );
    if (!dispute) return res.status(404).json({ message: 'Dispute not found.' });

    const match: any = await Match.findById(req.params.id);
    if (match) {
      match.verificationStatus = 'verified';
      match.status = 'verified';
      match.verifiedBy = req.user._id;
      match.resultConfirmedAt = new Date();
      match.audit_log.push({
        actionType: 'settings_change',
        performedBy: req.user._id,
        performedByName: req.user.name || 'Official',
        reason: `Dispute ${resolution}: ${String(resolutionNote || '').slice(0, 160)}`,
      });
      await match.save();
      await updateRankingsForMatch(String(match._id));
    }

    res.json({ message: 'Dispute resolved.', dispute, match: match ? toMatchSummary(match) : null });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// ── Delete (strict creator-only, atomic lifecycle & dependency guard) ─────────
router.delete('/:id', protect, async (req: any, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Match not found.' });
    }
    const { evaluateMatchDeletion, DELETABLE_MATCH_STATUSES } = await import('../utils/matchDeletion');
    const existing: any = await Match.findById(req.params.id)
      .select('_id createdBy status tournamentId')
      .lean();
    if (!existing) {
      return res.status(404).json({ message: 'Match not found.' });
    }

    const acceptedInvitesCount = await MatchInvitation.countDocuments({
      matchId: existing._id,
      status: 'accepted',
    });

    const check = evaluateMatchDeletion(existing, String(req.user._id), acceptedInvitesCount);
    if (!check.allowed) {
      return res.status(check.statusCode).json({
        message: check.message,
        ...(check.code ? { code: check.code } : {}),
      });
    }

    // Atomic conditional delete prevents race where match starts/completes or gains tournamentId mid-request
    const deleted = await Match.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.user._id,
      status: { $in: [...DELETABLE_MATCH_STATUSES] },
      $or: [{ tournamentId: null }, { tournamentId: { $exists: false } }],
    });
    if (!deleted) {
      return res.status(409).json({
        code: 'STATE_CHANGED',
        message: 'Match status changed before deletion could complete. Refresh and try again.',
      });
    }

    // Clean up any unaccepted invitations tied to the deleted match
    await MatchInvitation.deleteMany({ matchId: deleted._id, status: { $ne: 'accepted' } }).catch(() => {});

    return res.json({ message: 'Match deleted.' });
  } catch (err: any) {
    return res.status(400).json({ message: err.message });
  }
});

export default router;
