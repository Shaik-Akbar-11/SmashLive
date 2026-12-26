/**
 * Match reminder service.
 * Runs every 2 minutes, persists deduplicated Notification records, and sends
 * reminders strictly to participants' private Socket.IO rooms `user:<userId>`.
 * Never broadcasts private player reminders to the global public feed.
 */

import { Match } from '../models/Match';
import type { EmailProvider } from './email.provider';
import type { Server } from 'socket.io';
import { notifyManyUsers } from './notification.service';
import { extractPlayerUserIds } from '../utils/scheduling';

const REMIND_30_MS   = 30 * 60 * 1000;
const REMIND_5_MS    = 5  * 60 * 1000;
const CHECK_INTERVAL = 2  * 60 * 1000;

let emailProvider: EmailProvider | null = null;
let ioServer: Server | null = null;

export function setReminderEmailProvider(p: EmailProvider) { emailProvider = p; }
export function setReminderIo(io: Server) { ioServer = io; }

async function checkAndNotify() {
  try {
    const now = new Date();
    const windows = [
      {
        ms: REMIND_30_MS, flag: 'reminded30', label: '30m',
        msgFn: (name: string) => `"${name}" starts in 30 minutes.`,
        lowerMs: REMIND_5_MS,
      },
      {
        ms: REMIND_5_MS, flag: 'reminded5', label: '5m',
        msgFn: (name: string) => `"${name}" starts in 5 minutes. Head to the court.`,
        lowerMs: 0,
      },
      {
        ms: 0, flag: 'remindedNow', label: 'now',
        msgFn: (name: string) => `It is time to start "${name}".`,
        lowerMs: -1,
      },
    ];

    for (const { ms, flag, label, msgFn, lowerMs } of windows) {
      let upcoming: any[];
      if (ms === 0) {
        const cutoff = new Date(now.getTime() - 15 * 60 * 1000);
        upcoming = await Match.find({
          status: { $in: ['scheduled', 'confirmed'] },
          scheduledAt: { $gte: cutoff, $lte: now },
          [flag]: { $ne: true },
        }).lean();
      } else {
        upcoming = await Match.find({
          status: { $in: ['scheduled', 'confirmed'] },
          scheduledAt: {
            $gt: new Date(now.getTime() + lowerMs),
            $lte: new Date(now.getTime() + ms),
          },
          [flag]: { $ne: true },
        }).lean();
      }

      for (const match of upcoming) {
        await Match.findByIdAndUpdate(match._id, { $set: { [flag]: true } });

        const matchName = match.name || 'Match';
        const matchId = String(match._id);
        const recipients = new Set<string>(extractPlayerUserIds(match.players));
        if (Array.isArray(match.playerIds)) {
          match.playerIds.forEach((id: any) => recipients.add(String(id)));
        }
        if (match.createdBy) recipients.add(String(match.createdBy));
        if (match.scorerId) recipients.add(String(match.scorerId));

        if (recipients.size > 0) {
          await notifyManyUsers(Array.from(recipients), {
            type: 'match_reminder',
            title: ms === 0 ? 'Match Starting Now' : `Match in ${ms / 60000} min`,
            message: msgFn(matchName),
            link: `/broadcast/${matchId}`,
            dedupeKey: `reminder:${matchId}:${label}`,
            metadata: { matchId, scheduledAt: match.scheduledAt },
          });
        }

        // Preserve silent check log (never emit player names globally)
        if (ioServer && recipients.size > 0) {
          for (const uid of recipients) {
            ioServer.to(`user:${uid}`).emit('match:reminder', {
              type: 'match_reminder',
              matchId,
              matchName,
              scheduledAt: match.scheduledAt,
              minutesBefore: ms / 60000,
              message: msgFn(matchName),
              isTimeUp: ms === 0,
            });
          }
        }
      }
    }
  } catch (err: any) {
    console.error('[Reminder] Check failed:', err?.message);
  }
}

export function startMatchReminderJob(io?: Server) {
  if (io) ioServer = io;
  console.log('[Reminder] Private match reminder job started (checks every 2 min)');
  checkAndNotify();
  setInterval(checkAndNotify, CHECK_INTERVAL);
}
