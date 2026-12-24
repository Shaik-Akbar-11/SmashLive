export interface SiteStats {
  athletes: number;
  tourneys: number;
  participants: number;
}

export interface CourtViewProps {
  profile: any;
  stats: any;
  userRank: number | null;
  siteStats: SiteStats | null;
  matches: any[];
  tournaments: any[];
  recentResults: any[];
  loading: boolean;
  rating: number;
  level: number;
  xp: number;
}

const LEVEL_THRESHOLDS = [0, 100, 250, 500, 1000, 2000, 3500, 5000, 7000, 10000];

export function computeLevelProgress(points: number): { level: number; xp: number } {
  const lvl = LEVEL_THRESHOLDS.filter((t) => points >= t).length;
  const currentLvl = Math.max(1, lvl);
  const start = LEVEL_THRESHOLDS[currentLvl - 1] ?? 0;
  const end = LEVEL_THRESHOLDS[currentLvl] ?? start + 2000;
  const xp = Math.min(100, Math.max(0, Math.round(((points - start) / (end - start)) * 100)));
  return { level: currentLvl, xp };
}

export function getMatchPlayers(match: any): { p1: string; p2: string } {
  const p1 = match.players?.p1?.name || match.players?.sideA?.[0]?.name || 'Side A';
  const p2 = match.players?.p2?.name || match.players?.sideB?.[0]?.name || 'Side B';
  return { p1, p2 };
}

export function getMatchLink(match: any): string {
  const matchId = match._id || match.id;
  const isLocal = String(matchId).startsWith('local_');
  return isLocal ? `/scoring/${matchId}` : `/broadcast/${matchId}`;
}

export function getMatchLocation(match: any): string {
  return match.toss?.city || match.toss?.venue || match.city || match.venue || '';
}
