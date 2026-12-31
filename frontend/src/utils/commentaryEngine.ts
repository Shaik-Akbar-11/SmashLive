/**
 * Deterministic badminton commentary & match intelligence engine.
 * Strictly fact-based: derives every line exclusively from authoritative
 * recorded match events and score progression (no fabricated tactics/emotions).
 */

export type CommentaryCategory = 'score' | 'highlight' | 'error' | 'summary';

export interface CommentaryItem {
  id: string;
  text: string;
  detail?: string;
  category: CommentaryCategory;
  tags: string[];
  game: number;
  score?: [number, number];
  side?: 1 | 2;
  time: string;
  isKeyMoment: boolean;
}

export interface ScorePointNode {
  rally: number;
  game: number;
  scoreA: number;
  scoreB: number;
  diff: number; // positive = side A leads, negative = side B leads
  scorer: string;
}

export interface MatchIntelligence {
  commentary: CommentaryItem[];
  summary: string;
  latestKeyMoment: CommentaryItem | null;
  momentum: {
    sideA: number;
    sideB: number;
    windowSize: number;
    leader: 1 | 2 | 0;
  };
  progressionByGame: Record<number, ScorePointNode[]>;
  stats: {
    totalRallies: number;
    longestGame: string;
    winners: number;
    smashes: number;
    netWinners: number;
    defenses: number;
    aces: number;
    errors: number;
    cleanPointRate: string;
    leadChanges: number;
    maxStreak: number;
  };
}

const ACTION_PHRASES: Record<string, string[]> = {
  smash: ['Smash winner', 'Point won via smash', 'Attacking smash seals the rally'],
  net: ['Net winner', 'Point won at the net', 'Tight net play earns the point'],
  defense: ['Defensive winner', 'Point won off defense', 'Defensive return takes the rally'],
  ace: ['Service ace', 'Point won directly on serve', 'Clean serve earns the point'],
  error: ['Unforced error recorded', 'Error concedes the point', 'Point conceded on an error'],
  point: ['Rally won', 'Point secured', 'Adds a point to the board'],
};

function pickPhrase(action: string, seed: number): string {
  const list = ACTION_PHRASES[action] || ACTION_PHRASES.point;
  return list[Math.abs(seed) % list.length];
}

export function formatMatchSideName(players: any, side: 1 | 2): string {
  if (!players) return side === 1 ? 'Side A' : 'Side B';
  const arr = side === 1 ? players.sideA : players.sideB;
  if (Array.isArray(arr) && arr.length >= 2) {
    const names = arr.map((p: any) => p?.name).filter(Boolean);
    if (names.length >= 2) return `${names[0]} & ${names[1]}`;
    if (names.length === 1) return names[0];
  }
  const single = side === 1 ? players.p1 : players.p2;
  return single?.name || (Array.isArray(arr) && arr[0]?.name) || (side === 1 ? 'Side A' : 'Side B');
}

