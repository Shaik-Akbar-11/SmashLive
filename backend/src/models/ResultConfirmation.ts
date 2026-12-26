import mongoose, { Document } from 'mongoose';

export interface IResultConfirmation extends Document {
  matchId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  side: 1 | 2;
  decision: 'confirmed' | 'rejected';
  note?: string;
  respondedAt: Date;
}

const resultConfirmationSchema = new mongoose.Schema<IResultConfirmation>(
  {
    matchId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    userId:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    side:        { type: Number, enum: [1, 2], required: true },
    decision:    { type: String, enum: ['confirmed', 'rejected'], required: true },
    note:        { type: String, default: '', maxlength: 500 },
    respondedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

resultConfirmationSchema.index({ matchId: 1, userId: 1 }, { unique: true });

export const ResultConfirmation = mongoose.model<IResultConfirmation>('ResultConfirmation', resultConfirmationSchema);
