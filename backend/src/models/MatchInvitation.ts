import mongoose, { Document } from 'mongoose';

export type InvitationStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'cancelled'
  | 'reschedule_requested';

export interface IMatchInvitation extends Document {
  matchId: mongoose.Types.ObjectId;
  invitedUserId: mongoose.Types.ObjectId;
  inviterUserId: mongoose.Types.ObjectId;
  side: 1 | 2;
  role: 'opponent' | 'partner';
  matchType: string;
  matchCategory: 'friendly' | 'competitive';
  scheduledAt?: Date | null;
  venue?: string;
  tokenHash: string; // SHA-256 hash — raw token never persisted
  status: InvitationStatus;
  responseNote?: string;
  proposedScheduledAt?: Date | null;
  expiresAt: Date;
  respondedAt?: Date | null;
  configVersion?: number;
  remindedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const matchInvitationSchema = new mongoose.Schema<IMatchInvitation>(
  {
    matchId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    invitedUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    inviterUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    side:          { type: Number, enum: [1, 2], default: 2 },
    role:          { type: String, enum: ['opponent', 'partner'], default: 'opponent' },
    matchType:     { type: String, default: 'singles' },
    matchCategory: { type: String, enum: ['friendly', 'competitive'], default: 'friendly' },
    scheduledAt:   { type: Date, default: null },
    venue:         { type: String, default: '' },
    tokenHash:     { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'expired', 'cancelled', 'reschedule_requested'],
      default: 'pending',
      index: true,
    },
    responseNote:        { type: String, default: '', maxlength: 500 },
    proposedScheduledAt: { type: Date, default: null },
    expiresAt:           { type: Date, required: true },
    respondedAt:         { type: Date, default: null },
    configVersion:       { type: Number, default: 1 },
    remindedAt:          { type: Date, default: null },
  },
  { timestamps: true }
);

// Prevent duplicate active invitations for the same match + invited player
matchInvitationSchema.index(
  { matchId: 1, invitedUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'reschedule_requested'] } },
    name: 'unique_active_match_invite',
  }
);
matchInvitationSchema.index({ expiresAt: 1 });
matchInvitationSchema.index({ invitedUserId: 1, status: 1, createdAt: -1 });

export const MatchInvitation = mongoose.model<IMatchInvitation>('MatchInvitation', matchInvitationSchema);
