/**
 * Match Control Center — backend service tests.
 * Tests scoring, penalties, scorer transfer, breaks, court management,
 * match outcomes (walkover, retirement, disqualification, abandonment),
 * audit log, and permission guards.
 *
 * Uses jest.mock — no real database required.
 */

// ── Shared mock match factory ────────────────────────────────────────────────

function makeMatch(overrides: Partial<any> = {}): any {
  const m: any = {
    _id:          'match1',
    status:       'live',
    current_score:[0, 0],
    sets_won:     [0, 0],
    game_scores:  [],
    current_game: 1,
    serving:      1,
    total_sets:   3,
    game_points:  21,
    short_game:   false,
    winner:       null,
    outcome:      null,
    court:        'Court 1',
    endsFlipped:  false,
    events:       [],
    audit_log:    [],
    penalties:    [],
    breaks:       [],
    scorer_history:[],
    activeBreak:  null,
    scorerId:     null,
    scorerName:   null,
    last_update:  null,
    ...overrides,
  };
  m.save = jest.fn().mockImplementation(function(this: any) { return Promise.resolve(this); });
  return m;
}

jest.mock('../models/Match', () => ({
  Match: { findById: jest.fn() },
}));

import { MatchService } from '../services/match.service';
import { Match } from '../models/Match';

const mockFindById = Match.findById as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

// ════════════════════════════════════════════════════════════════════════════
// 1. Normal singles scoring
// ════════════════════════════════════════════════════════════════════════════
describe('scorePoint — singles', () => {
  it('increments the correct side score', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    const { match } = await MatchService.scorePoint('match1', 1, 'point');
    expect((match.current_score as number[])[0]).toBe(1);
    expect((match.current_score as number[])[1]).toBe(0);
  });

  it('records a point event in events array', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    await MatchService.scorePoint('match1', 2, 'smash');
    expect(m.events.length).toBe(1);
    expect(m.events[0].type).toBe('point');
    expect(m.events[0].side).toBe(2);
    expect(m.events[0].action).toBe('smash');
  });

  it('records a score audit entry', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    await MatchService.scorePoint('match1', 1, 'point', 'user1', 'Alice');
    const audit = m.audit_log.find((a: any) => a.actionType === 'score');
    expect(audit).toBeTruthy();
    expect(audit.performedByName).toBe('Alice');
  });

  it('sets serving to the scoring side', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    await MatchService.scorePoint('match1', 2, 'point');
    expect(m.serving).toBe(2);
  });

  it('throws for completed match', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.scorePoint('match1', 1)).rejects.toThrow('Cannot score a completed match');
  });

  it('throws for paused match', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'paused' }));
    await expect(MatchService.scorePoint('match1', 1)).rejects.toThrow('Match is paused');
  });

  it('throws for abandoned match', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'abandoned' }));
    await expect(MatchService.scorePoint('match1', 1)).rejects.toThrow('Cannot score an abandoned match');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 2. Best-of-3 game completion
