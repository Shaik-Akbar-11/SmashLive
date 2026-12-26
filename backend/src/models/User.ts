import mongoose, { Document } from 'mongoose';

export type AuthProvider = 'otp' | 'password' | 'google';
export type AccountStatus = 'active' | 'suspended' | 'deleted';

export interface IUser extends Document {
  name: string;
  username?: string;
  mobile?: string;
  email?: string;
  emailVerified: boolean;
  emailVerifiedAt?: Date;
  passwordHash?: string;
  passwordUpdatedAt?: Date;
  googleSub?: string;
  googleEmail?: string;
  authProviders: AuthProvider[];
  gender?: string;
  country?: string;
  state?: string;
  district?: string;
  role: 'admin' | 'referee' | 'player' | 'viewer';
  smashId?: string;
  onboardingComplete: boolean;
  rankingPoints: number;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  tournamentsPlayed: number;
  tournamentsWon: number;
  currentStreak: number;
  lastMatchAt?: Date;
  playingLevel?: string;
  preferredCategory?: string;
  dominantHand?: 'right' | 'left';
  interests?: string[];
  age?: number;
  club?: string;
  university?: string;
  avatar?: string;
  followers: mongoose.Types.ObjectId[];
  following: mongoose.Types.ObjectId[];
  tokenVersion?: number;
  isPublic?: boolean;
  blockedUsers?: mongoose.Types.ObjectId[];
  notificationPreferences?: {
    inApp?: boolean;
    tournaments?: boolean;
    matches?: boolean;
    followers?: boolean;
    followedActivity?: boolean;
  };
  lastLoginAt?: Date;
  accountStatus: AccountStatus;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    name: { type: String, required: true },
    username: { type: String, lowercase: true, trim: true },
    mobile: { type: String },
    email: { type: String, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date },
    passwordHash: { type: String, select: false },
    passwordUpdatedAt: { type: Date },
    googleSub: { type: String, select: false },
    googleEmail: { type: String, lowercase: true, trim: true },
    authProviders: {
      type: [String],
      enum: ['otp', 'password', 'google'],
      default: [],
    },
    gender: { type: String },
    country: { type: String, default: 'India' },
    state: { type: String },
    district: { type: String },
    role: {
      type: String,
      enum: ['admin', 'referee', 'player', 'viewer'],
      default: 'player',
    },
    smashId: { type: String, unique: true, sparse: true },
    onboardingComplete: { type: Boolean, default: false },
    playingLevel: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'professional'],
    },
    preferredCategory: { type: String },
    dominantHand: { type: String, enum: ['right', 'left'] },
    interests: {
      type: [String],
      enum: ['player', 'coach', 'organizer', 'enthusiast'],
      default: [],
    },
    age: { type: Number },
    club: { type: String },
    university: { type: String },
    avatar: { type: String, default: '' },
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    tokenVersion: { type: Number, default: 0 },
    isPublic: { type: Boolean, default: true },
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    notificationPreferences: {
      inApp: { type: Boolean, default: true },
      tournaments: { type: Boolean, default: true },
      matches: { type: Boolean, default: true },
      followers: { type: Boolean, default: true },
      followedActivity: { type: Boolean, default: true },
    },
    lastLoginAt: { type: Date },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
    },
    rankingPoints: { type: Number, default: 0, index: true },
    matchesPlayed: { type: Number, default: 0 },
    matchesWon: { type: Number, default: 0 },
    matchesLost: { type: Number, default: 0 },
    tournamentsPlayed: { type: Number, default: 0 },
    tournamentsWon: { type: Number, default: 0 },
    currentStreak: { type: Number, default: 0 },
    lastMatchAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: 'string' } },
    name: 'email_partial_unique',
  }
);

userSchema.index(
  { googleSub: 1 },
  {
    unique: true,
    partialFilterExpression: { googleSub: { $type: 'string' } },
    name: 'google_sub_partial_unique',
  }
);

userSchema.index(
  { username: 1 },
  {
    unique: true,
    partialFilterExpression: { username: { $type: 'string' } },
    name: 'username_partial_unique',
  }
);

userSchema.index({ mobile: 1 }, { name: 'mobile_1' });
userSchema.index({ isPublic: 1, rankingPoints: -1, createdAt: -1, _id: -1 }, { name: 'discovery_ranking_idx' });
userSchema.index({ isPublic: 1, state: 1, district: 1, rankingPoints: -1 }, { name: 'discovery_location_idx' });
userSchema.index({ name: 1 }, { name: 'user_name_idx' });

export const User = mongoose.model<IUser>('User', userSchema);
