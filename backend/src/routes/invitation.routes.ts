import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { MatchInvitation } from '../models/MatchInvitation';
import { Match } from '../models/Match';
import { User } from '../models/User';
import { protect, optionalProtect } from '../middlewares/auth.middleware';
import { createRateLimiter } from '../middlewares/rateLimit.middleware';
import { sendUserNotification, notifyManyUsers } from '../services/notification.service';
import { MATCH_SUMMARY_PROJECTION, toPublicPlayerSummary, toMatchSummary } from '../utils/publicDto';
import { evaluateMatchReadiness } from '../utils/invitationReadiness';

function emitInvitationUpdate(io: any, match: any, readiness: any) {
  if (!io || !match) return;
  const userIds = new Set<string>();
  if (match.createdBy) userIds.add(String(match.createdBy));
  if (match.organizerId) userIds.add(String(match.organizerId));
  for (const pid of match.playerIds || []) userIds.add(String(pid));
  const payload = {
    matchId: String(match._id),
    status: match.status,
    readyForToss: readiness.readyForToss,
    acceptedCount: readiness.acceptedCount,
    totalRequired: readiness.totalRequired,
    pendingCount: readiness.pendingCount,
    declinedCount: readiness.declinedCount,
    expiredCount: readiness.expiredCount,
    blockReason: readiness.blockReason,
  };
  userIds.forEach((uid) => {
    io.to(`user:${uid}`).emit('match:invitation_updated', payload);
  });
}

const router = express.Router();

const inviteLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: 'match-invite',
  message: 'Too many invitation requests. Please slow down.',
});

function hashInviteToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function buildPublicInvitation(inv: any, match?: any, inviter?: any, invited?: any) {
  return {
    _id: inv._id,
    matchId: inv.matchId,
    side: inv.side,
    role: inv.role,
    matchType: inv.matchType,
    matchCategory: inv.matchCategory,
    scheduledAt: inv.scheduledAt || null,
    venue: inv.venue || '',
    status: inv.status,
    responseNote: inv.responseNote || '',
    proposedScheduledAt: inv.proposedScheduledAt || null,
    expiresAt: inv.expiresAt,
    respondedAt: inv.respondedAt || null,
    createdAt: inv.createdAt,
    match: match ? toMatchSummary(match) : undefined,
    inviter: inviter ? toPublicPlayerSummary(inviter) : undefined,
    invited: invited ? toPublicPlayerSummary(invited) : undefined,
  };
}

