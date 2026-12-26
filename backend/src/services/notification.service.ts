import type { Server } from 'socket.io';
import { Notification, type NotificationType } from '../models/Notification';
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

/**
 * Persist a notification in MongoDB (deduplicated if dedupeKey is set)
 * and deliver strictly to the recipient's private Socket.IO room `user:<userId>`.
 */
export async function sendUserNotification(input: NotifyInput): Promise<void> {
  if (!input.userId) return;

  try {
    const doc = await Notification.create({
      userId: input.userId,
      type: input.type,
      title: input.title.slice(0, 120),
      message: input.message.slice(0, 500),
      link: input.link || '',
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
      metadata: stripSensitiveDeep(input.metadata || {}),
    });

    if (ioRef) {
      ioRef.to(`user:${String(input.userId)}`).emit('notification:new', {
        _id: doc._id,
        type: doc.type,
        title: doc.title,
        message: doc.message,
        link: doc.link,
        readAt: null,
        createdAt: doc.createdAt,
      });
    }
  } catch (err: any) {
    // Ignore duplicate key errors when dedupeKey prevents duplicate reminders
    if (err?.code === 11000) return;
    console.error('[Notification] Failed to persist notification:', err?.message || err);
  }
}

export async function notifyManyUsers(userIds: string[], base: Omit<NotifyInput, 'userId'>): Promise<void> {
  const unique = Array.from(new Set(userIds.filter(Boolean).map(String)));
  await Promise.all(
    unique.map((uid) =>
      sendUserNotification({
        ...base,
        userId: uid,
        ...(base.dedupeKey ? { dedupeKey: `${base.dedupeKey}:${uid}` } : {}),
      })
    )
  );
}
