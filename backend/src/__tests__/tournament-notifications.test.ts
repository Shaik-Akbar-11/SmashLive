import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { sendUserNotification } from '../services/notification.service';
import {
  getDynamicRoundLabel,
  buildOpponentRefs,
  notifyDrawPublished,
  notifyBracketProgression,
  notifyTournamentFinalized,
} from '../services/tournament-notify.service';

describe('Intelligent Tournament Notifications & Privacy', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getDynamicRoundLabel', () => {
    it('returns dynamic labels across tournament sizes and formats', () => {
      expect(getDynamicRoundLabel(1, 1, 'round_robin')).toBe('Round Robin');
      expect(getDynamicRoundLabel(6, 6, 'knockout')).toBe('Final');
      expect(getDynamicRoundLabel(5, 6, 'knockout')).toBe('Semi Final');
      expect(getDynamicRoundLabel(4, 6, 'knockout')).toBe('Quarter Final');
      expect(getDynamicRoundLabel(3, 6, 'knockout')).toBe('Round of 16');
      expect(getDynamicRoundLabel(2, 6, 'knockout')).toBe('Round of 32');
      expect(getDynamicRoundLabel(1, 6, 'knockout')).toBe('Round of 64');
    });
  });

  describe('buildOpponentRefs privacy', () => {
    it('returns only public fields for singles and doubles partners — never email or phone', () => {
      const u1 = new mongoose.Types.ObjectId().toString();
      const u2 = new mongoose.Types.ObjectId().toString();
      const refs = buildOpponentRefs({
        user_id: u1,
        name: 'Player A',
        smash_id: 'SM001',
        email: 'secret@example.com',
        phone: '+919999999999',
        partner_user_id: u2,
        partner_name: 'Player B',
        partner_smash_id: 'SM002',
        partner_phone: '+918888888888',
      });
      expect(refs).toEqual([
        { userId: u1, name: 'Player A', smashId: 'SM001' },
        { userId: u2, name: 'Player B', smashId: 'SM002' },
      ]);
      expect(JSON.stringify(refs)).not.toContain('secret@example.com');
      expect(JSON.stringify(refs)).not.toContain('9999999999');
    });
  });

  describe('Notification preferences enforcement', () => {
    it('skips creating notification when user disabled that category', async () => {
      const uid = new mongoose.Types.ObjectId().toString();
      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({
          lean: jest.fn().mockResolvedValue({
            _id: uid,
            notificationPreferences: { inApp: true, followers: false, tournaments: true },
          }),
        }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockResolvedValue({ _id: 'n1' } as any);

      await sendUserNotification({
        userId: uid,
        type: 'new_follower',
        title: 'New Follower',
        message: 'Someone followed you',
      });
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('creates notification when user preferences allow it', async () => {
      const uid = new mongoose.Types.ObjectId().toString();
      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({
          lean: jest.fn().mockResolvedValue({
            _id: uid,
            notificationPreferences: { inApp: true, tournaments: true },
          }),
        }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockResolvedValue({
        _id: 'n1',
        type: 'draw_published',
        title: 'Draw',
        message: 'Ready',
        createdAt: new Date(),
      } as any);

      await sendUserNotification({
        userId: uid,
        type: 'draw_published',
        title: 'Draw Published',
        message: 'Your match is ready',
        dedupeKey: `draw:${uid}`,
      });
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('notifyDrawPublished', () => {
    it('sends individualized Round 1 notifications for knockout (including BYE)', async () => {
      const u1 = new mongoose.Types.ObjectId().toString();
      const u2 = new mongoose.Types.ObjectId().toString();
      const u3 = new mongoose.Types.ObjectId().toString();
      const p1 = { _id: 'p1', user_id: u1, name: 'Asha', smash_id: 'SM1' };
      const p2 = { _id: 'p2', user_id: u2, name: 'Bala', smash_id: 'SM2' };
      const p3 = { _id: 'p3', user_id: u3, name: 'Chitra', smash_id: 'SM3' };

      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({ lean: jest.fn().mockResolvedValue({ notificationPreferences: { inApp: true, tournaments: true } }) }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockImplementation(async (doc: any) => ({ ...doc, _id: 'n' }) as any);

      await notifyDrawPublished(
        {
          _id: 't1',
          name: 'Hyderabad Open',
          format: 'knockout',
          category: 'singles',
          bracket: [
            { _id: 's1', round: 1, status: 'scheduled', participantA: 'p1', participantB: 'p2' },
            { _id: 's2', round: 1, status: 'bye', participantA: 'p3', participantB: null },
            { _id: 's3', round: 2, status: 'scheduled', participantA: 'p3', participantB: null },
          ],
        },
        [p1, p2, p3]
      );

      expect(createSpy).toHaveBeenCalledTimes(3);
      const messages = createSpy.mock.calls.map((c: any) => c[0].message);
      expect(messages.some((m: string) => m.includes('Bala'))).toBe(true);
      expect(messages.some((m: string) => m.includes('Asha'))).toBe(true);
      expect(messages.some((m: string) => m.includes('bye') && m.includes('Opponent TBD'))).toBe(true);
    });

    it('sends ONE consolidated notification per player for round-robin draws', async () => {
      const u1 = new mongoose.Types.ObjectId().toString();
      const u2 = new mongoose.Types.ObjectId().toString();
      const u3 = new mongoose.Types.ObjectId().toString();
      const p1 = { _id: 'p1', user_id: u1, name: 'Asha' };
      const p2 = { _id: 'p2', user_id: u2, name: 'Bala' };
      const p3 = { _id: 'p3', user_id: u3, name: 'Chitra' };

      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({ lean: jest.fn().mockResolvedValue({ notificationPreferences: { inApp: true, tournaments: true } }) }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockImplementation(async (doc: any) => ({ ...doc, _id: 'n' }) as any);

      await notifyDrawPublished(
        {
          _id: 't2',
          name: 'League Cup',
          format: 'round_robin',
          bracket: [
            { _id: 'm1', round: 1, participantA: 'p1', participantB: 'p2' },
            { _id: 'm2', round: 1, participantA: 'p1', participantB: 'p3' },
            { _id: 'm3', round: 1, participantA: 'p2', participantB: 'p3' },
          ],
        },
        [p1, p2, p3]
      );

      expect(createSpy).toHaveBeenCalledTimes(3);
      expect((createSpy.mock.calls[0][0] as any).message).toContain('2 round-robin matches');
    });
  });

  describe('notifyBracketProgression (TBD -> confirmed opponent)', () => {
    it('sends Opponent TBD when only one side advances', async () => {
      const u1 = new mongoose.Types.ObjectId().toString();
      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({ lean: jest.fn().mockResolvedValue({ notificationPreferences: { inApp: true, tournaments: true } }) }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockImplementation(async (doc: any) => ({ ...doc, _id: 'n' }) as any);

      await notifyBracketProgression(
        { _id: 't1', name: 'Open', format: 'knockout', category: 'singles', bracket: [{ round: 1 }, { round: 2 }] },
        { _id: 'final-slot', round: 2 },
        { _id: 'p1', user_id: u1, name: 'Asha' },
        null
      );

      expect(createSpy).toHaveBeenCalledTimes(1);
      const payload: any = createSpy.mock.calls[0][0];
      expect(payload.type).toBe('next_round_qualified');
      expect(payload.message).toContain('Opponent TBD');
    });

    it('notifies BOTH sides with opponent profile refs when semifinal winners confirm the Final', async () => {
      const u1 = new mongoose.Types.ObjectId().toString();
      const u2 = new mongoose.Types.ObjectId().toString();
      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({ lean: jest.fn().mockResolvedValue({ notificationPreferences: { inApp: true, tournaments: true } }) }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockImplementation(async (doc: any) => ({ ...doc, _id: 'n' }) as any);

      await notifyBracketProgression(
        { _id: 't1', name: 'Open', format: 'knockout', category: 'singles', bracket: [{ round: 1 }, { round: 2 }] },
        { _id: 'final-slot', round: 2 },
        { _id: 'p1', user_id: u1, name: 'Asha', smash_id: 'SM1' },
        { _id: 'p2', user_id: u2, name: 'Bala', smash_id: 'SM2' }
      );

      expect(createSpy).toHaveBeenCalledTimes(2);
      const pFor1: any = createSpy.mock.calls.find((c: any) => c[0].userId === u1)?.[0];
      const pFor2: any = createSpy.mock.calls.find((c: any) => c[0].userId === u2)?.[0];
      expect(pFor1.type).toBe('opponent_confirmed');
      expect(pFor1.title).toContain('Final');
      expect(pFor1.metadata.opponents[0].smashId).toBe('SM2');
      expect(pFor2.metadata.opponents[0].smashId).toBe('SM1');
    });
  });

  describe('notifyTournamentFinalized', () => {
    it('sends champion and runner-up completion notifications', async () => {
      const u1 = new mongoose.Types.ObjectId().toString();
      const u2 = new mongoose.Types.ObjectId().toString();
      jest.spyOn(User, 'findById').mockReturnValue({
        select: () => ({ lean: jest.fn().mockResolvedValue({ notificationPreferences: { inApp: true, tournaments: true } }) }),
      } as any);
      const createSpy = jest.spyOn(Notification, 'create').mockImplementation(async (doc: any) => ({ ...doc, _id: 'n' }) as any);

      const winner = { _id: 'p1', user_id: u1, name: 'Asha' };
      const runner = { _id: 'p2', user_id: u2, name: 'Bala' };
      await notifyTournamentFinalized({ _id: 't1', name: 'Open' }, winner, runner, [winner, runner]);

      expect(createSpy).toHaveBeenCalledTimes(2);
      expect((createSpy.mock.calls[0][0] as any).title).toContain('Champion');
      expect((createSpy.mock.calls[1][0] as any).title).toContain('Finalist');
    });
  });
});
