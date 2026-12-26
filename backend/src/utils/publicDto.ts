/**
 * Explicit allowlist DTO serializers & deep PII sanitizers for all public API
 * and Socket.IO responses. Never rely on denylists or frontend filtering.
 */

export const SENSITIVE_KEYS = new Set([
  'email',
  'emails',
  'mobile',
  'phone',
  'partner_phone',
  'contact',
  'password',
  'passwordHash',
  'passwordUpdatedAt',
  'googleSub',
  'googleEmail',
  'authProviders',
  'otp',
  'otpHash',
  'token',
  'authToken',
  'refreshToken',
  'refreshTokenHash',
  'csrfToken',
  'verificationTokenHash',
  'resetTokenHash',
  'tokenVersion',
  'blockedUsers',
  'session',
  'sessions',
  'audit_log',
  'processedKeys',
  'scorer_history',
  'emailVerified',
  'emailVerifiedAt',
  'lastLoginAt',
  'accountStatus',
  'age',
  '__v',
]);

/** Explicit MongoDB field projections (positive allowlists / strict excludes). */
export const USER_PUBLIC_PROJECTION =
  '_id name smashId avatar state district club university gender playingLevel preferredCategory role rankingPoints matchesPlayed matchesWon matchesLost tournamentsPlayed tournamentsWon currentStreak lastMatchAt isPublic followers following createdAt updatedAt';

export const MATCH_SUMMARY_PROJECTION =
  '_id name description match_type category round court venue city country timezone estimatedDurationMin isImmediate tournamentId organizerId status verificationStatus winner outcome current_score sets_won total_sets game_scores current_game serving short_game game_points endsFlipped scoreVersion players playerIds toss scheduledAt startedAt completedAt confirmedAt cancelledAt resultConfirmedAt last_update createdAt updatedAt createdBy scorerId scorerName';

export const MATCH_DETAIL_PROJECTION =
  '-audit_log -processedKeys -scorer_history -reminded30 -reminded5 -remindedNow -__v';

/**
 * Recursively strips sensitive keys from nested objects/arrays
 * (handles legacy `match.players.*` documents containing embedded emails/phones).
 */
export function stripSensitiveDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, any>;
    // Preserve Mongoose ObjectId / BSON ids as plain value
    if (typeof obj.toHexString === 'function' || obj._bsontype === 'ObjectId') {
      return value;
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (SENSITIVE_KEYS.has(k)) continue;
      out[k] = stripSensitiveDeep(v);
    }
    return out as T;
  }
  return value;
}

