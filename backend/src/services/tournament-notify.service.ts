import { notifyManyUsers, sendUserNotification } from './notification.service';

export interface PublicOpponentRef {
  userId?: string;
  name: string;
  smashId?: string;
}

export function getDynamicRoundLabel(round: number, maxRound: number, format = 'knockout'): string {
  if (format === 'round_robin') return `Round Robin`;
  const diff = maxRound - round;
  if (diff <= 0) return 'Final';
  if (diff === 1) return 'Semi Final';
  if (diff === 2) return 'Quarter Final';
  const remainingPlayers = Math.pow(2, diff + 1);
  if (remainingPlayers >= 16) return `Round of ${remainingPlayers}`;
  return `Round ${round}`;
}

export function getParticipantUserIds(p: any): string[] {
  if (!p) return [];
  const ids: string[] = [];
  if (p.user_id) ids.push(String(p.user_id));
  if (p.partner_user_id) ids.push(String(p.partner_user_id));
  return Array.from(new Set(ids));
}

export function buildOpponentRefs(p: any): PublicOpponentRef[] {
  if (!p) return [];
  const refs: PublicOpponentRef[] = [];
  if (p.name) {
    refs.push({
      ...(p.user_id ? { userId: String(p.user_id) } : {}),
      name: String(p.name),
      ...(p.smash_id ? { smashId: String(p.smash_id) } : {}),
    });
  }
  if (p.partner_name) {
    refs.push({
      ...(p.partner_user_id ? { userId: String(p.partner_user_id) } : {}),
      name: String(p.partner_name),
      ...(p.partner_smash_id ? { smashId: String(p.partner_smash_id) } : {}),
    });
  }
  return refs;
}

export function formatTeamName(p: any): string {
  if (!p) return 'Opponent TBD';
  return p.partner_name ? `${p.name} / ${p.partner_name}` : String(p.name || 'Opponent TBD');
}

