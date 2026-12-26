import mongoose from 'mongoose';

// Per-game score snapshot
const gameScoreSchema = new mongoose.Schema({
  scoreA: { type: Number, default: 0 },
  scoreB: { type: Number, default: 0 },
  winner: { type: Number, enum: [1, 2], default: null }, // 1=sideA, 2=sideB
}, { _id: false });

// Audit log entry — every match action is recorded here
const auditEntrySchema = new mongoose.Schema({
  actionType:    { type: String, required: true }, // 'score','undo','score_correction','penalty','warning','fault','scorer_change','break_start','break_end','court_change','ends_change','walkover','retirement','disqualification','abandon','end','pause','resume','settings_change','player_edit'
  performedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  performedByName: { type: String },
  previousValue: { type: mongoose.Schema.Types.Mixed },
  newValue:      { type: mongoose.Schema.Types.Mixed },
  reason:        { type: String },
  game:          { type: Number },
  side:          { type: Number },
  timestamp:     { type: Date, default: Date.now },
}, { _id: true });

// Penalty / fault record
const penaltySchema = new mongoose.Schema({
  type:          { type: String, enum: ['fault', 'warning', 'point_penalty', 'misconduct', 'disqualification'], required: true },
  side:          { type: Number, enum: [1, 2], required: true },
  player:        { type: String },            // player name or identifier
  reason:        { type: String },
  official:      { type: String },            // name of issuing official
  officialId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  pointAwarded:  { type: Boolean, default: false }, // true only when rule mandates a penalty point
  game:          { type: Number },
  timestamp:     { type: Date, default: Date.now },
}, { _id: true });

// Break / interval record
const breakSchema = new mongoose.Schema({
  type:      { type: String, enum: ['interval', 'game_break', 'injury', 'technical', 'timeout', 'other'], required: true },
  startedAt: { type: Date, default: Date.now },
  endedAt:   { type: Date, default: null },
  reason:    { type: String },
  game:      { type: Number },
  side:      { type: Number },     // which side requested (timeout / injury)
  active:    { type: Boolean, default: true },
}, { _id: true });

// Scorer assignment history
const scorerHistorySchema = new mongoose.Schema({
  userId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  userName:       { type: String },
  assignedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  assignedByName: { type: String },
  assignedAt:     { type: Date, default: Date.now },
}, { _id: true });

// Schedule change audit entry
const scheduleHistorySchema = new mongoose.Schema({
  previousScheduledAt: { type: Date, default: null },
  newScheduledAt:      { type: Date, default: null },
  previousCourt:       { type: String, default: null },
  newCourt:            { type: String, default: null },
  previousVenue:       { type: String, default: null },
  newVenue:            { type: String, default: null },
  changedBy:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  changedByName:       { type: String },
  reason:              { type: String },
  changedAt:           { type: Date, default: Date.now },
}, { _id: true });