// GET /api/invitations/received — authenticated user's incoming invitations
router.get('/received', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const statusFilter = typeof req.query.status === 'string' && req.query.status !== 'all'
      ? { status: req.query.status }
      : {};

    const list = await MatchInvitation.find({ invitedUserId: uid, ...statusFilter })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const matchIds = list.map((i) => i.matchId);
    const inviterIds = list.map((i) => i.inviterUserId);
    const [matches, inviters] = await Promise.all([
      Match.find({ _id: { $in: matchIds } }).select(MATCH_SUMMARY_PROJECTION).lean(),
      User.find({ _id: { $in: inviterIds } }).select('_id name smashId avatar state district club rankingPoints matchesPlayed').lean(),
    ]);
    const mMap = new Map(matches.map((m) => [String(m._id), m]));
    const uMap = new Map(inviters.map((u) => [String(u._id), u]));

    const now = Date.now();
    const out = list.map((inv) => {
      const effectiveStatus =
        inv.status === 'pending' && new Date(inv.expiresAt).getTime() < now ? 'expired' : inv.status;
      return buildPublicInvitation(
        { ...inv, status: effectiveStatus },
        mMap.get(String(inv.matchId)),
        uMap.get(String(inv.inviterUserId))
      );
    });

    res.json({ invitations: out });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/invitations/sent — invitations created by the authenticated user
router.get('/sent', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const list = await MatchInvitation.find({ inviterUserId: uid })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const matchIds = list.map((i) => i.matchId);
    const invitedIds = list.map((i) => i.invitedUserId);
    const [matches, invitedUsers] = await Promise.all([
      Match.find({ _id: { $in: matchIds } }).select(MATCH_SUMMARY_PROJECTION).lean(),
      User.find({ _id: { $in: invitedIds } }).select('_id name smashId avatar state district club rankingPoints matchesPlayed').lean(),
    ]);
    const mMap = new Map(matches.map((m) => [String(m._id), m]));
    const uMap = new Map(invitedUsers.map((u) => [String(u._id), u]));

    const out = list.map((inv) =>
      buildPublicInvitation(inv, mMap.get(String(inv.matchId)), undefined, uMap.get(String(inv.invitedUserId)))
    );
    res.json({ invitations: out });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/invitations — creator invites a registered player to a match
router.post('/', protect, inviteLimiter, async (req: any, res) => {
  try {
    const { matchId, invitedUserId, side = 2, role = 'opponent', expiresInHours = 48 } = req.body;
    if (!mongoose.isValidObjectId(matchId) || !mongoose.isValidObjectId(invitedUserId)) {
      return res.status(400).json({ message: 'Valid matchId and invitedUserId are required.' });
    }
    if (String(invitedUserId) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot invite yourself to a match.' });
    }

    const match: any = await Match.findById(matchId);
    if (!match) return res.status(404).json({ message: 'Match not found.' });

    const isOwner =
      req.user.role === 'admin' ||
      (match.createdBy && String(match.createdBy) === String(req.user._id)) ||
      (match.organizerId && String(match.organizerId) === String(req.user._id));
    if (!isOwner) {
      return res.status(403).json({ message: 'Only the match creator can send invitations.' });
    }
    if (['completed', 'verified', 'cancelled', 'abandoned'].includes(match.status)) {
      return res.status(400).json({ message: 'Cannot invite players to a concluded or cancelled match.' });
    }

    const target = await User.findById(invitedUserId).select('_id name smashId avatar blockedUsers').lean();
    if (!target) return res.status(404).json({ message: 'Player not found.' });

    // Respect user blocking to prevent harassment
    const blocked = Array.isArray((target as any).blockedUsers)
      ? (target as any).blockedUsers.map(String)
      : [];
    if (blocked.includes(String(req.user._id))) {
      return res.status(403).json({ message: 'Unable to send invitation to this player.' });
    }

    // Prevent duplicate active invitation
    const existing = await MatchInvitation.findOne({
      matchId: match._id,
      invitedUserId: target._id,
      status: { $in: ['pending', 'reschedule_requested'] },
    }).lean();
    if (existing) {
      return res.status(409).json({ message: 'An active invitation already exists for this player.' });
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashInviteToken(rawToken);
    const hours = Math.max(1, Math.min(168, Number(expiresInHours) || 48));
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    const invitation = await MatchInvitation.create({
      matchId: match._id,
      invitedUserId: target._id,
      inviterUserId: req.user._id,
      side: side === 1 ? 1 : 2,
      role: role === 'partner' ? 'partner' : 'opponent',
      matchType: match.match_type || 'singles',
      matchCategory: match.category || 'friendly',
      scheduledAt: match.scheduledAt || null,
      venue: match.venue || match.toss?.venue || match.city || '',
      tokenHash,
      status: 'pending',
      configVersion: Number(match.configVersion) || 1,
      expiresAt,
    });

    if (match.status === 'draft' || match.status === 'scheduled' || match.status === 'confirmed') {
      match.requiresInvitations = true;
      match.status = 'invitation_pending';
      match.confirmedAt = null;
      await match.save();
    }

    const whenText = match.scheduledAt
      ? ` · ${new Date(match.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
      : '';
    const venueText = match.venue || match.city ? ` at ${match.venue || match.city}` : '';
    const formatText = `Best of ${match.total_sets || 3} (${match.game_points || 21} pts)`;

    // Deliver in-app persisted notification strictly to recipient's private room
    await sendUserNotification({
      userId: String(target._id),
      type: 'match_invitation',
      title: 'New Match Invitation',
      message: `You have been invited to a ${match.category || 'friendly'} ${match.match_type || 'singles'} match by ${req.user.name || 'a player'} — "${match.name || 'Match'}" (${formatText}${whenText}${venueText}).`,
      link: `/invitations/${invitation._id}`,
      metadata: { matchId: String(match._id), invitationId: String(invitation._id) },
    });

    res.status(201).json({
      invitation: buildPublicInvitation(invitation, match, req.user, target),
      inviteToken: rawToken, // Returned strictly to creator for manual share / copy link
      invitePath: `/invitations/${rawToken}`,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'An active invitation already exists for this player.' });
    }
    res.status(400).json({ message: err.message });
  }
});

// GET /api/invitations/token/:token — public safe summary for raw token, OR authenticated lookup by invitation _id
router.get('/token/:token', optionalProtect, async (req: any, res) => {
  try {
    const raw = String(req.params.token || '').trim();
    if (raw.length < 16) return res.status(400).json({ message: 'Invalid invitation link.' });

    let inv: any = null;
    if (mongoose.isValidObjectId(raw)) {
      inv = await MatchInvitation.findById(raw).lean();
      if (!inv) {
        return res.status(404).json({
          message: 'Invitation not found. Check My Matches → Received Invites for your latest invitations.',
        });
      }
      if (!req.user) {
        return res.status(401).json({ message: 'Please sign in with the invited SmashLive account to view this invitation.' });
      }
      const uid = String(req.user._id);
      const allowed =
        req.user.role === 'admin' ||
        String(inv.invitedUserId) === uid ||
        String(inv.inviterUserId) === uid;
      if (!allowed) {
        return res.status(403).json({ message: 'This invitation was sent to a different SmashLive account.' });
      }
    } else {
      inv = await MatchInvitation.findOne({ tokenHash: hashInviteToken(raw) }).lean();
      if (!inv) {
        return res.status(404).json({
          message: 'This invitation link is invalid or was replaced by a newer invitation. Check your latest notification or My Matches → Received Invites.',
        });
      }
    }

    const [match, inviter] = await Promise.all([
      Match.findById(inv.matchId).lean(),
      User.findById(inv.inviterUserId).select('_id name smashId avatar state district club rankingPoints matchesPlayed').lean(),
    ]);

    const effectiveStatus =
      inv.status === 'pending' && new Date(inv.expiresAt).getTime() < Date.now() ? 'expired' : inv.status;

    res.json({
      invitation: buildPublicInvitation({ ...inv, status: effectiveStatus }, match, inviter),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// Shared helper to respond to an invitation by raw token OR id (must match authenticated recipient!)
async function handleRespond(req: any, res: any, action: 'accepted' | 'declined' | 'reschedule_requested') {
  try {
    const param = String(req.params.tokenOrId || '');
    const query = mongoose.isValidObjectId(param)
      ? { _id: param }
      : { tokenHash: hashInviteToken(param) };

    const inv = await MatchInvitation.findOne(query);
    if (!inv) return res.status(404).json({ message: 'Invitation not found.' });

    // Strict recipient authorization — invitation link alone NEVER grants access!
    if (String(inv.invitedUserId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This invitation was sent to a different SmashLive account.' });
    }
    if (inv.status !== 'pending' && inv.status !== 'reschedule_requested') {
      return res.status(409).json({ message: `This invitation has already been ${inv.status}.` });
    }
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      inv.status = 'expired';
      await inv.save();
      return res.status(410).json({ message: 'This invitation has expired.' });
    }

    // Atomic status transition prevents duplicate/concurrent acceptance race conditions
    const updateFields: any = {
      status: action,
      respondedAt: new Date(),
    };
    if (typeof req.body?.note === 'string') {
      updateFields.responseNote = req.body.note.trim().slice(0, 500);
    }
    if (action === 'reschedule_requested' && req.body?.proposedScheduledAt) {
      const dt = new Date(req.body.proposedScheduledAt);
      if (!Number.isNaN(dt.getTime())) updateFields.proposedScheduledAt = dt;
    }

    const updatedInv = await MatchInvitation.findOneAndUpdate(
      { _id: inv._id, status: { $in: ['pending', 'reschedule_requested'] } },
      { $set: updateFields },
      { returnDocument: 'after' }
    );
    if (!updatedInv) {
      return res.status(409).json({ message: 'This invitation has already been responded to.' });
    }

    const match: any = await Match.findById(updatedInv.matchId);
    let readiness: any = null;
    if (match) {
      if (action === 'accepted') {
        const existingIds = new Set((match.playerIds || []).map(String));
        existingIds.add(String(req.user._id));
        match.playerIds = Array.from(existingIds);
      }

      const allInvites = await MatchInvitation.find({ matchId: match._id }).lean();
      readiness = evaluateMatchReadiness(match, allInvites);

      if (action === 'accepted' && readiness.readyForToss && ['invitation_pending', 'draft', 'scheduled'].includes(match.status)) {
        // Atomic transition to confirmed so simultaneous final acceptances never duplicate notifications
        const confirmed = await Match.findOneAndUpdate(
          { _id: match._id, status: { $in: ['invitation_pending', 'draft', 'scheduled'] } },
          {
            $set: {
              status: 'confirmed',
              confirmedAt: new Date(),
              playerIds: match.playerIds,
            },
          },
          { returnDocument: 'after' }
        );
        if (confirmed) {
          match.status = confirmed.status;
          match.confirmedAt = confirmed.confirmedAt;
          const allRecipients = Array.from(
            new Set([
              ...(match.createdBy ? [String(match.createdBy)] : []),
              ...(match.playerIds || []).map(String),
            ])
          );
          await notifyManyUsers(allRecipients, {
            type: 'match_confirmed',
            title: match.isImmediate ? 'Match Ready for Toss' : 'Match Confirmed',
            message: match.isImmediate
              ? `All players accepted "${match.name || 'your match'}". You can proceed to the toss now.`
              : `All players accepted "${match.name || 'your match'}". Scheduled for ${match.scheduledAt ? new Date(match.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'TBD'}.`,
            link: `/match/${match._id}/confirmation`,
            metadata: { matchId: String(match._id), readyForToss: true },
          });
        }
      } else {
        if (action === 'accepted') await match.save();
        const notifType =
          action === 'accepted'
            ? 'invitation_accepted'
            : action === 'declined'
              ? 'invitation_declined'
              : 'reschedule_requested';
        const notifTitle =
          action === 'accepted'
            ? 'Invitation Accepted'
            : action === 'declined'
              ? 'Invitation Declined'
              : 'Reschedule Requested';
        await sendUserNotification({
          userId: String(updatedInv.inviterUserId),
          type: notifType,
          title: notifTitle,
          message: `${req.user.name || 'A player'} ${action.replace('_', ' ')} your invitation for "${match?.name || 'a match'}" (${readiness.acceptedCount}/${readiness.totalRequired} accepted).`,
          link: `/match/${match._id}/confirmation`,
          metadata: { matchId: String(updatedInv.matchId), invitationId: String(updatedInv._id) },
        });
      }

      emitInvitationUpdate(req.app.get('io'), match, readiness);
    }

    res.json({
      message: `Invitation ${action.replace('_', ' ')}.`,
      invitation: buildPublicInvitation(updatedInv, match),
      readiness,
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
}

// GET /api/invitations/match/:matchId/readiness — authoritative Match Confirmation status
router.get('/match/:matchId/readiness', protect, async (req: any, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.matchId)) {
      return res.status(404).json({ message: 'Match not found.' });
    }
    const match: any = await Match.findById(req.params.matchId).lean();
    if (!match) return res.status(404).json({ message: 'Match not found.' });

    const uid = String(req.user._id);
    const isOwner =
      req.user.role === 'admin' ||
      (match.createdBy && String(match.createdBy) === uid) ||
      (match.organizerId && String(match.organizerId) === uid);
    const isParticipant = (match.playerIds || []).map(String).includes(uid);
    if (!isOwner && !isParticipant) {
      return res.status(403).json({ message: 'Not authorized to view confirmation details for this match.' });
    }

    const invitations = await MatchInvitation.find({ matchId: match._id }).lean();
    const readiness = evaluateMatchReadiness(match, invitations);
    res.json({
      match: toMatchSummary(match, uid),
      readiness,
      isCreator: Boolean(match.createdBy && String(match.createdBy) === uid),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/invitations/:id/resend — creator refreshes expiration & notifies invitee again
router.post('/:id/resend', protect, inviteLimiter, async (req: any, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invitation ID.' });
    }
    const inv = await MatchInvitation.findById(req.params.id);
    if (!inv) return res.status(404).json({ message: 'Invitation not found.' });
    if (String(inv.inviterUserId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the organizer can resend this invitation.' });
    }
    if (inv.status === 'accepted' || inv.status === 'cancelled') {
      return res.status(409).json({ message: `Cannot resend an invitation that is already ${inv.status}.` });
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    inv.tokenHash = hashInviteToken(rawToken);
    inv.status = 'pending';
    inv.remindedAt = new Date();
    inv.expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    await inv.save();

    const match: any = await Match.findById(inv.matchId).lean();
    await sendUserNotification({
      userId: String(inv.invitedUserId),
      type: 'match_invitation',
      title: 'Match Invitation Reminder',
      message: `${req.user.name || 'The organizer'} resent your invitation for "${match?.name || 'a match'}".`,
      link: `/invitations/${inv._id}`,
      metadata: { matchId: String(inv.matchId), invitationId: String(inv._id) },
    });

    res.json({
      message: 'Invitation resent.',
      invitation: buildPublicInvitation(inv, match),
      inviteToken: rawToken,
      invitePath: `/invitations/${rawToken}`,
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:tokenOrId/accept',             protect, (req, res) => handleRespond(req, res, 'accepted'));
router.post('/:tokenOrId/decline',            protect, (req, res) => handleRespond(req, res, 'declined'));
router.post('/:tokenOrId/request-reschedule', protect, (req, res) => handleRespond(req, res, 'reschedule_requested'));

// POST /api/invitations/:id/cancel — inviter cancels a pending invitation
router.post('/:id/cancel', protect, async (req: any, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invitation ID.' });
    }
    const inv = await MatchInvitation.findById(req.params.id);
    if (!inv) return res.status(404).json({ message: 'Invitation not found.' });
    if (String(inv.inviterUserId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the sender can cancel this invitation.' });
    }
    if (!['pending', 'reschedule_requested'].includes(inv.status)) {
      return res.status(409).json({ message: `Invitation is already ${inv.status}.` });
    }
    inv.status = 'cancelled';
    inv.respondedAt = new Date();
    await inv.save();
    res.json({ message: 'Invitation cancelled.', invitation: buildPublicInvitation(inv) });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
