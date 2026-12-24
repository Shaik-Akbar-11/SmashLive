import { Server } from 'socket.io';
import mongoose from 'mongoose';
import { MatchService } from '../services/match.service';
import { stripSensitiveDeep, toMatchSummary, toPublicMatchDetail } from '../utils/publicDto';

export const initMatchSockets = (io: Server) => {
  io.on('connection', (socket) => {

    // Client joins a match room to receive live score updates
    socket.on('match:join', async (matchId: string) => {
      if (typeof matchId !== 'string' || !mongoose.isValidObjectId(matchId)) {
        socket.emit('match:error', { message: 'Invalid match ID' });
        return;
      }
      socket.join(matchId);

      // Send current authoritative sanitized state on reconnect
      try {
        const match = await MatchService.getMatchById(matchId);
        socket.emit('match:state', toPublicMatchDetail(match));
      } catch {
        socket.emit('match:error', { message: 'Match not found' });
      }
    });

    socket.on('match:leave', (matchId: string) => {
      if (typeof matchId !== 'string' || !mongoose.isValidObjectId(matchId)) return;
      socket.leave(matchId);
    });

    // NOTE: score:broadcast from client is intentionally NOT handled here.
    // All scoring goes through POST /api/matches/:id/score (validated by backend).
  });
};

/**
 * Broadcast a sanitized score update to both the match room and the global feed.
 * Called from the match controller after every validated point.
 */
export function broadcastScoreUpdate(io: Server, matchId: string, payload: object) {
  const safe = stripSensitiveDeep(payload);
  io.to(matchId).emit('score:update', safe);
  io.emit('feed:score_update', safe);
}

/**
 * Broadcast a sanitized match completion event globally.
 */
export function broadcastMatchComplete(io: Server, match: any) {
  const safe = toMatchSummary(match);
  io.to(String(match._id)).emit('match:completed', safe);
  io.emit('feed:match_completed', safe);
}

/**
 * Broadcast a sanitized new match creation globally so Live Match list updates.
 */
export function broadcastMatchCreated(io: Server, match: any) {
  io.emit('feed:match_created', toMatchSummary(match));
}

/**
 * Broadcast a sanitized match abandonment event globally.
 */
export function broadcastMatchAbandoned(io: Server, match: any) {
  const safe = toMatchSummary(match);
  io.to(String(match._id)).emit('match:abandoned', safe);
  io.emit('feed:match_abandoned', safe);
}

/**
 * Broadcast a sanitized named match event to the match room and global feed.
 * Used for penalties, scorer changes, breaks, court changes, etc.
 */
export function broadcastMatchEvent(io: Server, matchId: string, event: string, payload: any) {
  const safe = stripSensitiveDeep(payload);
  io.to(matchId).emit(event, safe);
  io.emit(`feed:${event.replace('match:', '')}`, safe);
}