// ════════════════════════════════════════════════════════════════════════════
describe('scorePoint — game and match completion', () => {
  it('completes a game when side reaches 21-19', async () => {
    const m = makeMatch({ current_score: [20, 19] });
    mockFindById.mockResolvedValue(m);

    const { gameCompleted, matchCompleted } = await MatchService.scorePoint('match1', 1);
    expect(gameCompleted).toBe(true);
    expect(matchCompleted).toBe(false);
    expect(m.game_scores.length).toBe(1);
    expect(m.game_scores[0].winner).toBe(1);
  });

  it('completes the match when a side wins 2 games (best of 3)', async () => {
    const m = makeMatch({
      current_score: [20, 15],
      sets_won:  [1, 0],
      current_game: 2,
      game_scores: [{ scoreA: 21, scoreB: 15, winner: 1 }],
    });
    mockFindById.mockResolvedValue(m);

    const { matchCompleted } = await MatchService.scorePoint('match1', 1);
    expect(matchCompleted).toBe(true);
    expect(m.status).toBe('completed');
    expect(m.winner).toBe(1);
    expect((m as any).outcome).toBe('normal');
  });

  it('applies deuce rule at 20-20 (must win by 2)', async () => {
    const m = makeMatch({ current_score: [20, 20] });
    mockFindById.mockResolvedValue(m);

    const { gameCompleted } = await MatchService.scorePoint('match1', 1);
    expect(gameCompleted).toBe(false); // 21-20 is not over
  });

  it('caps at 30 — side 2 wins at 29-30', async () => {
    const m = makeMatch({ current_score: [29, 29] });
    mockFindById.mockResolvedValue(m);

    const { gameCompleted } = await MatchService.scorePoint('match1', 2);
    expect(gameCompleted).toBe(true);
    expect(m.game_scores[0].winner).toBe(2);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 3. Undo
// ════════════════════════════════════════════════════════════════════════════
describe('undoPoint', () => {
  it('removes the last point event and restores score', async () => {
    const m = makeMatch({
      current_score: [3, 1],
      events: [
        { type: 'point', side: 1, score: [1, 0], game: 1, timestamp: new Date('2024-01-01T00:00:01Z') },
        { type: 'point', side: 2, score: [1, 1], game: 1, timestamp: new Date('2024-01-01T00:00:02Z') },
        { type: 'point', side: 1, score: [2, 1], game: 1, timestamp: new Date('2024-01-01T00:00:03Z') },
        { type: 'point', side: 1, score: [3, 1], game: 1, timestamp: new Date('2024-01-01T00:00:04Z') },
      ],
    });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.undoPoint('match1');
    expect((result.current_score as number[])[0]).toBe(2);
    expect((result.current_score as number[])[1]).toBe(1);
  });

  it('throws when no points to undo', async () => {
    const m = makeMatch({ events: [] });
    mockFindById.mockResolvedValue(m);
    await expect(MatchService.undoPoint('match1')).rejects.toThrow('No points to undo');
  });

  it('records undo in audit log', async () => {
    const m = makeMatch({
      current_score: [1, 0],
      events: [{ type: 'point', side: 1, score: [1, 0], game: 1, timestamp: new Date() }],
    });
    mockFindById.mockResolvedValue(m);

    await MatchService.undoPoint('match1', 'user1', 'Bob');
    const audit = m.audit_log.find((a: any) => a.actionType === 'undo');
    expect(audit).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 4. Manual score correction
// ════════════════════════════════════════════════════════════════════════════
describe('correctScore', () => {
  it('sets the current game score to specified values', async () => {
    const m = makeMatch({ current_score: [5, 3] });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.correctScore('match1', 7, 4, 'Official correction');
    expect((result.current_score as number[])[0]).toBe(7);
    expect((result.current_score as number[])[1]).toBe(4);
  });

  it('records correction in audit log with reason', async () => {
    const m = makeMatch({ current_score: [5, 3] });
    mockFindById.mockResolvedValue(m);

    await MatchService.correctScore('match1', 6, 3, 'Score sheet error', 'user1', 'Ref');
    const audit = m.audit_log.find((a: any) => a.actionType === 'score_correction');
    expect(audit.reason).toBe('Score sheet error');
    expect(audit.performedByName).toBe('Ref');
  });

  it('rejects negative scores', async () => {
    mockFindById.mockResolvedValue(makeMatch());
    await expect(MatchService.correctScore('match1', -1, 0, 'test')).rejects.toThrow('non-negative');
  });

  it('rejects correction on non-active match', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.correctScore('match1', 5, 3, 'test')).rejects.toThrow('active match');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 5. Penalty handling
// ════════════════════════════════════════════════════════════════════════════
describe('addPenalty', () => {
  it('records a service fault without awarding a point', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    const { penalty, match } = await MatchService.addPenalty('match1', {
      type: 'fault', side: 1, reason: 'Service motion error', pointAwarded: false,
    });

    expect(penalty.type).toBe('fault');
    expect(penalty.pointAwarded).toBe(false);
    // Score unchanged
    expect((match.current_score as number[])[0]).toBe(0);
    expect((match.current_score as number[])[1]).toBe(0);
  });

  it('awards a penalty point to the opponent when mandated', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    const { match } = await MatchService.addPenalty('match1', {
      type: 'point_penalty', side: 1, reason: 'Second warning under Law 16.4', pointAwarded: true,
    });

    // Point awarded to side 2 (opponent)
    expect((match.current_score as number[])[1]).toBe(1);
  });

  it('records penalty in audit log', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    await MatchService.addPenalty('match1', { type: 'warning', side: 2, reason: 'Conduct', pointAwarded: false });
    expect(m.audit_log.some((a: any) => a.actionType === 'penalty_warning')).toBe(true);
  });

  it('records a misconduct without awarding a point', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    const { penalty } = await MatchService.addPenalty('match1', {
      type: 'misconduct', side: 2, reason: 'Verbal abuse', pointAwarded: false,
    });
    expect(penalty.type).toBe('misconduct');
    expect((m.current_score as number[])[0]).toBe(0); // No point
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 6. Scorer transfer
// ════════════════════════════════════════════════════════════════════════════
describe('transferScorer', () => {
  const NEW_SCORER_ID = '507f1f77bcf86cd799439011';
  const SECOND_SCORER_ID = '507f1f77bcf86cd799439012';

  it('updates scorerId and scorerName', async () => {
    const m = makeMatch({ scorerId: 'oldUser', scorerName: 'Old Scorer' });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.transferScorer('match1', NEW_SCORER_ID, 'New Scorer', 'admin1', 'Admin');
    expect((result as any).scorerId).toBe(NEW_SCORER_ID);
    expect((result as any).scorerName).toBe('New Scorer');
  });

  it('appends to scorer_history', async () => {
    const m = makeMatch({ scorer_history: [] });
    mockFindById.mockResolvedValue(m);

    await MatchService.transferScorer('match1', SECOND_SCORER_ID, 'Jane', 'creator', 'Creator');
    expect(m.scorer_history.length).toBe(1);
    expect(m.scorer_history[0].userName).toBe('Jane');
    expect(m.scorer_history[0].assignedByName).toBe('Creator');
  });

  it('records scorer_change in audit log', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    await MatchService.transferScorer('match1', SECOND_SCORER_ID, 'User2');
    expect(m.audit_log.some((a: any) => a.actionType === 'scorer_change')).toBe(true);
  });

  it('rejects non-ObjectId scorerId', async () => {
    await expect(MatchService.transferScorer('match1', 'not-an-id', 'Bad'))
      .rejects.toThrow('Invalid scorer ID');
  });

  it('completes game when penalty point hits game point', async () => {
    const m = makeMatch({ status: 'live', current_score: [20, 10], sets_won: [0, 0], game_scores: [] });
    mockFindById.mockResolvedValue(m);

    const { match } = await MatchService.addPenalty('match1', { type: 'point_penalty', side: 2, pointAwarded: true }, 'u1', 'Umpire');
    expect(match.sets_won).toEqual([1, 0]);
    expect(match.current_game).toBe(2);
    expect(match.current_score).toEqual([0, 0]);
  });

  it('blocks transitions out of terminal states', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'abandoned' }));
    await expect(MatchService.startMatch('match1')).rejects.toThrow(/abandoned/i);

    mockFindById.mockResolvedValue(makeMatch({ status: 'retired' }));
    await expect(MatchService.declareWalkover('match1', 1)).rejects.toThrow(/retired/i);

    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.updateSettings('match1', { game_points: 15 })).rejects.toThrow(/concluded/i);
  });

  it('deduplicates repeated scorePoint calls with the same idempotencyKey', async () => {
    const m = makeMatch({ status: 'live', current_score: [5, 5], scoreVersion: 2, processedKeys: [] });
    mockFindById.mockResolvedValue(m);

    const first = await MatchService.scorePoint('match1', 1, 'smash', 'u1', 'Umpire', { idempotencyKey: 'tap-abc-1' });
    expect(first.duplicate).toBe(false);
    expect(first.match.current_score).toEqual([6, 5]);
    expect((first.match as any).scoreVersion).toBe(3);

    const second = await MatchService.scorePoint('match1', 1, 'smash', 'u1', 'Umpire', { idempotencyKey: 'tap-abc-1' });
    expect(second.duplicate).toBe(true);
    expect(second.match.current_score).toEqual([6, 5]);
    expect((second.match as any).scoreVersion).toBe(3);
  });

  it('rejects stale expectedVersion with 409 conflict', async () => {
    const m = makeMatch({ status: 'live', current_score: [10, 10], scoreVersion: 7 });
    mockFindById.mockResolvedValue(m);

    await expect(
      MatchService.scorePoint('match1', 2, 'net', 'u1', 'Umpire', { expectedVersion: 6 })
    ).rejects.toMatchObject({ status: 409 });
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 7. Break / interval management
// ════════════════════════════════════════════════════════════════════════════
describe('break management', () => {
  it('sets status to paused and records break', async () => {
    const m = makeMatch({ status: 'live', activeBreak: null });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.startBreak('match1', 'interval', 'Mid-game interval');
    expect(result.status).toBe('paused');
    expect(m.breaks.length).toBe(1);
    expect(m.breaks[0].type).toBe('interval');
  });

  it('throws if match is not live when starting break', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.startBreak('match1', 'interval')).rejects.toThrow('live');
  });

  it('throws if a break is already active', async () => {
    const m = makeMatch({ status: 'live', activeBreak: { type: 'interval', active: true } });
    mockFindById.mockResolvedValue(m);
    await expect(MatchService.startBreak('match1', 'timeout')).rejects.toThrow('already in progress');
  });

  it('resumes match and clears activeBreak on endBreak', async () => {
    const breakEntry: any = { type: 'interval', startedAt: new Date(), active: true };
    const m = makeMatch({ status: 'paused', activeBreak: breakEntry, breaks: [breakEntry] });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.endBreak('match1');
    expect(result.status).toBe('live');
    expect((result as any).activeBreak).toBeNull();
  });

  it('throws endBreak when match is not paused', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'live', activeBreak: null }));
    await expect(MatchService.endBreak('match1')).rejects.toThrow('not paused');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 8. Court and ends management
// ════════════════════════════════════════════════════════════════════════════
describe('court management', () => {
  it('updates court field and records audit', async () => {
    const m = makeMatch({ court: 'Court 1' });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.changeCourt('match1', 'Court 5', 'Reallocation', 'admin', 'Admin');
    expect(result.court).toBe('Court 5');
    expect(m.audit_log.some((a: any) => a.actionType === 'court_change')).toBe(true);
  });

  it('toggles endsFlipped on changeEnds', async () => {
    const m = makeMatch({ endsFlipped: false });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.changeEnds('match1', 'Deciding game');
    expect((result as any).endsFlipped).toBe(true);
  });

  it('records ends_change in audit log', async () => {
    const m = makeMatch({ endsFlipped: true });
    mockFindById.mockResolvedValue(m);

    await MatchService.changeEnds('match1', 'Manual correction', 'ref1', 'Referee');
    expect(m.audit_log.some((a: any) => a.actionType === 'ends_change')).toBe(true);
  });

  it('throws changeEnds on non-active match', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.changeEnds('match1')).rejects.toThrow('active match');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 9. Walkover
// ════════════════════════════════════════════════════════════════════════════
describe('declareWalkover', () => {
  it('sets status to walkover with correct winner', async () => {
    const m = makeMatch({ status: 'scheduled' });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.declareWalkover('match1', 2, 'No show');
    expect(result.status).toBe('walkover');
    expect(result.winner).toBe(2);
    expect((result as any).outcome).toBe('walkover');
  });

  it('throws for already-completed match', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.declareWalkover('match1', 1)).rejects.toThrow('walkover');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 10. Retirement
// ════════════════════════════════════════════════════════════════════════════
describe('recordRetirement', () => {
  it('sets status to retired, winner is the opposing side', async () => {
    const m = makeMatch({ status: 'live' });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.recordRetirement('match1', 1, 'Injury');
    expect(result.status).toBe('retired');
    expect(result.winner).toBe(2); // side 2 wins when side 1 retires
    expect((result as any).outcome).toBe('retirement');
  });

  it('throws if match is not active', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.recordRetirement('match1', 1)).rejects.toThrow('not active');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 11. Disqualification
// ════════════════════════════════════════════════════════════════════════════
describe('recordDisqualification', () => {
  it('sets status to disqualified, winner is the opposing side', async () => {
    const m = makeMatch({ status: 'live' });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.recordDisqualification('match1', 2, 'Misconduct');
    expect(result.status).toBe('disqualified');
    expect(result.winner).toBe(1);
    expect((result as any).outcome).toBe('disqualification');
  });

  it('records audit entry', async () => {
    const m = makeMatch();
    mockFindById.mockResolvedValue(m);

    await MatchService.recordDisqualification('match1', 1, 'Drug test', 'ref', 'Ref');
    expect(m.audit_log.some((a: any) => a.actionType === 'disqualification')).toBe(true);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 12. Abandonment
// ════════════════════════════════════════════════════════════════════════════
describe('abandonMatch', () => {
  it('sets status to abandoned without a winner', async () => {
    const m = makeMatch({ status: 'live' });
    mockFindById.mockResolvedValue(m);

    const result = await MatchService.abandonMatch('match1', 'Weather');
    expect(result.status).toBe('abandoned');
    expect(result.winner).toBeNull();
    expect((result as any).outcome).toBe('abandoned');
  });

  it('throws if already completed', async () => {
    mockFindById.mockResolvedValue(makeMatch({ status: 'completed' }));
    await expect(MatchService.abandonMatch('match1')).rejects.toThrow('already completed');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 13. Audit log completeness
// ════════════════════════════════════════════════════════════════════════════
describe('audit log', () => {
  it('never overwrites previous entries — new entries are appended', async () => {
    const m = makeMatch({
      current_score: [3, 2],
      events: [
        { type: 'point', side: 1, score: [3, 2], game: 1, timestamp: new Date() }
      ],
      audit_log: [
        { actionType: 'score', performedByName: 'Old', timestamp: new Date() }
      ],
    });
    mockFindById.mockResolvedValue(m);

    await MatchService.scorePoint('match1', 1, 'point', 'u', 'User');
    expect(m.audit_log.length).toBe(2);
    expect(m.audit_log[0].performedByName).toBe('Old');
  });
});
