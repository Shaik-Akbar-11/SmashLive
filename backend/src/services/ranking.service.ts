import mongoose from 'mongoose';
import { Match } from '../models/Match';
import { User } from '../models/User';
import {
  DEFAULT_PAGE_SIZE,
  buildPaginatedResponse,
  type PaginationParams,
} from '../utils/pagination';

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
export async function updateRankingsForMatch(matchId: string, skipIdempotency = false): Promise<void> {
  if (!mongoose.isValidObjectId(matchId)) return;

  let match: any;
  if (!skipIdempotency && typeof (Match as any).findOneAndUpdate === 'function') {
    // Atomic claim ensures concurrent completions/retries never double-apply ranking points
    // and never prematurely lock friendly, disputed, or unverified non-tournament competitive matches.
    match = await Match.findOneAndUpdate(
      {
        _id: matchId,
        status: { $in: ['completed', 'walkover', 'retired', 'verified'] },
        winner: { $in: [1, 2] },
        category: { $ne: 'friendly' },
        verificationStatus: { $ne: 'disputed' },
        $or: [
          { tournamentId: { $exists: true, $ne: null } },
          { verificationStatus: { $ne: 'pending' } },
        ],
        rankingsApplied: { $ne: true },
      },
      { $set: { rankingsApplied: true } },
      { returnDocument: 'after' }
    ).lean();
    if (!match) return;
  } else {
    match = await Match.findById(matchId).lean();
    if (!match) return;
    if (!skipIdempotency && match.rankingsApplied) return;
  }

  // Friendly matches do NOT award new competitive ranking points (historical points remain preserved).
  if (match.category === 'friendly') return;

  // Disputed or unverified competitive matches wait until verified (tournament matches auto-verify via official).
  if (
    match.verificationStatus === 'disputed' ||
    (match.category === 'competitive' && !match.tournamentId && match.verificationStatus === 'pending')
  ) {
    return;
  }

  // Statuses that award no ranking points (abandoned & disqualified)
  const concludedStatuses = ['completed', 'walkover', 'retired', 'verified'];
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
      const user = await User.findOne({ $or: orClauses }).select('_id currentStreak').lean();
      if (!user) continue;

      const curStreak = Number((user as any).currentStreak) || 0;
      const nextStreak = won
        ? (curStreak >= 0 ? curStreak + 1 : 1)
        : (curStreak <= 0 ? curStreak - 1 : -1);

      await User.updateOne(
        { _id: user._id },
        {
          $inc: {
            matchesPlayed: 1,
            ...(won
              ? { matchesWon: 1, rankingPoints: POINTS.win }
              : { matchesLost: 1 }),
          },
          $set: {
            lastMatchAt: new Date(),
            currentStreak: nextStreak,
          },
        }
      );
    }
  };

  await Promise.all([
    updateSide(winnerSide, true),
    updateSide(loserSide, false),
  ]);
}

/**
 * Recompute all rankings non-destructively from concluded match history.
 * Aggregates in memory first and applies via a single bulkWrite pass.
 */
