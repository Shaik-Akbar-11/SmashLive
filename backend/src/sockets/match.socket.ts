import { Server } from 'socket.io';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MatchService } from '../services/match.service';
import { stripSensitiveDeep, toMatchSummary, toPublicMatchDetail } from '../utils/publicDto';
import { config } from '../config';

export const initMatchSockets = (io: Server) => {
  io.on('connection', (socket) => {
    // Authenticated private notification room (only joins if a valid HS256 access token is supplied)
    const authToken = socket.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken) {
      try {
        const decoded: any = jwt.verify(authToken, config.jwtSecret, { algorithms: ['HS256'] });
        if (decoded?.id && mongoose.isValidObjectId(String(decoded.id))) {
          socket.join(`user:${String(decoded.id)}`);
        }
      } catch {
        // Anonymous / expired token — allowed to watch public match rooms only
      }
    }

    // Explicit authenticated room rejoin after silent access-token refresh
    socket.on('user:subscribe', (token: string) => {
      if (typeof token !== 'string' || !token) return;
      try {
        const decoded: any = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
        if (decoded?.id && mongoose.isValidObjectId(String(decoded.id))) {
          socket.join(`user:${String(decoded.id)}`);
        }
      } catch {
        // Reject silently
      }
    });

    // Client joins a public match room to receive live score updates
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
  });
};

export function broadcastScoreUpdate(io: Server, matchId: string, payload: object) {
  const safe = stripSensitiveDeep(payload);
  io.to(matchId).emit('score:update', safe);
  io.emit('feed:score_update', safe);
}

export function broadcastMatchComplete(io: Server, match: any) {
  const safe = toMatchSummary(match);
  io.to(String(match._id)).emit('match:completed', safe);
  io.emit('feed:match_completed', safe);
}

export function broadcastMatchCreated(io: Server, match: any) {
  io.emit('feed:match_created', toMatchSummary(match));
}

export function broadcastMatchAbandoned(io: Server, match: any) {
  const safe = toMatchSummary(match);
  io.to(String(match._id)).emit('match:abandoned', safe);
  io.emit('feed:match_abandoned', safe);
}

export function broadcastMatchEvent(io: Server, matchId: string, event: string, payload: any) {
  const safe = stripSensitiveDeep(payload);
  io.to(matchId).emit(event, safe);
  io.emit(`feed:${event.replace('match:', '')}`, safe);
}
