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
      } = req.body || {};
      const allowedStatus = req.body?.status === 'scheduled' || req.body?.status === 'live'
        ? req.body.status
        : undefined;
      // If linking a tournament, verify caller owns it (or is admin/referee)
      if (tournamentId) {
        const userRole = (req as any).user?.role;
        const userId = String((req as any).user?._id || '');
        const t = await Tournament.findById(tournamentId).select('creatorId').lean();
        if (!t) return res.status(404).json({ message: 'Tournament not found' });
        if (userRole !== 'admin' && userRole !== 'referee' && String((t as any).creatorId) !== userId) {
          return res.status(403).json({ message: 'Only the tournament creator or an admin can attach matches to this tournament' });
        }
      }

      const matchData: any = {
        name, match_type, category, players: stripPii(players), court, tournamentId,
        total_sets, scheduledAt, toss, short_game, game_points, round,
        ...(allowedStatus ? { status: allowedStatus } : {}),
        createdBy: (req as any).user?._id || null,
      };
      const match = await MatchService.createMatch(matchData);
      const io = (req as any).app.get('io');
      if (io) {
        broadcastMatchCreated(io, match);
        if (match.status === 'live') {
          io.to(String(match._id)).emit('match:started', match);
          io.emit('feed:match_started', match);
        }
      }
      res.status(201).json(match);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  },

  async getAll(req: Request, res: Response) {
    try {
      const status  = req.query.status as string | undefined;
      const matches = await MatchService.getMatches(status);
      res.json(matches);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  },

  async getById(req: Request, res: Response) {
    try {
      const match = await MatchService.getMatchById(req.params.id);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async start(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.startMatch(req.params.id, userId, userName);
      const io = (req as any).app.get('io');
      if (io) {
        io.to(req.params.id).emit('match:started', match);
        io.emit('feed:match_started', match);
      }
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async scorePoint(req: Request, res: Response) {
    try {
      const side   = Number(req.body.side) as 1 | 2;
      const action = req.body.action || 'point';
      if (!side) return res.status(400).json({ message: 'side is required (1 or 2)' });

      const { userId, userName } = caller(req);
      const { match, gameCompleted, matchCompleted } = await MatchService.scorePoint(
        req.params.id, side, action, userId, userName,
      );

      if (matchCompleted) {
        updateRankingsForMatch(String(match._id)).catch((e) => {
          console.error('[Rankings] Failed updating match rankings:', e?.message || e);
        });
      }

      const io = (req as any).app.get('io');
      if (io) {
        const payload = {
          matchId: String(match._id), name: match.name, players: match.players,
          match_type: match.match_type, current_score: match.current_score,
          sets_won: match.sets_won, current_game: match.current_game,
          game_scores: match.game_scores, serving: match.serving,
          status: match.status, winner: match.winner, gameCompleted, matchCompleted,
        };
        broadcastScoreUpdate(io, req.params.id, payload);
        if (matchCompleted) {
          broadcastMatchComplete(io, match);
        }
      }
      res.json({ match, gameCompleted, matchCompleted });
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async undoPoint(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.undoPoint(req.params.id, userId, userName);
      const io = (req as any).app.get('io');
      if (io) {
        broadcastScoreUpdate(io, req.params.id, {
          matchId: String(match._id), name: match.name, players: match.players,
          match_type: match.match_type, current_score: match.current_score,
          sets_won: match.sets_won, current_game: match.current_game,
          game_scores: match.game_scores, serving: match.serving,
          status: match.status, winner: match.winner,
          gameCompleted: false, matchCompleted: false,
        });
      }
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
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
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:score_corrected', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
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
      const io = (req as any).app.get('io');
      if (io) {
        broadcastMatchEvent(io, req.params.id, 'match:penalty', { match, penalty });
        broadcastScoreUpdate(io, req.params.id, {
          matchId: String(match._id), current_score: match.current_score,
          sets_won: match.sets_won, status: match.status, serving: match.serving,
          current_game: match.current_game, game_scores: match.game_scores, winner: match.winner,
        });
      }
      if (match.status === 'completed') {
        if (io) broadcastMatchComplete(io, match);
        updateRankingsForMatch(String(match._id)).catch((e) => console.error('[Rankings] penalty update failed:', e?.message));
      }
      res.json({ match, penalty });
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async getPenalties(req: Request, res: Response) {
    try {
      const penalties = await MatchService.getPenalties(req.params.id);
      res.json(penalties);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  // ── Scorer management ────────────────────────────────────────────────────

  async transferScorer(req: Request, res: Response) {
    try {
      const { newScorerId, newScorerName } = req.body;
      if (!newScorerId) return res.status(400).json({ message: 'newScorerId is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.transferScorer(req.params.id, newScorerId, newScorerName || '', userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:scorer_changed', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  // ── Break management ─────────────────────────────────────────────────────

  async startBreak(req: Request, res: Response) {
    try {
      const { type, reason, side } = req.body;
      if (!type) return res.status(400).json({ message: 'type is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.startBreak(req.params.id, type, reason, side, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:paused', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async endBreak(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.endBreak(req.params.id, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:resumed', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  // ── Court & ends ─────────────────────────────────────────────────────────

  async changeCourt(req: Request, res: Response) {
    try {
      const { court, reason } = req.body;
      if (!court) return res.status(400).json({ message: 'court is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.changeCourt(req.params.id, court, reason, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:court_changed', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async changeEnds(req: Request, res: Response) {
    try {
      const { reason } = req.body;
      const { userId, userName } = caller(req);
      const match = await MatchService.changeEnds(req.params.id, reason, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:ends_changed', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  // ── Match management ─────────────────────────────────────────────────────

  async endMatch(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.endMatch(req.params.id, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchComplete(io, match);
      updateRankingsForMatch(String(match._id)).catch(() => {});
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async abandonMatch(req: Request, res: Response) {
    try {
      const { reason } = req.body;
      const { userId, userName } = caller(req);
      const match = await MatchService.abandonMatch(req.params.id, reason, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchAbandoned(io, match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async declareWalkover(req: Request, res: Response) {
    try {
      const { winningSide, reason } = req.body;
      if (!winningSide) return res.status(400).json({ message: 'winningSide (1 or 2) is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.declareWalkover(req.params.id, Number(winningSide) as 1 | 2, reason, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:walkover', match);
      updateRankingsForMatch(String(match._id)).catch((e) => console.error('[Rankings] walkover update failed:', e?.message));
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async recordRetirement(req: Request, res: Response) {
    try {
      const { retiringSide, reason } = req.body;
      if (!retiringSide) return res.status(400).json({ message: 'retiringSide (1 or 2) is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.recordRetirement(req.params.id, Number(retiringSide) as 1 | 2, reason, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:retired', match);
      updateRankingsForMatch(String(match._id)).catch((e) => console.error('[Rankings] retire update failed:', e?.message));
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async recordDisqualification(req: Request, res: Response) {
    try {
      const { disqualifiedSide, reason } = req.body;
      if (!disqualifiedSide) return res.status(400).json({ message: 'disqualifiedSide (1 or 2) is required' });
      const { userId, userName } = caller(req);
      const match = await MatchService.recordDisqualification(req.params.id, Number(disqualifiedSide) as 1 | 2, reason, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:disqualified', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  async updateSettings(req: Request, res: Response) {
    try {
      const { userId, userName } = caller(req);
      const match = await MatchService.updateSettings(req.params.id, req.body, userId, userName);
      const io = (req as any).app.get('io');
      if (io) broadcastMatchEvent(io, req.params.id, 'match:settings_changed', match);
      res.json(match);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },

  // ── Audit log ────────────────────────────────────────────────────────────

  async getAuditLog(req: Request, res: Response) {
    try {
      const log = await MatchService.getAuditLog(req.params.id);
      res.json(log);
    } catch (err: any) {
      res.status(err.message === 'Match not found' ? 404 : 400).json({ message: err.message });
    }
  },
};