export function analyzeMatch(match: any): MatchIntelligence {
  const events: any[] = Array.isArray(match?.events) ? match.events : [];
  const gameScores: any[] = Array.isArray(match?.game_scores) ? match.game_scores : [];
  const sideA = formatMatchSideName(match?.players, 1);
  const sideB = formatMatchSideName(match?.players, 2);
  const gamePoints = Number(match?.game_points) || (match?.short_game ? 15 : 21);
  const totalSets = Number(match?.total_sets) || 3;
  const gamesToWin = Math.ceil(totalSets / 2);
  const scoreCap = match?.short_game ? Math.max(gamePoints + 6, 21) : Math.max(30, gamePoints + 9);

  const items: CommentaryItem[] = [];
  const progressionByGame: Record<number, ScorePointNode[]> = {};

  let smashes = 0;
  let netWinners = 0;
  let defenses = 0;
  let aces = 0;
  let errors = 0;
  let totalRallies = 0;
  let leadChanges = 0;
  let maxStreak = 0;

  let prevLeader: 1 | 2 | 0 = 0;
  let currentStreakSide: 1 | 2 | 0 = 0;
  let currentStreakCount = 0;
  let maxDeficitA = 0;
  let maxDeficitB = 0;
  let setsA = 0;
  let setsB = 0;
  const intervalCalledForGame: Record<number, boolean> = {};
  let lastGameSeen = 1;
  const recentSides: Array<1 | 2> = [];

  events.forEach((ev, idx) => {
    const side: 1 | 2 = ev?.side === 2 ? 2 : 1;
    const action = String(ev?.action || 'point').toLowerCase();
    const game = Number(ev?.game) || lastGameSeen || 1;
    const score: [number, number] | undefined =
      Array.isArray(ev?.score) && ev.score.length >= 2
        ? [Number(ev.score[0]) || 0, Number(ev.score[1]) || 0]
        : undefined;
    const time = ev?.timestamp
      ? new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'LIVE';

    if (game !== lastGameSeen) {
      prevLeader = 0;
      currentStreakSide = 0;
      currentStreakCount = 0;
      maxDeficitA = 0;
      maxDeficitB = 0;
      lastGameSeen = game;
    }

    if (ev?.type === 'point' || ev?.action) {
      totalRallies += 1;
      recentSides.push(side);
      if (action === 'smash') smashes += 1;
      else if (action === 'net') netWinners += 1;
      else if (action === 'defense') defenses += 1;
      else if (action === 'ace') aces += 1;
      else if (action === 'error') errors += 1;
    }

    if (side === currentStreakSide) {
      currentStreakCount += 1;
    } else {
      currentStreakSide = side;
      currentStreakCount = 1;
    }
    if (currentStreakCount > maxStreak) maxStreak = currentStreakCount;

    const scorerName = side === 1 ? sideA : sideB;
    const tags: string[] = [];
    let isKeyMoment = false;
    let category: CommentaryCategory = action === 'error' ? 'error' : 'score';
    const notes: string[] = [];

    if (score) {
      const [a, b] = score;
      const diff = a - b;
      const leader: 1 | 2 | 0 = diff > 0 ? 1 : diff < 0 ? 2 : 0;

      if (!progressionByGame[game]) progressionByGame[game] = [];
      progressionByGame[game].push({
        rally: progressionByGame[game].length + 1,
        game,
        scoreA: a,
        scoreB: b,
        diff,
        scorer: scorerName,
      });

      if (diff < 0 && Math.abs(diff) > maxDeficitA) maxDeficitA = Math.abs(diff);
      if (diff > 0 && diff > maxDeficitB) maxDeficitB = diff;

      // Lead change detection
      if (prevLeader !== 0 && leader !== 0 && leader !== prevLeader) {
        leadChanges += 1;
        tags.push('Lead Change');
        isKeyMoment = true;
        category = 'highlight';
        notes.push(`${leader === 1 ? sideA : sideB} takes the lead.`);
      }
      if (leader !== 0) prevLeader = leader;

      // Interval (11 points in standard 21-point game)
      if (gamePoints === 21 && !intervalCalledForGame[game] && (a === 11 || b === 11) && Math.min(a, b) < 11) {
        intervalCalledForGame[game] = true;
        tags.push('Interval');
        isKeyMoment = true;
        notes.push(`Game ${game} interval reached at ${a}–${b}.`);
      }

      // Deuce check
      if (a >= gamePoints - 1 && b >= gamePoints - 1 && a === b && a < scoreCap - 1) {
        tags.push('Deuce');
        isKeyMoment = true;
        category = 'highlight';
        notes.push(`Level at ${a}–${b} (deuce).`);
      }

      // Game point / Match point check (only if game not already ended on this point)
      const gameEnded = Boolean(ev?.gameCompleted);
      if (!gameEnded) {
        const aOnGP = (a >= gamePoints - 1 && a > b) || a === scoreCap - 1;
        const bOnGP = (b >= gamePoints - 1 && b > a) || b === scoreCap - 1;
        if (aOnGP || bOnGP) {
          const gpSide = aOnGP ? 1 : 2;
          const isMatchPt = gpSide === 1 ? setsA + 1 >= gamesToWin : setsB + 1 >= gamesToWin;
          tags.push(isMatchPt ? 'Match Point' : 'Game Point');
          isKeyMoment = true;
          category = 'highlight';
          notes.push(`${isMatchPt ? 'Match point' : 'Game point'} for ${gpSide === 1 ? sideA : sideB}.`);
        }
      }

      // Streak callout
      if (currentStreakCount >= 3 && !gameEnded) {
        tags.push(`${currentStreakCount}-pt Run`);
        isKeyMoment = true;
        if (category === 'score') category = 'highlight';
        notes.push(`${scorerName} has won ${currentStreakCount} straight points.`);
      }

      // Game complete summary
      if (gameEnded) {
        const gWinner: 1 | 2 = a > b ? 1 : 2;
        if (gWinner === 1) setsA += 1;
        else setsB += 1;
        const winName = gWinner === 1 ? sideA : sideB;
        const margin = Math.abs(a - b);
        const deficit = gWinner === 1 ? maxDeficitA : maxDeficitB;
        const comebackNote = deficit >= 4 ? ` after trailing by ${deficit}` : '';
        tags.push(`Game ${game} Final`);
        isKeyMoment = true;
        category = 'summary';
        notes.push(`${winName} wins Game ${game} (${a}–${b}, +${margin})${comebackNote}.`);

        if (setsA >= gamesToWin || setsB >= gamesToWin) {
          tags.push('Match Final');
          notes.push(`${winName} claims the match ${setsA}–${setsB} in games.`);
        }
      }
    }

    const phrase = pickPhrase(action, idx);
    const scorePart = score ? ` (${score[0]}–${score[1]})` : '';
    const text =
      category === 'summary' && notes.length > 0
        ? notes[notes.length - 1]
        : `${phrase} — ${scorerName}${scorePart}.`;

    const detail =
      category === 'summary'
        ? notes.slice(0, -1).join(' ') || undefined
        : notes.join(' ') || undefined;

    items.push({
      id: `${ev?.timestamp ?? 't'}-${idx}`,
      text,
      detail,
      category,
      tags,
      game,
      score,
      side,
      time,
      isKeyMoment,
    });
  });

  // Reverse so newest update appears first in the feed
  const commentary = [...items].reverse();
  const latestKeyMoment = commentary.find((c) => c.isKeyMoment) || null;

  // Momentum strictly from the last 6 recorded rallies
  const windowSlice = recentSides.slice(-6);
  const momA = windowSlice.filter((s) => s === 1).length;
  const momB = windowSlice.filter((s) => s === 2).length;
  const momLeader: 1 | 2 | 0 = momA > momB ? 1 : momB > momA ? 2 : 0;

  // Longest game from official game_scores
  let longestGame = '—';
  if (gameScores.length > 0) {
    let maxPts = -1;
    let maxIdx = 0;
    gameScores.forEach((g: any, i: number) => {
      const pts = (Number(g.scoreA) || 0) + (Number(g.scoreB) || 0);
      if (pts > maxPts) {
        maxPts = pts;
        maxIdx = i;
      }
    });
    longestGame = `G${maxIdx + 1}: ${gameScores[maxIdx].scoreA}–${gameScores[maxIdx].scoreB}`;
  }

  const winners = smashes + netWinners + defenses + aces;
  const cleanPointRate =
    totalRallies > 0 ? `${Math.round(((totalRallies - errors) / totalRallies) * 100)}%` : '—';

  // Build concise factual match summary
  const status = String(match?.status || '').toLowerCase();
  const curScore = Array.isArray(match?.current_score) ? match.current_score : [0, 0];
  const setsWon = Array.isArray(match?.sets_won) ? match.sets_won : [0, 0];
  let summary = '';
  if (status === 'completed' && (match?.winner === 1 || match?.winner === 2)) {
    const winName = match.winner === 1 ? sideA : sideB;
    const gStr = gameScores.map((g: any) => `${g.scoreA}–${g.scoreB}`).join(', ');
    summary = `${winName} defeated ${match.winner === 1 ? sideB : sideA} ${setsWon[0]}–${setsWon[1]}${gStr ? ` (${gStr})` : ''}.`;
  } else if (status === 'live' || status === 'paused') {
    const leaderStr =
      curScore[0] === curScore[1]
        ? `tied at ${curScore[0]}–${curScore[1]}`
        : `${curScore[0] > curScore[1] ? sideA : sideB} leads ${curScore[0]}–${curScore[1]}`;
    summary = `Game ${match?.current_game || 1} is ${leaderStr} (Games ${setsWon[0]}–${setsWon[1]}).`;
  } else if (status === 'scheduled') {
    summary = `Upcoming matchup between ${sideA} and ${sideB}. Updates begin once the first point is scored.`;
  } else {
    summary = `${sideA} vs ${sideB} · ${totalRallies} recorded rallies.`;
  }

  return {
    commentary,
    summary,
    latestKeyMoment,
    momentum: {
      sideA: momA,
      sideB: momB,
      windowSize: windowSlice.length,
      leader: momLeader,
    },
    progressionByGame,
    stats: {
      totalRallies,
      longestGame,
      winners,
      smashes,
      netWinners,
      defenses,
      aces,
      errors,
      cleanPointRate,
      leadChanges,
      maxStreak,
    },
  };
}