const matchSchema = new mongoose.Schema({
  matchId:     { type: String, index: false },
  name:        { type: String },
  description: { type: String, default: '' },
  match_type:  { type: String, enum: ['singles', 'doubles', 'mixed'], default: 'singles' },
  category:    { type: String, enum: ['friendly', 'competitive'], default: 'friendly' },

  // players: { p1, p2 } for singles | { sideA: [], sideB: [] } for doubles
  players: { type: mongoose.Schema.Types.Mixed, default: {} },

  // Current game score (resets each game)
  current_score: { type: [Number], default: [0, 0] },

  // Games won by each side
  sets_won: { type: [Number], default: [0, 0] },

  // Total games to play (best of 3 standard)
  total_sets: { type: Number, default: 3 },

  // Game-by-game history
  game_scores: { type: [gameScoreSchema], default: [] },

  // Current game number (1-indexed)
  current_game: { type: Number, default: 1 },

  serving: { type: Number, enum: [1, 2], default: 1 },

  status: {
    type: String,
    enum: [
      'draft',
      'invitation_pending',
      'confirmed',
      'scheduled',
      'live',
      'paused',
      'completed',
      'result_pending',
      'verified',
      'disputed',
      'cancelled',
      'abandoned',
      'walkover',
      'retired',
      'disqualified',
    ],
    default: 'scheduled',
    index: true,
  },

  verificationStatus: {
    type: String,
    enum: ['not_required', 'pending', 'verified', 'disputed'],
    default: 'not_required',
    index: true,
  },

  // Scheduling & venue metadata (all timestamps stored in UTC)
  venue:                { type: String, default: '' },
  city:                 { type: String, default: '' },
  country:              { type: String, default: '' },
  timezone:             { type: String, default: 'Asia/Kolkata' },
  estimatedDurationMin: { type: Number, default: 45 },
  isImmediate:          { type: Boolean, default: false },
  scheduleHistory:      { type: [scheduleHistorySchema], default: [] },
  confirmedAt:          { type: Date, default: null },
  requiresInvitations:  { type: Boolean, default: false },
  creatorAccepted:      { type: Boolean, default: false },
  configVersion:        { type: Number, default: 1 },
  tossCompletedAt:      { type: Date, default: null },
  customRulesConfirmed: { type: Boolean, default: true },
  cancelledAt:          { type: Date, default: null },
  cancellationReason:   { type: String, default: '' },
  resultConfirmedAt:    { type: Date, default: null },
  verifiedBy:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  organizerId:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  winner:        { type: Number, enum: [1, 2], default: null },
  outcome:       { type: String, enum: ['normal', 'walkover', 'retirement', 'disqualification', 'abandoned', null], default: null },

  court:        { type: String },
  tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', index: true },

  // Active scorer — the user currently authorized to score this match
  scorerId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  scorerName:   { type: String, default: null },

  // Ends (which physical side each team is on — relevant for deciding game)
  endsFlipped:  { type: Boolean, default: false }, // true after change-of-ends in deciding game

  // Active break (populated while a break is in progress)
  activeBreak: { type: mongoose.Schema.Types.Mixed, default: null },

  // ── Sub-document arrays ───────────────────────────────────────────────────
  // Event log (kept for backward compat — scoring events continue here)
  events: [{
    type:            { type: String },
    side:            Number,
    action:          String,
    score:           [Number],
    game:            Number,
    gameCompleted:   { type: Boolean, default: false },
    prevEndsFlipped: { type: Boolean },
    timestamp:       { type: Date, default: Date.now },
  }],

  // Comprehensive audit trail
  audit_log:    { type: [auditEntrySchema], default: [] },

  // Penalties and faults
  penalties:    { type: [penaltySchema], default: [] },

  // Break history
  breaks:       { type: [breakSchema], default: [] },

  // Scorer assignment history
  scorer_history: { type: [scorerHistorySchema], default: [] },

  last_update: { type: Date, default: Date.now },

  // Creator — primary owner, can transfer scorer
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  scheduledAt: { type: Date, default: null },

  reminded30:  { type: Boolean, default: false },
  reminded5:   { type: Boolean, default: false },
  remindedNow: { type: Boolean, default: false },

  toss: {
    winner:   { type: String },
    result:   { type: String },
    call:     { type: String },
    choice:   { type: String },
    official: { type: String },
    venue:    { type: String },
    city:     { type: String },
    court_type: { type: String },
    date:     { type: String },
    time:     { type: String },
  },

  short_game:  { type: Boolean, default: false },

  // Per-game target points (default 21, configurable)
  game_points: { type: Number, default: 21 },

  // Tournament / match reference label
  round:       { type: String },

  // Normalized user IDs for indexed player history / H2H lookups
  playerIds:   { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [], index: true },

  // Idempotency guard so ranking points are applied at most once per match
  rankingsApplied: { type: Boolean, default: false },

  // Monotonic scoring version + recent idempotency keys for safe real-time sync
  scoreVersion:    { type: Number, default: 0 },
  processedKeys:   { type: [String], default: [] },
  startedAt:       { type: Date, default: null },
  completedAt:     { type: Date, default: null },
}, { timestamps: true });

matchSchema.index({ status: 1, scheduledAt: 1 });
matchSchema.index({ status: 1, updatedAt: -1 });
matchSchema.index({ tournamentId: 1, createdAt: -1 });
matchSchema.index({ createdBy: 1, status: 1, createdAt: -1 });
matchSchema.index({ playerIds: 1, status: 1, scheduledAt: -1 });
matchSchema.index({ court: 1, scheduledAt: 1 });
matchSchema.index({ organizerId: 1, updatedAt: -1 });
matchSchema.index({ scorerId: 1, updatedAt: -1 });
matchSchema.index({ status: 1, winner: 1 });

export const Match = mongoose.model('Match', matchSchema);
