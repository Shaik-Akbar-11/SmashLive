export type CardFormat = 'square' | 'story';
export type CardTheme = 'dark' | 'light';

export interface MatchCardData {
  name?: string;
  matchType?: string;
  status?: string;
  outcome?: string | null;
  winner?: number | null;
  sideAName: string;
  sideBName: string;
  setsWon: [number, number];
  gameScores: Array<{ scoreA: number; scoreB: number; winner?: number | null }>;
  currentScore?: [number, number];
  court?: string;
  venue?: string;
  dateLabel?: string;
  events?: Array<{ type?: string; action?: string; side?: number }>;
  shareUrl?: string;
}

const formatSideLabel = (players: any, side: 'A' | 'B'): string => {
  if (!players) return side === 'A' ? 'Side A' : 'Side B';
  if (side === 'A') {
    const team = Array.isArray(players.sideA)
      ? players.sideA.map((p: any) => p?.name).filter(Boolean)
      : [];
    if (team.length >= 2) return `${team[0]} & ${team[1]}`;
    return players.p1?.name || team[0] || 'Side A';
  }
  const team = Array.isArray(players.sideB)
    ? players.sideB.map((p: any) => p?.name).filter(Boolean)
    : [];
  if (team.length >= 2) return `${team[0]} & ${team[1]}`;
  return players.p2?.name || team[0] || 'Side B';
};

export function extractMatchCardData(match: any, shareUrl?: string): MatchCardData {
  const dateRaw = match?.completedAt || match?.scheduledAt || match?.createdAt;
  const dateLabel = dateRaw
    ? new Date(dateRaw).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : undefined;

  const rawSets = match?.sets_won;
  const setsWon: [number, number] =
    Array.isArray(rawSets) && rawSets.length >= 2
      ? [Number(rawSets[0]) || 0, Number(rawSets[1]) || 0]
      : [0, 0];

  const rawScore = match?.current_score;
  const currentScore: [number, number] =
    Array.isArray(rawScore) && rawScore.length >= 2
      ? [Number(rawScore[0]) || 0, Number(rawScore[1]) || 0]
      : [0, 0];

  return {
    name: match?.name || 'SmashLive Match',
    matchType: (match?.match_type || 'singles').toUpperCase(),
    status: match?.status || 'completed',
    outcome: match?.outcome || null,
    winner: match?.winner ?? null,
    sideAName: formatSideLabel(match?.players, 'A'),
    sideBName: formatSideLabel(match?.players, 'B'),
    setsWon,
    gameScores: Array.isArray(match?.game_scores) ? match.game_scores : [],
    currentScore,
    court: match?.court ? `Court ${match.court}` : undefined,
    venue: match?.venue || undefined,
    dateLabel,
    events: Array.isArray(match?.events) ? match.events : [],
    shareUrl,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 3 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(fitText(ctx, current, maxWidth));
  }
  return lines.length > 0 ? lines : [fitText(ctx, text, maxWidth)];
}

function getStatusPill(data: MatchCardData): { label: string; color: string; bg: string } {
  const st = (data.status || '').toLowerCase();
  const out = (data.outcome || '').toLowerCase();
  if (st === 'live') return { label: 'LIVE NOW', color: '#FFFFFF', bg: '#EF4444' };
  if (out === 'walkover' || st === 'walkover')
    return { label: 'WALKOVER', color: '#FFFFFF', bg: '#D97706' };
  if (out === 'retirement' || st === 'retired')
    return { label: 'RETIRED', color: '#FFFFFF', bg: '#EA580C' };
  if (out === 'disqualification' || st === 'disqualified')
    return { label: 'DISQUALIFIED', color: '#FFFFFF', bg: '#DC2626' };
  if (st === 'completed') return { label: 'FINAL RESULT', color: '#0B1F3A', bg: '#38BDF8' };
  return { label: 'MATCH CARD', color: '#FFFFFF', bg: '#0EA5E9' };
}

