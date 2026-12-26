/**
 * Centralized match invitation & pre-toss readiness engine.
 * Used authoritatively by backend API routes (`startMatch`, `invitation.routes`)
 * and unit-tested directly against every Singles, Doubles, and Mixed Doubles scenario.
 */

export interface SlotPlayer {
  id: string;
  name: string;
  side: 1 | 2;
  role: 'creator' | 'partner' | 'opponent';
  isGuest: boolean;
  avatar?: string;
  smashId?: string;
}

export interface ReadinessPlayerStatus extends SlotPlayer {
  status: 'accepted' | 'pending' | 'declined' | 'expired' | 'reschedule_requested' | 'cancelled' | 'uninvited';
  invitationId?: string;
  expiresAt?: string | null;
  respondedAt?: string | null;
}

export interface MatchReadinessResult {
  required: boolean;
  totalRequired: number;
  acceptedCount: number;
  pendingCount: number;
  declinedCount: number;
  expiredCount: number;
  rescheduleCount: number;
  missingCount: number;
  readyForToss: boolean;
  blockReason: string | null;
  players: ReadinessPlayerStatus[];
}

const BLOCKED_MATCH_STATUSES = new Set([
  'cancelled',
  'abandoned',
  'completed',
  'verified',
  'disputed',
  'walkover',
  'retired',
  'disqualified',
]);

export function extractMatchSlots(match: any): SlotPlayer[] {
  const players = match?.players || {};
  const matchType = String(match?.match_type || 'singles');
  const creatorId = match?.createdBy ? String(match.createdBy) : '';
  const slots: SlotPlayer[] = [];

  const push = (raw: any, side: 1 | 2, defaultRole: 'partner' | 'opponent') => {
    if (!raw) return;
    const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : '';
    const isGuest = Boolean(raw.isGuest || !id || id.startsWith('guest_'));
    const role: SlotPlayer['role'] = !isGuest && creatorId && id === creatorId ? 'creator' : defaultRole;
    slots.push({
      id,
      name: String(raw.name || 'Player'),
      side,
      role,
      isGuest,
      avatar: raw.avatar || '',
      smashId: raw.smashId || raw.smash_id || '',
    });
  };

  if (matchType === 'singles') {
    push(players.p1, 1, 'opponent');
    push(players.p2, 2, 'opponent');
  } else {
    const sideA = Array.isArray(players.sideA) ? players.sideA : [];
    const sideB = Array.isArray(players.sideB) ? players.sideB : [];
    sideA.forEach((p: any) => push(p, 1, 'partner'));
    sideB.forEach((p: any) => push(p, 2, 'opponent'));
  }

  return slots;
}

