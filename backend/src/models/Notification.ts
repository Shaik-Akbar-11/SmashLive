import mongoose, { Document } from 'mongoose';

export type NotificationType =
  | 'match_invitation'
  | 'invitation_accepted'
  | 'invitation_declined'
  | 'reschedule_requested'
  | 'match_scheduled'
  | 'match_confirmed'
  | 'match_rescheduled'
  | 'match_cancelled'
  | 'match_reminder'
  | 'result_confirmation'
  | 'result_dispute'
  | 'tournament_registration'
  | 'registration_approved'
  | 'registration_rejected'
  | 'registration_waitlisted'
  | 'tournament_announcement'
  | 'organizer_inquiry'
  | 'draw_published'
  | 'next_round_qualified'
  | 'opponent_confirmed'
  | 'tournament_completed'
  | 'walkover_declared'
  | 'new_follower'
  | 'followed_player_activity';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  dedupeKey?: string;
  metadata?: Record<string, any>;
  readAt?: Date | null;
  createdAt: Date;
}

const notificationSchema = new mongoose.Schema<INotification>(
  {
    userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type:      { type: String, required: true, index: true },
    title:     { type: String, required: true, maxlength: 120 },
    message:   { type: String, required: true, maxlength: 500 },
    link:      { type: String, default: '' },
    dedupeKey: { type: String, sparse: true },
    metadata:  { type: mongoose.Schema.Types.Mixed, default: {} },
    readAt:    { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index(
  { userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } }, name: 'unique_user_notification_dedupe' }
);
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90, name: 'notification_ttl_90d' });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
