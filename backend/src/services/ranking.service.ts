import mongoose from 'mongoose';
import { Match } from '../models/Match';
import { User } from '../models/User';

// Points awarded per match result
const POINTS = {
  win:  10,
  loss: 2,  // participation points for losing
};

/**
 * Extract player mobile/ids from a match's players field.
 * Returns { sideA: string[], sideB: string[] } of mobile numbers or IDs.
 */
function extractPlayers(match: any): { sideA: string[]; sideB: string[] } {
  const p = match.players || {};
  if (match.match_type === 'singles') {
    return {
      sideA: [p.p1?.mobile || p.p1?.id || p.p1?._id].filter(Boolean),
      sideB: [p.p2?.mobile || p.p2?.id || p.p2?._id].filter(Boolean),
    };
  }
  const sideA = (p.sideA || []).map((x: any) => x?.mobile || x?.id || x?._id).filter(Boolean);
  const sideB = (p.sideB || []).map((x: any) => x?.mobile || x?.id || x?._id).filter(Boolean);
  return { sideA, sideB };
}

/**
 * Called after a match concludes.
 * Updates rankingPoints, wins, losses, streak for involved players.
 * Walkovers and retirements count normally (winner gets points).
 * Abandoned matches and disqualifications do not count.
 */
export async function updateRankingsForMatch(matchId: string): Promise<void> {
  const match = await Match.findById(matchId).lean();
  if (!match) return;

  const outcome = (match as any).outcome as string | null;

  // Statuses that award no ranking points
  const noRankingStatuses = ['abandoned'];
  if (noRankingStatuses.includes(match.status as string)) return;

  // Must have a winner and be in a concluded status
  const concludedStatuses = ['completed', 'walkover', 'retired', 'disqualified'];
  if (!concludedStatuses.includes(match.status as string)) return;
  if (!match.winner) return;

  const { sideA, sideB } = extractPlayers(match);
  const winnerSide = match.winner === 1 ? sideA : sideB;
  const loserSide  = match.winner === 1 ? sideB : sideA;

  const updateSide = async (ids: string[], won: boolean) => {
    for (const identifier of ids) {
      const orClauses: any[] = [{ mobile: identifier }];
      if (mongoose.isValidObjectId(identifier)) {
        orClauses.push({ _id: identifier });
      }
      const user = await User.findOne({ $or: orClauses });
      if (!user) continue;

      user.matchesPlayed += 1;
      user.lastMatchAt    = new Date();

      if (won) {
        user.matchesWon      += 1;
        user.rankingPoints   += POINTS.win;
        user.currentStreak    = user.currentStreak >= 0 ? user.currentStreak + 1 : 1;
      } else {
        user.matchesLost     += 1;
        user.currentStreak    = user.currentStreak <= 0 ? user.currentStreak - 1 : -1;
      }

      await user.save();
    }
  };

  await Promise.all([
    updateSide(winnerSide, true),
    updateSide(loserSide, false),
  ]);
}

/**
 * Recompute all rankings from scratch (full recalculation from match history).
 * Useful for admin reset or data correction.
 */
export async function recalculateAllRankings(): Promise<void> {
  // Reset all users
  await User.updateMany({}, {
    rankingPoints: 0, matchesPlayed: 0, matchesWon: 0,
    matchesLost: 0, currentStreak: 0, lastMatchAt: undefined,
  });

  // Process all completed competitive matches oldest-first (excludes abandoned)
  const matches = await Match.find({
    status: { $in: ['completed', 'walkover', 'retired', 'disqualified'] },
    winner: { $exists: true, $ne: null },
  }).sort({ updatedAt: 1 }).lean();

  for (const match of matches) {
    await updateRankingsForMatch(String(match._id));
  }
}

/**
 * Get ranked list of players.
 * Optional filter by state for state-level rankings.
 */
export async function getRankings(scope: 'world' | 'state', state?: string, district?: string) {
  const filter: any = {};
  if (scope === 'state' && state) filter.state = state;
  if (district) filter.district = district;

  const users = await User.find(filter)
    .select('name smashId state district gender rankingPoints matchesPlayed matchesWon matchesLost currentStreak lastMatchAt')
    .sort({ rankingPoints: -1, matchesWon: -1, matchesPlayed: -1 })
    .lean();

  // Get all concluded matches with winners (excludes abandoned)
  const allCompleted = await Match.find({
    status: { $in: ['completed', 'walkover', 'retired', 'disqualified'] },
    winner: { $exists: true, $ne: null },
  }).lean();

  return users.map((u, i) => {
    const nameL   = (u.name || '').toLowerCase();
    const mobile  = (u as any).mobile || '';

    const myMatches = allCompleted.filter(m => {
      const str = JSON.stringify(m.players || '').toLowerCase();
      return (mobile && str.includes(mobile)) || (nameL && str.includes(nameL));
    });

    const won = myMatches.filter(m => {
      const p = m.players as any;
      const isSideA = JSON.stringify(p?.p1 || p?.sideA || '').toLowerCase().includes(nameL)
        || (mobile && JSON.stringify(p?.p1 || p?.sideA || '').toLowerCase().includes(mobile));
      return m.winner === (isSideA ? 1 : 2);
    }).length;

    const played = myMatches.length;
    const lost   = played - won;
    const winRate = played > 0 ? Math.round((won / played) * 100) : 0;

    return {
      ...u,
      rank:          i + 1,
      matchesPlayed: Math.max((u as any).matchesPlayed || 0, played),
      matchesWon:    Math.max((u as any).matchesWon    || 0, won),
      matchesLost:   Math.max((u as any).matchesLost   || 0, lost),
      winRate,
    };
  });
}
