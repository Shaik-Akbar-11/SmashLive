import mongoose from 'mongoose';
import {
  canTransitionMatch,
  validateTournamentDates,
  detectScheduleConflicts,
  extractPlayerUserIds,
} from '../utils/scheduling';
import { toPublicOrganizerContact } from '../utils/publicDto';
import { isTournamentManagerDoc } from '../middlewares/owner.middleware';
import { Match } from '../models/Match';
import { User } from '../models/User';
import { updateRankingsForMatch } from '../services/ranking.service';

describe('Ecosystem utilities & invariants', () => {
  describe('validateTournamentDates', () => {
    it('accepts valid ordered ISO dates', () => {
      expect(
        validateTournamentDates({
          reg_open_date: '2026-05-01',
          reg_deadline: '2026-05-10',
          start_date: '2026-05-15',
          end_date: '2026-05-18',
        })
      ).toEqual({ valid: true });
    });

    it('rejects malformed dates', () => {
      const res = validateTournamentDates({ start_date: '15/05/2026' });
      expect(res.valid).toBe(false);
    });

    it('rejects registration open after deadline', () => {
      const res = validateTournamentDates({
        reg_open_date: '2026-05-12',
        reg_deadline: '2026-05-10',
      });
      expect(res.valid).toBe(false);
    });

    it('rejects end date before start date', () => {
      const res = validateTournamentDates({
        start_date: '2026-05-20',
        end_date: '2026-05-18',
      });
      expect(res.valid).toBe(false);
    });

    it('rejects registration deadline after tournament end date', () => {
      const res = validateTournamentDates({
        reg_deadline: '2026-05-25',
        start_date: '2026-05-15',
        end_date: '2026-05-18',
      });
      expect(res.valid).toBe(false);
    });
  });

  describe('canTransitionMatch', () => {
    it('allows valid lifecycle transitions', () => {
      expect(canTransitionMatch('draft', 'invitation_pending')).toBe(true);
      expect(canTransitionMatch('invitation_pending', 'confirmed')).toBe(true);
      expect(canTransitionMatch('scheduled', 'live')).toBe(true);
      expect(canTransitionMatch('completed', 'result_pending')).toBe(true);
      expect(canTransitionMatch('result_pending', 'verified')).toBe(true);
      expect(canTransitionMatch('result_pending', 'disputed')).toBe(true);
      expect(canTransitionMatch('disputed', 'verified')).toBe(true);
    });

    it('blocks invalid backward or terminal transitions', () => {
      expect(canTransitionMatch('cancelled', 'live')).toBe(false);
      expect(canTransitionMatch('verified', 'live')).toBe(false);
      expect(canTransitionMatch('verified', 'disputed')).toBe(false);
      expect(canTransitionMatch('completed', 'scheduled')).toBe(false);
    });

    it('allows no-op self transition', () => {
      expect(canTransitionMatch('scheduled', 'scheduled')).toBe(true);
    });
  });

  describe('detectScheduleConflicts', () => {
    const baseTime = '2026-06-10T10:00:00.000Z';

    it('detects overlapping court and player conflicts', () => {
      const conflicts = detectScheduleConflicts(
        {
          id: 'm-new',
          scheduledAt: '2026-06-10T10:15:00.000Z',
          durationMin: 45,
          court: 'Court 1',
          playerIds: ['p1', 'p2'],
        },
        [
          {
            id: 'm-existing',
            name: 'QF 1',
            scheduledAt: baseTime,
            durationMin: 45,
            court: 'court 1',
            playerIds: ['p2', 'p3'],
            status: 'scheduled',
          },
        ]
      );
      expect(conflicts.some((c) => c.type === 'court_overlap')).toBe(true);
      expect(conflicts.some((c) => c.type === 'player_overlap' && c.playerId === 'p2')).toBe(true);
    });

    it('flags matches scheduled outside tournament bounds', () => {
      const conflicts = detectScheduleConflicts(
        { id: 'm-new', scheduledAt: '2026-06-01T10:00:00.000Z' },
        [],
        { start_date: '2026-06-10', end_date: '2026-06-12' }
      );
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('outside_tournament_dates');
    });

    it('ignores cancelled, completed, and self slots', () => {
      const conflicts = detectScheduleConflicts(
        { id: 'm-1', scheduledAt: baseTime, court: 'Court 1', playerIds: ['p1'] },
        [
          { id: 'm-1', scheduledAt: baseTime, court: 'Court 1', playerIds: ['p1'], status: 'scheduled' },
          { id: 'm-2', scheduledAt: baseTime, court: 'Court 1', playerIds: ['p1'], status: 'cancelled' },
          { id: 'm-3', scheduledAt: baseTime, court: 'Court 1', playerIds: ['p1'], status: 'completed' },
        ]
      );
      expect(conflicts).toHaveLength(0);
    });
  });

  describe('extractPlayerUserIds', () => {
    it('extracts unique valid ObjectId strings from singles and doubles shapes', () => {
      const a = new mongoose.Types.ObjectId().toString();
      const b = new mongoose.Types.ObjectId().toString();
      expect(
        extractPlayerUserIds({ p1: { _id: a }, p2: { id: b, name: 'Opponent' } }).sort()
      ).toEqual([a, b].sort());

      expect(
        extractPlayerUserIds({
          sideA: [{ _id: a }, { _id: a }],
          sideB: [{ userId: b }, { id: 'guest_123' }],
        }).sort()
      ).toEqual([a, b].sort());
    });
  });

  describe('toPublicOrganizerContact', () => {
    it('strips email, phone, and WhatsApp unless explicitly consented', () => {
      const raw = {
        displayName: 'Akbar',
        organizationName: 'Smash Academy',
        officialEmail: 'private@example.com',
        officialPhone: '+919999999999',
        whatsappNumber: '+918888888888',
        preferredMethod: 'in_app',
        availabilityHours: '09:00-18:00',
        showEmailPublicly: false,
        showPhonePublicly: false,
        showWhatsappPublicly: false,
      };
      const pub = toPublicOrganizerContact(raw);
      expect(pub?.displayName).toBe('Akbar');
      expect(pub?.organizationName).toBe('Smash Academy');
      expect(pub?.officialEmail).toBeNull();
      expect(pub?.officialPhone).toBeNull();
      expect(pub?.whatsappNumber).toBeNull();
    });

    it('includes only explicitly consented contact channels', () => {
      const raw = {
        displayName: 'Akbar',
        officialEmail: 'org@club.in',
        officialPhone: '+919999999999',
        whatsappNumber: '+918888888888',
        showEmailPublicly: true,
        showPhonePublicly: false,
        showWhatsappPublicly: true,
      };
      const pub = toPublicOrganizerContact(raw);
      expect(pub?.officialEmail).toBe('org@club.in');
      expect(pub?.officialPhone).toBeNull();
      expect(pub?.whatsappNumber).toBe('+918888888888');
    });
  });

  describe('isTournamentManagerDoc', () => {
    const ownerId = new mongoose.Types.ObjectId().toString();
    const delegatedId = new mongoose.Types.ObjectId().toString();
    const strangerId = new mongoose.Types.ObjectId().toString();

    it('authorizes creatorId, createdBy, delegatedOrganizers, and admin only', () => {
      const doc = {
        creatorId: ownerId,
        delegatedOrganizers: [delegatedId],
      };
      expect(isTournamentManagerDoc(doc, ownerId, 'player')).toBe(true);
      expect(isTournamentManagerDoc({ createdBy: ownerId }, ownerId, 'player')).toBe(true);
      expect(isTournamentManagerDoc(doc, delegatedId, 'player')).toBe(true);
      expect(isTournamentManagerDoc(doc, strangerId, 'admin')).toBe(true);
      expect(isTournamentManagerDoc(doc, strangerId, 'player')).toBe(false);
    });
  });

  describe('updateRankingsForMatch ranking guard', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('does NOT award ranking points for friendly matches', async () => {
      const matchId = new mongoose.Types.ObjectId().toString();
      jest.spyOn(Match, 'findById').mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: matchId,
          status: 'completed',
          category: 'friendly',
          winner: 1,
          match_type: 'singles',
          players: { p1: { id: new mongoose.Types.ObjectId().toString() }, p2: { id: new mongoose.Types.ObjectId().toString() } },
        }),
      } as any);
      const userSpy = jest.spyOn(User, 'updateOne').mockResolvedValue({} as any);

      await updateRankingsForMatch(matchId, true);
      expect(userSpy).not.toHaveBeenCalled();
    });

    it('does NOT award ranking points for disputed matches', async () => {
      const matchId = new mongoose.Types.ObjectId().toString();
      jest.spyOn(Match, 'findById').mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: matchId,
          status: 'disputed',
          verificationStatus: 'disputed',
          category: 'competitive',
          winner: 1,
          match_type: 'singles',
          players: { p1: { id: new mongoose.Types.ObjectId().toString() }, p2: { id: new mongoose.Types.ObjectId().toString() } },
        }),
      } as any);
      const userSpy = jest.spyOn(User, 'updateOne').mockResolvedValue({} as any);

      await updateRankingsForMatch(matchId, true);
      expect(userSpy).not.toHaveBeenCalled();
    });

    it('does NOT award ranking points for unverified non-tournament competitive matches', async () => {
      const matchId = new mongoose.Types.ObjectId().toString();
      jest.spyOn(Match, 'findById').mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: matchId,
          status: 'result_pending',
          verificationStatus: 'pending',
          category: 'competitive',
          winner: 1,
          match_type: 'singles',
          players: { p1: { id: new mongoose.Types.ObjectId().toString() }, p2: { id: new mongoose.Types.ObjectId().toString() } },
        }),
      } as any);
      const userSpy = jest.spyOn(User, 'updateOne').mockResolvedValue({} as any);

      await updateRankingsForMatch(matchId, true);
      expect(userSpy).not.toHaveBeenCalled();
    });

    it('awards ranking points for verified competitive matches', async () => {
      const matchId = new mongoose.Types.ObjectId().toString();
      const p1Id = new mongoose.Types.ObjectId().toString();
      const p2Id = new mongoose.Types.ObjectId().toString();

      jest.spyOn(Match, 'findById').mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: matchId,
          status: 'verified',
          verificationStatus: 'verified',
          category: 'competitive',
          winner: 1,
          match_type: 'singles',
          players: { p1: { id: p1Id }, p2: { id: p2Id } },
        }),
      } as any);
      jest.spyOn(User, 'findOne').mockImplementation((query: any) => {
        const idObj = query?.$or?.find((c: any) => c._id)?._id;
        return {
          select: () => ({
            lean: jest.fn().mockResolvedValue({ _id: idObj, currentStreak: 1 }),
          }),
        } as any;
      });
      const userSpy = jest.spyOn(User, 'updateOne').mockResolvedValue({} as any);

      await updateRankingsForMatch(matchId, true);
      expect(userSpy).toHaveBeenCalledTimes(2);
      expect(userSpy).toHaveBeenCalledWith(
        { _id: p1Id },
        expect.objectContaining({
          $inc: expect.objectContaining({ matchesPlayed: 1, matchesWon: 1, rankingPoints: 10 }),
        })
      );
      expect(userSpy).toHaveBeenCalledWith(
        { _id: p2Id },
        expect.objectContaining({
          $inc: expect.objectContaining({ matchesPlayed: 1, matchesLost: 1 }),
        })
      );
    });
  });
});
