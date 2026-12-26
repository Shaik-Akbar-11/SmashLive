import mongoose, { Document } from 'mongoose';

export type ParticipantStatus =
  | 'pending'
  | 'registered'
  | 'accepted'
  | 'rejected'
  | 'waitlisted'
  | 'withdrawn'
  | 'confirmed'
  | 'eliminated'
  | 'winner';

export interface IParticipantHistoryEntry {
  status: string;
  changedBy?: mongoose.Types.ObjectId | null;
  note?: string;
  changedAt: Date;
}

export interface IParticipant extends Document {
  tournament_id: mongoose.Types.ObjectId;
  name: string;
  phone?: string;
  email?: string;
  gender?: string;
  category?: string;
  state?: string;
  district?: string;
  club?: string;
  playingLevel?: string;
  smash_id?: string;
  // Doubles partner
  partner_name?: string;
  partner_phone?: string;
  partner_smash_id?: string;
  partner_user_id?: mongoose.Types.ObjectId;
  // Privacy & consent (explicitly opt-in for event organizer contact only)
  contactConsent?: boolean;
  contactConsentAt?: Date;
  eligibilityDeclared?: boolean;
  isMinor?: boolean;
  guardianContact?: string;
  // Review / waitlist workflow
  rejectionReason?: string;
  infoRequestNote?: string;
  waitlistPosition?: number;
  withdrawnAt?: Date;
  history?: IParticipantHistoryEntry[];
  // Tournament state
  seed?: number;
  status: ParticipantStatus;
  user_id?: mongoose.Types.ObjectId;
}

const participantHistorySchema = new mongoose.Schema<IParticipantHistoryEntry>(
  {
    status:    { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note:      { type: String, default: '' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const participantSchema = new mongoose.Schema<IParticipant>(
  {
    tournament_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', required: true, index: true },
    name:          { type: String, required: true },
    phone:         { type: String },
    email:         { type: String, lowercase: true, trim: true },
    gender:        { type: String },
    category:      { type: String },
    state:         { type: String },
    district:      { type: String },
    club:          { type: String, default: '' },
    playingLevel:  { type: String, default: '' },
    smash_id:      { type: String },
    // Doubles
    partner_name:     { type: String },
    partner_phone:    { type: String },
    partner_smash_id: { type: String },
    partner_user_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // Privacy & consent
    contactConsent:      { type: Boolean, default: false },
    contactConsentAt:    { type: Date },
    eligibilityDeclared: { type: Boolean, default: true },
    isMinor:             { type: Boolean, default: false },
    guardianContact:     { type: String, default: '' },
    // Review workflow
    rejectionReason:  { type: String, default: '' },
    infoRequestNote:  { type: String, default: '' },
    waitlistPosition: { type: Number },
    withdrawnAt:      { type: Date },
    history:          { type: [participantHistorySchema], default: [] },
    // Tournament state
    seed:   { type: Number },
    status: {
      type: String,
      enum: ['pending', 'registered', 'accepted', 'rejected', 'waitlisted', 'withdrawn', 'confirmed', 'eliminated', 'winner'],
      default: 'pending',
    },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Prevent duplicate active registrations by the same authenticated user in the same tournament
participantSchema.index(
  { tournament_id: 1, user_id: 1 },
  {
    unique: true,
    partialFilterExpression: {
      user_id: { $exists: true, $type: 'objectId' },
      status: { $in: ['pending', 'registered', 'accepted', 'waitlisted', 'confirmed'] },
    },
    name: 'unique_active_tournament_user',
  }
);

participantSchema.index({ tournament_id: 1, status: 1, createdAt: -1 });
participantSchema.index({ user_id: 1, status: 1 });

participantSchema.index({ partner_user_id: 1, status: 1 });
participantSchema.index({ smash_id: 1 });
participantSchema.index({ phone: 1 });

export const Participant = mongoose.model<IParticipant>('Participant', participantSchema);