function buildScheduleSnippet(slot: any): string {
  const parts: string[] = [];
  if (slot?.scheduledAt) {
    try {
      const dt = new Date(slot.scheduledAt);
      if (!Number.isNaN(dt.getTime())) {
        parts.push(dt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
      }
    } catch {
      // ignore invalid date
    }
  }
  if (slot?.court) parts.push(`Court ${slot.court}`);
  return parts.length > 0 ? ` (${parts.join(' · ')})` : '';
}

/**
 * Send personalized, idempotent draw-published notifications.
 * - Knockout: notifies each player of their Round 1 matchup (or BYE / Opponent TBD).
 * - Round-robin: sends one consolidated schedule notification per player.
 */
export async function notifyDrawPublished(tournament: any, participants: any[]): Promise<void> {
  const tId = String(tournament._id);
  const tName = String(tournament.name || 'Tournament');
  const bracket: any[] = Array.isArray(tournament.bracket) ? tournament.bracket : [];
  if (bracket.length === 0) return;

  const pMap = new Map<string, any>();
  participants.forEach((p) => pMap.set(String(p._id), p));
  const maxRound = Math.max(...bracket.map((m) => Number(m.round) || 1), 1);

  if (tournament.format === 'round_robin') {
    // Consolidated single notification per player listing their opponent count
    const matchCountByP = new Map<string, { opponents: string[]; refs: PublicOpponentRef[] }>();
    for (const slot of bracket) {
      if (!slot.participantA || !slot.participantB) continue;
      const pA = pMap.get(String(slot.participantA));
      const pB = pMap.get(String(slot.participantB));
      if (!pA || !pB) continue;
      const recA = matchCountByP.get(String(pA._id)) || { opponents: [], refs: [] };
      recA.opponents.push(formatTeamName(pB));
      recA.refs.push(...buildOpponentRefs(pB));
      matchCountByP.set(String(pA._id), recA);

      const recB = matchCountByP.get(String(pB._id)) || { opponents: [], refs: [] };
      recB.opponents.push(formatTeamName(pA));
      recB.refs.push(...buildOpponentRefs(pA));
      matchCountByP.set(String(pB._id), recB);
    }

    const jobs: Promise<void>[] = [];
    for (const [pid, info] of matchCountByP.entries()) {
      const p = pMap.get(pid);
      const userIds = getParticipantUserIds(p);
      if (userIds.length === 0) continue;
      const preview = info.opponents.slice(0, 3).join(', ') + (info.opponents.length > 3 ? ` +${info.opponents.length - 3} more` : '');
      jobs.push(
        notifyManyUsers(userIds, {
          type: 'draw_published',
          title: `Draw Published — ${tName}`,
          message: `You have ${info.opponents.length} round-robin match${info.opponents.length === 1 ? '' : 'es'} scheduled against: ${preview}.`,
          link: `/tournament/${tId}`,
          dedupeKey: `draw_rr:${tId}`,
          metadata: {
            tournamentId: tId,
            format: 'round_robin',
            matchCount: info.opponents.length,
            opponents: info.refs.slice(0, 6),
          },
        })
      );
    }
    await Promise.all(jobs);
    return;
  }

  // Knockout: Round 1 individualized matchup notifications
  const round1Slots = bracket.filter((m) => Number(m.round) === 1);
  const label = getDynamicRoundLabel(1, maxRound, 'knockout');
  const jobs: Promise<void>[] = [];

  for (const slot of round1Slots) {
    const pA = slot.participantA ? pMap.get(String(slot.participantA)) : null;
    const pB = slot.participantB ? pMap.get(String(slot.participantB)) : null;
    const sched = buildScheduleSnippet(slot);

    if (slot.status === 'bye') {
      const adv = pA || pB;
      const userIds = getParticipantUserIds(adv);
      if (userIds.length) {
        jobs.push(
          notifyManyUsers(userIds, {
            type: 'next_round_qualified',
            title: `Bye — Advance in ${tName}`,
            message: `You received a Round 1 bye in ${tName} and advance automatically. Opponent TBD.`,
            link: `/tournament/${tId}`,
            dedupeKey: `draw_bye:${tId}:${String(slot._id)}`,
            metadata: { tournamentId: tId, slotId: String(slot._id), round: label },
          })
        );
      }
      continue;
    }

    if (pA) {
      const uIds = getParticipantUserIds(pA);
      if (uIds.length) {
        jobs.push(
          notifyManyUsers(uIds, {
            type: 'draw_published',
            title: `Draw Published — ${label}`,
            message: `${tName}: Your ${label} opponent is ${pB ? formatTeamName(pB) : 'Opponent TBD'}${sched}.`,
            link: slot.matchId ? `/match/${slot.matchId}` : `/tournament/${tId}`,
            dedupeKey: `draw_slot:${tId}:${String(slot._id)}:${String(pA._id)}`,
            metadata: {
              tournamentId: tId,
              slotId: String(slot._id),
              matchId: slot.matchId ? String(slot.matchId) : undefined,
              round: label,
              category: tournament.category,
              opponents: buildOpponentRefs(pB),
            },
          })
        );
      }
    }

    if (pB) {
      const uIds = getParticipantUserIds(pB);
      if (uIds.length) {
        jobs.push(
          notifyManyUsers(uIds, {
            type: 'draw_published',
            title: `Draw Published — ${label}`,
            message: `${tName}: Your ${label} opponent is ${pA ? formatTeamName(pA) : 'Opponent TBD'}${sched}.`,
            link: slot.matchId ? `/match/${slot.matchId}` : `/tournament/${tId}`,
            dedupeKey: `draw_slot:${tId}:${String(slot._id)}:${String(pB._id)}`,
            metadata: {
              tournamentId: tId,
              slotId: String(slot._id),
              matchId: slot.matchId ? String(slot.matchId) : undefined,
              round: label,
              category: tournament.category,
              opponents: buildOpponentRefs(pA),
            },
          })
        );
      }
    }
  }

  await Promise.all(jobs);
}

/**
 * Notify affected players when a knockout bracket slot updates:
 * - Only one side filled -> `next_round_qualified` ("Opponent TBD") to advancing player
 * - Both sides filled -> `opponent_confirmed` (with opponent profile refs) to BOTH sides
 */
export async function notifyBracketProgression(
  tournament: any,
  nextSlot: any,
  advancingParticipant: any,
  opposingParticipant: any | null
): Promise<void> {
  if (!nextSlot) return;
  const tId = String(tournament._id);
  const tName = String(tournament.name || 'Tournament');
  const bracket: any[] = Array.isArray(tournament.bracket) ? tournament.bracket : [];
  const maxRound = Math.max(...bracket.map((m) => Number(m.round) || 1), 1);
  const label = getDynamicRoundLabel(Number(nextSlot.round) || 1, maxRound, tournament.format);
  const sched = buildScheduleSnippet(nextSlot);

  if (!opposingParticipant) {
    // Only one side populated so far -> notify advancing player with "Opponent TBD"
    const advIds = getParticipantUserIds(advancingParticipant);
    if (advIds.length) {
      await notifyManyUsers(advIds, {
        type: 'next_round_qualified',
        title: `Qualified for ${label} — ${tName}`,
        message: `Congratulations! You advanced to the ${label} of ${tName}. Opponent TBD.`,
        link: `/tournament/${tId}`,
        dedupeKey: `next_tbd:${tId}:${String(nextSlot._id)}:${String(advancingParticipant._id)}`,
        metadata: {
          tournamentId: tId,
          slotId: String(nextSlot._id),
          round: label,
          category: tournament.category,
          opponents: [],
        },
      });
    }
    return;
  }

  // BOTH sides confirmed -> send personalized `opponent_confirmed` with opponent profile links to both sides
  const advIds = getParticipantUserIds(advancingParticipant);
  const oppIds = getParticipantUserIds(opposingParticipant);
  const jobs: Promise<void>[] = [];

  if (advIds.length) {
    jobs.push(
      notifyManyUsers(advIds, {
        type: 'opponent_confirmed',
        title: `${label} Matchup Confirmed`,
        message: `${tName} (${label}): You face ${formatTeamName(opposingParticipant)}${sched}.`,
        link: nextSlot.matchId ? `/match/${nextSlot.matchId}` : `/tournament/${tId}`,
        dedupeKey: `opp_conf:${tId}:${String(nextSlot._id)}:${String(advancingParticipant._id)}`,
        metadata: {
          tournamentId: tId,
          slotId: String(nextSlot._id),
          matchId: nextSlot.matchId ? String(nextSlot.matchId) : undefined,
          round: label,
          category: tournament.category,
          opponents: buildOpponentRefs(opposingParticipant),
        },
      })
    );
  }
  if (oppIds.length) {
    jobs.push(
      notifyManyUsers(oppIds, {
        type: 'opponent_confirmed',
        title: `${label} Matchup Confirmed`,
        message: `${tName} (${label}): You face ${formatTeamName(advancingParticipant)}${sched}.`,
        link: nextSlot.matchId ? `/match/${nextSlot.matchId}` : `/tournament/${tId}`,
        dedupeKey: `opp_conf:${tId}:${String(nextSlot._id)}:${String(opposingParticipant._id)}`,
        metadata: {
          tournamentId: tId,
          slotId: String(nextSlot._id),
          matchId: nextSlot.matchId ? String(nextSlot.matchId) : undefined,
          round: label,
          category: tournament.category,
          opponents: buildOpponentRefs(advancingParticipant),
        },
      })
    );
  }
  await Promise.all(jobs);
}

export async function notifyTournamentFinalized(
  tournament: any,
  winnerP: any | null,
  runnerP: any | null,
  allParticipants: any[]
): Promise<void> {
  const tId = String(tournament._id);
  const tName = String(tournament.name || 'Tournament');
  const winnerLabel = winnerP ? formatTeamName(winnerP) : 'Champion';
  const jobs: Promise<void>[] = [];

  if (winnerP) {
    const wIds = getParticipantUserIds(winnerP);
    if (wIds.length) {
      jobs.push(
        notifyManyUsers(wIds, {
          type: 'tournament_completed',
          title: `Champion! ${tName}`,
          message: `Congratulations! You won ${tName}.`,
          link: `/tournament/${tId}`,
          dedupeKey: `tourney_win:${tId}`,
          metadata: { tournamentId: tId, placement: 'winner' },
        })
      );
    }
  }

  if (runnerP) {
    const rIds = getParticipantUserIds(runnerP);
    if (rIds.length) {
      jobs.push(
        notifyManyUsers(rIds, {
          type: 'tournament_completed',
          title: `Finalist — ${tName}`,
          message: `Great run! You finished runner-up in ${tName} (${winnerLabel} won).`,
          link: `/tournament/${tId}`,
          dedupeKey: `tourney_ru:${tId}`,
          metadata: { tournamentId: tId, placement: 'runner_up' },
        })
      );
    }
  }

  const otherUserIds = allParticipants
    .filter((p) => (!winnerP || String(p._id) !== String(winnerP._id)) && (!runnerP || String(p._id) !== String(runnerP._id)))
    .flatMap(getParticipantUserIds);

  if (otherUserIds.length) {
    jobs.push(
      notifyManyUsers(otherUserIds, {
        type: 'tournament_completed',
        title: `Tournament Completed — ${tName}`,
        message: `${tName} has concluded! Champion: ${winnerLabel}.`,
        link: `/tournament/${tId}`,
        dedupeKey: `tourney_done:${tId}`,
        metadata: { tournamentId: tId },
      })
    );
  }
  await Promise.all(jobs);
}
