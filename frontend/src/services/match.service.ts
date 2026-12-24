import { MatchAPI } from './api';

export const MatchService = {
  async createMatch(matchData: Parameters<typeof MatchAPI.create>[0]) {
    return MatchAPI.create(matchData);
  },

  async getLiveMatches() {
    return MatchAPI.getAll('live');
  },

  // Realtime is handled via Socket.IO on the backend
  subscribeToMatch(_matchId: string, _callback: (payload: unknown) => void) {
    return { unsubscribe: () => {} };
  },
};
