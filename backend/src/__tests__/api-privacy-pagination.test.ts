import {
  SENSITIVE_KEYS,
  stripSensitiveDeep,
  toMatchSummary,
  toPublicMatchDetail,
  toPublicParticipant,
  toPublicPlayer,
  toPublicPlayerSummary,
  toPublicTournamentSummary,
} from '../utils/publicDto';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildPaginatedResponse,
  parsePagination,
} from '../utils/pagination';
import {
  broadcastMatchComplete,
  broadcastMatchCreated,
  broadcastMatchEvent,
  broadcastScoreUpdate,
} from '../sockets/match.socket';

/** Recursively collects every key path whose key matches a sensitive field. */
function findSensitiveKeys(value: any, path = ''): string[] {
  const hits: string[] = [];
  if (value === null || value === undefined || typeof value !== 'object') return hits;
  if (value instanceof Date) return hits;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      hits.push(...findSensitiveKeys(item, `${path}[${idx}]`));
    });
    return hits;
  }
  for (const [k, v] of Object.entries(value)) {
    const keyPath = path ? `${path}.${k}` : k;
    if (SENSITIVE_KEYS.has(k)) hits.push(keyPath);
    hits.push(...findSensitiveKeys(v, keyPath));
  }
  return hits;
}

describe('Public DTOs & PII protection', () => {
  const legacyUser = {
    _id: '64a1f0b2c3d4e5f60718293a',
    name: 'Synthetic Player',
    smashId: 'SMA260001',
    email: 'secret-player@example.test',
    mobile: '9999900001',
    age: 17,
    emailVerified: true,
    tokenVersion: 4,
    blockedUsers: ['64a1f0b2c3d4e5f607182999'],
    password: 'hashed-password',
    state: 'Telangana',
    district: 'Hyderabad',
    rankingPoints: 120,
    matchesPlayed: 10,
    matchesWon: 7,
    matchesLost: 3,
    followers: ['u1', 'u2'],
    following: ['u3'],
    isPublic: true,
    __v: 2,
  };

  const legacyMatch = {
    _id: '64a1f0b2c3d4e5f60718294b',
    name: 'Friendly Singles',
    match_type: 'singles',
    category: 'friendly',
    status: 'live',
    current_score: [14, 12],
    sets_won: [1, 0],
    total_sets: 3,
    current_game: 2,
    serving: 1,
    scoreVersion: 27,
    processedKeys: Array.from({ length: 50 }, (_, i) => `req-key-${i}`),
    players: {
      p1: { id: 'u1', name: 'Player One', email: 'p1@example.test', mobile: '9000000001', phone: '9000000001' },
      p2: { id: 'u2', name: 'Player Two', email: 'p2@example.test', mobile: '9000000002', phone: '9000000002' },
    },
    events: Array.from({ length: 80 }, (_, i) => ({
      type: 'point',
      side: i % 2 === 0 ? 1 : 2,
      action: i % 4 === 0 ? 'smash' : 'point',
      score: [Math.floor(i / 2), Math.floor(i / 2)],
      game: 1,
      email: 'leaked-event@example.test',
      timestamp: new Date('2026-12-01T10:00:00Z'),
    })),
    audit_log: Array.from({ length: 25 }, (_, i) => ({
      actionType: 'score',
      performedBy: '64a1f0b2c3d4e5f60718293a',
      performedByName: 'Official',
      reason: `Action ${i}`,
      timestamp: new Date('2026-12-01T10:00:00Z'),
    })),
    scorer_history: [{ userId: 'u1', userName: 'Ref', assignedAt: new Date() }],
    penalties: [
      {
        _id: 'pen1',
        type: 'warning',
        side: 1,
        player: 'Player One',
        reason: 'Delay',
        official: 'Referee A',
        officialId: 'ref-id-secret',
        pointAwarded: false,
        game: 1,
        timestamp: new Date(),
      },
    ],
    breaks: [],
    createdBy: { _id: '64a1f0b2c3d4e5f60718293a', email: 'creator@example.test', name: 'Creator' },
    scorerId: { _id: '64a1f0b2c3d4e5f60718293a', email: 'scorer@example.test' },
    scorerName: 'Official',
    createdAt: new Date('2026-12-01T09:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
  };

  test('toPublicPlayer returns strict allowlist with zero sensitive keys', () => {
    const dto = toPublicPlayer(legacyUser);
    expect(dto).not.toBeNull();
    expect(findSensitiveKeys(dto)).toEqual([]);
    expect(dto?.name).toBe('Synthetic Player');
    expect(dto?.followersCount).toBe(2);
    expect(dto?.followingCount).toBe(1);
    expect((dto as any).email).toBeUndefined();
    expect((dto as any).mobile).toBeUndefined();
    expect((dto as any).age).toBeUndefined();
    expect((dto as any).blockedUsers).toBeUndefined();
  });

  test('toPublicPlayerSummary strips all sensitive fields', () => {
    const dto = toPublicPlayerSummary(legacyUser);
    expect(findSensitiveKeys(dto)).toEqual([]);
    expect(dto?.smashId).toBe('SMA260001');
  });

  test('toMatchSummary excludes events, audit_log, processedKeys, and nested player emails/phones', () => {
    const summary = toMatchSummary(legacyMatch);
    expect(findSensitiveKeys(summary)).toEqual([]);
    expect((summary as any).events).toBeUndefined();
    expect((summary as any).audit_log).toBeUndefined();
    expect((summary as any).processedKeys).toBeUndefined();
    expect((summary as any).scorer_history).toBeUndefined();
    expect((summary as any).penalties).toBeUndefined();
    expect(summary?.createdBy).toBe('64a1f0b2c3d4e5f60718293a');
    expect(summary?.scorerId).toBe('64a1f0b2c3d4e5f60718293a');
    expect(summary?.players.p1.name).toBe('Player One');
    expect(summary?.players.p1.email).toBeUndefined();
    expect(summary?.players.p1.phone).toBeUndefined();
    expect(summary?.players.p2.mobile).toBeUndefined();
  });

  test('toMatchSummary cuts match listing payload size dramatically (>75%)', () => {
    const rawList = Array.from({ length: 20 }, (_, i) => ({ ...legacyMatch, _id: `m-${i}` }));
    const summaryList = rawList.map((m) => toMatchSummary(m));
    const rawBytes = Buffer.byteLength(JSON.stringify(rawList), 'utf8');
    const summaryBytes = Buffer.byteLength(JSON.stringify(summaryList), 'utf8');
    const reductionPct = Math.round(((rawBytes - summaryBytes) / rawBytes) * 100);
    expect(rawBytes).toBeGreaterThan(summaryBytes);
    expect(reductionPct).toBeGreaterThanOrEqual(75);
  });

  test('toPublicMatchDetail excludes audit_log, processedKeys, scorer_history, and officialId while keeping events', () => {
    const detail = toPublicMatchDetail(legacyMatch);
    expect(findSensitiveKeys(detail)).toEqual([]);
    expect(Array.isArray(detail?.events)).toBe(true);
    expect(detail?.events).toHaveLength(80);
    expect((detail?.penalties[0] as any).officialId).toBeUndefined();
    expect((detail as any).audit_log).toBeUndefined();
    expect((detail as any).processedKeys).toBeUndefined();
  });

  test('toPublicParticipant strips phone/partner_phone/email for public callers and allows phone only when authorized', () => {
    const rawParticipant = {
      _id: 'p1',
      tournament_id: 't1',
      name: 'Alice',
      smash_id: 'SMA260002',
      phone: '9888877777',
      partner_name: 'Bob',
      partner_phone: '9888866666',
      email: 'alice@example.test',
      status: 'accepted',
    };
    const publicDto = toPublicParticipant(rawParticipant, false);
    expect(findSensitiveKeys(publicDto)).toEqual([]);
    expect((publicDto as any).phone).toBeUndefined();
    expect((publicDto as any).partner_phone).toBeUndefined();
    expect((publicDto as any).email).toBeUndefined();

    const organizerDto = toPublicParticipant(rawParticipant, true);
    expect((organizerDto as any).phone).toBe('9888877777');
    expect((organizerDto as any).partner_phone).toBe('9888866666');
    expect((organizerDto as any).email).toBeUndefined();
  });

  test('toPublicTournamentSummary strips bracket/internal fields and converts IDs cleanly', () => {
    const dto = toPublicTournamentSummary({
      _id: 't1',
      name: 'Open 2K27',
      status: 'registration_open',
      creatorId: { _id: 'owner1', email: 'owner@example.test' },
      bracket: [{ round: 1 }],
      participantCount: 12,
      matchCount: 6,
    });
    expect(findSensitiveKeys(dto)).toEqual([]);
    expect(dto?.creatorId).toBe('owner1');
    expect((dto as any).bracket).toBeUndefined();
    expect(dto?.participantCount).toBe(12);
  });

  test('stripSensitiveDeep preserves Dates and handles nested arrays', () => {
    const now = new Date('2026-12-24T00:00:00Z');
    const clean = stripSensitiveDeep({
      createdAt: now,
      nested: [{ name: 'A', email: 'a@b.com', otp: '123456' }],
    });
    expect(clean.createdAt).toBe(now);
    expect(clean.nested[0]).toEqual({ name: 'A' });
  });
});

describe('Pagination parser & envelope', () => {
  test('uses defaults when omitted (page=1, limit=20)', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: DEFAULT_PAGE_SIZE, skip: 0 });
  });

  test('computes skip and clamps limit to MAX_PAGE_SIZE (100)', () => {
    expect(parsePagination({ page: '3', limit: '500' })).toEqual({
      page: 3,
      limit: MAX_PAGE_SIZE,
      skip: 200,
    });
  });

  test('accepts pageSize alias', () => {
    expect(parsePagination({ page: '2', pageSize: '15' })).toEqual({
      page: 2,
      limit: 15,
      skip: 15,
    });
  });

  test.each([
    { page: '0' },
    { page: '-1' },
    { page: 'abc' },
    { page: '1.5' },
    { limit: '0' },
    { limit: '-10' },
    { limit: 'xyz' },
  ])('rejects invalid pagination params %j with HTTP 400', (query) => {
    expect(() => parsePagination(query)).toThrow();
    try {
      parsePagination(query);
    } catch (e: any) {
      expect(e.status).toBe(400);
    }
  });

  test('buildPaginatedResponse builds consistent envelope metadata', () => {
    const res = buildPaginatedResponse(['a', 'b'], 45, 2, 20);
    expect(res).toEqual({
      data: ['a', 'b'],
      pagination: { page: 2, limit: 20, total: 45, totalPages: 3, hasMore: true },
    });
    const last = buildPaginatedResponse(['z'], 41, 3, 20);
    expect(last.pagination.hasMore).toBe(false);
  });
});

