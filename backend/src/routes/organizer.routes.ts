import express from 'express';
import { Tournament } from '../models/Tournament';
import { Match } from '../models/Match';
import { Participant } from '../models/Participant';
import { MatchInvitation } from '../models/MatchInvitation';
import { ResultDispute } from '../models/ResultDispute';
import { protect } from '../middlewares/auth.middleware';
import { toMatchSummary, toPublicTournamentSummary } from '../utils/publicDto';

const router = express.Router();

// GET /api/organizer/overview — scoped strictly to authenticated user's own events
router.get('/overview', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const tourneyFilter = {
      $or: [{ creatorId: uid }, { createdBy: uid }, { delegatedOrganizers: uid }],
    };
    const matchFilter = {
      $or: [{ createdBy: uid }, { organizerId: uid }, { scorerId: uid }],
    };

    const [tournaments, matches, sentInvitesPending, receivedInvitesPending] = await Promise.all([
      Tournament.find(tourneyFilter).sort({ createdAt: -1 }).lean(),
      Match.find(matchFilter).sort({ updatedAt: -1 }).lean(),
      MatchInvitation.countDocuments({ inviterUserId: uid, status: { $in: ['pending', 'reschedule_requested'] } }),
      MatchInvitation.countDocuments({ invitedUserId: uid, status: { $in: ['pending', 'reschedule_requested'] } }),
    ]);

    const tIds = tournaments.map((t) => t._id);
    const mIds = matches.map((m) => m._id);

    const [participants, openDisputes] = await Promise.all([
      tIds.length
        ? Participant.find({ tournament_id: { $in: tIds } }).select('tournament_id status').lean()
        : [],
      mIds.length
        ? ResultDispute.countDocuments({ matchId: { $in: mIds }, status: { $in: ['open', 'under_review'] } })
        : 0,
    ]);

    const pCountByT = new Map<string, { total: number; pending: number }>();
    let totalParticipants = 0;
    let pendingRegistrations = 0;
    for (const p of participants as any[]) {
      const tid = String(p.tournament_id);
      const cur = pCountByT.get(tid) || { total: 0, pending: 0 };
      if (!['rejected', 'withdrawn'].includes(p.status)) {
        cur.total += 1;
        totalParticipants += 1;
      }
      if (p.status === 'pending') {
        cur.pending += 1;
        pendingRegistrations += 1;
      }
      pCountByT.set(tid, cur);
    }

    const stats = {
      myTournaments: tournaments.length,
      myMatches: matches.length,
      upcomingEvents:
        tournaments.filter((t: any) => ['registration_open', 'registration_closed', 'draw_generated'].includes(t.status)).length +
        matches.filter((m: any) => ['scheduled', 'confirmed', 'invitation_pending'].includes(m.status)).length,
      liveEvents:
        tournaments.filter((t: any) => t.status === 'in_progress').length +
        matches.filter((m: any) => m.status === 'live').length,
      completedEvents:
        tournaments.filter((t: any) => t.status === 'completed').length +
        matches.filter((m: any) => ['completed', 'verified'].includes(m.status)).length,
      pendingRegistrations,
      pendingInvitations: sentInvitesPending + receivedInvitesPending,
      sentInvitationsPending: sentInvitesPending,
      receivedInvitationsPending: receivedInvitesPending,
      totalParticipants,
      scheduledMatches: matches.filter((m: any) => ['scheduled', 'confirmed'].includes(m.status)).length,
      pendingResultConfirmations: matches.filter((m: any) => m.verificationStatus === 'pending').length,
      openDisputes,
    };

    res.json({
      stats,
      recentTournaments: tournaments.slice(0, 6).map((t: any) => {
        const counts = pCountByT.get(String(t._id)) || { total: 0, pending: 0 };
        return toPublicTournamentSummary({
          ...t,
          participantCount: counts.total,
          pendingCount: counts.pending,
        });
      }),
      recentMatches: matches.slice(0, 8).map((m: any) => toMatchSummary(m)),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