export function evaluateMatchReadiness(
  match: any,
  invitations: any[] = [],
  nowMs = Date.now()
): MatchReadinessResult {
  const matchType = String(match?.match_type || 'singles');
  const expectedTotal = matchType === 'singles' ? 2 : 4;
  const slots = extractMatchSlots(match);
  const creatorId = match?.createdBy ? String(match.createdBy) : '';
  const creatorAccepted = Boolean(match?.creatorAccepted);

  // Determine whether invitations are strictly required for this match
  const activeOrHistoricalInvites = Array.isArray(invitations)
    ? invitations.filter((inv) => inv && inv.status !== 'cancelled')
    : [];
  const required = Boolean(
    match?.requiresInvitations ||
      match?.status === 'invitation_pending' ||
      activeOrHistoricalInvites.length > 0
  );

  // Map latest invitation per invitedUserId (preferring active/accepted matching current configVersion)
  const currentConfigVersion = Number(match?.configVersion) || 1;
  const invByUser = new Map<string, any>();
  for (const inv of invitations || []) {
    if (!inv || !inv.invitedUserId) continue;
    const uid = String(inv.invitedUserId);
    const invVer = Number(inv.configVersion) || 1;
    // Ignore stale invitations superseded by a rescheduled config version if a newer one exists
    const existing = invByUser.get(uid);
    if (!existing) {
      invByUser.set(uid, inv);
      continue;
    }
    const existingVer = Number(existing.configVersion) || 1;
    if (invVer > existingVer) {
      invByUser.set(uid, inv);
      continue;
    }
    if (invVer === existingVer) {
      const invTime = new Date(inv.updatedAt || inv.createdAt || 0).getTime();
      const exTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      if (invTime >= exTime) invByUser.set(uid, inv);
    }
  }

  let acceptedCount = 0;
  let pendingCount = 0;
  let declinedCount = 0;
  let expiredCount = 0;
  let rescheduleCount = 0;
  let missingCount = 0;

  const playerStatuses: ReadinessPlayerStatus[] = slots.map((slot) => {
    // Pure guest slot: auto-accepted only when invitations are NOT required
    if (slot.isGuest) {
      if (!required) {
        acceptedCount++;
        return { ...slot, status: 'accepted' };
      }
      pendingCount++;
      return { ...slot, status: 'uninvited' };
    }

    // Creator participating in their own match confirms participation on submission
    if (creatorId && slot.id === creatorId && creatorAccepted) {
      acceptedCount++;
      return { ...slot, status: 'accepted' };
    }

    const inv = invByUser.get(slot.id);
    if (!inv) {
      if (!required) {
        acceptedCount++;
        return { ...slot, status: 'accepted' };
      }
      missingCount++;
      return { ...slot, status: 'uninvited' };
    }

    const invVer = Number(inv.configVersion) || 1;
    const isStaleVersion = invVer < currentConfigVersion;
    const rawStatus = String(inv.status || 'pending');
    const isExpired =
      (rawStatus === 'pending' || rawStatus === 'reschedule_requested') &&
      inv.expiresAt &&
      new Date(inv.expiresAt).getTime() < nowMs;

    const effectiveStatus: ReadinessPlayerStatus['status'] = isStaleVersion
      ? 'pending'
      : isExpired
        ? 'expired'
        : (rawStatus as ReadinessPlayerStatus['status']);

    if (effectiveStatus === 'accepted') acceptedCount++;
    else if (effectiveStatus === 'pending') pendingCount++;
    else if (effectiveStatus === 'declined') declinedCount++;
    else if (effectiveStatus === 'expired') expiredCount++;
    else if (effectiveStatus === 'reschedule_requested') rescheduleCount++;
    else missingCount++;

    return {
      ...slot,
      status: effectiveStatus,
      invitationId: inv._id ? String(inv._id) : undefined,
      expiresAt: inv.expiresAt ? new Date(inv.expiresAt).toISOString() : null,
      respondedAt: inv.respondedAt ? new Date(inv.respondedAt).toISOString() : null,
    };
  });

  if (slots.length < expectedTotal) {
    missingCount += expectedTotal - slots.length;
  }

  let blockReason: string | null = null;
  if (BLOCKED_MATCH_STATUSES.has(String(match?.status || ''))) {
    blockReason = `Match is ${match.status} and cannot proceed to the toss.`;
  } else if (required) {
    if (slots.length < expectedTotal) {
      blockReason = `All ${expectedTotal} player positions must be filled before the toss.`;
    } else if (declinedCount > 0) {
      blockReason = 'One or more players declined the invitation. Replace the declined player or cancel the match.';
    } else if (expiredCount > 0) {
      blockReason = 'One or more invitations have expired. Resend invitations before proceeding to the toss.';
    } else if (rescheduleCount > 0) {
      blockReason = 'A player requested a reschedule. Resolve the schedule change before the toss.';
    } else if (pendingCount > 0 || missingCount > 0 || acceptedCount < expectedTotal) {
      blockReason = `Waiting for all ${expectedTotal} players to accept (${acceptedCount}/${expectedTotal} accepted).`;
    }
  }

  return {
    required,
    totalRequired: expectedTotal,
    acceptedCount,
    pendingCount,
    declinedCount,
    expiredCount,
    rescheduleCount,
    missingCount,
    readyForToss: blockReason === null,
    blockReason,
    players: playerStatuses,
  };
}
