import type { Server } from 'socket.io';
import { Notification, type NotificationType } from '../models/Notification';
import { User } from '../models/User';
import { stripSensitiveDeep } from '../utils/publicDto';

let ioRef: Server | null = null;

export function setNotificationIo(io: Server): void {
  ioRef = io;
}

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  dedupeKey?: string;
  metadata?: Record<string, any>;
}

const TOURNAMENT_TYPES = new Set<NotificationType>([
  'tournament_registration',
  'registration_approved',
  'registration_rejected',
  'registration_waitlisted',
  'tournament_announcement',
  'organizer_inquiry',
  'draw_published',
  'next_round_qualified',
  'opponent_confirmed',
  'tournament_completed',
  'walkover_declared',
]);

const MATCH_TYPES = new Set<NotificationType>([
  'match_invitation',
  'invitation_accepted',
  'invitation_declined',
  'reschedule_requested',
  'match_scheduled',
  'match_rescheduled',
  'match_cancelled',
  'match_reminder',
  'result_confirmation',
  'result_dispute',
]);

function allowsNotification(prefs: any, type: NotificationType): boolean {
  if (!prefs) return true;
  if (prefs.inApp === false) return false;
  if (type === 'new_follower' && prefs.followers === false) return false;
  if (type === 'followed_player_activity' && prefs.followedActivity === false) return false;
  if (TOURNAMENT_TYPES.has(type) && prefs.tournaments === false) return false;
  if (MATCH_TYPES.has(type) && prefs.matches === false) return false;
  return true;
}

function emitSocketNotification(userId: string, doc: any): void {
  if (!ioRef) return;
  ioRef.to(`user:${String(userId)}`).emit('notification:new', {
    _id: doc._id,
    type: doc.type,
    title: doc.title,
    message: doc.message,
    link: doc.link || '',
    metadata: doc.metadata || {},
    readAt: null,
    createdAt: doc.createdAt || new Date(),
  });
}

/**
 * Persist a notification in MongoDB (deduplicated if dedupeKey is set),
 * respecting user notificationPreferences, and deliver strictly to `user:<userId>`.
 */
export async function sendUserNotification(input: NotifyInput): Promise<void> {
  if (!input.userId) return;

  try {
    // Check user notification preferences safely (skip if mock doesn't expose select)
    try {
      const q: any = User.findById(input.userId);
      const u: any = q && typeof q.select === 'function'
        ? await q.select('notificationPreferences').lean()
        : await q;
      if (u && !allowsNotification(u.notificationPreferences, input.type)) return;
    } catch {
      // Fail open on preference lookup error so critical match notices aren't lost
    }

    const doc = await Notification.create({
      userId: input.userId,
      type: input.type,
      title: input.title.slice(0, 120),
      message: input.message.slice(0, 500),
      link: input.link || '',
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
      metadata: stripSensitiveDeep(input.metadata || {}),
    });

    emitSocketNotification(String(input.userId), doc);
  } catch (err: any) {
    // Ignore duplicate key errors when dedupeKey prevents duplicate notifications
    if (err?.code === 11000) return;
    console.error('[Notification] Failed to persist notification:', err?.message || err);
  }
}

/**
 * Batch-persist notifications for multiple recipients with preference filtering
 * and per-user namespaced dedupeKeys. Uses insertMany({ ordered: false }) when available.
 */
export async function notifyManyUsers(userIds: string[], base: Omit<NotifyInput, 'userId'>): Promise<void> {
  const unique = Array.from(new Set(userIds.filter(Boolean).map(String)));
  if (unique.length === 0) return;

  // Small batches use single helper directly (also keeps mocks simple)
  if (unique.length <= 3 || typeof (Notification as any).insertMany !== 'function') {
    await Promise.all(
      unique.map((uid) =>
        sendUserNotification({
          ...base,
          userId: uid,
          ...(base.dedupeKey ? { dedupeKey: `${base.dedupeKey}:${uid}` } : {}),
        })
      )
    );
    return;
  }

  let allowedIds = unique;
  try {
    const uq: any = User.find({ _id: { $in: unique } });
    const rows: any[] = uq && typeof uq.select === 'function'
      ? await uq.select('_id notificationPreferences').lean()
      : [];
    if (rows.length > 0) {
      const prefMap = new Map<string, any>();
      rows.forEach((r) => prefMap.set(String(r._id), r.notificationPreferences));
      allowedIds = unique.filter((uid) => allowsNotification(prefMap.get(uid), base.type));
    }
  } catch {
    // Fail open
  }

  if (allowedIds.length === 0) return;
  const cleanMeta = stripSensitiveDeep(base.metadata || {});
  const docs = allowedIds.map((uid) => ({
    userId: uid,
    type: base.type,
    title: base.title.slice(0, 120),
    message: base.message.slice(0, 500),
    link: base.link || '',
    ...(base.dedupeKey ? { dedupeKey: `${base.dedupeKey}:${uid}` } : {}),
    metadata: cleanMeta,
    readAt: null,
  }));

  try {
    const inserted = await Notification.insertMany(docs, { ordered: false });
    inserted.forEach((doc: any) => emitSocketNotification(String(doc.userId), doc));
  } catch (err: any) {
    // With ordered: false, Mongo still inserts non-duplicates and populates err.insertedDocs
    const inserted = Array.isArray(err?.insertedDocs) ? err.insertedDocs : [];
    inserted.forEach((doc: any) => emitSocketNotification(String(doc.userId), doc));
    if (err?.code !== 11000 && !err?.writeErrors) {
      console.error('[Notification] Batch insert error:', err?.message || err);
    }
  }
}

/**
 * Notify active public followers about a player's public activity (match started/completed, tournament joined).
 * Never sends private details or excessive per-point spam.
 */
export async function notifyFollowersOfActivity(
  actorUserId: string,
  payload: { title: string; message: string; link: string; dedupeKey: string; metadata?: Record<string, any> }
): Promise<void> {
  if (!actorUserId) return;
  try {
    const q: any = User.findById(actorUserId);
    const actor: any = q && typeof q.select === 'function'
      ? await q.select('followers isPublic accountStatus name').lean()
      : await q;
    if (!actor || actor.isPublic === false || actor.accountStatus === 'suspended' || actor.accountStatus === 'deleted') {
      return;
    }
    const followerIds = Array.isArray(actor.followers) ? actor.followers.map(String) : [];
    if (followerIds.length === 0) return;
    await notifyManyUsers(followerIds, {
      type: 'followed_player_activity',
      title: payload.title,
      message: payload.message,
      link: payload.link,
      dedupeKey: payload.dedupeKey,
      metadata: payload.metadata,
    });
  } catch (err: any) {
    console.error('[Notification] Follower activity fanout failed:', err?.message || err);
  }
}
