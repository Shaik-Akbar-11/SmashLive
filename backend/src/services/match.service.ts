import mongoose from 'mongoose';
import { Match } from '../models/Match';
import { MatchInvitation } from '../models/MatchInvitation';
import { evaluateMatchReadiness } from '../utils/invitationReadiness';
import {
  MATCH_DETAIL_PROJECTION,
  MATCH_SUMMARY_PROJECTION,
  toMatchSummary,
  toPublicMatchDetail,
} from '../utils/publicDto';
import {
  DEFAULT_PAGE_SIZE,
  buildPaginatedResponse,
  type PaginationParams,
} from '../utils/pagination';

// ── Badminton scoring constants ──────────────────────────────────────────────
const DEFAULT_GAME_POINTS = 21;
const DEUCE_WIN_BY        = 2;
const MAX_SCORE           = 30;
const TERMINAL_STATUSES   = new Set(['completed', 'abandoned', 'walkover', 'retired', 'disqualified']);
const VALID_TOTAL_SETS    = new Set([1, 3, 5]);

/** True if the score represents a completed game under standard or short-game rules. */
function isGameOver(a: number, b: number, gamePoints = DEFAULT_GAME_POINTS, scoreCap = MAX_SCORE): boolean {
  if (a >= gamePoints && a - b >= DEUCE_WIN_BY) return true;
  if (b >= gamePoints && b - a >= DEUCE_WIN_BY) return true;
  if (a >= scoreCap || b >= scoreCap) return true;
  return false;
}

/** Game winner (1 or 2) for a finished game, else null. */
function gameWinner(a: number, b: number, gamePoints = DEFAULT_GAME_POINTS, scoreCap = MAX_SCORE): 1 | 2 | null {
  if (!isGameOver(a, b, gamePoints, scoreCap)) return null;
  return a > b ? 1 : 2;
}

// ── Validation helpers ───────────────────────────────────────────────────────

function validatePlayers(matchType: string, players: any): string | null {
  if (!players || typeof players !== 'object') return 'Players are required';
  if (matchType === 'singles') {
    if (!players.p1 || !players.p2) return 'Singles requires p1 and p2';
    const ids = [players.p1?.id, players.p2?.id].filter(Boolean);
    if (new Set(ids).size !== ids.length) return 'Duplicate player detected';
    if (ids.length === 2 && ids[0] === ids[1]) return 'Same player cannot be on both sides';
  } else {
    const sideA: any[] = players.sideA || [];
    const sideB: any[] = players.sideB || [];
    if (sideA.length !== 2 || sideB.length !== 2) return 'Doubles requires exactly 2 players per side';
    const allIds = [...sideA, ...sideB].map((p: any) => p?.id).filter(Boolean);
    if (new Set(allIds).size !== allIds.length) return 'Duplicate player across sides';
    const sideAIds = new Set(sideA.map((p: any) => p?.id).filter(Boolean));
    for (const p of sideB) {
      if (p?.id && sideAIds.has(p.id)) return 'Same player cannot appear on both sides';
    }
  }
  return null;
}

/** Push an audit entry without overwriting any existing audit_log entries. */
function pushAudit(match: any, entry: {
  actionType:    string;
  performedBy?:  any;
  performedByName?: string;
  previousValue?: any;
  newValue?:     any;
  reason?:       string;
  game?:         number;
  side?:         number;
}) {
  if (!Array.isArray(match.audit_log)) match.audit_log = [];
  match.audit_log.push({ ...entry, timestamp: new Date() });
}

/** Returns true if status allows active play. */
function isActiveStatus(s: string): boolean {
  return s === 'live' || s === 'paused';
}

// ── Public service ───────────────────────────────────────────────────────────

