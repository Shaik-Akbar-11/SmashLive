import { Request, Response } from 'express';
import { MatchService } from '../services/match.service';
import {
  broadcastScoreUpdate,
  broadcastMatchComplete,
  broadcastMatchCreated,
  broadcastMatchAbandoned,
  broadcastMatchEvent,
} from '../sockets/match.socket';
import { updateRankingsForMatch } from '../services/ranking.service';
import { Tournament } from '../models/Tournament';
import {
  stripSensitiveDeep,
  toMatchSummary,
  toPublicMatchDetail,
} from '../utils/publicDto';
import { parsePagination } from '../utils/pagination';
import { extractPlayerUserIds } from '../utils/scheduling';

const PII_KEYS = new Set(['email', 'mobile', 'phone', 'partner_phone', 'tokenVersion', 'password']);

/** Recursively strip PII keys from client-supplied nested objects (e.g. match.players). */
function stripPii(value: any): any {
  if (Array.isArray(value)) return value.map(stripPii);
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!PII_KEYS.has(k)) out[k] = stripPii(v);
    }
    return out;
  }
  return value;
}

/** Pull caller identity from req.user (set by protect middleware). Never fall back to email. */
function caller(req: any): { userId?: string; userName?: string } {
  const u = req.user;
  if (!u) return {};
  return { userId: String(u._id), userName: u.name || 'Official' };
}

