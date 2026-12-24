import express, { Request, Response } from 'express';
import { User } from '../models/User';
import { Match } from '../models/Match';
import { Participant } from '../models/Participant';
import { getRankings, recalculateAllRankings } from '../services/ranking.service';
import { computeCareerAndBadges } from '../services/badge.service';
import { Tournament } from '../models/Tournament';
import { protect, authorize } from '../middlewares/auth.middleware';
import mongoose from 'mongoose';

const router = express.Router();

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matchIncludesUser(obj: any, userId: string, mobile?: string, name?: string): boolean {
  const str = JSON.stringify(obj || '').toLowerCase();
  if (userId && str.includes(userId.toLowerCase())) return true;
  if (mobile && mobile.trim() && str.includes(mobile.trim().toLowerCase())) return true;
  if (name && name.trim() && str.includes(name.trim().toLowerCase())) return true;
  return false;
}

// GET /api/users/rankings?scope=world|state|district&state=X&district=Y
router.get('/rankings', async (req: Request, res: Response) => {
  try {
    const scope    = req.query.scope as string || 'world';
    const state    = req.query.state    as string | undefined;
    const district = req.query.district as string | undefined;
    const data     = await getRankings(
      scope === 'district' ? 'state' : scope as 'world' | 'state',
      state,
      district
    );
    res.json(data);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/users/rankings/recalculate
router.post('/rankings/recalculate', protect, authorize('admin'), async (req: Request, res: Response) => {
  try {
    await recalculateAllRankings();
    res.json({ message: 'Rankings recalculated' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/users/migrate-smash-ids — one-time migration to SMA format
router.post('/migrate-smash-ids', protect, authorize('admin'), async (req: Request, res: Response) => {
  try {
    const users = await User.find({}).lean();
    const year = new Date().getFullYear().toString().slice(-2);
    let updated = 0;
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const id = (u as any).smashId || '';
      if (!id || !id.startsWith('SMA')) {
        const seq = String(i + 1).padStart(4, '0');
        const newId = `SMA${year}${seq}`;
        await User.findByIdAndUpdate(u._id, { smashId: newId });
        updated++;
      }
    }
    res.json({ message: `Migration complete. Updated ${updated} users.`, updated });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/users/h2h?a=id1&b=id2 — head to head between two players
router.get('/h2h', async (req: Request, res: Response) => {
  try {
    const { a, b } = req.query as { a: string; b: string };
    if (!a || !b) return res.status(400).json({ message: 'Both player ids required' });

    const findUser = async (id: string) => {
      if (mongoose.isValidObjectId(id)) {
        const u = await User.findById(id).select('-__v -email -age -tokenVersion').lean();
        if (u) return u;
      }
      return await User.findOne({ smashId: id }).select('-__v -email -age -tokenVersion').lean();
    };

    const [userA, userB] = await Promise.all([findUser(a), findUser(b)]);
    if (!userA || !userB) return res.status(404).json({ message: 'One or both players not found' });

    const allMatches = await Match.find({ status: 'completed' }).sort({ updatedAt: -1 }).lean();

    // Ensure players are on OPPOSING sides (avoid counting doubles teammates as H2H!)
    const h2hEntries: Array<{ match: any; isAonSide1: boolean }> = [];
    for (const m of allMatches) {
      const p = m.players as any;
      const side1 = p?.p1 || p?.sideA;
      const side2 = p?.p2 || p?.sideB;
      const aOn1 = matchIncludesUser(side1, String(userA._id), userA.mobile, userA.name);
      const aOn2 = matchIncludesUser(side2, String(userA._id), userA.mobile, userA.name);
      const bOn1 = matchIncludesUser(side1, String(userB._id), userB.mobile, userB.name);
      const bOn2 = matchIncludesUser(side2, String(userB._id), userB.mobile, userB.name);

      if ((aOn1 && bOn2) || (aOn2 && bOn1)) {
        h2hEntries.push({ match: m, isAonSide1: aOn1 && bOn2 });
      }
    }

    let winsA = 0, winsB = 0;
    let setsA = 0, setsB = 0;
    let pointsA = 0, pointsB = 0;

    const matches = h2hEntries.map(({ match: m, isAonSide1 }) => {
      const winnerSide: 'A' | 'B' = m.winner === (isAonSide1 ? 1 : 2) ? 'A' : 'B';
      if (winnerSide === 'A') winsA++; else winsB++;

      const games: any[] = (m as any).game_scores || [];
      games.forEach((g: any) => {
        const sA = Number(g.scoreA) || 0;
        const sB = Number(g.scoreB) || 0;
        if (isAonSide1) { pointsA += sA; pointsB += sB; }
        else { pointsA += sB; pointsB += sA; }
      });

      const sw: any[] = Array.isArray(m.sets_won) ? m.sets_won : [0, 0];
      if (isAonSide1) { setsA += Number(sw[0]) || 0; setsB += Number(sw[1]) || 0; }
      else { setsA += Number(sw[1]) || 0; setsB += Number(sw[0]) || 0; }

      const scoreStr = games
        .map((g: any) => (isAonSide1 ? `${g.scoreA}-${g.scoreB}` : `${g.scoreB}-${g.scoreA}`))
        .join(', ') || '—';

      return {
        _id: m._id,
        name: m.name,
        match_type: m.match_type || 'singles',
        date: m.updatedAt,
        winner: winnerSide,
        score: scoreStr,
        setsA: isAonSide1 ? Number(sw[0]) || 0 : Number(sw[1]) || 0,
        setsB: isAonSide1 ? Number(sw[1]) || 0 : Number(sw[0]) || 0,
      };
    });

    // Current H2H streak (from newest match backwards)
    let streakHolder: 'A' | 'B' | null = null;
    let streakCount = 0;
    for (const row of matches) {
      if (!streakHolder) {
        streakHolder = row.winner;
        streakCount = 1;
      } else if (row.winner === streakHolder) {
        streakCount++;
      } else {
        break;
      }
    }

    const total = matches.length;
    res.json({
      playerA: { _id: userA._id, name: userA.name, smashId: userA.smashId, state: userA.state, avatar: userA.avatar, rankingPoints: userA.rankingPoints },
      playerB: { _id: userB._id, name: userB.name, smashId: userB.smashId, state: userB.state, avatar: userB.avatar, rankingPoints: userB.rankingPoints },
      winsA,
      winsB,
      setsA,
      setsB,
      pointsA,
      pointsB,
      winRateA: total > 0 ? Math.round((winsA / total) * 100) : 0,
      winRateB: total > 0 ? Math.round((winsB / total) * 100) : 0,
      currentStreak: streakHolder ? { holder: streakHolder, count: streakCount } : null,
      lastMeeting: matches[0]?.date || null,
      total,
      matches,
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/users/:id/follow — toggle follow/unfollow
router.post('/:id/follow', protect, async (req: any, res: Response) => {
  try {
    const targetId = req.params.id;
    if (!mongoose.isValidObjectId(targetId)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }
    const myId = req.user._id;

    if (String(myId) === String(targetId)) {
      return res.status(400).json({ message: 'Cannot follow yourself' });
    }

    const [me, target] = await Promise.all([
      User.findById(myId),
      User.findById(targetId),
    ]);

    if (!me || !target) return res.status(404).json({ message: 'User not found' });

    const alreadyFollowing = (me.following || []).some(id => String(id) === String(targetId));

    if (alreadyFollowing) {
      await User.findByIdAndUpdate(myId, { $pull: { following: target._id } });
      await User.findByIdAndUpdate(targetId, { $pull: { followers: me._id } });
      const updated = await User.findById(targetId).lean();
      return res.json({ following: false, followersCount: (updated as any)?.followers?.length ?? 0 });
    } else {
      await User.findByIdAndUpdate(myId, { $addToSet: { following: target._id } });
      await User.findByIdAndUpdate(targetId, { $addToSet: { followers: me._id } });
      const updated = await User.findById(targetId).lean();
      return res.json({ following: true, followersCount: (updated as any)?.followers?.length ?? 0 });
    }
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/users/:id/followers
router.get('/:id/followers', async (req: Request, res: Response) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }
    const user = await User.findById(req.params.id)
      .populate('followers', 'name smashId state avatar')
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json((user as any).followers || []);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/users/:id/following
router.get('/:id/following', async (req: Request, res: Response) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }
    const user = await User.findById(req.params.id)
      .populate('following', 'name smashId state avatar')
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json((user as any).following || []);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/users/:id/stats — full profile stats + match history
router.get('/:id/stats', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    let user: any;
    if (mongoose.isValidObjectId(id)) {
      user = await User.findById(id).select('-__v -email -mobile -age -tokenVersion').lean();
    }
    if (!user) {
      user = await User.findOne({ smashId: id }).select('-__v -email -mobile -age -tokenVersion').lean();
    }
    if (!user) return res.status(404).json({ message: 'User not found' });

    const allMatches = await Match.find({ status: 'completed' }).lean();
    const userIdStr = String(user._id);
    const mobile = user.mobile;
    const name   = user.name?.toLowerCase();

    const myMatches = allMatches.filter(m =>
      matchIncludesUser(m.players, userIdStr, mobile, name)
    );

    const sortedMatches = [...myMatches].sort((a: any, b: any) =>
      new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
    );

    const matchHistory = sortedMatches.slice(0, 20).map(m => {
      const p = m.players as any;
      const isSideA = matchIncludesUser(p?.p1 || p?.sideA, userIdStr, mobile, name);
      const mySide  = isSideA ? 1 : 2;
      const won     = m.winner === mySide;
      const games   = (m as any).game_scores || [];
      return {
        _id:       m._id,
        name:      m.name,
        date:      m.updatedAt,
        match_type: m.match_type,
        category:   (m as any).category,
        opponent:   isSideA
          ? (p?.p2?.name || p?.sideB?.[0]?.name || 'Opponent')
          : (p?.p1?.name || p?.sideA?.[0]?.name || 'Opponent'),
        result:    won ? 'W' : 'L',
        score:     games.map((g: any) => `${g.scoreA}-${g.scoreB}`).join(', ') || '—',
        sets_won:  m.sets_won,
      };
    });

    const pQuery: any[] = [{ user_id: user._id }];
    if (user.smashId) pQuery.push({ smash_id: user.smashId });
    if (mobile && mobile.trim()) pQuery.push({ phone: mobile.trim() });
    if (user.name && user.name.trim()) {
      pQuery.push({ name: { $regex: new RegExp(`^${escapeRegex(user.name.trim())}$`, 'i') } });
    }
    const participations = await Participant.find({ $or: pQuery }).populate('tournament_id').lean();

    const winRate = user.matchesPlayed > 0
      ? Math.round((user.matchesWon / user.matchesPlayed) * 100)
      : 0;

    const getSide = (m: any): 1 | 2 => {
      const p = m.players as any;
      return matchIncludesUser(p?.p1 || p?.sideA, userIdStr, mobile, name) ? 1 : 2;
    };

    const computedPlayed = sortedMatches.length;
    const computedWon = sortedMatches.filter(m => m.winner === getSide(m)).length;
    const computedLost = computedPlayed - computedWon;
    const computedWinRate = computedPlayed > 0
      ? Math.round((computedWon / computedPlayed) * 100)
      : 0;

    let computedStreak = 0;
    for (const m of sortedMatches) {
      const won = m.winner === getSide(m);
      if (computedStreak === 0) {
        computedStreak = won ? 1 : -1;
      } else if (won && computedStreak > 0) {
        computedStreak++;
      } else if (!won && computedStreak < 0) {
        computedStreak--;
      } else {
        break;
      }
    }

    const finalStreak = computedStreak || user.currentStreak || 0;
    const finalPlayed = Math.max(user.matchesPlayed, computedPlayed);
    const finalWon    = Math.max(user.matchesWon, computedWon);

    const tournamentWins   = participations.filter((p: any) => p.status === 'winner').length;
    const tournamentPlayed = participations.filter((p: any) =>
      ['winner', 'eliminated', 'confirmed'].includes(p.status)
    ).length;

    const finalistCheck = await Promise.all(
      participations.map(async (p: any) => {
        const tid = p.tournament_id?._id || p.tournament_id;
        if (!tid) return false;
        const tourney = await Tournament.findById(tid).select('bracket status').lean();
        if (!tourney || (tourney as any).status !== 'completed') return false;
        const bracket = (tourney as any).bracket || [];
        if (!bracket.length) return false;
        const maxRound = Math.max(...bracket.map((bm: any) => bm.round));
        const finals   = bracket.filter((bm: any) => bm.round === maxRound);
        const participantId = String(p._id);
        return finals.some((bm: any) =>
          String(bm.participantA) === participantId ||
          String(bm.participantB) === participantId
        );
      })
    );

    const { career, badges, badgeCatalog } = computeCareerAndBadges({
      matches: sortedMatches,
      getSide,
      finalPlayed,
      finalWon,
      finalStreak,
      rankingPoints: user.rankingPoints || 0,
      tournamentWins,
      tournamentPlayed,
      isFinalist: finalistCheck.some(Boolean),
    });

    // Rating change from last match (+10 for win, -5 for loss, 0 if no matches)
    const lastMatch = matchHistory[0];
    const ratingChange = lastMatch
      ? (lastMatch.result === 'W' ? 10 : -5)
      : 0;

    res.json({
      user,
      stats: {
        matchesPlayed:     finalPlayed,
        matchesWon:        finalWon,
        matchesLost:       Math.max(user.matchesLost, computedLost),
        winRate:           `${Math.max(winRate, computedWinRate)}%`,
        rankingPoints:     user.rankingPoints,
        currentStreak:     finalStreak,
        bestStreak:        career.bestStreak,
        tournamentsPlayed: user.tournamentsPlayed,
        tournamentsWon:    user.tournamentsWon,
        smashes:           career.smashes,
        nets:              career.nets,
        defenses:          career.defenses,
        aces:              career.aces,
        errors:            career.errors,
        errorRate:         career.errorRate,
        ratingChange,
        career,
      },
      badges,
      badgeCatalog,
      matchHistory,
      tournaments: participations.map((p: any) => ({
        _id:    p.tournament_id?._id,
        name:   p.tournament_id?.name,
        status: p.tournament_id?.status,
        result: p.status,
        city:   p.tournament_id?.city,
        date:   p.tournament_id?.start_date,
      })).filter(t => t.name),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/users
router.get('/', async (req: Request, res: Response) => {
  try {
    const users = await User.find()
      .select('-__v -email -mobile -age -tokenVersion')
      .sort({ rankingPoints: -1, createdAt: -1 })
      .lean();
    res.json(users);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/users/:id — supports ObjectId or smashId (no public phone enumeration)
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    let user;
    if (mongoose.isValidObjectId(id)) {
      user = await User.findById(id).select('-__v -email -mobile -age -tokenVersion').lean();
    }
    if (!user) {
      user = await User.findOne({ smashId: id }).select('-__v -email -mobile -age -tokenVersion').lean();
    }
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
