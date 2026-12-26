import mongoose, { Document } from 'mongoose';

export interface IResultDispute extends Document {
  matchId: mongoose.Types.ObjectId;
  raisedBy: mongoose.Types.ObjectId;
  reason: string;
  explanation?: string;
  evidenceNote?: string;
  status: 'open' | 'under_review' | 'resolved_upheld' | 'resolved_corrected' | 'dismissed';
  resolvedBy?: mongoose.Types.ObjectId | null;
  resolutionNote?: string;
  resolvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const resultDisputeSchema = new mongoose.Schema<IResultDispute>(
  {
    matchId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    raisedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason:       { type: String, required: true, maxlength: 200 },
    explanation:  { type: String, default: '', maxlength: 1500 },
    evidenceNote: { type: String, default: '', maxlength: 1000 },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved_upheld', 'resolved_corrected', 'dismissed'],
      default: 'open',
      index: true,
    },
    resolvedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolutionNote: { type: String, default: '', maxlength: 1000 },
    resolvedAt:     { type: Date, default: null },
  },
  { timestamps: true }
);

resultDisputeSchema.index({ status: 1, createdAt: -1 });

export const ResultDispute = mongoose.model<IResultDispute>('ResultDispute', resultDisputeSchema);
