import express from 'express';
import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { protect } from '../middlewares/auth.middleware';

const router = express.Router();

const DEFAULT_PREFS = {
  inApp: true,
  tournaments: true,
  matches: true,
  followers: true,
  followedActivity: true,
};

// GET /api/notifications/preferences
router.get('/preferences', protect, async (req: any, res) => {
  try {
    const user: any = await User.findById(req.user._id).select('notificationPreferences').lean();
    res.json({ preferences: { ...DEFAULT_PREFS, ...(user?.notificationPreferences || {}) } });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// PATCH /api/notifications/preferences
router.patch('/preferences', protect, async (req: any, res) => {
  try {
    const body = req.body || {};
    const updates: Record<string, boolean> = {};
    (['inApp', 'tournaments', 'matches', 'followers', 'followedActivity'] as const).forEach((key) => {
      if (typeof body[key] === 'boolean') {
        updates[`notificationPreferences.${key}`] = body[key];
      }
    });
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid preference fields provided.' });
    }
    const updated: any = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: 'after' }
    ).select('notificationPreferences').lean();
    res.json({ preferences: { ...DEFAULT_PREFS, ...(updated?.notificationPreferences || {}) } });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/notifications — strictly authenticated user's own notifications (paginated)
router.get('/', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const unreadOnly = req.query.unread === 'true';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '30'), 10) || 30));
    const skip = (page - 1) * limit;

    const filter: any = { userId: uid };
    if (unreadOnly) filter.readAt = null;

    const [items, unreadCount, total] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments({ userId: uid, readAt: null }),
      Notification.countDocuments(filter),
    ]);

    res.json({
      notifications: items,
      unreadCount,
      pagination: { page, limit, total, hasMore: skip + items.length < total },
    });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', protect, async (req: any, res) => {
  try {
    await Notification.updateMany({ userId: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
    res.json({ message: 'All notifications marked as read.' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', protect, async (req: any, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid notification ID.' });
    }
    const doc = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' }
    ).lean();
    if (!doc) return res.status(404).json({ message: 'Notification not found.' });
    res.json(doc);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
