export type BadgeTier = 'bronze' | 'silver' | 'gold';

export interface PlayerBadge {
  id: string;
  label: string;
  description: string;
  category: 'attack' | 'defense' | 'consistency' | 'clutch' | 'career';
  emoji: string;
  tier: BadgeTier | null;
  unlocked: boolean;
  value: number;
  target: number; // Next milestone target (or max target if gold)
  nextTier: BadgeTier | null;
  progress: number; // 0-100 toward next tier (100 if gold)
  unit: string;
  requirementText: string;
}

export interface CareerBreakdown {
  singles: { played: number; won: number; lost: number; winRate: number };
  doubles: { played: number; won: number; lost: number; winRate: number };
  mixed: { played: number; won: number; lost: number; winRate: number };
  bestStreak: number;
  straightSetWins: number;
  comebackWins: number;
  deuceWins: number;
  deciderPlayed: number;
  deciderWins: number;
  dominantWins: number; // 2-0 with opponent < 15 in at least one game
  accumulatorMatches: number; // >=20 pts scored & <=15% error rate
  ironWallMatches: number; // <=2 errors & >=15 pts scored
  attritionDefenseWins: number; // won where opponent >=8 errors & player <=4 errors
  smashes: number;
  nets: number;
  defenses: number;
  aces: number;
  errors: number;
  totalPointsWon: number;
  totalPointsPlayed: number;
  errorRate: number; // percentage 0-100
  smashShare: number; // percentage of tagged winners
}

function tierFor(
  value: number,
  thresholds: [number, number, number]
): {
  tier: BadgeTier | null;
  unlocked: boolean;
  target: number;
  nextTier: BadgeTier | null;
  progress: number;
} {
  const [bronze, silver, gold] = thresholds;
  if (value >= gold) {
    return { tier: 'gold', unlocked: true, target: gold, nextTier: null, progress: 100 };
  }
  if (value >= silver) {
    const pct = Math.round(((value - silver) / Math.max(1, gold - silver)) * 100);
    return { tier: 'silver', unlocked: true, target: gold, nextTier: 'gold', progress: Math.min(99, Math.max(0, pct)) };
  }
  if (value >= bronze) {
    const pct = Math.round(((value - bronze) / Math.max(1, silver - bronze)) * 100);
    return { tier: 'bronze', unlocked: true, target: silver, nextTier: 'silver', progress: Math.min(99, Math.max(0, pct)) };
  }
  const pct = Math.round((value / Math.max(1, bronze)) * 100);
  return { tier: null, unlocked: false, target: bronze, nextTier: 'bronze', progress: Math.min(99, Math.max(0, pct)) };
}

function getGameScoreForSide(g: any, mySide: 1 | 2): [number, number] {
  const a = Number(g?.scoreA) || 0;
  const b = Number(g?.scoreB) || 0;
  return mySide === 1 ? [a, b] : [b, a];
}

