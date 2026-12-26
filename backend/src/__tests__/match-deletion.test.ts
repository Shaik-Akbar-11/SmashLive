import mongoose from 'mongoose';
import {
  DELETABLE_MATCH_STATUSES,
  PERMANENT_PROTECTED_STATUSES,
  isOriginalMatchCreator,
  evaluateMatchDeletion,
} from '../utils/matchDeletion';
import { Match } from '../models/Match';
import { MatchInvitation } from '../models/MatchInvitation';
import matchRouter from '../routes/match.routes';

const CREATOR_ID = new mongoose.Types.ObjectId().toString();
const OTHER_USER_ID = new mongoose.Types.ObjectId().toString();
const MATCH_ID = new mongoose.Types.ObjectId().toString();

function findDeleteHandler() {
  const layer = (matchRouter as any).stack.find(
    (l: any) => l.route && l.route.path === '/:id' && l.route.methods.delete
  );
  if (!layer) throw new Error('DELETE /:id route not found on matchRouter');
  // Last middleware on the route is the async delete handler (after protect)
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Strict Match Deletion Policy', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('isOriginalMatchCreator', () => {
    it('returns true only when createdBy matches userId', () => {
      expect(isOriginalMatchCreator({ createdBy: CREATOR_ID }, CREATOR_ID)).toBe(true);
      expect(
        isOriginalMatchCreator({ createdBy: new mongoose.Types.ObjectId(CREATOR_ID) }, CREATOR_ID)
      ).toBe(true);
      expect(isOriginalMatchCreator({ createdBy: CREATOR_ID }, OTHER_USER_ID)).toBe(false);
      expect(
        isOriginalMatchCreator(
          { createdBy: CREATOR_ID, organizerId: OTHER_USER_ID, scorerId: OTHER_USER_ID },
          OTHER_USER_ID
        )
      ).toBe(false);
      expect(isOriginalMatchCreator({ createdBy: undefined }, CREATOR_ID)).toBe(false);
      expect(isOriginalMatchCreator({ createdBy: CREATOR_ID }, '')).toBe(false);
    });
  });

  describe('evaluateMatchDeletion', () => {
    it('returns 404 when match is missing', () => {
      expect(evaluateMatchDeletion(null, CREATOR_ID)).toMatchObject({
        allowed: false,
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    });

    it.each([...DELETABLE_MATCH_STATUSES])(
      'allows original creator to delete standalone %s match with no accepted invites',
      (status) => {
        const res = evaluateMatchDeletion(
          { _id: MATCH_ID, createdBy: CREATOR_ID, status, tournamentId: null },
          CREATOR_ID,
          0
        );
        expect(res).toEqual({ allowed: true, statusCode: 200 });
      }
    );

    it('rejects non-creator (even if participant, organizer, referee, or admin role) with 403', () => {
      const res = evaluateMatchDeletion(
        {
          _id: MATCH_ID,
          createdBy: CREATOR_ID,
          organizerId: OTHER_USER_ID,
          scorerId: OTHER_USER_ID,
          playerIds: [OTHER_USER_ID],
          status: 'draft',
          tournamentId: null,
        },
        OTHER_USER_ID,
        0
      );
      expect(res).toMatchObject({
        allowed: false,
        statusCode: 403,
        code: 'FORBIDDEN_NOT_CREATOR',
      });
    });

    it('blocks deleting a tournament bracket match even for the original creator', () => {
      const res = evaluateMatchDeletion(
        {
          _id: MATCH_ID,
          createdBy: CREATOR_ID,
          status: 'scheduled',
          tournamentId: new mongoose.Types.ObjectId(),
        },
        CREATOR_ID,
        0
      );
      expect(res).toMatchObject({
        allowed: false,
        statusCode: 409,
        code: 'PROTECTED_TOURNAMENT_MATCH',
      });
    });

    it.each(['live', 'paused'])('blocks deleting a %s match with 409', (status) => {
      const res = evaluateMatchDeletion(
        { _id: MATCH_ID, createdBy: CREATOR_ID, status, tournamentId: null },
        CREATOR_ID,
        0
      );
      expect(res).toMatchObject({
        allowed: false,
        statusCode: 409,
        code: 'PROTECTED_LIVE_MATCH',
      });
    });

    it.each([...PERMANENT_PROTECTED_STATUSES])(
      'permanently protects %s match from deletion with 409',
      (status) => {
        const res = evaluateMatchDeletion(
          { _id: MATCH_ID, createdBy: CREATOR_ID, status, tournamentId: null },
          CREATOR_ID,
          0
        );
        expect(res).toMatchObject({
          allowed: false,
          statusCode: 409,
          code: 'PROTECTED_LIFECYCLE_STATUS',
        });
      }
    );

    it.each(['invitation_pending', 'confirmed', 'unknown_status'])(
      'blocks ineligible status %s with 409',
      (status) => {
        const res = evaluateMatchDeletion(
          { _id: MATCH_ID, createdBy: CREATOR_ID, status, tournamentId: null },
          CREATOR_ID,
          0
        );
        expect(res).toMatchObject({
          allowed: false,
          statusCode: 409,
          code: 'INELIGIBLE_STATUS',
        });
      }
    );

    it('blocks deleting a scheduled match when accepted invitations exist', () => {
      const res = evaluateMatchDeletion(
        { _id: MATCH_ID, createdBy: CREATOR_ID, status: 'scheduled', tournamentId: null },
        CREATOR_ID,
        1
      );
      expect(res).toMatchObject({
        allowed: false,
        statusCode: 409,
        code: 'ACCEPTED_INVITATIONS_EXIST',
      });
    });
  });

  describe('DELETE /api/matches/:id route handler', () => {
    const deleteHandler = findDeleteHandler();

    it('returns 404 for invalid ObjectId without querying DB', async () => {
      const findSpy = jest.spyOn(Match, 'findById');
      const res = createMockRes();
      await deleteHandler({ params: { id: 'not-an-id' }, user: { _id: CREATOR_ID } }, res);
      expect(res.statusCode).toBe(404);
      expect(findSpy).not.toHaveBeenCalled();
    });

    it('returns 403 for non-creator and never executes findOneAndDelete', async () => {
      jest.spyOn(Match, 'findById').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: MATCH_ID,
            createdBy: CREATOR_ID,
            status: 'draft',
            tournamentId: null,
          }),
        }),
      } as any);
      jest.spyOn(MatchInvitation, 'countDocuments').mockResolvedValue(0 as any);
      const delSpy = jest.spyOn(Match, 'findOneAndDelete');

      const res = createMockRes();
      await deleteHandler(
        { params: { id: MATCH_ID }, user: { _id: OTHER_USER_ID, role: 'admin' } },
        res
      );
      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_NOT_CREATOR');
      expect(delSpy).not.toHaveBeenCalled();
    });

    it('returns 409 on completed match and never executes findOneAndDelete', async () => {
      jest.spyOn(Match, 'findById').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: MATCH_ID,
            createdBy: CREATOR_ID,
            status: 'completed',
            tournamentId: null,
          }),
        }),
      } as any);
      jest.spyOn(MatchInvitation, 'countDocuments').mockResolvedValue(0 as any);
      const delSpy = jest.spyOn(Match, 'findOneAndDelete');

      const res = createMockRes();
      await deleteHandler({ params: { id: MATCH_ID }, user: { _id: CREATOR_ID } }, res);
      expect(res.statusCode).toBe(409);
      expect(res.body.code).toBe('PROTECTED_LIFECYCLE_STATUS');
      expect(delSpy).not.toHaveBeenCalled();
    });

    it('returns 409 STATE_CHANGED when atomic findOneAndDelete loses a concurrency race', async () => {
      jest.spyOn(Match, 'findById').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: MATCH_ID,
            createdBy: CREATOR_ID,
            status: 'scheduled',
            tournamentId: null,
          }),
        }),
      } as any);
      jest.spyOn(MatchInvitation, 'countDocuments').mockResolvedValue(0 as any);
      jest.spyOn(Match, 'findOneAndDelete').mockResolvedValue(null as any);
      const inviteDelSpy = jest.spyOn(MatchInvitation, 'deleteMany');

      const res = createMockRes();
      await deleteHandler({ params: { id: MATCH_ID }, user: { _id: CREATOR_ID } }, res);
      expect(res.statusCode).toBe(409);
      expect(res.body.code).toBe('STATE_CHANGED');
      expect(inviteDelSpy).not.toHaveBeenCalled();
    });

    it('atomically deletes eligible standalone match and removes only unaccepted invitations', async () => {
      jest.spyOn(Match, 'findById').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: MATCH_ID,
            createdBy: CREATOR_ID,
            status: 'scheduled',
            tournamentId: null,
          }),
        }),
      } as any);
      jest.spyOn(MatchInvitation, 'countDocuments').mockResolvedValue(0 as any);
      const delSpy = jest
        .spyOn(Match, 'findOneAndDelete')
        .mockResolvedValue({ _id: MATCH_ID } as any);
      const inviteDelSpy = jest
        .spyOn(MatchInvitation, 'deleteMany')
        .mockResolvedValue({ deletedCount: 1 } as any);

      const res = createMockRes();
      await deleteHandler({ params: { id: MATCH_ID }, user: { _id: CREATOR_ID } }, res);
      expect(res.statusCode).toBe(200);
      expect(delSpy).toHaveBeenCalledWith({
        _id: MATCH_ID,
        createdBy: CREATOR_ID,
        status: { $in: ['draft', 'scheduled'] },
        $or: [{ tournamentId: null }, { tournamentId: { $exists: false } }],
      });
      expect(inviteDelSpy).toHaveBeenCalledWith({
        matchId: MATCH_ID,
        status: { $ne: 'accepted' },
      });
    });
  });
});