describe('Socket.IO broadcast privacy', () => {
  function makeMockIo() {
    const emitted: Array<{ room?: string; event: string; payload: any }> = [];
    const io: any = {
      to: (room: string) => ({
        emit: (event: string, payload: any) => emitted.push({ room, event, payload }),
      }),
      emit: (event: string, payload: any) => emitted.push({ event, payload }),
    };
    return { io, emitted };
  }

  test('all Socket.IO helpers strip nested email, phone, and audit_log payloads', () => {
    const { io, emitted } = makeMockIo();
    const dirtyMatch = {
      _id: 'm1',
      name: 'Live Match',
      status: 'live',
      players: { p1: { name: 'A', email: 'a@example.test', mobile: '9999999999' } },
      audit_log: [{ actionType: 'score' }],
      processedKeys: ['k1'],
    };

    broadcastScoreUpdate(io, 'm1', dirtyMatch);
    broadcastMatchComplete(io, dirtyMatch);
    broadcastMatchCreated(io, dirtyMatch);
    broadcastMatchEvent(io, 'm1', 'match:penalty', dirtyMatch);

    expect(emitted.length).toBeGreaterThanOrEqual(7);
    for (const entry of emitted) {
      expect(findSensitiveKeys(entry.payload)).toEqual([]);
    }
  });
});
