import { Response, NextFunction } from 'express';
import { Match } from '../models/Match';
import { Tournament } from '../models/Tournament';

/** Helper: checks whether userId owns or is delegated to manage a tournament. */
export function isTournamentManagerDoc(t: any, userId: string, role?: string): boolean {
  if (!t || !userId) return false;
  if (role === 'admin') return true;
  if (t.creatorId && String(t.creatorId) === userId) return true;
  if (t.createdBy && String(t.createdBy) === userId) return true;
  if (Array.isArray(t.delegatedOrganizers) && t.delegatedOrganizers.some((id: any) => String(id) === userId)) {
    return true;
  }
  return false;
}

/** Helper: checks whether userId is a participant listed on match.playerIds. */
export function isMatchParticipantDoc(m: any, userId: string): boolean {
  if (!m || !userId) return false;
  if (Array.isArray(m.playerIds) && m.playerIds.some((id: any) => String(id) === userId)) {
    return true;
  }
  return false;
}

/**
 * Checks if the user is authorized to score/control the match:
 *   - admin
 *   - match creator (createdBy) or organizerId
 *   - current assigned scorer (scorerId)
 *   - referee only for legacy ownerless matches (matches without createdBy/organizerId)
 */
export const matchOwner = async (req: any, res: Response, next: NextFunction) => {
  try {
    const match = await Match.findById(req.params.id).lean();
    if (!match) return res.status(404).json({ message: 'Match not found' });

    const userId = String(req.user._id);
    const role = req.user.role;
    const m: any = match;

    if (role === 'admin') {
      req.matchDoc = match;
      return next();
    }

    if (!m.createdBy && !m.organizerId) {
      if (role === 'referee') {
        req.matchDoc = match;
        return next();
      }
      return res.status(403).json({ message: 'Only a referee or admin can control legacy matches without an owner' });
    }
    if (m.createdBy && String(m.createdBy) === userId) {
      req.matchDoc = match;
      return next();
    }
    if (m.organizerId && String(m.organizerId) === userId) {
      req.matchDoc = match;
      return next();
    }
    if (m.scorerId && String(m.scorerId) === userId) {
      req.matchDoc = match;
      return next();
    }

    return res.status(403).json({ message: 'Only the match creator, assigned scorer, or an admin can perform this action' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * Stricter check — only creator, organizer, or admin (or referee on legacy ownerless matches)
 * may perform administrative actions (scorer transfer, reschedule, cancel, walkover, disqualification, settings changes).
 */
export const matchAdmin = async (req: any, res: Response, next: NextFunction) => {
  try {
    const match = await Match.findById(req.params.id).lean();
    if (!match) return res.status(404).json({ message: 'Match not found' });

    const userId = String(req.user._id);
    const role = req.user.role;
    const m: any = match;

    if (role === 'admin') {
      req.matchDoc = match;
      return next();
    }
    if (!m.createdBy && !m.organizerId) {
      if (role === 'referee') {
        req.matchDoc = match;
        return next();
      }
      return res.status(403).json({ message: 'Only a referee or admin can manage legacy matches without an owner' });
    }
    if (m.createdBy && String(m.createdBy) === userId) {
      req.matchDoc = match;
      return next();
    }
    if (m.organizerId && String(m.organizerId) === userId) {
      req.matchDoc = match;
      return next();
    }

    return res.status(403).json({ message: 'Only the match creator, organizer, or admin can perform this action' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/** Allows match participants, creator, organizer, referee, or admin. */
export const matchParticipant = async (req: any, res: Response, next: NextFunction) => {
  try {
    const match = await Match.findById(req.params.id).lean();
    if (!match) return res.status(404).json({ message: 'Match not found' });

    const userId = String(req.user._id);
    const role = req.user.role;
    const m: any = match;

    if (
      role === 'admin' ||
      role === 'referee' ||
      (m.createdBy && String(m.createdBy) === userId) ||
      (m.organizerId && String(m.organizerId) === userId) ||
      isMatchParticipantDoc(m, userId)
    ) {
      req.matchDoc = match;
      return next();
    }

    return res.status(403).json({ message: 'Only match participants or officials can perform this action' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * Unified tournament ownership / management guard.
 * Safely checks `creatorId`, legacy `createdBy`, `delegatedOrganizers[]`, or `admin`.
 */
export const tournamentOwner = async (req: any, res: Response, next: NextFunction) => {
  try {
    const tournament = await Tournament.findById(req.params.id).lean();
    if (!tournament) return res.status(404).json({ message: 'Tournament not found' });

    const userId = String(req.user._id);
    if (!isTournamentManagerDoc(tournament, userId, req.user.role)) {
      return res.status(403).json({ message: 'Only the tournament organizer can perform this action' });
    }
    req.tournamentDoc = tournament;
    next();
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};
