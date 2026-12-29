import express from 'express';
import { Tournament } from '../models/Tournament';
import { Match } from '../models/Match';
import { Participant } from '../models/Participant';
import { MatchInvitation } from '../models/MatchInvitation';
import { ResultDispute } from '../models/ResultDispute';
import { protect } from '../middlewares/auth.middleware';
import { MATCH_SUMMARY_PROJECTION, toMatchSummary, toPublicTournamentSummary } from '../utils/publicDto';

const router = express.Router();

// GET /api/organizer/overview — scoped strictly to authenticated user's own organized events
router.get('/overview', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const tourneyFilter = {
      $or: [{ creatorId: uid }, { createdBy: uid }, { delegatedOrganizers: uid }],
    };
    // Strictly matches conducted/organized by this user (never matches merely scored or played in)
    const matchFilter = {
      $or: [{ createdBy: uid }, { organizerId: uid }],
    };

    const [tournaments, matches, sentInvitesPending, receivedInvitesPending] = await Promise.all([
      Tournament.find(tourneyFilter)
        .select('-bracket -organizerContact.officialEmail -organizerContact.officialPhone -organizerContact.whatsappNumber')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Match.find(matchFilter)
        .select(MATCH_SUMMARY_PROJECTION)
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      MatchInvitation.countDocuments({ inviterUserId: uid, status: { $in: ['pending', 'reschedule_requested'] } }),
      MatchInvitation.countDocuments({ invitedUserId: uid, status: { $in: ['pending', 'reschedule_requested'] } }),
    ]);

    const tIds = tournaments.map((t) => t._id);
    const mIds = matches.map((m) => m._id);

    const mySmashId = typeof req.user.smashId === 'string' ? req.user.smashId.trim() : '';
    const partOr: any[] = [{ user_id: uid }, { partner_user_id: uid }];
    if (mySmashId) {
      partOr.push({ smash_id: mySmashId }, { partner_smash_id: mySmashId });
    }
    const [pAgg, openDisputes, myPartDocs] = await Promise.all([
      tIds.length
        ? Participant.aggregate([
            { $match: { tournament_id: { $in: tIds } } },
            {
              $group: {
                _id: '$tournament_id',
                total: { $sum: { $cond: [{ $in: ['$status', ['rejected', 'withdrawn']] }, 0, 1] } },
                pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
              },
            },
          ])
        : [],
      mIds.length
        ? ResultDispute.countDocuments({ matchId: { $in: mIds }, status: { $in: ['open', 'under_review'] } })
        : 0,
      tIds.length
        ? Participant.find({
            tournament_id: { $in: tIds },
            $or: partOr,
          })
            .select('tournament_id status')
            .lean()
        : [],
    ]);
    const myRegSet = new Set<string>((myPartDocs as any[]).map((p) => String(p.tournament_id)));

    const pCountByT = new Map<string, { total: number; pending: number }>();
    let totalParticipants = 0;
    let pendingRegistrations = 0;
    for (const row of pAgg as any[]) {
      pCountByT.set(String(row._id), { total: row.total || 0, pending: row.pending || 0 });
      totalParticipants += row.total || 0;
      pendingRegistrations += row.pending || 0;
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

    const uidStr = String(uid);
    res.json({
      stats,
      recentTournaments: tournaments.slice(0, 6).map((t: any) => {
        const counts = pCountByT.get(String(t._id)) || { total: 0, pending: 0 };
        return {
          ...toPublicTournamentSummary({
            ...t,
            participantCount: counts.total,
            pendingCount: counts.pending,
          }),
          isParticipant: myRegSet.has(String(t._id)),
        };
      }),
      recentMatches: matches.slice(0, 8).map((m: any) => ({
        ...toMatchSummary(m, uidStr, req.user.role),
        isParticipant: (m.playerIds || []).map(String).includes(uidStr),
      })),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
