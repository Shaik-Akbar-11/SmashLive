import crypto from 'crypto';
import mongoose from 'mongoose';

/** Cryptographically unbiased Fisher-Yates shuffle. */
function shuffleSecure<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Build MongoDB match filters covering both primary player and doubles partner. */
function participantUserFilters(p: any): any[] {
  const filters: any[] = [];
  if (p?.user_id) filters.push({ _id: p.user_id });
  else if (p?.smash_id) filters.push({ smashId: p.smash_id });
  else if (p?.phone) filters.push({ mobile: p.phone });

  if (p?.partner_smash_id) filters.push({ smashId: p.partner_smash_id });
  else if (p?.partner_phone) filters.push({ mobile: p.partner_phone });
  return filters;
}
import { Tournament } from '../models/Tournament';
import { Participant } from '../models/Participant';
import { Match } from '../models/Match';
import { User } from '../models/User';
import {
  MATCH_SUMMARY_PROJECTION,
  toMatchSummary,
  toPublicParticipant,
  toPublicTournamentSummary,
} from '../utils/publicDto';
import {
  DEFAULT_PAGE_SIZE,
  buildPaginatedResponse,
  type PaginationParams,
} from '../utils/pagination';

// Ranking points for tournament results
const TOURNAMENT_POINTS = { winner: 50, runnerUp: 25, semiFinal: 10, quarterFinal: 5 };

// Socket.IO instance injected from server.ts
let _io: any = null;
export function setTournamentIo(io: any) { _io = io; }

function getRoundLabel(round: number, maxRound: number): string {
  const diff = maxRound - round;
  if (diff === 0) return 'Final';
  if (diff === 1) return 'Semi Final';
  if (diff === 2) return 'Quarter Final';
  return `Round ${round}`;
}