export const MatchService = {

  async createMatch(data: {
    name?: string;
    description?: string;
    match_type?: string;
    category?: string;
    players: any;
    playerIds?: string[];
    court?: string;
    venue?: string;
    city?: string;
    country?: string;
    timezone?: string;
    estimatedDurationMin?: number;
    isImmediate?: boolean;
    requiresInvitations?: boolean;
    creatorAccepted?: boolean;
    configVersion?: number;
    customRulesConfirmed?: boolean;
    verificationStatus?: string;
    tournamentId?: string;
    total_sets?: number;
    scheduledAt?: string | Date | null;
    toss?: any;
    status?: string;
    createdBy?: any;
    organizerId?: any;
    short_game?: boolean;
    game_points?: number;
    round?: string;
  }) {
    const matchType = data.match_type || 'singles';
    const playerErr = validatePlayers(matchType, data.players);
    if (playerErr) throw new Error(playerErr);

    const totalSets = Number(data.total_sets ?? 3);
    if (!VALID_TOTAL_SETS.has(totalSets)) {
      throw new Error('Unsupported number of games — choose Best of 1, 3, or 5.');
    }

    const scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
    const defaultStatus = data.requiresInvitations
      ? 'invitation_pending'
      : scheduledAt && scheduledAt > new Date()
        ? 'scheduled'
        : 'live';

    const match = new Match({
      name:                 data.name || 'Match',
      description:          data.description || '',
      match_type:           matchType,
      category:             data.category || 'friendly',
      players:              data.players,
      playerIds:            Array.isArray(data.playerIds) ? data.playerIds : [],
      court:                data.court,
      venue:                data.venue || '',
      city:                 data.city || '',
      country:              data.country || '',
      timezone:             data.timezone || 'Asia/Kolkata',
      estimatedDurationMin: data.estimatedDurationMin ?? 45,
      isImmediate:          Boolean(data.isImmediate),
      requiresInvitations:  Boolean(data.requiresInvitations),
      creatorAccepted:      Boolean(data.creatorAccepted),
      configVersion:        data.configVersion ?? 1,
      customRulesConfirmed: data.customRulesConfirmed !== false,
      verificationStatus:   data.verificationStatus || (data.category === 'competitive' ? 'pending' : 'not_required'),
      tournamentId:         data.tournamentId,
      total_sets:           totalSets,
      toss:                 data.toss,
      status:               data.status || defaultStatus,
      scheduledAt,
      createdBy:            data.createdBy || null,
      organizerId:          data.organizerId || data.createdBy || null,
      scorerId:             data.createdBy || null,
      short_game:           Boolean(data.short_game),
      game_points:          data.game_points || (data.short_game ? 15 : DEFAULT_GAME_POINTS),
      round:                data.round,
      current_score: [0, 0],
      sets_won:      [0, 0],
      game_scores:   [],
      current_game:  1,
      serving:       1,
      audit_log:     [],
      penalties:     [],
      breaks:        [],
      scorer_history: [],
    });

    return await match.save();
  },

  async getMatchById(id: string, viewerUserId?: string, viewerRole?: string) {
    if (!mongoose.isValidObjectId(id)) throw new Error('Match not found');
    const match = await Match.findById(id).select(MATCH_DETAIL_PROJECTION).lean();
    if (!match) throw new Error('Match not found');
    return toPublicMatchDetail(match, viewerUserId, viewerRole);
  },

  async getMatches(status?: string, pagination?: PaginationParams, viewerUserId?: string, viewerRole?: string) {
    const filter: any = {};
    if (status) filter.status = status;
    const page = pagination?.page ?? 1;
    const limit = pagination?.limit ?? DEFAULT_PAGE_SIZE;
    const skip = pagination?.skip ?? (page - 1) * limit;

    const [rows, total] = await Promise.all([
      Match.find(filter)
        .select(MATCH_SUMMARY_PROJECTION)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Match.countDocuments(filter),
    ]);

    return buildPaginatedResponse(
      rows.map((m) => toMatchSummary(m, viewerUserId, viewerRole)),
      total,
      page,
      limit,
    );
  },

  async startMatch(id: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    const st = match.status as string;
    if (st === 'completed') throw new Error('Match is already completed');
    if (st === 'live') throw new Error('Match is already live');
    if (TERMINAL_STATUSES.has(st)) throw new Error(`Cannot start match — match is ${st}`);

    // Strict backend pre-toss / invitation gate: block starting until all required players accept.
    if ((match as any).requiresInvitations || st === 'invitation_pending') {
      const invitations = await MatchInvitation.find({ matchId: match._id }).lean();
      const readiness = evaluateMatchReadiness(match, invitations);
      if (!readiness.readyForToss) {
        const err: any = new Error(
          readiness.blockReason || 'All required players must accept their invitations before starting.'
        );
        err.status = 409;
        err.code = 'PRE_TOSS_BLOCKED';
        throw err;
      }
    }

    match.status = 'live';
    if (!(match as any).startedAt) (match as any).startedAt = new Date();
    match.last_update = new Date();
    pushAudit(match, { actionType: 'start', performedBy: userId, performedByName: userName });
    return await match.save();
  },

  // ── Scoring ────────────────────────────────────────────────────────────────

  async scorePoint(
    id: string,
    side: 1 | 2,
    action: string = 'point',
    userId?: string,
    userName?: string,
    opts?: { idempotencyKey?: string; expectedVersion?: number }
  ) {
    if (side !== 1 && side !== 2) throw new Error('Invalid side — must be 1 or 2');

    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');

    // Idempotency replay protection (safe retries on flaky hall Wi-Fi)
    const idemKey = opts?.idempotencyKey?.trim();
    if (idemKey) {
      const processed: string[] = Array.isArray((match as any).processedKeys) ? (match as any).processedKeys : [];
      if (processed.includes(idemKey)) {
        return {
          match,
          gameCompleted: false,
          matchCompleted: match.status === 'completed',
          duplicate: true,
        };
      }
    }

    // Optional optimistic concurrency guard
    const currentVersion = Number((match as any).scoreVersion) || 0;
    if (typeof opts?.expectedVersion === 'number' && opts.expectedVersion !== currentVersion) {
      const err: any = new Error('Score changed by another update — refreshing latest state.');
      err.status = 409;
      throw err;
    }

    const st = match.status as string;
    if (st === 'completed')    throw new Error('Cannot score a completed match');
    if (st === 'abandoned')    throw new Error('Cannot score an abandoned match');
    if (st === 'walkover')     throw new Error('Cannot score a walkover match');
    if (st === 'retired')      throw new Error('Cannot score a retired match');
    if (st === 'disqualified') throw new Error('Cannot score a disqualified match');
    if (st === 'scheduled')    throw new Error('Match has not started yet — call /start first');
    if (st === 'paused')       throw new Error('Match is paused — resume before scoring');

    const isShort     = (match as any).short_game === true;
    const gamePoints  = (match as any).game_points || (isShort ? 15 : DEFAULT_GAME_POINTS);
    const SCORE_CAP   = isShort ? Math.max(gamePoints + 6, 21) : Math.max(MAX_SCORE, gamePoints + 9);

    const score   = [...(match.current_score as number[])] as [number, number];
    const setsWon = [...(match.sets_won as number[])] as [number, number];

    if (score[0] >= SCORE_CAP || score[1] >= SCORE_CAP) throw new Error('Game is at the score cap');
    if (isGameOver(score[0], score[1], gamePoints, SCORE_CAP)) throw new Error('This game is already complete — a new game should start');

    const prevScore = [...score] as [number, number];
    const prevEndsFlipped = Boolean((match as any).endsFlipped);
    score[side - 1]++;

    if (score[0] === SCORE_CAP && score[1] === SCORE_CAP) {
      throw new Error(`Score cannot reach ${SCORE_CAP}-${SCORE_CAP} — invalid state`);
    }

    match.serving = side;

    let gameCompleted  = false;
    let matchCompleted = false;

    const winner = gameWinner(score[0], score[1], gamePoints, SCORE_CAP);

    match.events.push({
      type: 'point',
      side,
      action,
      score: [...score],
      game: match.current_game,
      gameCompleted: winner !== null,
      prevEndsFlipped,
      timestamp: new Date(),
    } as any);

    pushAudit(match, {
      actionType: 'score',
      performedBy: userId, performedByName: userName,
      previousValue: { score: prevScore },
      newValue:      { score: [...score] },
      game: match.current_game as number,
      side,
    });

    if (winner !== null) {
      gameCompleted = true;
      setsWon[winner - 1]++;

      (match.game_scores as any[]).push({ scoreA: score[0], scoreB: score[1], winner });

      const totalSets  = (match as any).total_sets || 3;
      const gamesToWin = Math.ceil(totalSets / 2);

      if (setsWon[winner - 1] >= gamesToWin) {
        matchCompleted    = true;
        match.status      = 'completed';
        match.winner      = winner;
        (match as any).outcome = 'normal';
        (match as any).completedAt = new Date();
        match.sets_won    = setsWon;
        match.current_score = [...score];
      } else {
        match.current_game  = (match.current_game || 1) + 1;
        match.sets_won      = setsWon;
        match.current_score = [0, 0];

        // Change of ends at start of deciding game (Law 8.2)
        const isDecidingGame = (match as any).total_sets === match.current_game;
        if (isDecidingGame) {
          (match as any).endsFlipped = !(match as any).endsFlipped;
        }
      }
    } else {
      match.current_score = score;
    }

    (match as any).scoreVersion = currentVersion + 1;
    if (idemKey) {
      const processed: string[] = Array.isArray((match as any).processedKeys) ? (match as any).processedKeys : [];
      processed.push(idemKey);
      // Bound key history to last 100 operations to avoid unbounded document growth
      (match as any).processedKeys = processed.slice(-100);
    }

    match.last_update = new Date();
    const saved = await match.save();
    return { match: saved, gameCompleted, matchCompleted, duplicate: false };
  },

  async undoPoint(id: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');

    const st = match.status as string;
    if (st === 'completed')    throw new Error('Cannot undo a completed match');
    if (st === 'abandoned')    throw new Error('Cannot undo an abandoned match');
    if (st === 'walkover')     throw new Error('Cannot undo a walkover');
    if (st === 'retired')      throw new Error('Cannot undo a retired match');
    if (st === 'disqualified') throw new Error('Cannot undo a disqualified match');

    if (st === 'scheduled')    throw new Error('Match has not started yet');
    if (st === 'paused')       throw new Error('Match is paused — resume before undoing');

    const events = match.events as any[];
    let lastPointIdx = -1;
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i]?.type === 'point') { lastPointIdx = i; break; }
    }
    if (lastPointIdx === -1) throw new Error('No points to undo');

    const lastPoint = events[lastPointIdx];
    const prevScore = [...(match.current_score as number[])];

    // Remove the exact last point event by index (never by 1-second timestamp string)
    events.splice(lastPointIdx, 1);
    match.events = events as any;

    const prevPoint = [...events].reverse().find(e => e?.type === 'point');

    // If the undone point had completed a game, revert game_scores / sets_won / current_game / endsFlipped
    if (lastPoint.gameCompleted === true) {
      const gs = match.game_scores as any[];
      if (gs.length > 0) gs.pop();
      match.game_scores = gs as any;
      match.sets_won = [
        gs.filter((g: any) => g.winner === 1).length,
        gs.filter((g: any) => g.winner === 2).length,
      ] as any;
      match.current_game = lastPoint.game || Math.max(1, gs.length + 1);
      if (typeof lastPoint.prevEndsFlipped === 'boolean') {
        (match as any).endsFlipped = lastPoint.prevEndsFlipped;
      }
      // Restore score inside the game that was just reopened
      const prevInSameGame = [...events].reverse().find(e => e?.type === 'point' && e.game === match.current_game);
      if (prevInSameGame) {
        match.current_score = [...prevInSameGame.score] as any;
        match.serving       = prevInSameGame.side;
      } else {
        match.current_score = [0, 0];
        match.serving       = 1;
      }
    } else if (!prevPoint) {
      match.current_score = [0, 0];
      match.sets_won      = [0, 0];
      match.game_scores   = [] as any;
      match.current_game  = 1;
      match.serving       = 1;
    } else if (prevPoint.gameCompleted === true && prevPoint.game < (lastPoint.game || match.current_game)) {
      // Undoing the very first point of a new game -> keep completed previous game intact, return to [0, 0]
      match.current_score = [0, 0];
      match.serving       = prevPoint.side || 1;
    } else {
      match.current_score = [...prevPoint.score] as any;
      match.serving       = prevPoint.side;
    }

    pushAudit(match, {
      actionType: 'undo',
      performedBy: userId, performedByName: userName,
      previousValue: { score: prevScore },
      newValue:      { score: match.current_score },
    });

    (match as any).scoreVersion = (Number((match as any).scoreVersion) || 0) + 1;
    match.last_update = new Date();
    return await match.save();
  },

  // ── Score correction ───────────────────────────────────────────────────────

  async correctScore(id: string, scoreA: number, scoreB: number, reason: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (!isActiveStatus(match.status as string)) throw new Error('Can only correct score of an active match');

    if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || scoreA < 0 || scoreB < 0) {
      throw new Error('Scores must be non-negative integers');
    }
    const isShort    = (match as any).short_game === true;
    const gamePoints = (match as any).game_points || (isShort ? 15 : DEFAULT_GAME_POINTS);
    const SCORE_CAP  = isShort ? Math.max(gamePoints + 6, 21) : Math.max(MAX_SCORE, gamePoints + 9);
    if (scoreA > SCORE_CAP || scoreB > SCORE_CAP) {
      throw new Error(`Scores cannot exceed ${SCORE_CAP}`);
    }

    const prevScore = [...(match.current_score as number[])];
    match.current_score = [scoreA, scoreB];

    pushAudit(match, {
      actionType: 'score_correction',
      performedBy: userId, performedByName: userName,
      previousValue: { score: prevScore },
      newValue:      { score: [scoreA, scoreB] },
      reason,
      game: match.current_game as number,
    });

    (match as any).scoreVersion = (Number((match as any).scoreVersion) || 0) + 1;
    match.last_update = new Date();
    return await match.save();
  },

  // ── Penalty / fault management ─────────────────────────────────────────────

  /**
   * Record a penalty, warning, or fault.
   * pointAwarded should be true only when the applicable Law mandates a penalty point
   * (e.g. second warning under Law 16.4 → fault → point to opponent).
   * Callers/referees are responsible for determining whether a point must be awarded.
   */
  async addPenalty(id: string, data: {
    type: 'fault' | 'warning' | 'point_penalty' | 'misconduct' | 'disqualification';
    side: 1 | 2;
    player?: string;
    reason?: string;
    official?: string;
    officialId?: string;
    pointAwarded?: boolean;
  }, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (!isActiveStatus(match.status as string) && (match.status as string) !== 'live') {
      throw new Error('Cannot add penalty to a non-active match');
    }

    const penalty: any = {
      type:         data.type,
      side:         data.side,
      player:       data.player,
      reason:       data.reason,
      official:     userName || data.official || 'Official',
      officialId:   userId || null,
      pointAwarded: data.pointAwarded === true,
      game:         match.current_game,
      timestamp:    new Date(),
    };

    (match as any).penalties.push(penalty);

    // If a penalty point is mandated, award to the other side and run game/match completion checks
    if (data.pointAwarded) {
      const awardedTo: 1 | 2 = data.side === 1 ? 2 : 1;
      const isShort    = (match as any).short_game === true;
      const gamePoints = (match as any).game_points || (isShort ? 15 : DEFAULT_GAME_POINTS);
      const SCORE_CAP  = isShort ? Math.max(gamePoints + 6, 21) : Math.max(MAX_SCORE, gamePoints + 9);
      const score = [...(match.current_score as number[])] as [number, number];
      const setsWon = [...(match.sets_won as number[])] as [number, number];
      const prevEndsFlipped = Boolean((match as any).endsFlipped);

      score[awardedTo - 1]++;
      match.serving = awardedTo;

      const winner = gameWinner(score[0], score[1], gamePoints, SCORE_CAP);
      match.events.push({
        type: 'penalty_point', side: awardedTo, action: `penalty:${data.type}`,
        score: [...score], game: match.current_game,
        gameCompleted: winner !== null,
        prevEndsFlipped,
        timestamp: new Date(),
      } as any);

      if (winner !== null) {
        setsWon[winner - 1]++;
        (match.game_scores as any[]).push({ scoreA: score[0], scoreB: score[1], winner });
        const totalSets  = (match as any).total_sets || 3;
        const gamesToWin = Math.ceil(totalSets / 2);
        if (setsWon[winner - 1] >= gamesToWin) {
          match.status = 'completed';
          match.winner = winner;
          (match as any).outcome = 'normal';
          (match as any).completedAt = new Date();
          match.sets_won = setsWon;
          match.current_score = [...score];
        } else {
          match.current_game = (match.current_game || 1) + 1;
          match.sets_won = setsWon;
          match.current_score = [0, 0];
          if ((match as any).total_sets === match.current_game) {
            (match as any).endsFlipped = !(match as any).endsFlipped;
          }
        }
      } else {
        match.current_score = score;
      }
    }

    pushAudit(match, {
      actionType: `penalty_${data.type}`,
      performedBy: userId, performedByName: userName,
      newValue: penalty,
      reason: data.reason,
      game: match.current_game as number,
      side: data.side,
    });

    match.last_update = new Date();
    const saved = await match.save();
    return { match: saved, penalty };
  },

  // ── Scorer management ──────────────────────────────────────────────────────

  async transferScorer(id: string, newScorerId: string, newScorerName: string, userId?: string, userName?: string) {
    if (newScorerId && !mongoose.isValidObjectId(newScorerId)) {
      throw new Error('Invalid scorer ID');
    }
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (TERMINAL_STATUSES.has(match.status as string)) {
      throw new Error(`Cannot transfer scorer — match is ${match.status}`);
    }

    const prevScorerId   = (match as any).scorerId;
    const prevScorerName = (match as any).scorerName;

    (match as any).scorerId   = newScorerId || null;
    (match as any).scorerName = newScorerName || null;

    const historyEntry: any = {
      userId:         newScorerId || null,
      userName:       newScorerName || null,
      assignedBy:     userId || null,
      assignedByName: userName || null,
      assignedAt:     new Date(),
    };
    (match as any).scorer_history.push(historyEntry);

    pushAudit(match, {
      actionType: 'scorer_change',
      performedBy: userId, performedByName: userName,
      previousValue: { scorerId: prevScorerId, scorerName: prevScorerName },
      newValue:      { scorerId: newScorerId,   scorerName: newScorerName },
    });

    match.last_update = new Date();
    return await match.save();
  },

  // ── Break management ───────────────────────────────────────────────────────

  async startBreak(id: string, type: string, reason?: string, side?: number, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if ((match.status as string) !== 'live') throw new Error('Match must be live to start a break');
    if ((match as any).activeBreak) throw new Error('A break is already in progress');

    const breakEntry: any = {
      type,
      startedAt: new Date(),
      endedAt:   null,
      reason:    reason || null,
      game:      match.current_game,
      side:      side || null,
      active:    true,
    };

    (match as any).breaks.push(breakEntry);
    (match as any).activeBreak = breakEntry;
    match.status = 'paused' as any;

    pushAudit(match, {
      actionType: 'break_start',
      performedBy: userId, performedByName: userName,
      newValue:    { type, reason },
      game:        match.current_game as number,
    });

    match.last_update = new Date();
    return await match.save();
  },

  async endBreak(id: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if ((match.status as string) !== 'paused') throw new Error('Match is not paused');

    const ab = (match as any).activeBreak;
    if (!ab) throw new Error('No active break found');

    // Update the last break in the breaks array
    const breakArr = (match as any).breaks as any[];
    const last = [...breakArr].reverse().find((b: any) => b.active);
    if (last) {
      last.endedAt = new Date();
      last.active  = false;
    }

    (match as any).activeBreak = null;
    match.status = 'live' as any;

    pushAudit(match, {
      actionType: 'break_end',
      performedBy: userId, performedByName: userName,
      game:        match.current_game as number,
    });

    match.last_update = new Date();
    return await match.save();
  },

  // ── Court & ends management ────────────────────────────────────────────────

  async changeCourt(id: string, court: string, reason?: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');

    const prev = match.court;
    match.court = court;

    pushAudit(match, {
      actionType: 'court_change',
      performedBy: userId, performedByName: userName,
      previousValue: { court: prev },
      newValue:      { court },
      reason,
    });

    match.last_update = new Date();
    return await match.save();
  },

  async changeEnds(id: string, reason?: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (!isActiveStatus(match.status as string)) throw new Error('Can only change ends during an active match');

    const prev = (match as any).endsFlipped;
    (match as any).endsFlipped = !prev;

    pushAudit(match, {
      actionType: 'ends_change',
      performedBy: userId, performedByName: userName,
      previousValue: { endsFlipped: prev },
      newValue:      { endsFlipped: (match as any).endsFlipped },
      reason,
    });

    match.last_update = new Date();
    return await match.save();
  },

  // ── Match management ───────────────────────────────────────────────────────

  async endMatch(id: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    const st = match.status as string;
    if (st === 'completed') throw new Error('Match is already completed');
    if (TERMINAL_STATUSES.has(st)) throw new Error(`Cannot end match — match is ${st}`);
    if (st === 'scheduled') throw new Error('Match has not started');

    const setsWon = match.sets_won as number[];
    if (setsWon[0] === 0 && setsWon[1] === 0) throw new Error('Cannot end a match with no games won');

    const winner = setsWon[0] > setsWon[1] ? 1 : setsWon[1] > setsWon[0] ? 2 : null;
    if (winner === null) throw new Error('Match is tied — cannot determine winner');

    match.status = 'completed';
    match.winner = winner as 1 | 2;
    (match as any).outcome = 'normal';
    (match as any).completedAt = new Date();

    pushAudit(match, { actionType: 'end', performedBy: userId, performedByName: userName });
    match.last_update = new Date();
    return await match.save();
  },

  async abandonMatch(id: string, reason?: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    const st = match.status as string;
    if (st === 'completed') throw new Error('Match is already completed');
    if (st === 'abandoned') throw new Error('Match is already abandoned');
    if (st === 'scheduled') throw new Error('Match has not started');
    if (TERMINAL_STATUSES.has(st)) throw new Error(`Cannot abandon match — match is ${st}`);

    match.status      = 'abandoned' as any;
    (match as any).outcome = 'abandoned';

    pushAudit(match, { actionType: 'abandon', performedBy: userId, performedByName: userName, reason });
    match.last_update = new Date();
    return await match.save();
  },

  async declareWalkover(id: string, winningSide: 1 | 2, reason?: string, userId?: string, userName?: string) {
    if (winningSide !== 1 && winningSide !== 2) throw new Error('Invalid winning side');
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (TERMINAL_STATUSES.has(match.status as string)) {
      throw new Error(`Cannot declare walkover — match is ${match.status}`);
    }

    match.status      = 'walkover' as any;
    match.winner      = winningSide;
    (match as any).outcome = 'walkover';

    pushAudit(match, {
      actionType: 'walkover',
      performedBy: userId, performedByName: userName,
      newValue: { winner: winningSide },
      reason,
    });

    match.last_update = new Date();
    return await match.save();
  },

  async recordRetirement(id: string, retiringSide: 1 | 2, reason?: string, userId?: string, userName?: string) {
    if (retiringSide !== 1 && retiringSide !== 2) throw new Error('Invalid side');
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (!isActiveStatus(match.status as string)) throw new Error('Match is not active');

    const winningSide: 1 | 2 = retiringSide === 1 ? 2 : 1;
    match.status      = 'retired' as any;
    match.winner      = winningSide;
    (match as any).outcome = 'retirement';

    pushAudit(match, {
      actionType: 'retirement',
      performedBy: userId, performedByName: userName,
      newValue:    { retiringSide, winner: winningSide },
      reason,
    });

    match.last_update = new Date();
    return await match.save();
  },

  async recordDisqualification(id: string, disqualifiedSide: 1 | 2, reason?: string, userId?: string, userName?: string) {
    if (disqualifiedSide !== 1 && disqualifiedSide !== 2) throw new Error('Invalid side');
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (TERMINAL_STATUSES.has(match.status as string)) {
      throw new Error('Match already concluded');
    }

    const winningSide: 1 | 2 = disqualifiedSide === 1 ? 2 : 1;
    match.status      = 'disqualified' as any;
    match.winner      = winningSide;
    (match as any).outcome = 'disqualification';

    pushAudit(match, {
      actionType: 'disqualification',
      performedBy: userId, performedByName: userName,
      newValue:    { disqualifiedSide, winner: winningSide },
      reason,
    });

    match.last_update = new Date();
    return await match.save();
  },

  // ── Settings ───────────────────────────────────────────────────────────────

  async updateSettings(id: string, settings: {
    total_sets?: number;
    game_points?: number;
    court?: string;
    name?: string;
    round?: string;
  }, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (TERMINAL_STATUSES.has(match.status as string)) {
      throw new Error(`Cannot change settings of a concluded match (${match.status})`);
    }
    if (isActiveStatus(match.status as string)) throw new Error('Cannot change settings of a live match — pause first');

    const prev: any = {};
    const next: any = {};

    if (settings.total_sets !== undefined) {
      if (!VALID_TOTAL_SETS.has(Number(settings.total_sets))) {
        throw new Error('total_sets must be 1, 3, or 5');
      }
      prev.total_sets = (match as any).total_sets;
      (match as any).total_sets = Number(settings.total_sets);
      next.total_sets = Number(settings.total_sets);
    }
    if (settings.game_points !== undefined) {
      const gp = Number(settings.game_points);
      if (!Number.isInteger(gp) || gp < 11 || gp > 30) {
        throw new Error('game_points must be an integer between 11 and 30');
      }
      prev.game_points = (match as any).game_points;
      (match as any).game_points = gp;
      next.game_points = gp;
    }
    if (settings.court !== undefined) {
      prev.court = match.court;
      match.court = settings.court;
      next.court = settings.court;
    }
    if (settings.name !== undefined) {
      prev.name = match.name;
      match.name = settings.name;
      next.name = settings.name;
    }
    if (settings.round !== undefined) {
      prev.round = (match as any).round;
      (match as any).round = settings.round;
      next.round = settings.round;
    }

    pushAudit(match, {
      actionType: 'settings_change',
      performedBy: userId, performedByName: userName,
      previousValue: prev,
      newValue:      next,
    });

    match.last_update = new Date();
    return await match.save();
  },

  // ── Audit log fetch ────────────────────────────────────────────────────────

  async getAuditLog(id: string) {
    const match = await Match.findById(id).lean();
    if (!match) throw new Error('Match not found');
    return (match as any).audit_log || [];
  },

  async getPenalties(id: string) {
    const match = await Match.findById(id).lean();
    if (!match) throw new Error('Match not found');
    return (match as any).penalties || [];
  },
};
