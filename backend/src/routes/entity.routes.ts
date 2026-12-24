import express, { Request, Response } from 'express';
import { Entity } from '../models/Entity';
import { protect } from '../middlewares/auth.middleware';

const router = express.Router();

const VALID_TYPES = ['city', 'venue', 'club', 'university'];

/**
 * GET /api/entities?type=city&q=mum
 * Returns matching entities. Requires at least 2 characters.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const type = req.query.type as string;
    const q    = (req.query.q as string || '').trim();

    if (!type || !VALID_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Valid type is required: city | venue | club | university' });
    }
    if (q.length < 2) return res.json([]);

    const filter: any = {
      type,
      nameLower: { $regex: q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') },
    };
    const results = await Entity.find(filter).sort({ name: 1 }).limit(10).lean();
    res.json(results);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

/**
 * POST /api/entities
 * Create a new entity. Silently returns existing one if duplicate.
 */
router.post('/', protect, async (req: Request, res: Response) => {
  try {
    const { type, name, state, city } = req.body || {};
    if (!type || !VALID_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Valid type required' });
    }
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ message: 'Name must be a string between 2 and 100 characters' });
    }

    const trimmed   = name.trim();
    const nameLower = trimmed.toLowerCase();

    // Return existing if found
    const existing = await Entity.findOne({ type, nameLower });
    if (existing) return res.json(existing);

    const entity = await Entity.create({
      type,
      name: trimmed,
      nameLower,
      state: typeof state === 'string' ? state.trim().slice(0, 80) : undefined,
      city: typeof city === 'string' ? city.trim().slice(0, 80) : undefined,
    });
    res.status(201).json(entity);
  } catch (err: any) {
    if (err.code === 11000) {
      const trimmedLower = typeof req.body?.name === 'string' ? req.body.name.trim().toLowerCase() : '';
      const found = trimmedLower ? await Entity.findOne({ type: req.body.type, nameLower: trimmedLower }) : null;
      if (found) return res.json(found);
      return res.status(409).json({ message: 'Entity already exists' });
    }
    res.status(400).json({ message: err.message });
  }
});

export default router;