async function notifyNextRoundPlayers(
  tournament: any,
  nextSlot: any,
  allParticipants: any[],
) {
  if (!nextSlot || !nextSlot.participantA || !nextSlot.participantB) return;
  const bracket = tournament.bracket as any[];
  const maxRound = Math.max(...bracket.map((m: any) => m.round));
  const label = getRoundLabel(nextSlot.round, maxRound);

  const pA = allParticipants.find(p => String(p._id) === String(nextSlot.participantA));
  const pB = allParticipants.find(p => String(p._id) === String(nextSlot.participantB));
  if (!pA || !pB) return;

  const venue = tournament.venue;
  const city  = tournament.city;
  const date  = tournament.start_date;

  // In-app bell notification via Socket.IO only
  if (_io) {
    _io.emit('tournament:next_match', {
      tournamentId: String(tournament._id),
      tournamentName: tournament.name,
      round: label,
      players: [pA.name, pB.name],
      venue,
      city,
      date,
      message: `🏸 Next match ready: ${label} — ${tournament.name}`,
    });
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function resolveQuery(id: string) {
  return mongoose.isValidObjectId(id) ? { _id: id } : { slug: id };
}

// ── Bracket generators ────────────────────────────────────────────────────────

function buildKnockout(participants: any[]): any[] {
  const slots  = nextPow2(participants.length);
  const rounds = Math.log2(slots);
  const bracket: any[] = [];

  // Round 1
  for (let i = 0; i < slots / 2; i++) {
    const pA   = participants[i * 2]     || null;
    const pB   = participants[i * 2 + 1] || null;
    const isBye = !pA || !pB;
    bracket.push({
      round: 1, matchIndex: i,
      participantA: pA?._id || null,
      participantB: pB?._id || null,
      winner:  isBye ? (pA?._id || pB?._id || null) : null,
      status:  isBye ? 'bye' : 'scheduled',
      scoreA: [], scoreB: [],
    });
  }

  // Later rounds — empty
  for (let r = 2; r <= rounds; r++) {
    const count = slots / Math.pow(2, r);
    for (let i = 0; i < count; i++) {
      bracket.push({
        round: r, matchIndex: i,
        participantA: null, participantB: null,
        winner: null, status: 'scheduled',
        scoreA: [], scoreB: [],
      });
    }
  }

  // Auto-advance byes into round 2
  bracket.filter(m => m.round === 1 && m.status === 'bye').forEach(m => {
    const next = bracket.find(x => x.round === 2 && x.matchIndex === Math.floor(m.matchIndex / 2));
    if (next && m.winner) {
      if (m.matchIndex % 2 === 0) next.participantA = m.winner;
      else                         next.participantB = m.winner;
    }
  });

  return bracket;
}

function buildRoundRobin(participants: any[]): any[] {
  const bracket: any[] = [];
  let idx = 0;
  for (let i = 0; i < participants.length; i++) {
    for (let j = i + 1; j < participants.length; j++) {
      bracket.push({
        round: 1, matchIndex: idx++,
        participantA: participants[i]._id,
        participantB: participants[j]._id,
        winner: null, status: 'scheduled',
        scoreA: [], scoreB: [],
      });
    }
  }
  return bracket;
}

// ── Service ───────────────────────────────────────────────────────────────────

export const TournamentService = {

  // ── CRUD ──────────────────────────────────────────────────────────────────

  async createTournament(data: any) {
    if (!data.name) throw new Error('Tournament name is required');
    const t = new Tournament({ ...data, status: 'registration_open', bracket: [] });
    return await t.save();
  },

  async getTournaments(status?: string, pagination?: PaginationParams) {
    const filter: any = {};
    if (status) filter.status = status;
    const page = pagination?.page ?? 1;
    const limit = pagination?.limit ?? DEFAULT_PAGE_SIZE;
    const skip = pagination?.skip ?? (page - 1) * limit;

    const [list, total] = await Promise.all([
      Tournament.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Tournament.countDocuments(filter),
    ]);

    const ids = list.map(t => t._id);

    const pCounts = await Participant.aggregate([
      { $match: { tournament_id: { $in: ids } } },
      { $group: { _id: '$tournament_id', count: { $sum: 1 } } },
    ]);
    const pMap: Record<string, number> = {};
    pCounts.forEach(c => { pMap[String(c._id)] = c.count; });

    const mCounts = await Match.aggregate([
      { $match: { tournamentId: { $in: ids } } },
      {
        $group: {
          _id: '$tournamentId',
          count: { $sum: 1 },
          completedCount: {
            $sum: { $cond: [{ $in: ['$status', ['completed', 'walkover', 'retired', 'disqualified']] }, 1, 0] },
          },
          liveCount: {
            $sum: { $cond: [{ $eq: ['$status', 'live'] }, 1, 0] },
          },
        },
      },
    ]);
    const mMap: Record<string, { count: number; completedCount: number; liveCount: number }> = {};
    mCounts.forEach(c => {
      mMap[String(c._id)] = {
        count: c.count || 0,
        completedCount: c.completedCount || 0,
        liveCount: c.liveCount || 0,
      };
    });

    const rows = list.map(t => {
      const mStats = mMap[String(t._id)] || { count: 0, completedCount: 0, liveCount: 0 };
      const bracket = Array.isArray((t as any).bracket) ? (t as any).bracket : [];
      const bracketTotal = bracket.filter((b: any) => b.status !== 'bye').length;
      const bracketDone = bracket.filter((b: any) => b.status === 'completed').length;
      const totalMatches = Math.max(mStats.count, bracketTotal);
      const completedMatches = Math.max(mStats.completedCount, bracketDone);
      return toPublicTournamentSummary({
        ...t,
        participantCount: pMap[String(t._id)] || 0,
        matchCount:       totalMatches,
        completedMatchCount: completedMatches,
        liveMatchCount:   mStats.liveCount,
      });
    });

    return buildPaginatedResponse(rows, total, page, limit);
  },

  async getTournamentById(id: string) {
    const t = await Tournament.findOne(resolveQuery(id)).lean();
    if (!t) throw new Error('Tournament not found');
    return t;
  },

  async updateTournament(id: string, data: any) {
    // Protect lifecycle & ownership fields from direct edit
    const safe = { ...data };
    ['status', 'winner', 'winnerId', 'bracket', 'creatorId', 'createdBy'].forEach(k => delete safe[k]);
    const t = await Tournament.findOneAndUpdate(resolveQuery(id), safe, { returnDocument: 'after', runValidators: true }).lean();
    if (!t) throw new Error('Tournament not found');
    return t;
  },

  async deleteTournament(id: string) {
    const q = resolveQuery(id);
    const t = mongoose.isValidObjectId(id)
      ? await Tournament.findByIdAndDelete(id)
      : await Tournament.findOneAndDelete(q);
    if (!t) throw new Error('Tournament not found');
    // Clean up orphaned participants & unstarted scheduled matches for this tournament
    await Promise.all([
      Participant.deleteMany({ tournament_id: t._id }),
      Match.deleteMany({ tournamentId: t._id, status: 'scheduled' }),
    ]);
    return { message: 'Deleted' };
  },

  // ── Registration ───────────────────────────────────────────────────────────

  async registerParticipant(tournamentId: string, data: any) {
    const tournament = await Tournament.findOne(resolveQuery(tournamentId));
    if (!tournament) throw new Error('Tournament not found');

    if (!['registration_open', 'draft'].includes(tournament.status)) {
      throw new Error('Registration is closed for this tournament');
    }
    if (tournament.reg_deadline && new Date() > new Date(tournament.reg_deadline + 'T23:59:59')) {
      throw new Error('Registration deadline has passed');
    }

    if (tournament.category === 'doubles' && !data.partner_name) {
      throw new Error('Doubles registration requires partner name');
    }

    // Duplicate check — phone, smash_id, or user_id among active entries (ignore blank strings)
    const orClause: any[] = [];
    if (typeof data.phone === 'string' && data.phone.trim())       orClause.push({ phone: data.phone.trim() });
    if (typeof data.smash_id === 'string' && data.smash_id.trim()) orClause.push({ smash_id: data.smash_id.trim() });
    if (data.user_id)                                              orClause.push({ user_id: data.user_id });
    if (orClause.length) {
      const dup = await Participant.findOne({
        tournament_id: tournament._id,
        status: { $nin: ['rejected', 'withdrawn'] },
        $or: orClause,
      });
      if (dup) throw new Error('You are already registered in this tournament');
    }

    // Count only active pending/accepted entries toward the cap (not rejected/withdrawn/waitlisted)
    const activeStatuses = ['pending', 'registered', 'accepted', 'confirmed'] as const;
    const count = await Participant.countDocuments({
      tournament_id: tournament._id,
      status: { $in: activeStatuses },
    });
    if (tournament.max_participants && count >= tournament.max_participants) {
      throw new Error('Tournament is full — maximum participants reached');
    }

    const contactConsent = data.contactConsent !== false;
    const isMinor = Boolean(data.isMinor);
    const p = new Participant({
      tournament_id: tournament._id,
      user_id: data.user_id || undefined,
      name: String(data.name || '').trim(),
      email: typeof data.email === 'string' && data.email.trim() ? data.email.trim().toLowerCase() : undefined,
      smash_id: typeof data.smash_id === 'string' && data.smash_id.trim() ? data.smash_id.trim() : undefined,
      phone: typeof data.phone === 'string' && data.phone.trim() ? data.phone.trim() : undefined,
      partner_name: typeof data.partner_name === 'string' && data.partner_name.trim() ? data.partner_name.trim() : undefined,
      partner_phone: typeof data.partner_phone === 'string' && data.partner_phone.trim() ? data.partner_phone.trim() : undefined,
      partner_smash_id: typeof data.partner_smash_id === 'string' && data.partner_smash_id.trim() ? data.partner_smash_id.trim() : undefined,
      partner_user_id: data.partner_user_id || undefined,
      category: data.category || tournament.category || undefined,
      gender: data.gender || undefined,
      state: data.state || undefined,
      district: data.district || undefined,
      city: data.city || undefined,
      club: typeof data.club === 'string' && data.club.trim() ? data.club.trim() : undefined,
      university: typeof data.university === 'string' && data.university.trim() ? data.university.trim() : undefined,
      playingLevel: data.playingLevel || undefined,
      contactConsent,
      contactConsentAt: contactConsent ? new Date() : undefined,
      eligibilityDeclared: Boolean(data.eligibilityDeclared),
      isMinor,
      guardianContact: isMinor && typeof data.guardianContact === 'string' ? data.guardianContact.trim().slice(0, 120) : undefined,
      status: 'pending',
      history: [{ status: 'pending', changedBy: data.user_id || null, note: 'Initial registration', changedAt: new Date() }],
    });

    try {
      const saved = await p.save();
      // Re-verify cap post-save to prevent concurrent overbooking races without requiring replica-set transactions
      if (tournament.max_participants) {
        const postCount = await Participant.countDocuments({
          tournament_id: tournament._id,
          status: { $in: activeStatuses },
        });
        if (postCount > tournament.max_participants) {
          await Participant.findByIdAndDelete(saved._id);
          throw new Error('Tournament just filled up — maximum participants reached');
        }
      }
      return saved;
    } catch (e: any) {
      if (e?.code === 11000) {
        throw new Error('You are already registered in this tournament');
      }
      throw e;
    }
  },

  async approveParticipant(tournamentId: string, participantId: string) {
    const t = await Tournament.findById(tournamentId);
    if (!t) throw new Error('Tournament not found');
    const p = await Participant.findOne({ _id: participantId, tournament_id: t._id });
    if (!p) throw new Error('Participant not found');
    if (p.status !== 'accepted' && t.max_participants) {
      const acceptedCount = await Participant.countDocuments({
        tournament_id: t._id,
        status: { $in: ['accepted', 'registered', 'confirmed'] },
      });
      if (acceptedCount >= t.max_participants) {
        throw new Error('Cannot approve — tournament has reached maximum confirmed participants');
      }
    }
    p.status = 'accepted';
    return await p.save();
  },

  async rejectParticipant(tournamentId: string, participantId: string) {
    const t = await Tournament.findById(tournamentId);
    if (!t) throw new Error('Tournament not found');
    const p = await Participant.findOne({ _id: participantId, tournament_id: t._id });
    if (!p) throw new Error('Participant not found');
    p.status = 'rejected';
    return await p.save();
  },

  async getParticipants(tournamentId: string, includePii = false) {
    const t = await Tournament.findOne(resolveQuery(tournamentId)).select('_id').lean();
    if (!t) throw new Error('Tournament not found');
    const projection = includePii
      ? '_id tournament_id user_id name email smash_id partner_name partner_smash_id phone partner_phone category gender state district city club university playingLevel contactConsent isMinor guardianContact rejectionReason infoRequestNote waitlistPosition seed status createdAt updatedAt'
      : '_id tournament_id user_id name smash_id partner_name partner_smash_id category gender state district city club university playingLevel waitlistPosition seed status createdAt updatedAt';
    const rows = await Participant.find({ tournament_id: t._id })
      .select(projection)
      .sort({ status: 1, createdAt: 1 })
      .lean();
    return rows.map((p: any) => {
      const allowContact = includePii && p.contactConsent !== false;
      const base = toPublicParticipant(p, allowContact);
      if (includePii) {
        return {
          ...base,
          contactConsent: p.contactConsent !== false,
          isMinor: Boolean(p.isMinor),
          email: allowContact ? p.email : undefined,
          guardianContact: allowContact && p.isMinor ? p.guardianContact : undefined,
          rejectionReason: p.rejectionReason,
          infoRequestNote: p.infoRequestNote,
          waitlistPosition: p.waitlistPosition,
          playingLevel: p.playingLevel,
        };
      }
      return { ...base, playingLevel: p.playingLevel, waitlistPosition: p.waitlistPosition };
    });
  },

  // ── Draw ───────────────────────────────────────────────────────────────────

  async generateDraw(tournamentId: string) {
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new Error('Tournament not found');
    if (['draw_generated', 'in_progress', 'completed'].includes(tournament.status)) {
      throw new Error('Draw has already been generated for this tournament');
    }

    const participants = await Participant.find({
      tournament_id: tournament._id,
      status: { $in: ['accepted', 'registered', 'confirmed'] }, // accepted = approved, registered = legacy
    }).lean();
    if (participants.length < 2) throw new Error('Need at least 2 accepted participants to generate a draw');

    const shuffled = shuffleSecure(participants);
    const bracket  = tournament.format === 'round_robin'
      ? buildRoundRobin(shuffled)
      : buildKnockout(shuffled);

    tournament.bracket = bracket as any;
    tournament.status  = 'draw_generated';
    return await tournament.save();
  },

  async getBracket(tournamentId: string) {
    const t = await Tournament.findOne(resolveQuery(tournamentId))
      .populate({ path: 'bracket.participantA bracket.participantB bracket.winner', select: '_id tournament_id user_id name smash_id partner_name partner_smash_id category gender state district city club university seed status' })
      .lean();
    if (!t) throw new Error('Tournament not found');
    return (t.bracket || []).map((slot: any) => ({
      ...slot,
      participantA: slot.participantA && typeof slot.participantA === 'object' && slot.participantA.name
        ? toPublicParticipant(slot.participantA, false)
        : slot.participantA,
      participantB: slot.participantB && typeof slot.participantB === 'object' && slot.participantB.name
        ? toPublicParticipant(slot.participantB, false)
        : slot.participantB,
      winner: slot.winner && typeof slot.winner === 'object' && slot.winner.name
        ? toPublicParticipant(slot.winner, false)
        : slot.winner,
    }));
  },

  // ── Record result & advance bracket ───────────────────────────────────────

  async recordResult(tournamentId: string, bracketMatchId: string, winnerParticipantId: string) {
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new Error('Tournament not found');

    const bracket = tournament.bracket as any[];
    const slot    = bracket.find(m => String(m._id) === bracketMatchId);
    if (!slot)                      throw new Error('Bracket match not found');
    if (slot.status === 'completed' || slot.status === 'bye') throw new Error('This match is already completed');
    if (!slot.participantA || !slot.participantB) {
      throw new Error('Both participants must be assigned before recording a result');
    }

    const wId = String(winnerParticipantId);
    if (String(slot.participantA) !== wId && String(slot.participantB) !== wId) {
      throw new Error('Winner must be one of the two participants in this match');
    }

    slot.winner = new mongoose.Types.ObjectId(winnerParticipantId);
    slot.status = 'completed';

    if (tournament.format === 'knockout') {
      const nextRound = slot.round + 1;
      const nextIdx   = Math.floor(slot.matchIndex / 2);
      const isSlotA   = slot.matchIndex % 2 === 0;
      const nextSlot  = bracket.find(m => m.round === nextRound && m.matchIndex === nextIdx);

      if (nextSlot) {
        if (isSlotA) nextSlot.participantA = slot.winner;
        else         nextSlot.participantB = slot.winner;

        if (tournament.status === 'draw_generated') tournament.status = 'in_progress';
        const allParticipants = await Participant.find({ tournament_id: tournament._id }).lean();
        tournament.markModified('bracket');
        const saved = await tournament.save();
        // Re-read to get populated next slot
        const freshNextSlot = (saved.bracket as any[]).find(
          (m: any) => m.round === nextRound && m.matchIndex === nextIdx
        );
        setImmediate(() => notifyNextRoundPlayers(saved, freshNextSlot, allParticipants));
        return saved;
      } else {
        // Final completed — award ranking points using authoritative IDs (user_id → smash_id → mobile)
        tournament.status = 'completed';
        (tournament as any).winner = slot.winner;
        await Participant.findByIdAndUpdate(winnerParticipantId, { status: 'winner' });

        const findUserFilter = (p: any) => {
          if (p?.user_id) return { _id: p.user_id };
          if (p?.smash_id) return { smashId: p.smash_id };
          if (p?.phone) return { mobile: p.phone };
          return null;
        };

        // Award points to winner (including doubles partner when present)
        const winnerP = await Participant.findById(winnerParticipantId).lean();
        const winnerFilters = participantUserFilters(winnerP);
        if (winnerFilters.length) {
          await User.updateMany(
            { $or: winnerFilters },
            { $inc: { rankingPoints: TOURNAMENT_POINTS.winner, tournamentsWon: 1 } }
          );
        }

        // Award runner-up points (including doubles partner when present)
        const loserPId = String(slot.participantA) === winnerParticipantId ? slot.participantB : slot.participantA;
        const loserP   = loserPId ? await Participant.findById(loserPId).lean() : null;
        const loserFilters = participantUserFilters(loserP);
        if (loserFilters.length) {
          await User.updateMany(
            { $or: loserFilters },
            { $inc: { rankingPoints: TOURNAMENT_POINTS.runnerUp } }
          );
        }

        // Increment tournamentsPlayed for all accepted/participating entrants (including partners)
        const allParticipants = await Participant.find({
          tournament_id: tournament._id,
          status: { $in: ['accepted', 'registered', 'confirmed', 'eliminated', 'winner'] },
        }).lean();
        const orFilters = allParticipants.flatMap(participantUserFilters);
        if (orFilters.length) {
          await User.updateMany({ $or: orFilters }, { $inc: { tournamentsPlayed: 1 } });
        }
      }

      const loserId = String(slot.participantA) === wId ? slot.participantB : slot.participantA;
      if (loserId) await Participant.findByIdAndUpdate(loserId, { status: 'eliminated' });
    } else if (tournament.format === 'round_robin') {
      // Complete round robin when every scheduled slot has been resolved
      const allResolved = bracket.length > 0 && bracket.every(m => m.status === 'completed' || m.status === 'bye');
      if (allResolved) {
        const winsById: Record<string, number> = {};
        bracket.forEach(m => {
          if (m.winner) {
            const key = String(m.winner);
            winsById[key] = (winsById[key] || 0) + 1;
          }
        });
        const sortedIds = Object.entries(winsById).sort((a, b) => b[1] - a[1]);
        if (sortedIds.length > 0) {
          const championId = sortedIds[0][0];
          tournament.status = 'completed';
          (tournament as any).winner = new mongoose.Types.ObjectId(championId);
          await Participant.findByIdAndUpdate(championId, { status: 'winner' });
          const winnerP = await Participant.findById(championId).lean();
          const wf = participantUserFilters(winnerP);
          if (wf.length) {
            await User.updateMany({ $or: wf }, { $inc: { rankingPoints: TOURNAMENT_POINTS.winner, tournamentsWon: 1 } });
          }
          if (sortedIds.length > 1) {
            const runnerP = await Participant.findById(sortedIds[1][0]).lean();
            const rf = participantUserFilters(runnerP);
            if (rf.length) {
              await User.updateMany({ $or: rf }, { $inc: { rankingPoints: TOURNAMENT_POINTS.runnerUp } });
            }
          }
          const allParticipants = await Participant.find({
            tournament_id: tournament._id,
            status: { $in: ['accepted', 'registered', 'confirmed', 'eliminated', 'winner'] },
          }).lean();
          const pf = allParticipants.flatMap(participantUserFilters);
          if (pf.length) {
            await User.updateMany({ $or: pf }, { $inc: { tournamentsPlayed: 1 } });
          }
        }
      }
    }

    if (tournament.status === 'draw_generated') tournament.status = 'in_progress';

    tournament.markModified('bracket');
    return await tournament.save();
  },

  // ── Tournament matches ─────────────────────────────────────────────────────

  async getTournamentMatches(tournamentId: string) {
    const rows = await Match.find({ tournamentId })
      .select(MATCH_SUMMARY_PROJECTION)
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    return rows.map(toMatchSummary);
  },

  // ── Standings (Round Robin) ────────────────────────────────────────────────

  async getStandings(tournamentId: string) {
    const tournament = await Tournament.findById(tournamentId).lean();
    if (!tournament) throw new Error('Tournament not found');
    if (tournament.format !== 'round_robin') {
      throw new Error('Standings are only available for round robin tournaments');
    }

    const bracket      = (tournament.bracket || []) as any[];
    const participants = await Participant.find({ tournament_id: tournament._id })
      .select('_id tournament_id user_id name smash_id partner_name partner_smash_id category gender state district city club university seed status')
      .lean();

    const table: Record<string, any> = {};
    participants.forEach(p => {
      table[String(p._id)] = { participant: toPublicParticipant(p, false), played: 0, wins: 0, losses: 0, points: 0 };
    });

    bracket.filter(m => m.status === 'completed').forEach(m => {
      const a = String(m.participantA);
      const b = String(m.participantB);
      const w = String(m.winner);
      if (table[a]) { table[a].played++; if (w === a) { table[a].wins++; table[a].points += 2; } else table[a].losses++; }
      if (table[b]) { table[b].played++; if (w === b) { table[b].wins++; table[b].points += 2; } else table[b].losses++; }
    });

    return Object.values(table).sort((a: any, b: any) => b.points - a.points || b.wins - a.wins);
  },

  // ── Close registration ─────────────────────────────────────────────────────

  async closeRegistration(id: string) {
    const t = await Tournament.findById(id);
    if (!t) throw new Error('Tournament not found');
    if (t.status !== 'registration_open') throw new Error('Tournament is not open for registration');
    t.status = 'registration_closed';
    return await t.save();
  },

  // ── Bye — participant forfeits, opponent auto-advances ─────────────────────

  async byeMatch(tournamentId: string, bracketMatchId: string, requestingUserId: string) {
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new Error('Tournament not found');

    const bracket = tournament.bracket as any[];
    const slot    = bracket.find(m => String(m._id) === bracketMatchId);
    if (!slot)                       throw new Error('Bracket match not found');
    if (slot.status === 'completed' || slot.status === 'bye') {
      throw new Error('This match is already resolved');
    }
    if (!slot.participantA || !slot.participantB) {
      throw new Error('Match is not yet ready — waiting for opponents');
    }

    // Determine which participant belongs to the requesting user
    const [pA, pB] = await Promise.all([
      Participant.findById(slot.participantA).lean(),
      Participant.findById(slot.participantB).lean(),
    ]);

    let forfeitParticipantId: string;
    let winnerParticipantId: string;

    const matchesUser = (p: any) =>
      (p?.user_id && String(p.user_id) === requestingUserId);

    if (matchesUser(pA)) {
      forfeitParticipantId = String(slot.participantA);
      winnerParticipantId  = String(slot.participantB);
    } else if (matchesUser(pB)) {
      forfeitParticipantId = String(slot.participantB);
      winnerParticipantId  = String(slot.participantA);
    } else {
      throw new Error('You are not a participant in this match');
    }

    // Mark slot as bye with the opponent as winner
    slot.winner = new mongoose.Types.ObjectId(winnerParticipantId);
    slot.status = 'bye';

    // Advance winner to next round (or crown champion if forfeited in the Final)
    let isFinalBye = false;
    if (tournament.format === 'knockout') {
      const nextRound = slot.round + 1;
      const nextIdx   = Math.floor(slot.matchIndex / 2);
      const isSlotA   = slot.matchIndex % 2 === 0;
      const nextSlot  = bracket.find(m => m.round === nextRound && m.matchIndex === nextIdx);
      if (nextSlot) {
        if (isSlotA) nextSlot.participantA = slot.winner;
        else         nextSlot.participantB = slot.winner;
      } else {
        isFinalBye = true;
        tournament.status = 'completed';
        (tournament as any).winner = slot.winner;
        await Participant.findByIdAndUpdate(winnerParticipantId, { status: 'winner' });
        const winnerDoc = await Participant.findById(winnerParticipantId).lean();
        const wf = participantUserFilters(winnerDoc);
        if (wf.length) {
          await User.updateMany({ $or: wf }, { $inc: { rankingPoints: TOURNAMENT_POINTS.winner, tournamentsWon: 1 } });
        }
        const loserDoc = await Participant.findById(forfeitParticipantId).lean();
        const lf = participantUserFilters(loserDoc);
        if (lf.length) {
          await User.updateMany({ $or: lf }, { $inc: { rankingPoints: TOURNAMENT_POINTS.runnerUp } });
        }
      }
    }

    await Participant.findByIdAndUpdate(forfeitParticipantId, { status: 'eliminated' });

    if (!isFinalBye && tournament.status === 'draw_generated') tournament.status = 'in_progress';
    tournament.markModified('bracket');
    const saved = await tournament.save();

    // Notify winner that they advance (opponent forfeited)
    if (tournament.format === 'knockout') {
      const nextRound = slot.round + 1;
      const nextIdx   = Math.floor(slot.matchIndex / 2);
      const freshNextSlot = (saved.bracket as any[]).find(
        (m: any) => m.round === nextRound && m.matchIndex === nextIdx
      );
      const allParticipants = await Participant.find({ tournament_id: tournament._id }).lean();

      // Immediate bell notification to winner
      const winnerP = allParticipants.find(p => String(p._id) === winnerParticipantId);
      if (winnerP && _io) {
        const bracket2 = saved.bracket as any[];
        const maxRound = Math.max(...bracket2.map((m: any) => m.round));
        _io.emit('tournament:next_match', {
          tournamentId: String(saved._id),
          tournamentName: (saved as any).name,
          round: getRoundLabel(slot.round, maxRound),
          players: [winnerP.name],
          venue: (saved as any).venue,
          city:  (saved as any).city,
          date:  (saved as any).start_date,
          message: `✅ Opponent forfeited — you advance in ${(saved as any).name}!`,
          forfeit: true,
        });
      }

      // If next slot is now fully populated, notify both players
      if (freshNextSlot) {
        setImmediate(() => notifyNextRoundPlayers(saved, freshNextSlot, allParticipants));
      }
    }

    return saved;
  },
};