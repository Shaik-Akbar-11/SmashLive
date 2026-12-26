import {
  computeMatchCapabilities,
  toMatchSummary,
  toPublicMatchDetail,
} from '../utils/publicDto';
import { matchOwner } from '../middlewares/owner.middleware';
import { Match } from '../models/Match';

jest.mock('../models/Match', () => ({
  Match: {
    findById: jest.fn(),
  },
}));

describe('computeMatchCapabilities & scoring authorization', () => {
  const baseLiveMatch = {
    _id: 'match-1',
    name: 'District Finals',
    status: 'live',
    createdBy: 'creator-1',
    organizerId: 'organizer-1',
    scorerId: 'scorer-1',
    playerIds: ['player-1', 'player-2'],
    players: {
      p1: { name: 'Player One', email: 'p1@secret.test' },
      p2: { name: 'Player Two', email: 'p2@secret.test' },
    },
    current_score: [12, 10],
    sets_won: [1, 0],
    current_game: 2,
  };

  it('denies all write capabilities for anonymous visitors', () => {
    const caps = computeMatchCapabilities(baseLiveMatch);
    expect(caps).toEqual({
      canView: true,
      canScore: false,
      canManage: false,
      canStartMatch: false,
      canPerformToss: false,
      canDelete: false,
    });
  });

  it('denies scoring for spectators and unrelated signed-in users', () => {
    const caps = computeMatchCapabilities(baseLiveMatch, 'spectator-99', 'player');
    expect(caps.canView).toBe(true);
    expect(caps.canScore).toBe(false);
    expect(caps.canManage).toBe(false);
    expect(caps.canStartMatch).toBe(false);
    expect(caps.canPerformToss).toBe(false);
    expect(caps.canDelete).toBe(false);
  });

  it('denies scoring for match participants without creator/scorer/organizer permission', () => {
    const caps = computeMatchCapabilities(baseLiveMatch, 'player-1', 'player');
    expect(caps.canScore).toBe(false);
    expect(caps.canManage).toBe(false);
    expect(caps.canStartMatch).toBe(false);
    expect(caps.canDelete).toBe(false);
  });

  it('allows scoring and management for creator, organizer, and admin on live matches', () => {
    for (const [uid, role] of [
      ['creator-1', 'player'],
      ['organizer-1', 'player'],
      ['admin-1', 'admin'],
    ] as const) {
      const caps = computeMatchCapabilities(baseLiveMatch, uid, role);
      expect(caps.canScore).toBe(true);
      expect(caps.canManage).toBe(true);
      // Already live — cannot start or redo toss
      expect(caps.canStartMatch).toBe(false);
      expect(caps.canPerformToss).toBe(false);
    }
  });

  it('allows scoring but not management/delete for assigned scorer', () => {
    const caps = computeMatchCapabilities(baseLiveMatch, 'scorer-1', 'player');
    expect(caps.canScore).toBe(true);
    expect(caps.canManage).toBe(false);
    expect(caps.canDelete).toBe(false);
  });

  it('denies scoring for unrelated referees on owned matches', () => {
    const caps = computeMatchCapabilities(baseLiveMatch, 'referee-77', 'referee');
    expect(caps.canScore).toBe(false);
    expect(caps.canManage).toBe(false);
    expect(caps.canStartMatch).toBe(false);
  });

  it('allows referees to score legacy ownerless matches', () => {
    const legacyMatch = {
      ...baseLiveMatch,
      createdBy: undefined,
      organizerId: undefined,
      scorerId: undefined,
    };
    const refCaps = computeMatchCapabilities(legacyMatch, 'referee-77', 'referee');
    expect(refCaps.canScore).toBe(true);
    const playerCaps = computeMatchCapabilities(legacyMatch, 'player-1', 'player');
    expect(playerCaps.canScore).toBe(false);
  });

  it('supports populated ObjectId-style owner objects', () => {
    const populatedMatch = {
      ...baseLiveMatch,
      createdBy: { _id: 'creator-1', name: 'Creator' },
      organizerId: { _id: 'organizer-1', name: 'Organizer' },
      scorerId: { _id: 'scorer-1', name: 'Scorer' },
    };
    expect(computeMatchCapabilities(populatedMatch, 'creator-1', 'player').canScore).toBe(true);
    expect(computeMatchCapabilities(populatedMatch, 'organizer-1', 'player').canScore).toBe(true);
    expect(computeMatchCapabilities(populatedMatch, 'scorer-1', 'player').canScore).toBe(true);
    expect(computeMatchCapabilities(populatedMatch, 'stranger-1', 'player').canScore).toBe(false);
  });

  it('blocks scoring and starting while invitation_pending', () => {
    const pendingMatch = {
      ...baseLiveMatch,
      status: 'invitation_pending',
      requiresInvitations: true,
    };
    const caps = computeMatchCapabilities(pendingMatch, 'creator-1', 'player');
    expect(caps.canScore).toBe(false);
    expect(caps.canStartMatch).toBe(false);
    expect(caps.canPerformToss).toBe(false);
    expect(caps.canManage).toBe(true);
  });

  it('blocks scoring, start, toss, and delete for all terminal statuses', () => {
    const terminalStatuses = [
      'completed',
      'verified',
      'cancelled',
      'abandoned',
      'walkover',
      'retired',
      'disqualified',
    ];
    for (const status of terminalStatuses) {
      const m = { ...baseLiveMatch, status };
      const caps = computeMatchCapabilities(m, 'creator-1', 'player');
      expect(caps.canScore).toBe(false);
      expect(caps.canStartMatch).toBe(false);
      expect(caps.canPerformToss).toBe(false);
      expect(caps.canDelete).toBe(false);
    }
  });

  it('enables start and toss for creator on scheduled matches without blocking invitations', () => {
    const scheduled = { ...baseLiveMatch, status: 'scheduled' };
    const creatorCaps = computeMatchCapabilities(scheduled, 'creator-1', 'player');
    expect(creatorCaps.canScore).toBe(true);
    expect(creatorCaps.canStartMatch).toBe(true);
    expect(creatorCaps.canPerformToss).toBe(true);
    expect(creatorCaps.canDelete).toBe(true);

    const viewerCaps = computeMatchCapabilities(scheduled, 'player-1', 'player');
    expect(viewerCaps.canScore).toBe(false);
    expect(viewerCaps.canStartMatch).toBe(false);
    expect(viewerCaps.canDelete).toBe(false);
  });

  it('attaches capabilities on DTO serializers when viewerUserId is provided and strips emails', () => {
    const summaryAnon = toMatchSummary(baseLiveMatch) as any;
    expect(summaryAnon.capabilities).toBeUndefined();
    expect(JSON.stringify(summaryAnon)).not.toContain('p1@secret.test');

    const summaryCreator = toMatchSummary(baseLiveMatch, 'creator-1', 'player') as any;
    expect(summaryCreator.capabilities?.canScore).toBe(true);
    expect(JSON.stringify(summaryCreator)).not.toContain('p1@secret.test');

    const detailSpectator = toPublicMatchDetail(baseLiveMatch, 'spectator-1', 'player') as any;
    expect(detailSpectator.capabilities?.canScore).toBe(false);
    expect(JSON.stringify(detailSpectator)).not.toContain('p2@secret.test');
  });

  describe('matchOwner middleware alignment', () => {
    const mockRes = () => {
      const res: any = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('rejects unrelated referee on an owned match with 403', async () => {
      (Match.findById as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue(baseLiveMatch),
      });
      const req: any = { params: { id: 'match-1' }, user: { _id: 'ref-99', role: 'referee' } };
      const res = mockRes();
      const next = jest.fn();

      await matchOwner(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('allows referee on a legacy ownerless match', async () => {
      (Match.findById as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue({ ...baseLiveMatch, createdBy: null, organizerId: null }),
      });
      const req: any = { params: { id: 'match-1' }, user: { _id: 'ref-99', role: 'referee' } };
      const res = mockRes();
      const next = jest.fn();

      await matchOwner(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('allows assigned scorer and creator on an owned match', async () => {
      for (const uid of ['scorer-1', 'creator-1']) {
        (Match.findById as jest.Mock).mockReturnValue({
          lean: jest.fn().mockResolvedValue(baseLiveMatch),
        });
        const req: any = { params: { id: 'match-1' }, user: { _id: uid, role: 'player' } };
        const res = mockRes();
        const next = jest.fn();

        await matchOwner(req, res, next);
        expect(next).toHaveBeenCalledTimes(1);
      }
    });
  });
});