export async function recalculateAllRankings(): Promise<void> {
  const users = await User.find({}).select('_id mobile').lean();
  const byId = new Map<string, { rankingPoints: number; matchesPlayed: number; matchesWon: number; matchesLost: number; currentStreak: number; lastMatchAt?: Date }>();
  const mobileToId = new Map<string, string>();
  for (const u of users) {
    const uid = String(u._id);
    byId.set(uid, { rankingPoints: 0, matchesPlayed: 0, matchesWon: 0, matchesLost: 0, currentStreak: 0 });
    if ((u as any).mobile) mobileToId.set(String((u as any).mobile), uid);
  }

  const matches = await Match.find({
    status: { $in: ['completed', 'walkover', 'retired'] },
    winner: { $in: [1, 2] },
  }).sort({ updatedAt: 1 }).lean();

  const resolveUid = (identifier: string): string | null => {
    if (byId.has(identifier)) return identifier;
    return mobileToId.get(identifier) || null;
  };

  const appliedIds: any[] = [];
  for (const match of matches) {
    const { sideA, sideB } = extractPlayers(match);
    const winners = match.winner === 1 ? sideA : sideB;
    const losers  = match.winner === 1 ? sideB : sideA;
    const when = (match as any).updatedAt ? new Date((match as any).updatedAt) : new Date();

    for (const id of winners) {
      const uid = resolveUid(String(id));
      if (!uid) continue;
      const s = byId.get(uid)!;
      s.matchesPlayed += 1;
      s.matchesWon += 1;
      s.rankingPoints += POINTS.win;
      s.currentStreak = s.currentStreak >= 0 ? s.currentStreak + 1 : 1;
      s.lastMatchAt = when;
    }
    for (const id of losers) {
      const uid = resolveUid(String(id));
      if (!uid) continue;
      const s = byId.get(uid)!;
      s.matchesPlayed += 1;
      s.matchesLost += 1;
      s.currentStreak = s.currentStreak <= 0 ? s.currentStreak - 1 : -1;
      s.lastMatchAt = when;
    }
    appliedIds.push(match._id);
  }

  const ops = Array.from(byId.entries()).map(([uid, s]) => ({
    updateOne: {
      filter: { _id: uid },
      update: { $set: s },
    },
  }));
  if (ops.length) await User.bulkWrite(ops);
  if (appliedIds.length) {
    await Match.updateMany({ _id: { $in: appliedIds } }, { $set: { rankingsApplied: true } });
  }
}

/**
 * Get ranked list of public players with server-side pagination.
 * Optional filter by state/district.
 */
export async function getRankings(
  scope: 'world' | 'state',
  state?: string,
  district?: string,
  pagination?: PaginationParams,
) {
  const filter: any = { isPublic: { $ne: false } };
  if (scope === 'state' && state) filter.state = state;
  if (district) filter.district = district;

  const page = pagination?.page ?? 1;
  const limit = pagination?.limit ?? DEFAULT_PAGE_SIZE;
  const skip = pagination?.skip ?? (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('_id name smashId avatar state district gender rankingPoints matchesPlayed matchesWon matchesLost currentStreak lastMatchAt')
      .sort({ rankingPoints: -1, matchesWon: -1, matchesPlayed: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  // Project only fields needed for win/loss tally (never load events/audit_log)
  const allCompleted = await Match.find({
    status: { $in: ['completed', 'walkover', 'retired', 'disqualified'] },
    winner: { $exists: true, $ne: null },
  })
    .select('_id players winner status')
    .lean();

  const rows = users.map((u, i) => {
    const uid     = String(u._id).toLowerCase();
    const nameL   = (u.name || '').toLowerCase();

    const myMatches = allCompleted.filter(m => {
      const str = JSON.stringify(m.players || '').toLowerCase();
      return str.includes(uid) || (nameL && str.includes(nameL));
    });

    const won = myMatches.filter(m => {
      const p = m.players as any;
      const s1 = JSON.stringify(p?.p1 || p?.sideA || '').toLowerCase();
      const isSideA = s1.includes(uid) || (nameL && s1.includes(nameL));
      return m.winner === (isSideA ? 1 : 2);
    }).length;

    const played = myMatches.length;
    const lost   = played - won;
    const winRate = played > 0 ? Math.round((won / played) * 100) : 0;

    return {
      _id:           u._id,
      name:          u.name,
      smashId:       u.smashId,
      avatar:        (u as any).avatar || '',
      state:         u.state,
      district:      u.district,
      gender:        u.gender,
      rankingPoints: u.rankingPoints ?? 0,
      currentStreak: u.currentStreak ?? 0,
      lastMatchAt:   u.lastMatchAt ?? null,
      rank:          skip + i + 1,
      matchesPlayed: Math.max((u as any).matchesPlayed || 0, played),
      matchesWon:    Math.max((u as any).matchesWon    || 0, won),
      matchesLost:   Math.max((u as any).matchesLost   || 0, lost),
      winRate,
    };
  });

  return buildPaginatedResponse(rows, total, page, limit);
}