export function computeCareerAndBadges(params: {
  matches: any[]; // sorted newest first, completed matches involving user
  getSide: (match: any) => 1 | 2;
  finalPlayed: number;
  finalWon: number;
  finalStreak: number;
  rankingPoints: number;
  tournamentWins: number;
  tournamentPlayed: number;
  isFinalist: boolean;
}): {
  career: CareerBreakdown;
  badges: PlayerBadge[];
  badgeCatalog: PlayerBadge[];
} {
  const {
    matches,
    getSide,
    finalPlayed,
    finalWon,
    finalStreak,
    rankingPoints,
    tournamentWins,
    tournamentPlayed,
    isFinalist,
  } = params;

  const singles = { played: 0, won: 0, lost: 0, winRate: 0 };
  const doubles = { played: 0, won: 0, lost: 0, winRate: 0 };
  const mixed = { played: 0, won: 0, lost: 0, winRate: 0 };

  let straightSetWins = 0;
  let comebackWins = 0;
  let deuceWins = 0;
  let deciderPlayed = 0;
  let deciderWins = 0;
  let dominantWins = 0;
  let accumulatorMatches = 0;
  let ironWallMatches = 0;
  let attritionDefenseWins = 0;

  let smashes = 0;
  let nets = 0;
  let defenses = 0;
  let aces = 0;
  let errors = 0;
  let totalPointsWon = 0;
  let totalPointsPlayed = 0;

  // Compute best streak chronologically (oldest -> newest)
  const chronological = [...matches].reverse();
  let run = 0;
  let bestStreak = 0;
  for (const m of chronological) {
    const mySide = getSide(m);
    const won = m.winner === mySide;
    if (won) {
      run++;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }
  if (finalStreak > bestStreak) bestStreak = finalStreak;

  for (const m of matches) {
    const mySide = getSide(m);
    const oppSide: 1 | 2 = mySide === 1 ? 2 : 1;
    const won = m.winner === mySide;
    const outcome = String(m.outcome || 'normal').toLowerCase();
    const isNormal = outcome === 'normal' || !m.outcome;

    // Format splits
    const mt = String(m.match_type || 'singles').toLowerCase();
    const bucket = mt === 'doubles' ? doubles : mt === 'mixed' ? mixed : singles;
    bucket.played++;
    if (won) bucket.won++;
    else bucket.lost++;

    // Game-level metrics
    const games: any[] = Array.isArray(m.game_scores) ? m.game_scores : [];
    const totalSets = Number(m.total_sets) || 3;
    let myPtsMatch = 0;
    let oppPtsMatch = 0;
    let hasDominantGame = false;
    let hasDeuceWin = false;

    const gp = Number(m.game_points) || (m.short_game ? 15 : 21);
    for (const g of games) {
      const [myS, oppS] = getGameScoreForSide(g, mySide);
      myPtsMatch += myS;
      oppPtsMatch += oppS;
      const gWinner = g?.winner === mySide || (g?.winner == null && myS > oppS);
      if (gWinner && oppS < Math.min(15, gp - 5)) hasDominantGame = true;
      if (gWinner && myS >= gp && oppS >= gp - 1) hasDeuceWin = true;
    }
    totalPointsWon += myPtsMatch;
    totalPointsPlayed += myPtsMatch + oppPtsMatch;

    if (isNormal && games.length > 0) {
      if (hasDeuceWin) deuceWins++;
      const isDecider = totalSets >= 3 && games.length >= totalSets;
      if (isDecider) {
        deciderPlayed++;
        if (won) deciderWins++;
      }
      const setsWon = Array.isArray(m.sets_won) ? m.sets_won : [0, 0];
      const mySets = Number(setsWon[mySide - 1]) || 0;
      const oppSets = Number(setsWon[oppSide - 1]) || 0;
      if (won && oppSets === 0 && mySets >= 2) {
        straightSetWins++;
        if (hasDominantGame) dominantWins++;
      }
      const firstGameWinner = games[0]?.winner;
      if (won && firstGameWinner && firstGameWinner !== mySide) {
        comebackWins++;
      }
    }

    // Event-level (strictly attributed to player's side)
    const events: any[] = Array.isArray(m.events) ? m.events : [];
    let myMatchErrors = 0;
    let oppMatchErrors = 0;
    let myMatchTaggedEvents = 0;

    for (const e of events) {
      const side = Number(e?.side);
      const a = String(e?.action || '').toLowerCase();
      if (side === mySide) {
        myMatchTaggedEvents++;
        if (a === 'smash') smashes++;
        else if (a === 'net') nets++;
        else if (a === 'defense' || a === 'defence') defenses++;
        else if (a === 'ace') aces++;
        else if (a === 'error') {
          errors++;
          myMatchErrors++;
        }
      } else if (side === oppSide && a === 'error') {
        oppMatchErrors++;
      }
    }

    // Require meaningful tagged-event coverage so a single tagged point doesn't distort consistency badges
    const myEffectivePoints = Math.max(myPtsMatch, myMatchTaggedEvents);
    const minTaggedRequired = Math.min(10, Math.max(4, Math.floor(myPtsMatch * 0.4)));
    const hasReliableTags = myMatchTaggedEvents >= minTaggedRequired;

    if (isNormal && hasReliableTags && myEffectivePoints >= 20) {
      const errRate = (myMatchErrors / Math.max(1, myMatchTaggedEvents)) * 100;
      if (errRate <= 15) accumulatorMatches++;
    }
    if (isNormal && hasReliableTags && myEffectivePoints >= 15 && myMatchErrors <= 2) {
      ironWallMatches++;
    }
    if (isNormal && won && events.length > 0 && oppMatchErrors >= 8 && myMatchErrors <= 4) {
      attritionDefenseWins++;
    }
  }

  singles.winRate = singles.played > 0 ? Math.round((singles.won / singles.played) * 100) : 0;
  doubles.winRate = doubles.played > 0 ? Math.round((doubles.won / doubles.played) * 100) : 0;
  mixed.winRate = mixed.played > 0 ? Math.round((mixed.won / mixed.played) * 100) : 0;

  const taggedWinners = smashes + nets + defenses + aces;
  const totalTagged = taggedWinners + errors;
  const errorRate = totalTagged > 0 ? Math.round((errors / totalTagged) * 100) : 0;
  const smashShare = taggedWinners > 0 ? Math.round((smashes / taggedWinners) * 100) : 0;

  const career: CareerBreakdown = {
    singles,
    doubles,
    mixed,
    bestStreak,
    straightSetWins,
    comebackWins,
    deuceWins,
    deciderPlayed,
    deciderWins,
    dominantWins,
    accumulatorMatches,
    ironWallMatches,
    attritionDefenseWins,
    smashes,
    nets,
    defenses,
    aces,
    errors,
    totalPointsWon,
    totalPointsPlayed,
    errorRate,
    smashShare,
  };

  // Defense score combines explicit Defense tags (1:1) + attrition defense wins (each worth 5 pts)
  const defenseScore = defenses + attritionDefenseWins * 5;
  const clutchScore = deuceWins + deciderWins;

  const makeBadge = (
    id: string,
    label: string,
    description: string,
    category: PlayerBadge['category'],
    emoji: string,
    value: number,
    thresholds: [number, number, number],
    unit: string,
    requirementText: string
  ): PlayerBadge => ({
    id,
    label,
    description,
    category,
    emoji,
    value,
    unit,
    requirementText,
    ...tierFor(value, thresholds),
  });

  const badgeCatalog: PlayerBadge[] = [
    makeBadge(
      'smasher',
      'Smasher',
      `${smashes} smash winners recorded`,
      'attack',
      '⚡',
      smashes,
      [15, 50, 150],
      'smashes',
      'Score winners with Smash tag (15 / 50 / 150)'
    ),
    makeBadge(
      'net_artist',
      'Net Artist',
      `${nets} net kill winners recorded`,
      'attack',
      '🎯',
      nets,
      [15, 50, 150],
      'net kills',
      'Score winners with Net tag (15 / 50 / 150)'
    ),
    makeBadge(
      'defender',
      'Defender',
      defenses > 0
        ? `${defenses} defense wins + ${attritionDefenseWins} attrition wins`
        : `${attritionDefenseWins} low-error attrition wins`,
      'defense',
      '🛡️',
      defenseScore,
      [15, 50, 150],
      'def pts',
      'Win via Defense tags or force ≥8 opponent errors with ≤4 own errors'
    ),
    makeBadge(
      'accumulator',
      'Accumulator',
      `${accumulatorMatches} steady low-error matches`,
      'consistency',
      '🧱',
      accumulatorMatches,
      [3, 10, 25],
      'matches',
      'Score 20+ pts with ≤15% error rate in a match (3 / 10 / 25)'
    ),
    makeBadge(
      'ace_server',
      'Ace Server',
      `${aces} service aces recorded`,
      'attack',
      '🚀',
      aces,
      [10, 35, 100],
      'aces',
      'Score points directly with Ace tag (10 / 35 / 100)'
    ),
    makeBadge(
      'clutch_finisher',
      'Clutch Finisher',
      `${deuceWins} deuce & ${deciderWins} decider wins`,
      'clutch',
      '🔥',
      clutchScore,
      [2, 8, 20],
      'clutch wins',
      'Win deuce games or deciding 3rd games (2 / 8 / 20)'
    ),
    makeBadge(
      'comeback_king',
      'Comeback King',
      `${comebackWins} wins after dropping Game 1`,
      'clutch',
      '👑',
      comebackWins,
      [1, 5, 12],
      'comebacks',
      'Win a match after losing Game 1 (1 / 5 / 12)'
    ),
    makeBadge(
      'dominator',
      'Dominator',
      `${dominantWins} dominant 2–0 sweeps`,
      'attack',
      '💪',
      dominantWins,
      [3, 10, 25],
      'sweeps',
      'Win 2–0 holding opponent under 15 in a game (3 / 10 / 25)'
    ),
    makeBadge(
      'iron_wall',
      'Iron Wall',
      `${ironWallMatches} disciplined low-error matches`,
      'defense',
      '🪨',
      ironWallMatches,
      [3, 10, 25],
      'matches',
      'Finish a match with ≤2 errors and 15+ points (3 / 10 / 25)'
    ),
    makeBadge(
      'winning_streak',
      'Winning Streak',
      `Best streak: ${bestStreak} consecutive wins`,
      'consistency',
      '🔥',
      bestStreak,
      [3, 5, 10],
      'wins',
      'Win consecutive matches (3 / 5 / 10)'
    ),
  ];

  // Legacy career badges preserved with tier metadata
  const hasTourneyPerformer =
    tournamentWins >= 1 && tournamentPlayed >= 2 && tournamentWins / tournamentPlayed >= 0.5;
  badgeCatalog.push({
    id: 'tournament_performer',
    label: 'Tournament Performer',
    description: hasTourneyPerformer
      ? `${tournamentWins} tournament title${tournamentWins === 1 ? '' : 's'} with strong win rate`
      : 'Win a tournament with ≥50% win rate (2+ events)',
    category: 'career',
    emoji: '🏆',
    tier: hasTourneyPerformer ? (tournamentWins >= 3 ? 'gold' : tournamentWins >= 2 ? 'silver' : 'bronze') : null,
    unlocked: hasTourneyPerformer,
    value: tournamentWins,
    target: hasTourneyPerformer ? Math.max(tournamentWins, 3) : 1,
    nextTier: hasTourneyPerformer ? (tournamentWins >= 3 ? null : tournamentWins >= 2 ? 'gold' : 'silver') : 'bronze',
    progress: hasTourneyPerformer ? 100 : 0,
    unit: 'titles',
    requirementText: 'Win at least 1 tournament (2+ played, ≥50% win rate)',
  });

  badgeCatalog.push({
    id: 'finalist',
    label: 'Finalist',
    description: isFinalist ? 'Reached a completed tournament final' : 'Reach a tournament final match',
    category: 'career',
    emoji: '🥈',
    tier: isFinalist ? 'silver' : null,
    unlocked: isFinalist,
    value: isFinalist ? 1 : 0,
    target: 1,
    nextTier: isFinalist ? null : 'silver',
    progress: isFinalist ? 100 : 0,
    unit: 'finals',
    requirementText: 'Play in the final round of a completed tournament',
  });

  const isElite = rankingPoints >= 500 && finalPlayed >= 10;
  badgeCatalog.push({
    id: 'elite_player',
    label: 'Elite Player',
    description: isElite
      ? 'High rating with proven match experience'
      : `${rankingPoints}/500 pts · ${finalPlayed}/10 matches`,
    category: 'career',
    emoji: '👑',
    tier: isElite ? 'gold' : null,
    unlocked: isElite,
    value: rankingPoints,
    target: 500,
    nextTier: isElite ? null : 'gold',
    progress: Math.min(isElite ? 100 : 99, Math.round((Math.min(rankingPoints, 500) / 500) * 100)),
    unit: 'pts',
    requirementText: 'Reach 500+ Smash Rating with 10+ matches',
  });

  const badges = badgeCatalog.filter((b) => b.unlocked);
  return { career, badges, badgeCatalog };
}
