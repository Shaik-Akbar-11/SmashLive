import express from 'express';
import mongoose from 'mongoose';
import { protect, optionalProtect, authorize } from '../middlewares/auth.middleware';
import { PlayerService } from '../services/player.service';
import { User } from '../models/User';
import {
  USER_PUBLIC_PROJECTION,
  stripSensitiveDeep,
  toPublicPlayer,
} from '../utils/publicDto';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination';

const router = express.Router();
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/players — returns public athletes from the authoritative User collection
 * (consistent with GET /api/analytics/stats). Supports pagination, sorting, search & following filter.
 */
router.get('/', optionalProtect, async (req: any, res) => {
  try {
    const pagination = parsePagination(req.query as Record<string, any>);
    const filter: Record<string, any> = {
      isPublic: { $ne: false },
      accountStatus: { $nin: ['suspended', 'deleted'] },
    };

    if (typeof req.query.state === 'string' && req.query.state.trim()) {
      filter.state = new RegExp(`^${escapeRegex(req.query.state.trim())}$`, 'i');
    }
    if (typeof req.query.district === 'string' && req.query.district.trim()) {
      filter.district = new RegExp(`^${escapeRegex(req.query.district.trim())}$`, 'i');
    }
    if (typeof req.query.playingLevel === 'string' && req.query.playingLevel.trim()) {
      filter.playingLevel = req.query.playingLevel.trim();
    }
    if (typeof req.query.gender === 'string' && req.query.gender.trim()) {
      filter.gender = req.query.gender.trim();
    }
    if (typeof req.query.minRating === 'string' && req.query.minRating.trim()) {
      const minR = Number(req.query.minRating);
      if (Number.isFinite(minR)) filter.rankingPoints = { $gte: minR };
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: rx }, { username: rx }, { smashId: rx }, { club: rx }, { university: rx }];
    }

    let myFollowingSet: Set<string> | null = null;
    if (req.user?._id) {
      const me: any = await User.findById(req.user._id).select('following').lean();
      const followingIds = Array.isArray(me?.following) ? me.following : [];
      myFollowingSet = new Set(followingIds.map(String));
      if (req.query.following === 'true') {
        if (followingIds.length === 0) {
          return res.json(buildPaginatedResponse([], 0, pagination.page, pagination.limit));
        }
        filter._id = { $in: followingIds };
      }
    } else if (req.query.following === 'true') {
      return res.json(buildPaginatedResponse([], 0, pagination.page, pagination.limit));
    }

    const sortKey = String(req.query.sort || 'rating');
    const sortSpec: Record<string, 1 | -1> =
      sortKey === 'matchesPlayed'
        ? { matchesPlayed: -1, rankingPoints: -1, _id: -1 }
        : sortKey === 'recent'
          ? { createdAt: -1, _id: -1 }
          : sortKey === 'name'
            ? { name: 1, _id: 1 }
            : { rankingPoints: -1, createdAt: -1, _id: -1 };

    const [users, total] = await Promise.all([
      User.find(filter)
        .select(USER_PUBLIC_PROJECTION)
        .sort(sortSpec)
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const rows = users.map((u: any) => ({
      ...toPublicPlayer(u),
      ...(myFollowingSet ? { isFollowing: myFollowingSet.has(String(u._id)) } : {}),
    }));

    res.json(buildPaginatedResponse(rows, total, pagination.page, pagination.limit));
  } catch (err: any) {
    res.status(err?.status || 400).json({ message: err.message });
  }
});

router.post('/', protect, authorize('admin', 'referee'), async (req, res) => {
  try {
    const player = await PlayerService.createPlayer(req.body);
    res.status(201).json(stripSensitiveDeep(player));
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let user: any = null;
    if (mongoose.isValidObjectId(id)) {
      user = await User.findOne({ _id: id, isPublic: { $ne: false } })
        .select(USER_PUBLIC_PROJECTION)
        .lean();
    }
    if (!user) {
      user = await User.findOne({ smashId: id, isPublic: { $ne: false } })
        .select(USER_PUBLIC_PROJECTION)
        .lean();
    }
    if (user) {
      return res.json(toPublicPlayer(user));
    }

    // Fallback for legacy Player collection entries (still stripped of any PII)
    if (mongoose.isValidObjectId(id)) {
      const legacy = await PlayerService.getPlayerById(id);
      return res.json(stripSensitiveDeep(legacy));
    }
    return res.status(404).json({ message: 'Player not found' });
  } catch (err: any) {
    res.status(404).json({ message: err.message });
  }
});

router.patch('/:id', protect, authorize('admin', 'referee'), async (req, res) => {
  try {
    const player = await PlayerService.updatePlayer(req.params.id, req.body);
    res.json(player);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const player = await PlayerService.deletePlayer(req.params.id);
    res.json(player);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
