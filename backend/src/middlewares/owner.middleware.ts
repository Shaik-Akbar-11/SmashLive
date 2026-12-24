import { Request, Response, NextFunction } from 'express';
import { Match } from '../models/Match';
import { Tournament } from '../models/Tournament';

/**
 * Checks if the user is authorized to control the match.
 * Authorized if any of:
 *   - match has no createdBy (legacy)
 *   - user is the creator
 *   - user is the current assigned scorer (scorerId)
 *   - user role is 'admin' or 'referee'
 */
export const matchOwner = async (req: any, res: Response, next: NextFunction) => {
  try {
    const match = await Match.findById(req.params.id).lean();
    if (!match) return res.status(404).json({ message: 'Match not found' });

    const userId  = String(req.user._id);
    const role    = req.user.role;

    // Admins and referees always pass
    if (role === 'admin' || role === 'referee') return next();

    // No creator set — fail closed (admin/referee only)
    if (!(match as any).createdBy) {
      return res.status(403).json({ message: 'Only a referee or admin can control legacy matches without an owner' });
    }

    // Creator passes
    if (String((match as any).createdBy) === userId) return next();

    // Assigned scorer passes
    if ((match as any).scorerId && String((match as any).scorerId) === userId) return next();

    return res.status(403).json({ message: 'Only the match creator, assigned scorer, or a referee/admin can perform this action' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * Stricter check — only creator, admin, or referee may perform administrative actions
 * (scorer transfer, walkover, disqualification, settings changes).
 */
export const matchAdmin = async (req: any, res: Response, next: NextFunction) => {
  try {
    const match = await Match.findById(req.params.id).lean();
    if (!match) return res.status(404).json({ message: 'Match not found' });

    const userId = String(req.user._id);
    const role   = req.user.role;

    if (role === 'admin' || role === 'referee') return next();
    if (!(match as any).createdBy) {
      return res.status(403).json({ message: 'Only a referee or admin can manage legacy matches without an owner' });
    }
    if (String((match as any).createdBy) === userId) return next();

    return res.status(403).json({ message: 'Only the match creator, referee, or admin can perform this action' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * Middleware to check if the logged-in user created this tournament.
 */
export const tournamentOwner = async (req: any, res: Response, next: NextFunction) => {
  try {
    const tournament = await Tournament.findById(req.params.id).lean();
    if (!tournament) return res.status(404).json({ message: 'Tournament not found' });

    // If no createdBy, deny access
    if (!(tournament as any).createdBy) {
      return res.status(403).json({ message: 'Only the tournament creator can perform this action' });
    }

    if (String((tournament as any).createdBy) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the tournament creator can perform this action' });
    }
    next();
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};