export function renderMatchResultCard(
  canvas: HTMLCanvasElement,
  data: MatchCardData,
  format: CardFormat,
  theme: CardTheme
) {
  const width = 1080;
  const height = format === 'story' ? 1920 : 1080;
  const isStory = format === 'story';
  const isDark = theme === 'dark';

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontStack = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const padX = 72;
  const contentW = width - padX * 2;

  // ── Background ───────────────────────────────────────────────────────────
  if (isDark) {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#071528');
    bg.addColorStop(0.55, '#0B1F3A');
    bg.addColorStop(1, '#0F2E54');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glowTop = ctx.createRadialGradient(width * 0.85, height * 0.08, 20, width * 0.85, height * 0.08, 520);
    glowTop.addColorStop(0, 'rgba(14, 165, 233, 0.34)');
    glowTop.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = glowTop;
    ctx.fillRect(0, 0, width, height);

    const glowBot = ctx.createRadialGradient(width * 0.1, height * 0.92, 20, width * 0.1, height * 0.92, 500);
    glowBot.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
    glowBot.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glowBot;
    ctx.fillRect(0, 0, width, height);
  } else {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#F8FAFC');
    bg.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width * 0.9, height * 0.1, 20, width * 0.9, height * 0.1, 500);
    glow.addColorStop(0, 'rgba(14, 165, 233, 0.18)');
    glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle geometric court lines in background
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.045)' : 'rgba(11,31,58,0.05)';
  ctx.lineWidth = 3;
  roundRect(ctx, 40, 40, width - 80, height - 80, 44);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(40, height / 2);
  ctx.lineTo(width - 40, height / 2);
  ctx.stroke();
  ctx.restore();

  const textPrimary = isDark ? '#FFFFFF' : '#0B1F3A';
  const textMuted = isDark ? 'rgba(226,232,240,0.72)' : '#475569';
  const panelBg = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.92)';
  const panelBorder = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(11,31,58,0.10)';
  const accent = '#0EA5E9';
  const accentLight = isDark ? '#38BDF8' : '#0284C7';
  const gold = '#F59E0B';

  // ── Header: Brand + Status Pill ──────────────────────────────────────────
  const topY = isStory ? 110 : 78;

  // Brand icon circle
  ctx.save();
  ctx.fillStyle = isDark ? '#0EA5E9' : '#0B1F3A';
  ctx.beginPath();
  ctx.arc(padX + 28, topY + 28, 28, 0, Math.PI * 2);
  ctx.fill();
  // Lightning bolt inside circle
  ctx.fillStyle = isDark ? '#071528' : '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(padX + 32, topY + 12);
  ctx.lineTo(padX + 18, topY + 31);
  ctx.lineTo(padX + 29, topY + 31);
  ctx.lineTo(padX + 24, topY + 45);
  ctx.lineTo(padX + 40, topY + 25);
  ctx.lineTo(padX + 29, topY + 25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Brand wordmark
  ctx.font = `900 34px ${fontStack}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.fillText('SMASH', padX + 74, topY + 29);
  const smashW = ctx.measureText('SMASH').width;
  ctx.fillStyle = accentLight;
  ctx.fillText('LIVE', padX + 74 + smashW, topY + 29);

  // Status Pill
  const pill = getStatusPill(data);
  ctx.font = `900 22px ${fontStack}`;
  const pillTextW = ctx.measureText(pill.label).width;
  const pillW = pillTextW + 44;
  const pillH = 48;
  roundRect(ctx, width - padX - pillW, topY + 4, pillW, pillH, 24);
  ctx.fillStyle = pill.bg;
  ctx.fill();
  ctx.fillStyle = pill.color;
  ctx.textAlign = 'center';
  ctx.fillText(pill.label, width - padX - pillW / 2, topY + 29);

  // ── Title & Match Metadata ───────────────────────────────────────────────
  const titleY = isStory ? 270 : 200;
  ctx.textAlign = 'center';
  ctx.font = `900 22px ${fontStack}`;
  ctx.fillStyle = accentLight;
  const metaParts = [data.matchType || 'SINGLES', data.court, data.dateLabel].filter(Boolean);
  ctx.fillText(metaParts.join('  •  '), width / 2, titleY);

  ctx.font = `italic 900 ${isStory ? 58 : 48}px ${fontStack}`;
  ctx.fillStyle = textPrimary;
  const titleLines = wrapLines(ctx, (data.name || 'SmashLive Match').toUpperCase(), contentW - 40, 2);
  let cursorY = titleY + (isStory ? 66 : 54);
  titleLines.forEach((line) => {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += isStory ? 66 : 54;
  });

  // ── Winner Banner (if completed with winner) ─────────────────────────────
  const isCompleted = ['completed', 'walkover', 'retired', 'disqualified'].includes(
    (data.status || '').toLowerCase()
  );
  const winnerName =
    isCompleted && data.winner === 1
      ? data.sideAName
      : isCompleted && data.winner === 2
      ? data.sideBName
      : null;

  let cardTop = isStory ? 520 : 340;
  if (winnerName) {
    const winLabel = `🏆  ${fitText(ctx, winnerName.toUpperCase(), contentW - 140)} WINS`;
    ctx.font = `900 25px ${fontStack}`;
    const ww = Math.min(contentW, ctx.measureText(winLabel).width + 64);
    const wh = 56;
    const wy = isStory ? 440 : Math.max(cursorY + 8, 315);
    roundRect(ctx, (width - ww) / 2, wy, ww, wh, 28);
    ctx.fillStyle = isDark ? 'rgba(245, 158, 11, 0.2)' : 'rgba(245, 158, 11, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = isDark ? '#FCD34D' : '#B45309';
    ctx.fillText(winLabel, width / 2, wy + wh / 2 + 1);
    cardTop = wy + wh + (isStory ? 48 : 28);
  } else {
    cardTop = Math.max(cursorY + (isStory ? 44 : 20), isStory ? 480 : 335);
  }

  // ── Main Scoreboard Panel ────────────────────────────────────────────────
  const panelH = isStory ? 480 : 300;
  roundRect(ctx, padX, cardTop, contentW, panelH, 36);
  ctx.fillStyle = panelBg;
  ctx.fill();
  ctx.strokeStyle = panelBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const colW = (contentW - 200) / 2;
  const leftX = padX + 36 + colW / 2;
  const rightX = width - padX - 36 - colW / 2;
  const scoreMidY = cardTop + (isStory ? 225 : 138);

  const aWon = winnerName !== null && data.winner === 1;
  const bWon = winnerName !== null && data.winner === 2;

  // Player A
  ctx.textAlign = 'center';
  ctx.font = `900 ${isStory ? 34 : 28}px ${fontStack}`;
  ctx.fillStyle = aWon ? accentLight : textPrimary;
  const aLines = wrapLines(ctx, data.sideAName.toUpperCase(), colW, 2);
  let aY = scoreMidY - (isStory ? 115 : 68) - (aLines.length - 1) * 18;
  aLines.forEach((line) => {
    ctx.fillText(line, leftX, aY);
    aY += isStory ? 40 : 32;
  });
  ctx.font = `900 ${isStory ? 156 : 114}px ${fontStack}`;
  ctx.fillStyle = aWon ? accentLight : textPrimary;
  const displayScoreA =
    (data.status || '').toLowerCase() === 'live' && data.setsWon[0] === 0 && data.setsWon[1] === 0
      ? data.currentScore?.[0] ?? 0
      : data.setsWon[0];
  ctx.fillText(String(displayScoreA), leftX, scoreMidY + (isStory ? 55 : 22));

  // Divider VS
  ctx.font = `900 ${isStory ? 30 : 24}px ${fontStack}`;
  ctx.fillStyle = textMuted;
  ctx.fillText('–', width / 2, scoreMidY + (isStory ? 55 : 22));
  ctx.font = `800 18px ${fontStack}`;
  ctx.fillText(
    (data.status || '').toLowerCase() === 'live' && data.setsWon[0] === 0 && data.setsWon[1] === 0
      ? 'POINTS'
      : 'GAMES',
    width / 2,
    scoreMidY - (isStory ? 55 : 38)
  );

  // Player B
  ctx.font = `900 ${isStory ? 34 : 28}px ${fontStack}`;
  ctx.fillStyle = bWon ? accentLight : textPrimary;
  const bLines = wrapLines(ctx, data.sideBName.toUpperCase(), colW, 2);
  let bY = scoreMidY - (isStory ? 115 : 68) - (bLines.length - 1) * 18;
  bLines.forEach((line) => {
    ctx.fillText(line, rightX, bY);
    bY += isStory ? 40 : 32;
  });
  ctx.font = `900 ${isStory ? 156 : 114}px ${fontStack}`;
  ctx.fillStyle = bWon ? accentLight : textPrimary;
  const displayScoreB =
    (data.status || '').toLowerCase() === 'live' && data.setsWon[0] === 0 && data.setsWon[1] === 0
      ? data.currentScore?.[1] ?? 0
      : data.setsWon[1];
  ctx.fillText(String(displayScoreB), rightX, scoreMidY + (isStory ? 55 : 22));

  // Subtle WINNER tag under winning side
  if (aWon || bWon) {
    ctx.font = `900 18px ${fontStack}`;
    ctx.fillStyle = gold;
    ctx.fillText('WINNER', aWon ? leftX : rightX, cardTop + panelH - (isStory ? 56 : 30));
  }

  // ── Game-by-Game Score Strip ─────────────────────────────────────────────
  let sectionY = cardTop + panelH + (isStory ? 54 : 32);

  if (data.gameScores.length > 0) {
    const games = data.gameScores.slice(0, 5);
    const gap = 20;
    const chipW = (contentW - gap * (games.length - 1)) / games.length;
    const chipH = isStory ? 128 : 96;

    games.forEach((g, idx) => {
      const x = padX + idx * (chipW + gap);
      roundRect(ctx, x, sectionY, chipW, chipH, 24);
      ctx.fillStyle = panelBg;
      ctx.fill();
      ctx.strokeStyle = panelBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `900 18px ${fontStack}`;
      ctx.fillStyle = accentLight;
      ctx.fillText(`GAME ${idx + 1}`, x + chipW / 2, sectionY + (isStory ? 38 : 30));

      ctx.font = `900 ${isStory ? 44 : 36}px ${fontStack}`;
      ctx.fillStyle = textPrimary;
      ctx.fillText(`${g.scoreA} – ${g.scoreB}`, x + chipW / 2, sectionY + (isStory ? 84 : 66));
    });

    sectionY += chipH + (isStory ? 54 : 32);
  }

  // ── Real Match Highlights Strip (computed strictly from recorded events) ─
  const events = data.events || [];
  const totalPoints = events.filter((e) => e.type === 'point' || e.action).length;
  const smashes = events.filter((e) => (e.action || '').toLowerCase() === 'smash').length;
  const nets = events.filter((e) => (e.action || '').toLowerCase() === 'net').length;
  const defenses = events.filter((e) => (e.action || '').toLowerCase() === 'defense').length;
  const aces = events.filter((e) => (e.action || '').toLowerCase() === 'ace').length;
  const errors = events.filter((e) => (e.action || '').toLowerCase() === 'error').length;

  const statItems: Array<{ label: string; value: string }> = [];
  if (totalPoints > 0) statItems.push({ label: 'RALLIES', value: String(totalPoints) });
  if (smashes > 0) statItems.push({ label: 'SMASHES', value: String(smashes) });
  if (nets > 0) statItems.push({ label: 'NET KILLS', value: String(nets) });
  if (defenses > 0 && statItems.length < 4) statItems.push({ label: 'DEFENSES', value: String(defenses) });
  if (aces > 0 && statItems.length < 4) statItems.push({ label: 'ACES', value: String(aces) });
  if (errors > 0 && statItems.length < 4) statItems.push({ label: 'ERRORS', value: String(errors) });

  if (statItems.length === 0 && data.gameScores.length > 0) {
    const totalPts = data.gameScores.reduce(
      (sum, g) => sum + (Number(g.scoreA) || 0) + (Number(g.scoreB) || 0),
      0
    );
    const closestDiff = Math.min(
      ...data.gameScores.map((g) => Math.abs((Number(g.scoreA) || 0) - (Number(g.scoreB) || 0)))
    );
    statItems.push({ label: 'TOTAL PTS', value: String(totalPts) });
    statItems.push({ label: 'GAMES', value: String(data.gameScores.length) });
    statItems.push({ label: 'CLOSEST', value: `${closestDiff} pt` });
  }

  if (statItems.length > 0) {
    const stripH = isStory ? 170 : 122;
    roundRect(ctx, padX, sectionY, contentW, stripH, 28);
    ctx.fillStyle = isDark ? 'rgba(14,165,233,0.12)' : 'rgba(11,31,58,0.05)';
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(56,189,248,0.28)' : 'rgba(11,31,58,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const itemW = contentW / statItems.length;
    statItems.forEach((s, idx) => {
      const cx = padX + itemW * idx + itemW / 2;
      if (idx > 0) {
        ctx.beginPath();
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(11,31,58,0.1)';
        ctx.moveTo(padX + itemW * idx, sectionY + 26);
        ctx.lineTo(padX + itemW * idx, sectionY + stripH - 26);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.font = `900 ${isStory ? 54 : 42}px ${fontStack}`;
      ctx.fillStyle = accentLight;
      ctx.fillText(s.value, cx, sectionY + stripH * 0.44);
      ctx.font = `800 ${isStory ? 20 : 16}px ${fontStack}`;
      ctx.fillStyle = textMuted;
      ctx.fillText(s.label, cx, sectionY + stripH * 0.76);
    });
  }

  // ── Footer Branding ──────────────────────────────────────────────────────
  const footerY = height - (isStory ? 120 : 78);
  ctx.textAlign = 'center';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(11,31,58,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 38);
  ctx.lineTo(width - padX, footerY - 38);
  ctx.stroke();

  ctx.font = `900 22px ${fontStack}`;
  ctx.fillStyle = textPrimary;
  ctx.fillText('EVERYTHING BADMINTON. FASTER. SIMPLER. SMARTER.', width / 2, footerY);

  ctx.font = `700 18px ${fontStack}`;
  ctx.fillStyle = accent;
  ctx.fillText('smash-live.vercel.app', width / 2, footerY + 32);
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate image'));
    }, 'image/png');
  });
}