export const matchController = {

  async create(req: Request, res: Response) {
    try {
      const {
        name, match_type, category, players, court, tournamentId,
        total_sets, scheduledAt, toss, short_game, game_points, round,
        description, venue, city, country, timezone, estimatedDurationMin, isImmediate,
        requiresInvitations, customRulesConfirmed,
      } = req.body || {};
      const creatorId = (req as any).user?._id ? String((req as any).user._id) : '';
      const cleanPlayers = stripPii(players);
      const playerIds = extractPlayerUserIds(cleanPlayers);
      const isCreatorPlaying = Boolean(creatorId && playerIds.includes(creatorId));
      const needsInvites = Boolean(requiresInvitations) && !tournamentId;

      // Never allow client to bypass invitations directly to `live` when invitations are required
      const requestedStatus = ['draft', 'invitation_pending', 'scheduled', 'live'].includes(req.body?.status)
        ? req.body.status
        : undefined;
      const allowedStatus = needsInvites ? 'invitation_pending' : requestedStatus;
      // If linking a tournament, verify caller owns it (or is admin/referee)
      if (tournamentId) {
        const userRole = (req as any).user?.role;
        const userId = String((req as any).user?._id || '');
        const t = await Tournament.findById(tournamentId).select('creatorId createdBy delegatedOrganizers').lean();
        if (!t) return res.status(404).json({ message: 'Tournament not found' });
        const owner = String((t as any).creatorId || (t as any).createdBy || '');
        const delegated = Array.isArray((t as any).delegatedOrganizers)
          && (t as any).delegatedOrganizers.some((id: any) => String(id) === userId);
        if (userRole !== 'admin' && userRole !== 'referee' && owner !== userId && !delegated) {
          return res.status(403).json({ message: 'Only the tournament creator or an admin can attach matches to this tournament' });
        }
      }

      const isCompetitive = category === 'competitive';
      const parsedScheduledAt = scheduledAt ? new Date(scheduledAt) : (isImmediate ? new Date() : null);
      if (parsedScheduledAt && Number.isNaN(parsedScheduledAt.getTime())) {
        return res.status(400).json({ message: 'Invalid scheduledAt date.' });
      }
      if (needsInvites && (!name || !String(name).trim())) {
        return res.status(400).json({ message: 'Match title is required.' });
      }
      if (needsInvites && !(typeof venue === 'string' && venue.trim())) {
        return res.status(400).json({ message: 'Venue is required.' });
      }
      const durationVal = estimatedDurationMin !== undefined ? Number(estimatedDurationMin) : 45;
      if (!Number.isFinite(durationVal) || durationVal < 15 || durationVal > 240) {
        return res.status(400).json({ message: 'Estimated duration must be between 15 and 240 minutes.' });
      }

      const matchData: any = {
        name: typeof name === 'string' ? name.trim() : name,
        description: typeof description === 'string' ? description.trim().slice(0, 1000) : '',
        match_type,
        category: isCompetitive ? 'competitive' : 'friendly',
        players: cleanPlayers,
        playerIds,
        court,
        venue: typeof venue === 'string' ? venue.trim() : (toss?.venue || ''),
        city: typeof city === 'string' ? city.trim() : (toss?.city || ''),
        country: typeof country === 'string' ? country.trim() : '',
        timezone: typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'Asia/Kolkata',
        estimatedDurationMin: Math.round(durationVal),
        isImmediate: Boolean(isImmediate),
        requiresInvitations: needsInvites,
        creatorAccepted: isCreatorPlaying,
        configVersion: 1,
        customRulesConfirmed: customRulesConfirmed !== false,
        verificationStatus: isCompetitive ? 'pending' : 'not_required',
        tournamentId,
        total_sets,
        scheduledAt: parsedScheduledAt,
        toss: needsInvites ? undefined : toss,
        short_game,
        game_points,
        round,
        ...(allowedStatus ? { status: allowedStatus } : {}),
        createdBy: (req as any).user?._id || null,
        organizerId: (req as any).user?._id || null,
      };
      const match = await MatchService.createMatch(matchData);
      const safeDetail = toPublicMatchDetail(match);
      const safeSummary = toMatchSummary(match);
      const io = (req as any).app.get('io');
      if (io) {
        broadcastMatchCreated(io, safeSummary);
        if (match.status === 'live') {
          io.to(String(match._id)).emit('match:started', safeDetail);
          io.emit('feed:match_started', safeSummary);
        }
      }
      res.status(201).json(safeDetail);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  },

  async getAll(req: Request, res: Response) {
    try {
      const status = typeof req.query.status === 'string' && req.query.status.trim()
        ? req.query.status.trim()
        : undefined;
      const pagination = parsePagination(req.query as Record<string, any>);
      const viewerId = (req as any).user?._id ? String((req as any).user._id) : undefined;
      const viewerRole = (req as any).user?.role ? String((req as any).user.role) : undefined;
      const result = await MatchService.getMatches(status, pagination, viewerId, viewerRole);
      res.json(result);
    } catch (err: any) {
      res.status(err?.status || 400).json({ message: err.message });
    }
  },

  async getById(req: Request, res: Response) {
    try {
      const viewerId = (req as any).user?._id ? String((req as any).user._id) : undefined;
      const viewerRole = (req as any).user?.role ? String((req as any).user.role) : undefined;
      const match = await MatchService.getMatchById(req.params.id, viewerId, viewerRole);
      res.json(match);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async start(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.startMatch(req.params.id, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) {
        io.to(req.params.id).emit('match:started', safeDetail);
        io.emit('feed:match_started', toMatchSummary(match));
      }
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async scorePoint(req: Request, res: Response) {
    try {
      const side   = Number(req.body.side) as 1 | 2;
      const action = req.body.action || 'point';
      const idempotencyKey =
        (typeof req.body.idempotencyKey === 'string' && req.body.idempotencyKey) ||
        (typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key']) ||
        undefined;
      const expectedVersion =
        typeof req.body.expectedVersion === 'number' && Number.isInteger(req.body.expectedVersion)
          ? req.body.expectedVersion
          : undefined;
      if (!side) return res.status(400).json({ message: 'side is required (1 or 2)' });

      const { userId, userName } = caller(req);
      const { match, gameCompleted, matchCompleted, duplicate } = await MatchService.scorePoint(
        req.params.id, side, action, userId, userName,
        { idempotencyKey, expectedVersion },
      );

      if (matchCompleted && !duplicate) {
        updateRankingsForMatch(String(match._id)).catch((e) => {
          console.error('[Rankings] Failed updating match rankings:', e?.message || e);
        });
      }

      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io && !duplicate) {
        const payload = {
          matchId: String(match._id), name: match.name, players: stripSensitiveDeep(match.players),
          match_type: match.match_type, current_score: match.current_score,
          sets_won: match.sets_won, current_game: match.current_game,
          game_scores: match.game_scores, serving: match.serving,
          status: match.status, winner: match.winner,
          scoreVersion: (match as any).scoreVersion ?? 0,
          gameCompleted, matchCompleted,
        };
        broadcastScoreUpdate(io, req.params.id, payload);
        if (matchCompleted) {
          broadcastMatchComplete(io, toMatchSummary(match));
        }
      }
      res.json({ match: safeDetail, gameCompleted, matchCompleted, duplicate: !!duplicate });
    } catch (err: any) {
      const status = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(status).json({ message: err.message });
    }
  },

  async undoPoint(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.undoPoint(req.params.id, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) {
        broadcastScoreUpdate(io, req.params.id, {
          matchId: String(match._id), name: match.name, players: stripSensitiveDeep(match.players),
          match_type: match.match_type, current_score: match.current_score,
          sets_won: match.sets_won, current_game: match.current_game,
          game_scores: match.game_scores, serving: match.serving,
          status: match.status, winner: match.winner,
          scoreVersion: (match as any).scoreVersion ?? 0,
          gameCompleted: false, matchCompleted: false,
        });
      }
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async correctScore(req: Request, res: Response) {
    try {
      const { scoreA, scoreB, reason } = req.body;
      if (scoreA === undefined || scoreB === undefined) {
        return res.status(400).json({ message: 'scoreA and scoreB are required' });
      }
      const { userId, userName } = caller(req);
      const match = await MatchService.correctScore(req.params.id, Number(scoreA), Number(scoreB), reason || '', userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:score_corrected', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  // ── Penalty / fault ──────────────────────────────────────────────────────

  async addPenalty(req: Request, res: Response) {
    try {
      const { type, side, player, reason, pointAwarded } = req.body;
      if (!type || !side) return res.status(400).json({ message: 'type and side are required' });
      const { userId, userName } = caller(req);
      const { match, penalty } = await MatchService.addPenalty(
        req.params.id,
        { type, side: Number(side) as 1 | 2, player, reason, pointAwarded },
        userId, userName,
      );
      const safeDetail = toPublicMatchDetail(match);
      const safePenalty = stripSensitiveDeep(penalty);
      const io = (req as any).app.get('io');
      if (io) {
        broadcastMatchEvent(io, req.params.id, 'match:penalty', { match: safeDetail, penalty: safePenalty });
        broadcastScoreUpdate(io, req.params.id, {
          matchId: String(match._id), current_score: match.current_score,
          sets_won: match.sets_won, status: match.status, serving: match.serving,
          current_game: match.current_game, game_scores: match.game_scores, winner: match.winner,
          scoreVersion: (match as any).scoreVersion ?? 0,
        });
      }
      if (match.status === 'completed') {
        if (io) broadcastMatchComplete(io, toMatchSummary(match));
        updateRankingsForMatch(String(match._id)).catch((e) => console.error('[Rankings] penalty update failed:', e?.message));
      }
      res.json({ match: safeDetail, penalty: safePenalty });
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async getPenalties(req: Request, res: Response) {
    try {
      const penalties = await MatchService.getPenalties(req.params.id);
      res.json(penalties);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  // ── Scorer management ────────────────────────────────────────────────────

  async transferScorer(req: Request, res: Response) {
    try {
      const { newScorerId, newScorerName } = req.body;
      if (!newScorerId) return res.status(400).json({ message: 'newScorerId is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.transferScorer(req.params.id, newScorerId, newScorerName || '', userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:scorer_changed', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  // ── Break management ─────────────────────────────────────────────────────

  async startBreak(req: Request, res: Response) {
    try {
      const { type, reason, side } = req.body;
      if (!type) return res.status(400).json({ message: 'type is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.startBreak(req.params.id, type, reason, side, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:paused', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async endBreak(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.endBreak(req.params.id, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:resumed', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  // ── Court & ends ─────────────────────────────────────────────────────────

  async changeCourt(req: Request, res: Response) {
    try {
      const { court, reason } = req.body;
      if (!court) return res.status(400).json({ message: 'court is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.changeCourt(req.params.id, court, reason, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:court_changed', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async changeEnds(req: Request, res: Response) {
    try {
      const { reason } = req.body;
      const { userId, userName } = caller(req);
      const match = await MatchService.changeEnds(req.params.id, reason, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:ends_changed', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  // ── Match management ─────────────────────────────────────────────────────

  async endMatch(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.endMatch(req.params.id, userId, userName);
      const safeSummary = toMatchSummary(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchComplete(io, safeSummary);
      updateRankingsForMatch(String(match._id)).catch(() => {});
      res.json(toPublicMatchDetail(match));
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async abandonMatch(req: Request, res: Response) {
    try {
      const { reason } = req.body;
      const { userId, userName } = caller(req);
      const match = await MatchService.abandonMatch(req.params.id, reason, userId, userName);
      const safeSummary = toMatchSummary(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchAbandoned(io, safeSummary);
      res.json(toPublicMatchDetail(match));
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async declareWalkover(req: Request, res: Response) {
    try {
      const { winningSide, reason } = req.body;
      if (!winningSide) return res.status(400).json({ message: 'winningSide (1 or 2) is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.declareWalkover(req.params.id, Number(winningSide) as 1 | 2, reason, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:walkover', safeDetail);
      updateRankingsForMatch(String(match._id)).catch((e) => console.error('[Rankings] walkover update failed:', e?.message));
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async recordRetirement(req: Request, res: Response) {
    try {
      const { retiringSide, reason } = req.body;
      if (!retiringSide) return res.status(400).json({ message: 'retiringSide (1 or 2) is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.recordRetirement(req.params.id, Number(retiringSide) as 1 | 2, reason, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:retired', safeDetail);
      updateRankingsForMatch(String(match._id)).catch((e) => console.error('[Rankings] retire update failed:', e?.message));
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async recordDisqualification(req: Request, res: Response) {
    try {
      const { disqualifiedSide, reason } = req.body;
      if (!disqualifiedSide) return res.status(400).json({ message: 'disqualifiedSide (1 or 2) is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.recordDisqualification(req.params.id, Number(disqualifiedSide) as 1 | 2, reason, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:disqualified', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  async updateSettings(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.updateSettings(req.params.id, req.body, userId, userName);
      const safeDetail = toPublicMatchDetail(match);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:settings_changed', safeDetail);
      res.json(safeDetail);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },

  // ── Audit log ────────────────────────────────────────────────────────────

  async getAuditLog(req: Request, res: Response) {
    try {
      const log = await MatchService.getAuditLog(req.params.id);
      res.json(log);
    } catch (err: any) {
      const code = err?.status || (err.message === 'Match not found' ? 404 : 400);
      res.status(code).json({
        message: err.message,
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  },
};
