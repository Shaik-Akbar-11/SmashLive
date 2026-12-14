/**
 * Tests for abandonMatch service method.
 * Uses in-memory mongoose mock — no real DB needed.
 */

// Minimal mongoose mock
const mockMatch: any = {
  _id: 'matchid1',
  status: 'live',
  sets_won: [1, 0],
  current_score: [15, 10],
  game_scores: [{ scoreA: 21, scoreB: 15, winner: 1 }],
  winner: null,
  last_update: null,
  save: jest.fn().mockImplementation(function(this: any) { return Promise.resolve(this); }),
};

jest.mock('../models/Match', () => ({
  Match: {
    findById: jest.fn(),
  },
}));

import { MatchService } from '../services/match.service';
import { Match } from '../models/Match';

describe('MatchService.abandonMatch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMatch.status = 'live';
    mockMatch.winner = null;
    mockMatch.last_update = null;
    mockMatch.save.mockImplementation(function(this: any) { return Promise.resolve(this); });
    (Match.findById as jest.Mock).mockResolvedValue(mockMatch);
  });

  it('sets status to abandoned and does not set a winner', async () => {
    const result = await MatchService.abandonMatch('matchid1');
    expect(result.status).toBe('abandoned');
    expect(result.winner).toBeNull();
  });

  it('sets last_update', async () => {
    const before = Date.now();
    const result = await MatchService.abandonMatch('matchid1');
    expect(result.last_update?.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('throws if match not found', async () => {
    (Match.findById as jest.Mock).mockResolvedValue(null);
    await expect(MatchService.abandonMatch('bad-id')).rejects.toThrow('Match not found');
  });

  it('throws if already completed', async () => {
    mockMatch.status = 'completed';
    await expect(MatchService.abandonMatch('matchid1')).rejects.toThrow('Match is already completed');
  });

  it('throws if already abandoned', async () => {
    mockMatch.status = 'abandoned';
    await expect(MatchService.abandonMatch('matchid1')).rejects.toThrow('Match is already abandoned');
  });

  it('throws if match is not live (scheduled)', async () => {
    mockMatch.status = 'scheduled';
    await expect(MatchService.abandonMatch('matchid1')).rejects.toThrow('Match has not started');
  });

  it('preserves existing scores and game_scores', async () => {
    const result = await MatchService.abandonMatch('matchid1');
    expect(result.sets_won).toEqual([1, 0]);
    expect(result.current_score).toEqual([15, 10]);
    expect(result.game_scores).toHaveLength(1);
  });
});