/** Public player DTO — strict allowlist, zero PII or auth internals. */
export function toPublicPlayer(user: any) {
  if (!user) return null;
  return {
    _id: user._id,
    name: user.name,
    smashId: user.smashId,
    avatar: user.avatar || '',
    state: user.state,
    district: user.district,
    club: user.club,
    university: user.university,
    gender: user.gender,
    playingLevel: user.playingLevel,
    preferredCategory: user.preferredCategory,
    role: user.role,
    rankingPoints: user.rankingPoints ?? 0,
    matchesPlayed: user.matchesPlayed ?? 0,
    matchesWon: user.matchesWon ?? 0,
    matchesLost: user.matchesLost ?? 0,
    tournamentsPlayed: user.tournamentsPlayed ?? 0,
    tournamentsWon: user.tournamentsWon ?? 0,
    currentStreak: user.currentStreak ?? 0,
    lastMatchAt: user.lastMatchAt ?? null,
    isPublic: user.isPublic !== false,
    followersCount: Array.isArray(user.followers) ? user.followers.length : (user.followersCount ?? 0),
    followingCount: Array.isArray(user.following) ? user.following.length : (user.followingCount ?? 0),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/** Lightweight public player card DTO (for search results, followers lists). */
export function toPublicPlayerSummary(user: any) {
  if (!user) return null;
  return {
    _id: user._id,
    name: user.name,
    smashId: user.smashId,
    avatar: user.avatar || '',
    state: user.state,
    district: user.district,
    club: user.club,
    university: user.university,
    rankingPoints: user.rankingPoints ?? 0,
    matchesPlayed: user.matchesPlayed ?? 0,
  };
}

/** Public participant DTO — strips phone/partner_phone/email unless caller is authorized organizer/admin/referee. */
export function toPublicParticipant(p: any, includeContactPii = false) {
  if (!p) return null;
  const base: Record<string, any> = {
    _id: p._id,
    tournament_id: p.tournament_id,
    user_id: p.user_id ?? null,
    name: p.name,
    smash_id: p.smash_id,
    partner_name: p.partner_name,
    partner_smash_id: p.partner_smash_id,
    category: p.category,
    gender: p.gender,
    state: p.state,
    district: p.district,
    city: p.city,
    club: p.club,
    university: p.university,
    seed: p.seed,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
  if (includeContactPii) {
    if (p.phone !== undefined) base.phone = p.phone;
    if (p.partner_phone !== undefined) base.partner_phone = p.partner_phone;
  }
  return base;
}

function toPlainId(val: any): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val._id) return String(val._id);
  return String(val);
}

import { evaluateMatchDeletion } from './matchDeletion';

const TERMINAL_MATCH_STATUSES = new Set([
  'completed',
  'verified',
  'cancelled',
  'abandoned',
  'walkover',
  'retired',
  'disqualified',
]);

export interface MatchCapabilities {
  canView: boolean;
  canScore: boolean;
  canManage: boolean;
  canStartMatch: boolean;
  canPerformToss: boolean;
  canDelete: boolean;
}

/**
 * Centralized server-side match capability calculator.
 * Never grants scoring permission merely because a user is logged in, participating,
 * viewing, or following a player.
 */
export function computeMatchCapabilities(
  match: any,
  viewerUserId?: string,
  viewerRole?: string
): MatchCapabilities {
  if (!match || typeof viewerUserId !== 'string' || !viewerUserId) {
    return {
      canView: true,
      canScore: false,
      canManage: false,
      canStartMatch: false,
      canPerformToss: false,
      canDelete: false,
    };
  }
  const uid = String(viewerUserId);
  const status = String(match.status || '');
  const isTerminal = TERMINAL_MATCH_STATUSES.has(status);
  const creatorId = toPlainId(match.createdBy);
  const organizerId = toPlainId(match.organizerId);
  const scorerId = toPlainId(match.scorerId);
  const isCreator = Boolean(creatorId && creatorId === uid);
  const isOrganizer = Boolean(organizerId && organizerId === uid);
  const isAssignedScorer = Boolean(scorerId && scorerId === uid);
  const isAdmin = viewerRole === 'admin';
  const isReferee = viewerRole === 'referee';

  const hasControl =
    isCreator ||
    isOrganizer ||
    isAssignedScorer ||
    isAdmin ||
    (isReferee && (!creatorId && !organizerId));
  const hasManage = isCreator || isOrganizer || isAdmin;
  const blockedPreToss = Boolean(match.requiresInvitations) && status === 'invitation_pending';

  return {
    canView: true,
    canScore: !isTerminal && hasControl && status !== 'invitation_pending',
    canManage: hasManage,
    canStartMatch: !isTerminal && hasControl && !blockedPreToss && status !== 'live',
    canPerformToss: !isTerminal && hasControl && !blockedPreToss && status !== 'live',
    canDelete: evaluateMatchDeletion(match, uid, 0).allowed,
  };
}

/** Lightweight match summary DTO for list endpoints & match cards. */
export function toMatchSummary(m: any, viewerUserId?: string, viewerRole?: string) {
  if (!m) return null;
  const raw = typeof m.toObject === 'function' ? m.toObject() : m;
  return {
    _id: raw._id,
    name: raw.name,
    description: raw.description || '',
    match_type: raw.match_type || 'singles',
    category: raw.category || 'friendly',
    round: raw.round,
    court: raw.court,
    venue: raw.venue || raw.toss?.venue || '',
    city: raw.city || raw.toss?.city || '',
    country: raw.country || '',
    timezone: raw.timezone || 'Asia/Kolkata',
    estimatedDurationMin: raw.estimatedDurationMin ?? 45,
    isImmediate: Boolean(raw.isImmediate),
    tournamentId: toPlainId(raw.tournamentId),
    organizerId: toPlainId(raw.organizerId),
    status: raw.status,
    verificationStatus: raw.verificationStatus || 'not_required',
    winner: raw.winner ?? null,
    outcome: raw.outcome ?? null,
    current_score: Array.isArray(raw.current_score) ? raw.current_score : [0, 0],
    sets_won: Array.isArray(raw.sets_won) ? raw.sets_won : [0, 0],
    total_sets: raw.total_sets ?? 3,
    game_scores: Array.isArray(raw.game_scores) ? raw.game_scores : [],
    current_game: raw.current_game ?? 1,
    serving: raw.serving ?? 1,
    short_game: Boolean(raw.short_game),
    game_points: raw.game_points ?? 21,
    endsFlipped: Boolean(raw.endsFlipped),
    scoreVersion: raw.scoreVersion ?? 0,
    players: stripSensitiveDeep(raw.players || {}),
    toss: raw.toss
      ? {
          winner: raw.toss.winner,
          result: raw.toss.result,
          call: raw.toss.call,
          choice: raw.toss.choice,
          official: raw.toss.official,
          venue: raw.toss.venue,
          city: raw.toss.city,
          court_type: raw.toss.court_type,
          date: raw.toss.date,
          time: raw.toss.time,
        }
      : undefined,
    scheduledAt: raw.scheduledAt ?? null,
    startedAt: raw.startedAt ?? null,
    completedAt: raw.completedAt ?? null,
    confirmedAt: raw.confirmedAt ?? null,
    cancelledAt: raw.cancelledAt ?? null,
    resultConfirmedAt: raw.resultConfirmedAt ?? null,
    last_update: raw.last_update ?? raw.updatedAt ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    createdBy: toPlainId(raw.createdBy),
    scorerId: toPlainId(raw.scorerId),
    scorerName: raw.scorerName ?? null,
    playerIds: Array.isArray(raw.playerIds) ? raw.playerIds.map((p: any) => String(p)) : [],
    ...(typeof viewerUserId === 'string' && viewerUserId
      ? {
          capabilities: computeMatchCapabilities(raw, viewerUserId, viewerRole),
        }
      : {}),
  };
}

/** Public match detail DTO for GET /api/matches/:id and Socket.IO match:state. */
export function toPublicMatchDetail(m: any, viewerUserId?: string, viewerRole?: string) {
  if (!m) return null;
  const raw = typeof m.toObject === 'function' ? m.toObject() : m;
  return {
    ...toMatchSummary(raw, viewerUserId, viewerRole),
    events: Array.isArray(raw.events) ? stripSensitiveDeep(raw.events) : [],
    penalties: Array.isArray(raw.penalties)
      ? raw.penalties.map((p: any) => ({
          _id: p._id,
          type: p.type,
          side: p.side,
          player: p.player,
          reason: p.reason,
          official: p.official,
          pointAwarded: Boolean(p.pointAwarded),
          game: p.game,
          timestamp: p.timestamp,
        }))
      : [],
    breaks: Array.isArray(raw.breaks) ? stripSensitiveDeep(raw.breaks) : [],
    activeBreak: raw.activeBreak ? stripSensitiveDeep(raw.activeBreak) : null,
  };
}

/** Sanitized public organizer contact — ONLY exposes fields with explicit public consent. */
export function toPublicOrganizerContact(c: any) {
  if (!c) return null;
  return {
    displayName: c.displayName || '',
    organizationName: c.organizationName || '',
    preferredMethod: c.preferredMethod || 'in_app',
    availabilityHours: c.availabilityHours || '',
    isYouthManaged: Boolean(c.isYouthManaged),
    officialEmail: c.showEmailPublicly ? c.officialEmail || null : null,
    officialPhone: c.showPhonePublicly ? c.officialPhone || null : null,
    whatsappNumber: c.showWhatsappPublicly ? c.whatsappNumber || null : null,
    showEmailPublicly: Boolean(c.showEmailPublicly),
    showPhonePublicly: Boolean(c.showPhonePublicly),
    showWhatsappPublicly: Boolean(c.showWhatsappPublicly),
  };
}

/** Sanitized tournament summary DTO for listings & search. */
export function toPublicTournamentSummary(t: any) {
  if (!t) return null;
  const raw = typeof t.toObject === 'function' ? t.toObject() : t;
  return {
    _id: raw._id,
    name: raw.name,
    slug: raw.slug,
    status: raw.status,
    format: raw.format,
    category: raw.category,
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    city: raw.city,
    state: raw.state || '',
    country: raw.country || 'India',
    venue: raw.venue,
    publicAddress: raw.publicAddress || '',
    organizer: raw.organizer,
    organizerContact: toPublicOrganizerContact(raw.organizerContact),
    reg_open_date: raw.reg_open_date || '',
    start_date: raw.start_date,
    end_date: raw.end_date,
    reg_deadline: raw.reg_deadline,
    dailyStartTime: raw.dailyStartTime || '',
    timezone: raw.timezone || 'Asia/Kolkata',
    max_participants: raw.max_participants,
    courts: raw.courtsCount ?? raw.courts,
    courtsCount: raw.courtsCount ?? raw.courts ?? 2,
    banner: raw.banner,
    description: raw.description,
    rules: raw.rules || '',
    eligibility: raw.eligibility || '',
    creatorId: toPlainId(raw.creatorId || raw.createdBy),
    resultsPublishedAt: raw.resultsPublishedAt ?? null,
    winner: toPlainId(raw.winner),
    participantCount: raw.participantCount ?? 0,
    pendingCount: raw.pendingCount ?? 0,
    matchCount: raw.matchCount ?? 0,
    completedMatchCount: raw.completedMatchCount ?? 0,
    liveMatchCount: raw.liveMatchCount ?? 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}
