/**
 * Scheduling, lifecycle transition validation & conflict detection utilities.
 * All timestamps stored in UTC; date-range comparisons use YYYY-MM-DD strings.
 */

export const VALID_MATCH_TRANSITIONS: Record<string, Set<string>> = {
  draft:              new Set(['invitation_pending', 'confirmed', 'scheduled', 'live', 'cancelled']),
  invitation_pending: new Set(['confirmed', 'scheduled', 'live', 'cancelled']),
  confirmed:          new Set(['scheduled', 'live', 'invitation_pending', 'cancelled']),
  scheduled:          new Set(['live', 'confirmed', 'invitation_pending', 'cancelled', 'abandoned', 'walkover']),
  live:               new Set(['paused', 'completed', 'result_pending', 'abandoned', 'walkover', 'retired', 'disqualified']),
  paused:             new Set(['live', 'completed', 'result_pending', 'abandoned', 'walkover', 'retired', 'disqualified']),
  completed:          new Set(['result_pending', 'verified', 'disputed']),
  result_pending:     new Set(['verified', 'disputed']),
  disputed:           new Set(['verified', 'completed']),
  verified:           new Set([]),
  cancelled:          new Set([]),
  abandoned:          new Set([]),
  walkover:           new Set(['result_pending', 'verified', 'disputed']),
  retired:            new Set(['result_pending', 'verified', 'disputed']),
  disqualified:       new Set([]),
};

export function canTransitionMatch(fromStatus: string, toStatus: string): boolean {
  if (fromStatus === toStatus) return true;
  const allowed = VALID_MATCH_TRANSITIONS[fromStatus];
  return Boolean(allowed && allowed.has(toStatus));
}

export function validateTournamentDates(input: {
  reg_open_date?: string;
  reg_deadline?: string;
  start_date?: string;
  end_date?: string;
}): { valid: boolean; message?: string } {
  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  const { reg_open_date, reg_deadline, start_date, end_date } = input;

  for (const [label, val] of [
    ['Registration open date', reg_open_date],
    ['Registration deadline', reg_deadline],
    ['Start date', start_date],
    ['End date', end_date],
  ] as const) {
    if (val && !isoDateRe.test(val)) {
      return { valid: false, message: `${label} must be in YYYY-MM-DD format.` };
    }
  }

  if (reg_open_date && reg_deadline && reg_open_date > reg_deadline) {
    return { valid: false, message: 'Registration open date cannot be after registration deadline.' };
  }
  if (start_date && end_date && start_date > end_date) {
    return { valid: false, message: 'Tournament end date cannot be before start date.' };
  }
  if (reg_deadline && end_date && reg_deadline > end_date) {
    return { valid: false, message: 'Registration deadline cannot be after the tournament end date.' };
  }
  return { valid: true };
}

export interface ScheduleConflict {
  type: 'court_overlap' | 'player_overlap' | 'outside_tournament_dates';
  message: string;
  conflictingMatchId?: string;
  court?: string;
  playerId?: string;
}

export interface SchedulableSlot {
  id: string;
  name?: string;
  scheduledAt?: Date | string | null;
  durationMin?: number;
  court?: string | null;
  playerIds?: string[];
  status?: string;
}

/**
 * Pure conflict detector — safe to unit-test with zero DB dependency.
 * Checks overlapping courts, overlapping players, and tournament date bounds.
 */
export function detectScheduleConflicts(
  candidate: SchedulableSlot,
  existing: SchedulableSlot[],
  tournamentBounds?: { start_date?: string; end_date?: string }
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  if (!candidate.scheduledAt) return conflicts;

  const startMs = new Date(candidate.scheduledAt).getTime();
  if (Number.isNaN(startMs)) return conflicts;

  const durMs = Math.max(15, candidate.durationMin ?? 45) * 60_000;
  const endMs = startMs + durMs;

  // Check tournament date bounds
  if (tournamentBounds?.start_date || tournamentBounds?.end_date) {
    const dayStr = new Date(startMs).toISOString().slice(0, 10);
    if (tournamentBounds.start_date && dayStr < tournamentBounds.start_date) {
      conflicts.push({
        type: 'outside_tournament_dates',
        message: `Scheduled date (${dayStr}) is before tournament start (${tournamentBounds.start_date}).`,
      });
    }
    if (tournamentBounds.end_date && dayStr > tournamentBounds.end_date) {
      conflicts.push({
        type: 'outside_tournament_dates',
        message: `Scheduled date (${dayStr}) is after tournament end (${tournamentBounds.end_date}).`,
      });
    }
  }

  const candCourt = (candidate.court || '').trim().toLowerCase();
  const candPlayers = new Set((candidate.playerIds || []).map(String));

  for (const other of existing) {
    if (String(other.id) === String(candidate.id)) continue;
    if (other.status && ['cancelled', 'abandoned', 'completed', 'verified'].includes(other.status)) continue;
    if (!other.scheduledAt) continue;

    const oStart = new Date(other.scheduledAt).getTime();
    if (Number.isNaN(oStart)) continue;
    const oEnd = oStart + Math.max(15, other.durationMin ?? 45) * 60_000;

    // Overlap check: [startMs, endMs) intersects [oStart, oEnd)
    if (startMs >= oEnd || oStart >= endMs) continue;

    const otherCourt = (other.court || '').trim().toLowerCase();
    if (candCourt && otherCourt && candCourt === otherCourt) {
      conflicts.push({
        type: 'court_overlap',
        message: `Court "${candidate.court}" overlaps with "${other.name || 'another match'}".`,
        conflictingMatchId: other.id,
        court: candidate.court || undefined,
      });
    }

    for (const pid of other.playerIds || []) {
      const s = String(pid);
      if (candPlayers.has(s)) {
        conflicts.push({
          type: 'player_overlap',
          message: `A player is already scheduled for "${other.name || 'another match'}" at this time.`,
          conflictingMatchId: other.id,
          playerId: s,
        });
        break;
      }
    }
  }

  return conflicts;
}

/** Extract normalized unique player user IDs from singles/doubles/mixed match players object. */
export function extractPlayerUserIds(players: any): string[] {
  const ids = new Set<string>();
  if (!players || typeof players !== 'object') return [];

  const pushId = (obj: any) => {
    const raw = obj?.id || obj?._id || obj?.userId || obj?.user_id;
    if (raw && /^[a-f0-9]{24}$/i.test(String(raw))) {
      ids.add(String(raw));
    }
  };

  pushId(players.p1);
  pushId(players.p2);
  if (Array.isArray(players.sideA)) players.sideA.forEach(pushId);
  if (Array.isArray(players.sideB)) players.sideB.forEach(pushId);

  return Array.from(ids);
}
