import { useSocketEvent } from './use-socket';
import { showSuccess } from '@/utils/toast';

function dispatch(message: string, type: string, link?: string) {
  // Show toast
  showSuccess(message);
  // Add to notification bell
  window.dispatchEvent(new CustomEvent('smashlive:notification', {
    detail: { message, type, link }
  }));
}

// Always read fresh from localStorage so we never use a stale identity
function getMyIdentity(): { id: string; name: string } {
  try {
    const p = JSON.parse(localStorage.getItem('userProfile') || '{}');
    return {
      id: String(p?._id || p?.id || '').trim().toLowerCase(),
      name: String(p?.name || '').toLowerCase().trim(),
    };
  } catch {
    return { id: '', name: '' };
  }
}

function getMyName(): string {
  return getMyIdentity().name;
}

function isMe(playersObj: any): boolean {
  const { id, name } = getMyIdentity();
  if (!id && !name) return false;
  const serialized = JSON.stringify(playersObj || '').toLowerCase();
  // Prefer authoritative user ID match when present
  if (id && serialized.includes(id)) return true;
  if (!name) return false;
  // Require exact name equality on player entries to avoid short-name substring false positives
  const extractNames = (obj: any): string[] => {
    if (!obj || typeof obj !== 'object') return [];
    const list: string[] = [];
    if (obj.p1?.name) list.push(String(obj.p1.name).toLowerCase().trim());
    if (obj.p2?.name) list.push(String(obj.p2.name).toLowerCase().trim());
    if (Array.isArray(obj.sideA)) obj.sideA.forEach((x: any) => x?.name && list.push(String(x.name).toLowerCase().trim()));
    if (Array.isArray(obj.sideB)) obj.sideB.forEach((x: any) => x?.name && list.push(String(x.name).toLowerCase().trim()));
    return list;
  };
  return extractNames(playersObj).some((n) => n === name);
}

function playerListIncludesMe(players: string[]): boolean {
  const { name } = getMyIdentity();
  if (!name) return false;
  return players.some((p) => p.toLowerCase().trim() === name);
}

export function useNotifications() {
  // Match reminder — 30 min, 5 min before, and time-up alert
  useSocketEvent('match:reminder', (payload: any) => {
    const players: string[] = payload.players || [];
    if (!playerListIncludesMe(players)) return;
    dispatch(payload.message || `⏰ "${payload.matchName}" starts in ${payload.minutesBefore || 30} minutes!`, 'match_reminder');
  });

  // New match involving me
  useSocketEvent('feed:match_created', (match: any) => {
    if (!isMe(match.players)) return;
    const id = match._id || match.id;
    dispatch(`Your match "${match.name || 'New Match'}" has started!`, 'match_started', id ? `/broadcast/${id}` : undefined);
  });

  // Match I'm in completed
  useSocketEvent('feed:match_completed', (match: any) => {
    if (!isMe(match.players)) return;
    const winner = match.winner === 1
      ? (match.players?.p1?.name || match.players?.sideA?.[0]?.name)
      : (match.players?.p2?.name || match.players?.sideB?.[0]?.name);
    const id = match._id || match.id;
    dispatch(`Match complete! ${winner || 'Result'} wins 🏆`, 'match_completed', id ? `/broadcast/${id}` : undefined);
  });

  // Game/match complete during scoring
  useSocketEvent('feed:score_update', (payload: any) => {
    if (!isMe(payload.players)) return;
    const sc = payload.current_score;
    const link = payload.matchId ? `/broadcast/${payload.matchId}` : undefined;
    if (payload.gameCompleted && sc) {
      dispatch(`Game complete! Score: ${sc[0]}–${sc[1]}`, 'score', link);
    }
    if (payload.matchCompleted) {
      dispatch('Match finished! Check the scorecard.', 'match_completed', link);
    }
  });

  // Tournament next-round match ready
  useSocketEvent('tournament:next_match', (payload: any) => {
    const players: string[] = payload.players || [];
    if (!playerListIncludesMe(players)) return;

    const link = payload.tournamentId ? `/tournament/${payload.tournamentId}` : undefined;

    if (payload.forfeit) {
      dispatch(`✅ Opponent forfeited — you advance in ${payload.tournamentName}!`, 'tournament_next_match', link);
      return;
    }

    const myName = getMyName();
    const opponent = players.find(p => !p.toLowerCase().includes(myName) && !myName.includes(p.toLowerCase())) || 'your opponent';
    const location = payload.venue || payload.city ? ` · ${payload.venue || payload.city}` : '';
    const date = payload.date ? ` · ${payload.date}` : '';
    dispatch(
      `🏸 Next match: ${payload.round} vs ${opponent}${location}${date} — ${payload.tournamentName}`,
      'tournament_next_match',
      link
    );
  });
}
