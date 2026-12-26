import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import connectDB from './database/connection';
import authRoutes from './routes/auth.routes';
import playerRoutes from './routes/player.routes';
import tournamentRoutes from './routes/tournament.routes';
import matchRoutes from './routes/match.routes';
import userRoutes from './routes/user.routes';
import analyticsRoutes from './routes/analytics.routes';
import entityRoutes from './routes/entity.routes';
import searchRoutes from './routes/search.routes';
import invitationRoutes from './routes/invitation.routes';
import organizerRoutes from './routes/organizer.routes';
import notificationRoutes from './routes/notification.routes';
import { setNotificationIo } from './services/notification.service';
import { notFound, errorHandler } from './middlewares/error.middleware';
import { apiLimiter, searchLimiter } from './middlewares/rateLimit.middleware';
import { initMatchSockets } from './sockets/match.socket';
import { config, validateConfig } from './config';
import { setEmailProvider } from './services/otp.service';
import { BrevoEmailProvider } from './services/email.provider';
import type { EmailProvider } from './services/email.provider';
import { startMatchReminderJob, setReminderEmailProvider } from './services/match-reminder.service';
import { setTournamentIo } from './services/tournament.service';
import { startRegistrationDeadlineJob } from './services/registration-deadline.service';
// ── Startup validation ───────────────────────────────────────────────────────
validateConfig();

// ── Wire email provider ──────────────────────────────────────────────────────
let provider: EmailProvider;

const brevoApiKey = process.env.BREVO_API_KEY || '';
const emailFrom   = process.env.EMAIL_FROM    || 'smashliveoff@gmail.com';

if (brevoApiKey) {
  provider = new BrevoEmailProvider(brevoApiKey, emailFrom, 'SmashLive', 10);
  console.log(`[Email] Brevo HTTP API ready — from ${emailFrom}`);
} else {
  provider = {
    async sendOtpEmail(email: string, otp: string) {
      console.log(`[DEV] OTP for ${email}: ${otp}`);
    },
    async sendEmail(email: string, subject: string, _html: string) {
      console.log(`[DEV] Email to ${email}: ${subject}`);
    },
  };
  console.warn('[Email] No BREVO_API_KEY — OTPs logged to console only.');
}

setEmailProvider(provider);
setReminderEmailProvider(provider);

// ── Express + Socket.IO ──────────────────────────────────────────────────────
const app = express();
const httpServer = createServer(app);

const isProd = process.env.NODE_ENV === 'production';
const allowedOrigins = [
  // Production Vercel frontend — always allowed
  'https://smash-live.vercel.app',
  // Local development origins only outside production
  ...(!isProd ? [
    'http://localhost:5173',
    'http://localhost:8080',
    'http://localhost:3000',
  ] : []),
  // Optional override via Render env var (additional origin, e.g. custom domain)
  process.env.FRONTEND_URL || '',
].filter(Boolean);

const io = new Server(httpServer, {
  cors: { origin: allowedOrigins, credentials: true },
});

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));

connectDB();

// Start match reminder job after io is created
startMatchReminderJob(io);

// Auto-close tournament registrations when deadline passes
startRegistrationDeadlineJob();

// GET /health — returns 503 if database is disconnected (safe for Render health checks)
app.get('/health', (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'degraded',
    db: dbReady ? 'connected' : 'disconnected',
  });
});
app.get('/', (_req, res) => res.json({ status: 'SmashLive API running' }));

// Global rate limiting fallback
app.use('/api', apiLimiter);

// API Routes
app.use('/api/auth',        authRoutes);
app.use('/api/players',     playerRoutes);
app.use('/api/tournaments', tournamentRoutes);
app.use('/api/matches',     matchRoutes);
app.use('/api/users',       userRoutes);
app.use('/api/analytics',   analyticsRoutes);
app.use('/api/entities',      entityRoutes);
app.use('/api/search',        searchLimiter, searchRoutes);
app.use('/api/invitations',   invitationRoutes);
app.use('/api/organizer',     organizerRoutes);
app.use('/api/notifications', notificationRoutes);

app.set('io', io);
setNotificationIo(io);

initMatchSockets(io);
setTournamentIo(io);

app.use(notFound);
app.use(errorHandler);

httpServer.listen(config.port, () => {
  console.log(`🚀 SmashLive Backend running on port ${config.port}`);
});

// Graceful shutdown for zero-downtime Render deploys
const shutdown = (signal: string) => {
  console.log(`[Server] ${signal} received — shutting down gracefully...`);
  io.close();
  httpServer.close(async () => {
    try {
      await mongoose.connection.close();
      console.log('[Server] MongoDB connection closed.');
    } catch {
      // ignore close errors during exit
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err);
  shutdown('uncaughtException');
});
