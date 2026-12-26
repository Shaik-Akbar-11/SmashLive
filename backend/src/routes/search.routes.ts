import express, { Request, Response } from 'express';
import { User } from '../models/User';
import { Match } from '../models/Match';
import { Tournament } from '../models/Tournament';
import { Entity } from '../models/Entity';
import {
  MATCH_SUMMARY_PROJECTION,
  toMatchSummary,
  toPublicPlayerSummary,
  toPublicTournamentSummary,
} from '../utils/publicDto';

const router = express.Router();

const MIN_QUERY_LENGTH = 2;
const MAX_PER_TYPE = 5;

/**
 * GET /api/search?q=akbar
 * Returns grouped search results across public players, matches, tournaments, and entities.
 * Minimum 2 characters (returns HTTP 400 for shorter queries). No auth required — public DTOs only.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < MIN_QUERY_LENGTH) {
      return res.status(400).json({
        message: `Search query must be at least ${MIN_QUERY_LENGTH} characters.`,
        minLength: MIN_QUERY_LENGTH,
      });
    }

    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const limitRaw = req.query.limit !== undefined ? Number(req.query.limit) : MAX_PER_TYPE;
    const perType = Number.isInteger(limitRaw) && limitRaw >= 1
      ? Math.min(limitRaw, 20)
      : MAX_PER_TYPE;

    const [players, matches, tournaments, entities] = await Promise.all([
      // Public players only — search by name, smashId, state, district, club, university
      User.find({
        isPublic: { $ne: false },
        role: { $in: ['player', 'admin', 'referee'] },
        $or: [
          { name: regex },
          { smashId: regex },
          { state: regex },
          { district: regex },
          { club: regex },
          { university: regex },
        ],
      })
        .select('_id name smashId avatar state district club university rankingPoints matchesPlayed')
        .sort({ rankingPoints: -1, _id: -1 })
        .limit(perType)
        .lean(),

      // Matches — search by name, player names, court (summary projection only)
      Match.find({
        $or: [
          { name: regex },
          { 'players.p1.name': regex },
          { 'players.p2.name': regex },
          { 'players.sideA.0.name': regex },
          { 'players.sideB.0.name': regex },
          { court: regex },
        ],
      })
        .select(MATCH_SUMMARY_PROJECTION)
        .sort({ createdAt: -1, _id: -1 })
        .limit(perType)
        .lean(),

      // Tournaments — search by name, city, venue, organizer
      Tournament.find({
        $or: [
          { name: regex },
          { city: regex },
          { venue: regex },
          { organizer: regex },
        ],
      })
        .select('_id name slug status format city venue organizer start_date end_date category')
        .sort({ createdAt: -1, _id: -1 })
        .limit(perType)
        .lean(),

      // Entities (venues, cities, clubs, universities)
      Entity.find({ name: regex })
        .select('_id type name state city')
        .sort({ type: 1, name: 1 })
        .limit(perType * 2)
        .lean(),
    ]);

    res.json({
      players: players.map(toPublicPlayerSummary),
      matches: matches.map((m) => toMatchSummary(m)),
      tournaments: tournaments.map(toPublicTournamentSummary),
      entities: entities.map((e: any) => ({
        _id: e._id,
        type: e.type,
        name: e.name,
        state: e.state,
        city: e.city,
      })),
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
