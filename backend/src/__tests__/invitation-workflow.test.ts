import { evaluateMatchReadiness } from '../utils/invitationReadiness';
import { Match } from '../models/Match';
import { MatchInvitation } from '../models/MatchInvitation';
import { MatchService } from '../services/match.service';

const NOW = Date.now();
const FUTURE = new Date(NOW + 24 * 60 * 60 * 1000).toISOString();
const PAST = new Date(NOW - 60_000).toISOString();

describe('Match Invitation & Pre-Toss Confirmation Workflow', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('evaluateMatchReadiness — Singles', () => {
    it('blocks Singles match when creator participates (1/2) until opponent accepts (2/2)', () => {
      const match = {
        _id: 'm1',
        match_type: 'singles',
        status: 'invitation_pending',
        requiresInvitations: true,
        createdBy: 'u1',
        creatorAccepted: true,
        configVersion: 1,
        players: {
          p1: { _id: 'u1', name: 'Akbar' },
          p2: { _id: 'u2', name: 'Rohan' },
        },
      };

      const pending = evaluateMatchReadiness(
        match,
        [{ _id: 'i1', invitedUserId: 'u2', status: 'pending', configVersion: 1, expiresAt: FUTURE }],
        NOW
      );
      expect(pending.readyForToss).toBe(false);
      expect(pending.acceptedCount).toBe(1);
      expect(pending.totalRequired).toBe(2);
      expect(pending.pendingCount).toBe(1);

      const confirmed = evaluateMatchReadiness(
        match,
        [{ _id: 'i1', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE }],
        NOW
      );
      expect(confirmed.readyForToss).toBe(true);
      expect(confirmed.acceptedCount).toBe(2);
      expect(confirmed.totalRequired).toBe(2);
    });

    it('requires BOTH players to accept Singles match when creator is NOT playing', () => {
      const match = {
        _id: 'm2',
        match_type: 'singles',
        status: 'invitation_pending',
        requiresInvitations: true,
        createdBy: 'org',
        creatorAccepted: false,
        configVersion: 1,
        players: {
          p1: { _id: 'u1', name: 'A' },
          p2: { _id: 'u2', name: 'B' },
        },
      };

      const oneAccepted = evaluateMatchReadiness(
        match,
        [
          { _id: 'i1', invitedUserId: 'u1', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i2', invitedUserId: 'u2', status: 'pending', configVersion: 1, expiresAt: FUTURE },
        ],
        NOW
      );
      expect(oneAccepted.readyForToss).toBe(false);
      expect(oneAccepted.acceptedCount).toBe(1);

      const bothAccepted = evaluateMatchReadiness(
        match,
        [
          { _id: 'i1', invitedUserId: 'u1', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i2', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
        ],
        NOW
      );
      expect(bothAccepted.readyForToss).toBe(true);
      expect(bothAccepted.acceptedCount).toBe(2);
    });
  });

  describe('evaluateMatchReadiness — Doubles & Mixed Doubles', () => {
    it('keeps Doubles blocked at 3/4 accepted and unlocks at 4/4', () => {
      const match = {
        _id: 'm3',
        match_type: 'doubles',
        status: 'invitation_pending',
        requiresInvitations: true,
        createdBy: 'u1',
        creatorAccepted: true,
        configVersion: 1,
        players: {
          sideA: [
            { _id: 'u1', name: 'A1' },
            { _id: 'u2', name: 'A2' },
          ],
          sideB: [
            { _id: 'u3', name: 'B1' },
            { _id: 'u4', name: 'B2' },
          ],
        },
      };

      const threeOfFour = evaluateMatchReadiness(
        match,
        [
          { _id: 'i1', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i2', invitedUserId: 'u3', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i3', invitedUserId: 'u4', status: 'pending', configVersion: 1, expiresAt: FUTURE },
        ],
        NOW
      );
      expect(threeOfFour.readyForToss).toBe(false);
      expect(threeOfFour.acceptedCount).toBe(3);
      expect(threeOfFour.totalRequired).toBe(4);

      const allFour = evaluateMatchReadiness(
        match,
        [
          { _id: 'i1', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i2', invitedUserId: 'u3', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i3', invitedUserId: 'u4', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
        ],
        NOW
      );
      expect(allFour.readyForToss).toBe(true);
      expect(allFour.acceptedCount).toBe(4);
    });

    it('requires all 4 players for Mixed Doubles when organizer is not playing', () => {
      const match = {
        _id: 'm4',
        match_type: 'mixed',
        status: 'invitation_pending',
        requiresInvitations: true,
        createdBy: 'org',
        creatorAccepted: false,
        configVersion: 1,
        players: {
          sideA: [{ _id: 'u1', name: 'A1' }, { _id: 'u2', name: 'A2' }],
          sideB: [{ _id: 'u3', name: 'B1' }, { _id: 'u4', name: 'B2' }],
        },
      };
      const res = evaluateMatchReadiness(
        match,
        [
          { _id: 'i1', invitedUserId: 'u1', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i2', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i3', invitedUserId: 'u3', status: 'accepted', configVersion: 1, expiresAt: FUTURE },
          { _id: 'i4', invitedUserId: 'u4', status: 'pending', configVersion: 1, expiresAt: FUTURE },
        ],
        NOW
      );
      expect(res.readyForToss).toBe(false);
      expect(res.totalRequired).toBe(4);
    });
  });

  describe('blocking rules (declined, expired, stale config, cancelled, missing slots)', () => {
    const baseMatch = {
      _id: 'm5',
      match_type: 'singles',
      status: 'invitation_pending',
      requiresInvitations: true,
      createdBy: 'u1',
      creatorAccepted: true,
      configVersion: 1,
      players: { p1: { _id: 'u1', name: 'A' }, p2: { _id: 'u2', name: 'B' } },
    };

    it('blocks declined invitations', () => {
      const res = evaluateMatchReadiness(
        baseMatch,
        [{ _id: 'i1', invitedUserId: 'u2', status: 'declined', configVersion: 1, expiresAt: FUTURE }],
        NOW
      );
      expect(res.readyForToss).toBe(false);
      expect(res.declinedCount).toBe(1);
    });

    it('blocks expired pending invitations', () => {
      const res = evaluateMatchReadiness(
        baseMatch,
        [{ _id: 'i1', invitedUserId: 'u2', status: 'pending', configVersion: 1, expiresAt: PAST }],
        NOW
      );
      expect(res.readyForToss).toBe(false);
      expect(res.expiredCount).toBe(1);
    });

    it('invalidates prior acceptance when match configVersion increments', () => {
      const res = evaluateMatchReadiness(
        { ...baseMatch, configVersion: 2 },
        [{ _id: 'i1', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE }],
        NOW
      );
      expect(res.readyForToss).toBe(false);
      expect(res.pendingCount).toBe(1);
    });

    it('blocks cancelled matches even when invitations were accepted', () => {
      const res = evaluateMatchReadiness(
        { ...baseMatch, status: 'cancelled' },
        [{ _id: 'i1', invitedUserId: 'u2', status: 'accepted', configVersion: 1, expiresAt: FUTURE }],
        NOW
      );
      expect(res.readyForToss).toBe(false);
    });

    it('allows guest-only casual match when invitations are not required', () => {
      const guestMatch = {
        _id: 'm6',
        match_type: 'singles',
        status: 'scheduled',
        requiresInvitations: false,
        configVersion: 1,
        players: {
          p1: { id: 'guest_1', name: 'Guest A', isGuest: true },
          p2: { id: 'guest_2', name: 'Guest B', isGuest: true },
        },
      };
      const res = evaluateMatchReadiness(guestMatch, [], NOW);
      expect(res.required).toBe(false);
      expect(res.readyForToss).toBe(true);
    });
  });

  describe('MatchService.startMatch backend pre-toss gate', () => {
    it('rejects starting a match with 409 PRE_TOSS_BLOCKED while invitations remain pending', async () => {
      jest.spyOn(Match, 'findById').mockResolvedValue({
        _id: 'm7',
        match_type: 'singles',
        status: 'invitation_pending',
        requiresInvitations: true,
        createdBy: 'u1',
        creatorAccepted: true,
        configVersion: 1,
        players: { p1: { _id: 'u1', name: 'A' }, p2: { _id: 'u2', name: 'B' } },
      } as any);
      jest.spyOn(MatchInvitation, 'find').mockReturnValue({
        lean: async () => [
          { _id: 'i1', invitedUserId: 'u2', status: 'pending', configVersion: 1, expiresAt: FUTURE },
        ],
      } as any);

      await expect(MatchService.startMatch('m7', 'u1', 'A')).rejects.toMatchObject({
        status: 409,
        code: 'PRE_TOSS_BLOCKED',
      });
    });
  });
});
