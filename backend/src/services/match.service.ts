import { Match } from '../models/Match';

// ── Badminton scoring constants ──────────────────────────────────────────────
const DEFAULT_GAME_POINTS = 21;
const DEUCE_WIN_BY        = 2;
const MAX_SCORE           = 30;

/** True if the score represents a completed game under standard rules. */
function isGameOver(a: number, b: number, gamePoints = DEFAULT_GAME_POINTS): boolean {
  if (a >= gamePoints && a - b >= DEUCE_WIN_BY) return true;
  if (b >= gamePoints && b - a >= DEUCE_WIN_BY) return true;
  if (a === MAX_SCORE || b === MAX_SCORE) return true;
  return false;
}

/** Game winner (1 or 2) for a finished game, else null. */
function gameWinner(a: number, b: number, gamePoints = DEFAULT_GAME_POINTS): 1 | 2 | null {
  if (!isGameOver(a, b, gamePoints)) return null;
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
    match_type?: string;
    category?: string;
    players: any;
    court?: string;
    tournamentId?: string;
    total_sets?: number;
    scheduledAt?: string | Date;
    toss?: any;
    status?: string;
    createdBy?: any;
    short_game?: boolean;
    game_points?: number;
    round?: string;
  }) {
    const matchType = data.match_type || 'singles';
    const playerErr = validatePlayers(matchType, data.players);
    if (playerErr) throw new Error(playerErr);

    const scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
    const defaultStatus = scheduledAt && scheduledAt > new Date() ? 'scheduled' : 'live';

    const match = new Match({
      name:         data.name || 'Match',
      match_type:   matchType,
      category:     data.category || 'friendly',
      players:      data.players,
      court:        data.court,
      tournamentId: data.tournamentId,
      total_sets:   data.total_sets || 3,
      toss:         data.toss,
      status:       data.status || defaultStatus,
      scheduledAt,
      createdBy:    data.createdBy || null,
      scorerId:     data.createdBy || null,
      short_game:   data.short_game || false,
      game_points:  data.game_points || (data.short_game ? 15 : DEFAULT_GAME_POINTS),
      round:        data.round,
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

  async getMatchById(id: string) {
    const match = await Match.findById(id).lean();
    if (!match) throw new Error('Match not found');
    return match;
  },

  async getMatches(status?: string) {
    const filter: any = {};
    if (status) filter.status = status;
    return await Match.find(filter).sort({ createdAt: -1 }).lean();
  },

  async startMatch(id: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if ((match.status as string) === 'completed') throw new Error('Match is already completed');
    if (match.status === 'live') throw new Error('Match is already live');

    match.status = 'live';
    match.last_update = new Date();
    pushAudit(match, { actionType: 'start', performedBy: userId, performedByName: userName });
    return await match.save();
  },

  // ── Scoring ────────────────────────────────────────────────────────────────

  async scorePoint(id: string, side: 1 | 2, action: string = 'point', userId?: string, userName?: string) {
    if (side !== 1 && side !== 2) throw new Error('Invalid side — must be 1 or 2');

    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');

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
    const SCORE_CAP   = isShort ? Math.max(gamePoints, 15) : MAX_SCORE;

    const score   = [...(match.current_score as number[])] as [number, number];
    const setsWon = [...(match.sets_won as number[])] as [number, number];

    if (score[0] >= SCORE_CAP || score[1] >= SCORE_CAP) throw new Error('Game is at the score cap');
    if (isGameOver(score[0], score[1], gamePoints))      throw new Error('This game is already complete — a new game should start');

    const prevScore = [...score] as [number, number];
    score[side - 1]++;

    if (!isShort && score[0] === MAX_SCORE && score[1] === MAX_SCORE) {
      throw new Error(`Score cannot reach ${MAX_SCORE}-${MAX_SCORE} — invalid state`);
    }

    match.serving = side;

    match.events.push({
      type: 'point', side, action, score: [...score], game: match.current_game, timestamp: new Date(),
    } as any);

    pushAudit(match, {
      actionType: 'score',
      performedBy: userId, performedByName: userName,
      previousValue: { score: prevScore },
      newValue:      { score: [...score] },
      game: match.current_game as number,
      side,
    });

    let gameCompleted  = false;
    let matchCompleted = false;

    const winner = gameWinner(score[0], score[1], gamePoints);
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

    match.last_update = new Date();
    const saved = await match.save();
    return { match: saved, gameCompleted, matchCompleted };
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

    const events = match.events as any[];
    const lastPoint = [...events].reverse().find(e => e.type === 'point');
    if (!lastPoint) throw new Error('No points to undo');

    const prevScore = [...(match.current_score as number[])];

    const idx = events.map(e => e.timestamp?.toString()).lastIndexOf(lastPoint.timestamp?.toString());
    if (idx !== -1) events.splice(idx, 1);
    match.events = events as any;

    const prevPoint = [...events].reverse().find(e => e.type === 'point');

    if (!prevPoint) {
      match.current_score = [0, 0];
      match.sets_won      = [0, 0];
      match.game_scores   = [] as any;
      match.current_game  = 1;
      match.serving       = 1;
    } else {
      if (lastPoint.game > prevPoint.game) {
        const gs = match.game_scores as any[];
        gs.pop();
        match.game_scores = gs as any;
        match.sets_won    = [
          gs.filter((g: any) => g.winner === 1).length,
          gs.filter((g: any) => g.winner === 2).length,
        ] as any;
        match.current_game = prevPoint.game;
      }
      match.current_score = [...prevPoint.score] as any;
      match.serving       = prevPoint.side;
    }

    pushAudit(match, {
      actionType: 'undo',
      performedBy: userId, performedByName: userName,
      previousValue: { score: prevScore },
      newValue:      { score: match.current_score },
    });

    match.last_update = new Date();
    return await match.save();
  },

  // ── Score correction ───────────────────────────────────────────────────────

  async correctScore(id: string, scoreA: number, scoreB: number, reason: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if (!isActiveStatus(match.status as string)) throw new Error('Can only correct score of an active match');

    if (scoreA < 0 || scoreB < 0) throw new Error('Scores must be non-negative');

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
      official:     data.official,
      officialId:   data.officialId || null,
      pointAwarded: data.pointAwarded === true,
      game:         match.current_game,
      timestamp:    new Date(),
    };

    (match as any).penalties.push(penalty);

    // If a penalty point is mandated, award to the other side
    if (data.pointAwarded) {
      const awardedTo = data.side === 1 ? 2 : 1;
      const score = [...(match.current_score as number[])] as [number, number];
      score[awardedTo - 1]++;
      match.current_score = score;

      match.events.push({
        type: 'penalty_point', side: awardedTo, action: `penalty:${data.type}`,
        score: [...score], game: match.current_game, timestamp: new Date(),
      } as any);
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
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');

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
    if ((match.status as string) === 'completed') throw new Error('Match is already completed');

    const setsWon = match.sets_won as number[];
    if (setsWon[0] === 0 && setsWon[1] === 0) throw new Error('Cannot end a match with no games won');

    const winner = setsWon[0] > setsWon[1] ? 1 : setsWon[1] > setsWon[0] ? 2 : null;
    if (winner === null) throw new Error('Match is tied — cannot determine winner');

    match.status = 'completed';
    match.winner = winner as 1 | 2;
    (match as any).outcome = 'normal';

    pushAudit(match, { actionType: 'end', performedBy: userId, performedByName: userName });
    match.last_update = new Date();
    return await match.save();
  },

  async abandonMatch(id: string, reason?: string, userId?: string, userName?: string) {
    const match = await Match.findById(id);
    if (!match) throw new Error('Match not found');
    if ((match.status as string) === 'completed') throw new Error('Match is already completed');
    if ((match.status as string) === 'abandoned') throw new Error('Match is already abandoned');
    if ((match.status as string) === 'scheduled') throw new Error('Match has not started');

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
    if (['completed', 'abandoned', 'walkover'].includes(match.status as string)) {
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
    if (['completed', 'walkover'].includes(match.status as string)) throw new Error('Match already concluded');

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
    if (isActiveStatus(match.status as string)) throw new Error('Cannot change settings of a live match — pause first');

    const prev: any = {};
    const next: any = {};

    if (settings.total_sets !== undefined) {
      prev.total_sets = (match as any).total_sets;
      (match as any).total_sets = settings.total_sets;
      next.total_sets = settings.total_sets;
    }
    if (settings.game_points !== undefined) {
      prev.game_points = (match as any).game_points;
      (match as any).game_points = settings.game_points;
      next.game_points = settings.game_points;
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
