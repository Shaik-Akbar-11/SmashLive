import express from 'express';
import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { protect } from '../middlewares/auth.middleware';

const router = express.Router();

// GET /api/notifications — strictly authenticated user's own notifications
router.get('/', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    const unreadOnly = req.query.unread === 'true';
    const filter: any = { userId: uid };
    if (unreadOnly) filter.readAt = null;

    const [items, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: uid, readAt: null }),
    ]);

    res.json({ notifications: items, unreadCount });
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
