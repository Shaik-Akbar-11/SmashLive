import mongoose, { Document } from 'mongoose';

export interface ITournamentAnnouncement extends Document {
  tournamentId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  authorName: string;
  type:
    | 'general'
    | 'registration'
    | 'schedule'
    | 'court_assignment'
    | 'reminder'
    | 'venue_change'
    | 'postponement'
    | 'cancellation'
    | 'results';
  title: string;
  message: string;
  sentCount: number;
  createdAt: Date;
}

const tournamentAnnouncementSchema = new mongoose.Schema<ITournamentAnnouncement>(
  {
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', required: true, index: true },
    authorId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName:   { type: String, default: 'Organizer' },
    type: {
      type: String,
      enum: ['general', 'registration', 'schedule', 'court_assignment', 'reminder', 'venue_change', 'postponement', 'cancellation', 'results'],
      default: 'general',
    },
    title:     { type: String, required: true, maxlength: 120 },
    message:   { type: String, required: true, maxlength: 1500 },
    sentCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

tournamentAnnouncementSchema.index({ tournamentId: 1, createdAt: -1 });

export const TournamentAnnouncement = mongoose.model<ITournamentAnnouncement>(
  'TournamentAnnouncement',
  tournamentAnnouncementSchema
);
