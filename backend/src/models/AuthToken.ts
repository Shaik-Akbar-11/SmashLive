import mongoose, { Document } from 'mongoose';

export type AuthTokenType = 'email_verify' | 'password_reset';

export interface IAuthToken extends Document {
  userId: mongoose.Types.ObjectId;
  email: string;
  type: AuthTokenType;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const authTokenSchema = new mongoose.Schema<IAuthToken>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, enum: ['email_verify', 'password_reset'], required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Automatically delete expired single-use verification / reset tokens
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authTokenSchema.index({ userId: 1, type: 1 });

export const AuthToken = mongoose.model<IAuthToken>('AuthToken', authTokenSchema);
