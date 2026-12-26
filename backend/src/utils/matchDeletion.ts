/**
 * Strict match deletion policy.
 * ONLY the original immutable creator (`createdBy`) may hard-delete an eligible,
 * uncommitted `draft` or `scheduled` standalone match with no tournament linkage
 * and no accepted invitations.
 * Completed, verified, disputed, live, paused, cancelled, abandoned, walkover,
 * retired, and disqualified matches are permanently protected from deletion.
 */

export const DELETABLE_MATCH_STATUSES = ['draft', 'scheduled'] as const;

export const PERMANENT_PROTECTED_STATUSES = new Set([
  'completed',
  'result_pending',
  'verified',
  'disputed',
  'walkover',
  'retired',
  'disqualified',
  'cancelled',
  'abandoned',
]);

export interface DeletionCheckResult {
  allowed: boolean;
  statusCode: 200 | 403 | 404 | 409;
  code?: string;
  message?: string;
}

export function isOriginalMatchCreator(match: any, userId: string): boolean {
  if (!match || !userId || !match.createdBy) return false;
  return String(match.createdBy) === String(userId);
}

export function evaluateMatchDeletion(
  match: any,
  userId: string,
  acceptedInvitesCount = 0
): DeletionCheckResult {
  if (!match) {
    return { allowed: false, statusCode: 404, code: 'NOT_FOUND', message: 'Match not found.' };
  }
  if (!userId || !isOriginalMatchCreator(match, userId)) {
    return {
      allowed: false,
      statusCode: 403,
      code: 'FORBIDDEN_NOT_CREATOR',
      message: 'Only the original match creator may delete this match.',
    };
  }
  if (match.tournamentId) {
    return {
      allowed: false,
      statusCode: 409,
      code: 'PROTECTED_TOURNAMENT_MATCH',
      message: 'Tournament bracket matches cannot be deleted individually. Use tournament controls instead.',
    };
  }
  const status = String(match.status || '');
  if (status === 'live' || status === 'paused') {
    return {
      allowed: false,
      statusCode: 409,
      code: 'PROTECTED_LIVE_MATCH',
      message: 'Live matches cannot be deleted. Use the abandon or cancel workflow instead.',
    };
  }
  if (PERMANENT_PROTECTED_STATUSES.has(status)) {
    return {
      allowed: false,
      statusCode: 409,
      code: 'PROTECTED_LIFECYCLE_STATUS',
      message: `Matches with status "${status}" are permanently preserved and cannot be deleted.`,
    };
  }
  if (!(DELETABLE_MATCH_STATUSES as readonly string[]).includes(status)) {
    return {
      allowed: false,
      statusCode: 409,
      code: 'INELIGIBLE_STATUS',
      message: 'Only eligible draft or uncommitted scheduled matches may be deleted. Use cancel instead.',
    };
  }
  if (acceptedInvitesCount > 0) {
    return {
      allowed: false,
      statusCode: 409,
      code: 'ACCEPTED_INVITATIONS_EXIST',
      message: 'Players have already accepted invitations to this match. Cancel the match instead of deleting it.',
    };
  }
  return { allowed: true, statusCode: 200 };
}
