import mongoose from 'mongoose';

// A single match slot within the tournament bracket
const tournamentMatchSchema = new mongoose.Schema({
  round:        { type: Number, required: true },
  matchIndex:   { type: Number, required: true },
  participantA: { type: mongoose.Schema.Types.ObjectId, ref: 'Participant', default: null },
  participantB: { type: mongoose.Schema.Types.ObjectId, ref: 'Participant', default: null },
  matchId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Match', default: null },
  winner:       { type: mongoose.Schema.Types.ObjectId, ref: 'Participant', default: null },
  status:       { type: String, enum: ['scheduled', 'live', 'completed', 'bye', 'cancelled'], default: 'scheduled' },
  scoreA:       { type: [Number], default: [] },
  scoreB:       { type: [Number], default: [] },
  scheduledAt:  { type: Date, default: null },
  court:        { type: String, default: null },
  scorerId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { _id: true });

// Structured organizer contact info — NEVER auto-populated with personal account email/phone.
// Fields are only returned publicly when the matching `show*` flag is explicitly true.
const organizerContactSchema = new mongoose.Schema({
  displayName:        { type: String, default: '' },
  organizationName:   { type: String, default: '' },
  officialEmail:      { type: String, default: '', lowercase: true, trim: true },
  officialPhone:      { type: String, default: '', trim: true },
  whatsappNumber:     { type: String, default: '', trim: true },
  preferredMethod:    { type: String, enum: ['in_app', 'email', 'phone', 'whatsapp'], default: 'in_app' },
  availabilityHours:  { type: String, default: '' },
  showEmailPublicly:  { type: Boolean, default: false },
  showPhonePublicly:  { type: Boolean, default: false },
  showWhatsappPublicly: { type: Boolean, default: false },
  publicConsentAt:    { type: Date, default: null },
  isYouthManaged:     { type: Boolean, default: false },
}, { _id: false });

const tournamentSchema = new mongoose.Schema({
  name:             { type: String, required: true },
  slug:             { type: String, unique: true, sparse: true, index: true },
  description:      { type: String },
  banner:           { type: String, default: '' },
  rules:            { type: String, default: '' },
  eligibility:      { type: String, default: '' },
  city:             { type: String },
  state:            { type: String, default: '' },
  country:          { type: String, default: 'India' },
  venue:            { type: String },
  publicAddress:    { type: String, default: '' },
  courtsCount:      { type: Number, default: 2, min: 1, max: 64 },
  dailyStartTime:   { type: String, default: '' }, // HH:mm
  timezone:         { type: String, default: 'Asia/Kolkata' },
  reg_open_date:    { type: String }, // YYYY-MM-DD
  start_date:       { type: String }, // YYYY-MM-DD
  end_date:         { type: String }, // YYYY-MM-DD
  reg_deadline:     { type: String }, // YYYY-MM-DD
  max_participants: { type: Number, default: 64 },
  organizer:        { type: String },
  organizerContact: { type: organizerContactSchema, default: () => ({}) },
  creatorId:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  delegatedOrganizers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

  // Primary category (preserved for backward compat) + optional multi-category list
  category:   { type: String, enum: ['singles', 'doubles', 'mixed'], default: 'singles' },
  categories: { type: [String], default: [] },

  // Tournament format
  format: { type: String, enum: ['knockout', 'round_robin'], default: 'knockout' },

  // Lifecycle status
  status: {
    type: String,
    enum: ['draft', 'registration_open', 'registration_closed', 'draw_generated', 'in_progress', 'completed', 'cancelled'],
    default: 'registration_open',
    index: true,
  },

  // Generated bracket/schedule
  bracket: { type: [tournamentMatchSchema], default: [] },

  // Tournament winner (participant _id)
  winner:             { type: mongoose.Schema.Types.ObjectId, ref: 'Participant', default: null },
  resultsPublishedAt: { type: Date, default: null },
  cancelledAt:        { type: Date, default: null },
  cancellationReason: { type: String, default: '' },

  // Legacy compat
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  winnerId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Player', default: null },
}, { timestamps: true });

tournamentSchema.index({ creatorId: 1, status: 1, createdAt: -1 });
tournamentSchema.index({ createdBy: 1, createdAt: -1 });
tournamentSchema.index({ status: 1, createdAt: -1 });
tournamentSchema.index({ reg_deadline: 1, status: 1 });
tournamentSchema.index({ start_date: 1, status: 1 });
tournamentSchema.index({ delegatedOrganizers: 1 });

export const Tournament = mongoose.model('Tournament', tournamentSchema);
