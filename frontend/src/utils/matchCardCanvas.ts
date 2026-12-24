export type CardFormat = 'square' | 'story';
export type CardTheme = 'dark' | 'light';
export type CardVariant = 'live' | 'completed' | 'scheduled';

export interface PlayerSlot {
  name: string;
  avatar?: string;
}

export interface MatchCardData {
  name: string;
  tournamentName?: string;
  matchType: string;
  category?: string;
  status: string;
  variant: CardVariant;
  outcome?: string | null;
  winner?: 1 | 2 | null;
  sideAName: string;
  sideBName: string;
  sideAPlayers: PlayerSlot[];
  sideBPlayers: PlayerSlot[];
  setsWon: [number, number];
  gameScores: Array<{ scoreA: number; scoreB: number; winner?: number | null }>;
  currentScore: [number, number];
  currentGame: number;
  totalSets: number;
  serving?: 1 | 2 | null;
  court?: string;
  venue?: string;
  city?: string;
  dateLabel?: string;
  timeLabel?: string;
  events: Array<{ type?: string; action?: string; side?: number }>;
  shareUrl?: string;
}

const COMPLETED_STATUSES = new Set(['completed', 'walkover', 'retired', 'disqualified']);

function extractSidePlayers(players: any, side: 'A' | 'B'): PlayerSlot[] {
  if (!players) return [{ name: side === 'A' ? 'Side A' : 'Side B' }];
  const listKey = side === 'A' ? 'sideA' : 'sideB';
  const singleKey = side === 'A' ? 'p1' : 'p2';
  const rawList = Array.isArray(players[listKey]) ? players[listKey] : [];
  const validList = rawList
    .map((p: any) => ({
      name: typeof p?.name === 'string' && p.name.trim() ? p.name.trim() : '',
      avatar: typeof p?.avatar === 'string' && p.avatar.trim() ? p.avatar.trim() : undefined,
    }))
    .filter((p: PlayerSlot) => p.name.length > 0);
  if (validList.length >= 1) return validList;

  const single = players[singleKey];
  if (single && typeof single?.name === 'string' && single.name.trim()) {
    return [
      {
        name: single.name.trim(),
        avatar:
          typeof single?.avatar === 'string' && single.avatar.trim()
            ? single.avatar.trim()
            : undefined,
      },
    ];
  }
  return [{ name: side === 'A' ? 'Side A' : 'Side B' }];
}

function formatSideName(slots: PlayerSlot[], fallback: string): string {
  const names = slots.map((s) => s.name).filter(Boolean);
  if (names.length >= 2) return `${names[0]} & ${names[1]}`;
  return names[0] || fallback;
}

export function extractMatchCardData(match: any, shareUrl?: string): MatchCardData {
  const rawStatus = String(match?.status || 'scheduled').toLowerCase();
  const variant: CardVariant = COMPLETED_STATUSES.has(rawStatus)
    ? 'completed'
    : rawStatus === 'live' || rawStatus === 'paused'
    ? 'live'
    : 'scheduled';

  const dateRaw =
    variant === 'completed'
      ? match?.completedAt || match?.updatedAt || match?.createdAt
      : variant === 'scheduled'
      ? match?.scheduledAt || match?.createdAt
      : match?.startedAt || match?.scheduledAt || match?.createdAt;

  const parsedDate = dateRaw ? new Date(dateRaw) : null;
  const hasValidDate = Boolean(parsedDate && !Number.isNaN(parsedDate.getTime()));

  const dateLabel = hasValidDate
    ? parsedDate!.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : undefined;

  const timeLabel =
    hasValidDate && variant === 'scheduled'
      ? parsedDate!.toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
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

  const sideAPlayers = extractSidePlayers(match?.players, 'A');
  const sideBPlayers = extractSidePlayers(match?.players, 'B');

  const rawMatchType = String(match?.match_type || (sideAPlayers.length > 1 ? 'doubles' : 'singles')).toLowerCase();
  const matchTypeLabel =
    rawMatchType === 'mixed'
      ? 'Mixed Doubles'
      : rawMatchType === 'doubles'
      ? 'Doubles'
      : 'Singles';

  const winnerNum = match?.winner === 1 || match?.winner === 2 ? (match.winner as 1 | 2) : null;
  const servingNum = match?.serving === 1 || match?.serving === 2 ? (match.serving as 1 | 2) : null;

  return {
    name: (typeof match?.name === 'string' && match.name.trim()) || 'SmashLive Match',
    tournamentName:
      typeof match?.tournamentName === 'string' && match.tournamentName.trim()
        ? match.tournamentName.trim()
        : typeof match?.round === 'string' && match.round.trim()
        ? match.round.trim()
        : undefined,
    matchType: matchTypeLabel,
    category:
      typeof match?.category === 'string' && match.category.trim()
        ? match.category.charAt(0).toUpperCase() + match.category.slice(1)
        : undefined,
    status: rawStatus,
    variant,
    outcome: match?.outcome || null,
    winner: variant === 'completed' ? winnerNum : null,
    sideAName: formatSideName(sideAPlayers, 'Side A'),
    sideBName: formatSideName(sideBPlayers, 'Side B'),
    sideAPlayers,
    sideBPlayers,
    setsWon,
    gameScores: Array.isArray(match?.game_scores) ? match.game_scores : [],
    currentScore,
    currentGame: Number(match?.current_game) || 1,
    totalSets: Number(match?.total_sets) || 3,
    serving: variant === 'live' ? servingNum : null,
    court: match?.court ? `Court ${match.court}` : undefined,
    venue: match?.venue || match?.toss?.venue || undefined,
    city: match?.city || match?.toss?.city || undefined,
    dateLabel,
    timeLabel,
    events: Array.isArray(match?.events) ? match.events : [],
    shareUrl,
  };
}

// ── Image loading (safe CORS; never taints canvas) ───────────────────────────

async function loadSafeImage(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  if (/^(javascript|vbscript):/i.test(url)) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// ── Drawing helpers ──────────────────────────────────────────────────────────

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

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 2 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      lines.push(fitText(ctx, word, maxWidth));
      if (lines.length === maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        current = words.slice(i).join(' ');
        lines.push(fitText(ctx, current, maxWidth));
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(fitText(ctx, current, maxWidth));
  return lines.slice(0, maxLines);
}

/** Draws numeric score using fixed per-digit advance width so tabular alignment stays rock solid. */
function drawTabularScore(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  font: string,
  fill: string
) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const digitW = ctx.measureText('0').width;
  const totalW = [...text].reduce((acc, ch) => acc + (/\d/.test(ch) ? digitW : ctx.measureText(ch).width), 0);
  let cursorX = centerX - totalW / 2;
  for (const ch of text) {
    const w = /\d/.test(ch) ? digitW : ctx.measureText(ch).width;
    ctx.fillText(ch, cursorX + w / 2, centerY);
    cursorX += w;
  }
  ctx.restore();
}

function getStatusBadge(data: MatchCardData): { label: string; bg: string; color: string; dot?: boolean } {
  const st = data.status.toLowerCase();
  const out = (data.outcome || '').toLowerCase();
  if (st === 'paused') return { label: 'PAUSED', bg: '#D97706', color: '#FFFFFF', dot: true };
  if (data.variant === 'live') return { label: 'LIVE NOW', bg: '#DC2626', color: '#FFFFFF', dot: true };
  if (out === 'walkover' || st === 'walkover') return { label: 'WALKOVER', bg: '#7C3AED', color: '#FFFFFF' };
  if (out === 'retirement' || st === 'retired') return { label: 'RETIRED', bg: '#EA580C', color: '#FFFFFF' };
  if (out === 'disqualification' || st === 'disqualified')
    return { label: 'DISQUALIFIED', bg: '#DC2626', color: '#FFFFFF' };
  if (data.variant === 'completed') return { label: 'FINAL RESULT', bg: '#0EA5E9', color: '#FFFFFF' };
  return { label: 'UPCOMING', bg: '#0284C7', color: '#FFFFFF' };
}

function drawAvatarGroup(
  ctx: CanvasRenderingContext2D,
  players: PlayerSlot[],
  images: Array<HTMLImageElement | null>,
  centerX: number,
  centerY: number,
  radius: number,
  accentColor: string,
  ringColor: string,
  isDark: boolean,
  fontStack: string,
  highlight: boolean
) {
  const count = Math.min(players.length, 2);
  // Place doubles avatars cleanly side-by-side so neither player's photo/initials get clipped
  const offset = count === 2 ? radius + 10 : 0;

  for (let i = 0; i < count; i++) {
    const cx = count === 2 ? centerX + (i === 0 ? -offset : offset) : centerX;
    const img = images[i];
    const p = players[i];

    ctx.save();
    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, centerY, radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = highlight ? '#F59E0B' : ringColor;
    ctx.fill();

    // Base fill
    ctx.beginPath();
    ctx.arc(cx, centerY, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = isDark ? '#123158' : '#E2E8F0';
    ctx.fill();

    if (img) {
      ctx.clip();
      const ratio = Math.max((radius * 2) / img.naturalWidth, (radius * 2) / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      ctx.drawImage(img, cx - dw / 2, centerY - dh / 2, dw, dh);
    } else {
      ctx.font = `800 ${Math.round(radius * 0.72)}px ${fontStack}`;
      ctx.fillStyle = isDark ? '#E0F2FE' : accentColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(p?.name || 'P'), cx, centerY + 1);
    }
    ctx.restore();
  }
}

function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  isDark: boolean
) {
  ctx.save();
  const r = size / 2;
  const cx = x + r;
  const cy = y + r;
  ctx.fillStyle = isDark ? '#0EA5E9' : '#0B1F3A';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isDark ? '#071528' : '#38BDF8';
  const s = size / 56;
  ctx.beginPath();
  ctx.moveTo(cx + 4 * s, cy - 16 * s);
  ctx.lineTo(cx - 10 * s, cy + 3 * s);
  ctx.lineTo(cx + 1 * s, cy + 3 * s);
  ctx.lineTo(cx - 4 * s, cy + 17 * s);
  ctx.lineTo(cx + 12 * s, cy - 3 * s);
  ctx.lineTo(cx + 1 * s, cy - 3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function computeStats(data: MatchCardData): Array<{ label: string; value: string }> {
  const events = data.events || [];
  const totalRallies = events.filter((e) => e.type === 'point' || Boolean(e.action)).length;
  const smashes = events.filter((e) => (e.action || '').toLowerCase() === 'smash').length;
  const nets = events.filter((e) => (e.action || '').toLowerCase() === 'net').length;
  const defenses = events.filter((e) => (e.action || '').toLowerCase() === 'defense').length;
  const aces = events.filter((e) => (e.action || '').toLowerCase() === 'ace').length;
  const errors = events.filter((e) => (e.action || '').toLowerCase() === 'error').length;

  const out: Array<{ label: string; value: string }> = [];
  if (totalRallies > 0) out.push({ label: 'Rallies', value: String(totalRallies) });
  if (smashes > 0) out.push({ label: 'Smashes', value: String(smashes) });
  if (nets > 0) out.push({ label: 'Net Winners', value: String(nets) });
  if (defenses > 0 && out.length < 4) out.push({ label: 'Defenses', value: String(defenses) });
  if (aces > 0 && out.length < 4) out.push({ label: 'Aces', value: String(aces) });
  if (errors > 0 && out.length < 4) out.push({ label: 'Errors', value: String(errors) });

  if (out.length === 0 && data.gameScores.length > 0 && data.variant !== 'scheduled') {
    const totalPts = data.gameScores.reduce(
      (sum, g) => sum + (Number(g.scoreA) || 0) + (Number(g.scoreB) || 0),
      0
    );
    const closest = Math.min(
      ...data.gameScores.map((g) => Math.abs((Number(g.scoreA) || 0) - (Number(g.scoreB) || 0)))
    );
    out.push({ label: 'Total Points', value: String(totalPts) });
    out.push({ label: 'Games Played', value: String(data.gameScores.length) });
    out.push({ label: 'Closest Margin', value: `${closest} pt` });
  }
  return out;
}

export async function renderMatchResultCard(
  canvas: HTMLCanvasElement,
  data: MatchCardData,
  format: CardFormat,
  theme: CardTheme
): Promise<void> {
  // Wait for webfonts before measuring/drawing text
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => window.setTimeout(r, 1200)),
      ]);
    }
  } catch {
    // ignore font api errors
  }

  // Load player avatars safely (CORS-anonymous, null fallback)
  const [aImgs, bImgs] = await Promise.all([
    Promise.all(data.sideAPlayers.slice(0, 2).map((p) => loadSafeImage(p.avatar))),
    Promise.all(data.sideBPlayers.slice(0, 2).map((p) => loadSafeImage(p.avatar))),
  ]);

  const width = 1080;
  const height = format === 'story' ? 1920 : 1080;
  const isStory = format === 'story';
  const isDark = theme === 'dark';

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontStack = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const padX = isStory ? 84 : 68;
  const contentW = width - padX * 2;

  const colors = isDark
    ? {
        bgStart: '#071528',
        bgMid: '#0B1F3A',
        bgEnd: '#102C52',
        surface: 'rgba(255, 255, 255, 0.06)',
        surfaceStrong: 'rgba(14, 165, 233, 0.11)',
        border: 'rgba(255, 255, 255, 0.12)',
        borderAccent: 'rgba(56, 189, 248, 0.32)',
        text: '#FFFFFF',
        muted: 'rgba(203, 213, 225, 0.85)',
        subtle: 'rgba(148, 163, 184, 0.85)',
        accent: '#38BDF8',
        brandBlue: '#0EA5E9',
        navy: '#0B1F3A',
        gold: '#F59E0B',
        goldBg: 'rgba(245, 158, 11, 0.16)',
        goldText: '#FCD34D',
        ring: 'rgba(255, 255, 255, 0.18)',
        line: 'rgba(255, 255, 255, 0.055)',
      }
    : {
        bgStart: '#FFFFFF',
        bgMid: '#F4F8FC',
        bgEnd: '#E8F3FC',
        surface: '#FFFFFF',
        surfaceStrong: 'rgba(14, 165, 233, 0.08)',
        border: 'rgba(11, 31, 58, 0.10)',
        borderAccent: 'rgba(2, 132, 199, 0.25)',
        text: '#0B1F3A',
        muted: '#475569',
        subtle: '#64748B',
        accent: '#0284C7',
        brandBlue: '#0284C7',
        navy: '#0B1F3A',
        gold: '#D97706',
        goldBg: 'rgba(245, 158, 11, 0.13)',
        goldText: '#B45309',
        ring: 'rgba(11, 31, 58, 0.12)',
        line: 'rgba(11, 31, 58, 0.055)',
      };

  // ── 1. Solid opaque background (no accidental transparency) ─────────────
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, colors.bgStart);
  bgGrad.addColorStop(0.55, colors.bgMid);
  bgGrad.addColorStop(1, colors.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Tasteful directional glow (minimal, high-contrast editorial look)
  const glow = ctx.createRadialGradient(
    width * 0.88,
    height * 0.08,
    40,
    width * 0.88,
    height * 0.08,
    isStory ? 660 : 520
  );
  glow.addColorStop(0, isDark ? 'rgba(14, 165, 233, 0.26)' : 'rgba(14, 165, 233, 0.14)');
  glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural badminton court frame lines
  ctx.save();
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 2;
  const inset = isStory ? 44 : 36;
  roundRect(ctx, inset, inset, width - inset * 2, height - inset * 2, 36);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(inset, height / 2);
  ctx.lineTo(width - inset, height / 2);
  ctx.stroke();
  ctx.restore();

  // ── 2. Top Header: SmashLive Logo + Status Badge ─────────────────────────
  const headerY = isStory ? 124 : 74;
  drawBrandMark(ctx, padX, headerY, 54, isDark);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 32px ${fontStack}`;
  ctx.fillStyle = colors.text;
  ctx.fillText('Smash', padX + 70, headerY + 28);
  const sW = ctx.measureText('Smash').width;
  ctx.fillStyle = colors.accent;
  ctx.fillText('Live', padX + 70 + sW, headerY + 28);

  const status = getStatusBadge(data);
  ctx.font = `800 20px ${fontStack}`;
  const labelW = ctx.measureText(status.label).width;
  const dotSpace = status.dot ? 22 : 0;
  const pillW = labelW + 46 + dotSpace;
  const pillH = 48;
  const pillX = width - padX - pillW;
  const pillY = headerY + 3;
  roundRect(ctx, pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = status.bg;
  ctx.fill();

  if (status.dot) {
    ctx.beginPath();
    ctx.arc(pillX + 24, pillY + pillH / 2, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }
  ctx.fillStyle = status.color;
  ctx.textAlign = 'center';
  ctx.fillText(status.label, pillX + pillW / 2 + (status.dot ? 8 : 0), pillY + pillH / 2 + 1);

  // ── 3. Title & Metadata (Category, Court, Venue) ─────────────────────────
  let y = isStory ? 286 : 186;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const eyebrow = [data.matchType, data.category, data.court].filter(Boolean).join('  ·  ');
  ctx.font = `700 ${isStory ? 24 : 21}px ${fontStack}`;
  ctx.fillStyle = colors.accent;
  ctx.fillText(fitText(ctx, eyebrow, contentW), width / 2, y);
  y += isStory ? 58 : 48;

  ctx.font = `800 ${isStory ? 56 : 44}px ${fontStack}`;
  ctx.fillStyle = colors.text;
  const titleLines = wrapText(ctx, data.name, contentW - 20, 2);
  titleLines.forEach((line) => {
    ctx.fillText(line, width / 2, y);
    y += isStory ? 66 : 52;
  });

  const subMeta = [data.tournamentName, data.venue, data.city].filter(Boolean).join(' · ');
  if (subMeta) {
    ctx.font = `500 ${isStory ? 24 : 20}px ${fontStack}`;
    ctx.fillStyle = colors.muted;
    ctx.fillText(fitText(ctx, subMeta, contentW - 20), width / 2, y + 6);
    y += isStory ? 56 : 40;
  } else {
    y += isStory ? 34 : 18;
  }

  // Optional Winner callout pill strictly for completed matches with winner
  const aWon = data.variant === 'completed' && data.winner === 1;
  const bWon = data.variant === 'completed' && data.winner === 2;
  if (aWon || bWon) {
    const winLabel = `${fitText(ctx, aWon ? data.sideAName : data.sideBName, contentW - 180)} wins`;
    ctx.font = `700 ${isStory ? 26 : 22}px ${fontStack}`;
    const ww = Math.min(contentW, ctx.measureText(winLabel).width + 72);
    const wh = isStory ? 56 : 48;
    roundRect(ctx, (width - ww) / 2, y, ww, wh, wh / 2);
    ctx.fillStyle = colors.goldBg;
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(245, 158, 11, 0.55)' : 'rgba(217, 119, 6, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = colors.goldText;
    ctx.fillText(winLabel, width / 2, y + wh / 2 + 1);
    y += wh + (isStory ? 44 : 26);
  } else {
    y += isStory ? 24 : 14;
  }

  // ── 4 & 5. Main Match Panel (Avatars + Player Names + Prominent Score) ──
  const footerReserved = isStory ? 220 : 140;
  const gamesCount = data.variant !== 'scheduled' ? Math.min(data.gameScores.length, 5) : 0;
  const stats = data.variant !== 'scheduled' ? computeStats(data) : [];
  const gamesH = gamesCount > 0 ? (isStory ? 132 : 96) : 0;
  const statsH = stats.length > 0 ? (isStory ? 148 : 108) : 0;
  const lowerGap = isStory ? 38 : 24;
  const lowerTotal =
    (gamesH > 0 ? gamesH + lowerGap : 0) +
    (statsH > 0 ? statsH + lowerGap : 0) +
    (data.variant === 'scheduled' ? (isStory ? 160 : 120) : 0);

  const availableH = height - footerReserved - y - lowerTotal;
  const panelH = Math.max(
    isStory ? 580 : 340,
    Math.min(isStory ? 740 : 410, availableH)
  );

  // Subtle shadow on light cards
  ctx.save();
  if (!isDark) {
    ctx.shadowColor = 'rgba(11, 31, 58, 0.08)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
  }
  roundRect(ctx, padX, y, contentW, panelH, 36);
  ctx.fillStyle = colors.surface;
  ctx.fill();
  ctx.restore();

  roundRect(ctx, padX, y, contentW, panelH, 36);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (isStory) {
    // ── Dedicated Vertical Story Layout (1080×1920) ─────────────────────────
    const centerX = width / 2;
    const scoreA = data.variant === 'live' ? data.currentScore[0] : data.setsWon[0];
    const scoreB = data.variant === 'live' ? data.currentScore[1] : data.setsWon[1];
    const avatarR = data.sideAPlayers.length > 1 || data.sideBPlayers.length > 1 ? 46 : 56;

    const topBlockY = y + panelH * 0.21;
    const midY = y + panelH * 0.5;
    const botBlockY = y + panelH * 0.79;

    // Divider line
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX + 64, midY);
    ctx.lineTo(width - padX - 64, midY);
    ctx.stroke();

    // Side A row
    drawAvatarGroup(
      ctx,
      data.sideAPlayers,
      aImgs,
      padX + 128,
      topBlockY,
      avatarR,
      colors.navy,
      colors.ring,
      isDark,
      fontStack,
      aWon
    );
    const nameX = padX + 240;
    const maxNameW = data.variant === 'scheduled' ? contentW - 290 : contentW - 430;
    ctx.textAlign = 'left';
    ctx.font = `800 36px ${fontStack}`;
    ctx.fillStyle = aWon ? colors.accent : colors.text;
    const aLines = wrapText(ctx, data.sideAName, maxNameW, 2);
    const aStartY = topBlockY - ((aLines.length - 1) * 44) / 2;
    aLines.forEach((line, i) => ctx.fillText(line, nameX, aStartY + i * 44));

    if (data.variant === 'live' && data.serving === 1) {
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillStyle = colors.accent;
      ctx.fillText('● Serving', nameX, aStartY + aLines.length * 36 + 10);
    } else if (aWon) {
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillStyle = colors.goldText;
      ctx.fillText('Winner', nameX, aStartY + aLines.length * 36 + 10);
    }

    if (data.variant !== 'scheduled') {
      drawTabularScore(
        ctx,
        String(scoreA),
        width - padX - 110,
        topBlockY,
        `900 132px ${fontStack}`,
        aWon ? colors.accent : colors.text
      );
    }

    // Center badge on divider
    const centerBadge =
      data.variant === 'scheduled'
        ? 'VS'
        : data.variant === 'live'
        ? `Game ${data.currentGame} · Games Won ${data.setsWon[0]}–${data.setsWon[1]}`
        : `Final · Best of ${data.totalSets}`;
    ctx.font = `700 22px ${fontStack}`;
    const cbW = ctx.measureText(centerBadge).width + 44;
    roundRect(ctx, centerX - cbW / 2, midY - 22, cbW, 44, 22);
    ctx.fillStyle = isDark ? '#0E2747' : '#F1F5F9';
    ctx.fill();
    ctx.strokeStyle = colors.borderAccent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = colors.accent;
    ctx.textAlign = 'center';
    ctx.fillText(centerBadge, centerX, midY + 1);

    // Side B row
    drawAvatarGroup(
      ctx,
      data.sideBPlayers,
      bImgs,
      padX + 128,
      botBlockY,
      avatarR,
      colors.navy,
      colors.ring,
      isDark,
      fontStack,
      bWon
    );
    ctx.textAlign = 'left';
    ctx.font = `800 36px ${fontStack}`;
    ctx.fillStyle = bWon ? colors.accent : colors.text;
    const bLines = wrapText(ctx, data.sideBName, maxNameW, 2);
    const bStartY = botBlockY - ((bLines.length - 1) * 44) / 2;
    bLines.forEach((line, i) => ctx.fillText(line, nameX, bStartY + i * 44));

    if (data.variant === 'live' && data.serving === 2) {
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillStyle = colors.accent;
      ctx.fillText('● Serving', nameX, bStartY + bLines.length * 36 + 10);
    } else if (bWon) {
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillStyle = colors.goldText;
      ctx.fillText('Winner', nameX, bStartY + bLines.length * 36 + 10);
    }

    if (data.variant !== 'scheduled') {
      drawTabularScore(
        ctx,
        String(scoreB),
        width - padX - 110,
        botBlockY,
        `900 132px ${fontStack}`,
        bWon ? colors.accent : colors.text
      );
    }
  } else {
    // ── Square Social Post Layout (1080×1080) ───────────────────────────────
    const innerPad = 36;
    const centerGap = data.variant === 'scheduled' ? 120 : 210;
    const sideColW = (contentW - innerPad * 2 - centerGap) / 2;
    const leftX = padX + innerPad + sideColW / 2;
    const rightX = width - padX - innerPad - sideColW / 2;
    const avatarR = data.sideAPlayers.length > 1 || data.sideBPlayers.length > 1 ? 38 : 46;

    const avatarY = y + 84;
    drawAvatarGroup(
      ctx,
      data.sideAPlayers,
      aImgs,
      leftX,
      avatarY,
      avatarR,
      colors.navy,
      colors.ring,
      isDark,
      fontStack,
      aWon
    );
    drawAvatarGroup(
      ctx,
      data.sideBPlayers,
      bImgs,
      rightX,
      avatarY,
      avatarR,
      colors.navy,
      colors.ring,
      isDark,
      fontStack,
      bWon
    );

    const nameTopY = y + 168;
    ctx.textAlign = 'center';
    ctx.font = `800 30px ${fontStack}`;

    ctx.fillStyle = aWon ? colors.accent : colors.text;
    const aLines = wrapText(ctx, data.sideAName, sideColW, 2);
    aLines.forEach((line, i) => ctx.fillText(line, leftX, nameTopY + i * 36));

    ctx.fillStyle = bWon ? colors.accent : colors.text;
    const bLines = wrapText(ctx, data.sideBName, sideColW, 2);
    bLines.forEach((line, i) => ctx.fillText(line, rightX, nameTopY + i * 36));

    const maxNameLines = Math.max(aLines.length, bLines.length);
    const scoreY = y + Math.max(276, 178 + maxNameLines * 36 + 52);

    if (data.variant === 'scheduled') {
      ctx.font = `900 58px ${fontStack}`;
      ctx.fillStyle = colors.accent;
      ctx.fillText('VS', width / 2, y + 190);
      ctx.font = `600 22px ${fontStack}`;
      ctx.fillStyle = colors.muted;
      ctx.fillText(
        [data.dateLabel, data.timeLabel].filter(Boolean).join(' · ') || 'Schedule TBC',
        width / 2,
        y + panelH - 54
      );
    } else {
      const scoreA = data.variant === 'live' ? data.currentScore[0] : data.setsWon[0];
      const scoreB = data.variant === 'live' ? data.currentScore[1] : data.setsWon[1];
      drawTabularScore(
        ctx,
        String(scoreA),
        leftX,
        scoreY,
        `900 112px ${fontStack}`,
        aWon ? colors.accent : colors.text
      );
      drawTabularScore(
        ctx,
        String(scoreB),
        rightX,
        scoreY,
        `900 112px ${fontStack}`,
        bWon ? colors.accent : colors.text
      );

      ctx.font = `800 54px ${fontStack}`;
      ctx.fillStyle = colors.subtle;
      ctx.fillText('–', width / 2, scoreY - 4);

      const centerCaption =
        data.variant === 'live'
          ? `Game ${data.currentGame} · Live`
          : `Games Won`;
      ctx.font = `700 19px ${fontStack}`;
      ctx.fillStyle = colors.accent;
      ctx.fillText(centerCaption, width / 2, scoreY - 62);

      if (data.variant === 'live') {
        ctx.font = `600 18px ${fontStack}`;
        ctx.fillStyle = colors.muted;
        ctx.fillText(
          `Sets ${data.setsWon[0]}–${data.setsWon[1]}`,
          width / 2,
          scoreY + 48
        );
      }

      if (aWon || bWon) {
        ctx.font = `700 18px ${fontStack}`;
        ctx.fillStyle = colors.goldText;
        ctx.fillText('Winner', aWon ? leftX : rightX, y + panelH - 26);
      } else if (data.variant === 'live' && data.serving) {
        ctx.font = `700 18px ${fontStack}`;
        ctx.fillStyle = colors.accent;
        ctx.fillText('● Serving', data.serving === 1 ? leftX : rightX, y + panelH - 26);
      }
    }
  }

  y += panelH + lowerGap;

  // ── 6. Scheduled Info Strip (Upcoming Variant Only) ──────────────────────
  if (data.variant === 'scheduled') {
    const infoH = isStory ? 156 : 112;
    roundRect(ctx, padX, y, contentW, infoH, 28);
    ctx.fillStyle = colors.surfaceStrong;
    ctx.fill();
    ctx.strokeStyle = colors.borderAccent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const items = [
      { label: 'Date', value: data.dateLabel || 'TBA' },
      { label: 'Time', value: data.timeLabel || 'TBA' },
      { label: 'Court', value: data.court || data.venue || 'Venue TBA' },
    ];
    const colW = contentW / items.length;
    items.forEach((it, idx) => {
      const cx = padX + colW * idx + colW / 2;
      if (idx > 0) {
        ctx.beginPath();
        ctx.strokeStyle = colors.border;
        ctx.moveTo(padX + colW * idx, y + 22);
        ctx.lineTo(padX + colW * idx, y + infoH - 22);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.font = `600 ${isStory ? 20 : 17}px ${fontStack}`;
      ctx.fillStyle = colors.muted;
      ctx.fillText(it.label, cx, y + infoH * 0.34);
      ctx.font = `800 ${isStory ? 30 : 25}px ${fontStack}`;
      ctx.fillStyle = colors.text;
      ctx.fillText(fitText(ctx, it.value, colW - 28), cx, y + infoH * 0.68);
    });
    y += infoH + lowerGap;
  }

  // ── 6b. Game-by-Game Score Cards ─────────────────────────────────────────
  if (gamesCount > 0) {
    const games = data.gameScores.slice(0, 5);
    const gap = 18;
    const chipW = (contentW - gap * (games.length - 1)) / games.length;
    games.forEach((g, idx) => {
      const x = padX + idx * (chipW + gap);
      roundRect(ctx, x, y, chipW, gamesH, 24);
      ctx.fillStyle = colors.surface;
      ctx.fill();
      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 ${isStory ? 20 : 17}px ${fontStack}`;
      ctx.fillStyle = colors.accent;
      ctx.fillText(`Game ${idx + 1}`, x + chipW / 2, y + gamesH * 0.32);

      drawTabularScore(
        ctx,
        `${g.scoreA} – ${g.scoreB}`,
        x + chipW / 2,
        y + gamesH * 0.68,
        `800 ${isStory ? 42 : 34}px ${fontStack}`,
        colors.text
      );
    });
    y += gamesH + lowerGap;
  }

  // ── 6c. Genuine Event Statistics Strip (zero fabricated stats) ───────────
  if (stats.length > 0) {
    roundRect(ctx, padX, y, contentW, statsH, 28);
    ctx.fillStyle = colors.surfaceStrong;
    ctx.fill();
    ctx.strokeStyle = colors.borderAccent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const itemW = contentW / stats.length;
    stats.forEach((s, idx) => {
      const cx = padX + itemW * idx + itemW / 2;
      if (idx > 0) {
        ctx.beginPath();
        ctx.strokeStyle = colors.border;
        ctx.moveTo(padX + itemW * idx, y + 24);
        ctx.lineTo(padX + itemW * idx, y + statsH - 24);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      drawTabularScore(
        ctx,
        s.value,
        cx,
        y + statsH * 0.42,
        `800 ${isStory ? 48 : 38}px ${fontStack}`,
        colors.accent
      );
      ctx.font = `600 ${isStory ? 20 : 17}px ${fontStack}`;
      ctx.fillStyle = colors.muted;
      ctx.fillText(s.label, cx, y + statsH * 0.76);
    });
  }

  // ── 7 & 8. Footer: Date, Brand Tagline & Website URL ─────────────────────
  const footerLineY = height - (isStory ? 184 : 120);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerLineY);
  ctx.lineTo(width - padX, footerLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  const showFooterDate = Boolean(data.dateLabel && data.variant !== 'scheduled');
  if (showFooterDate) {
    ctx.font = `600 ${isStory ? 23 : 19}px ${fontStack}`;
    ctx.fillStyle = colors.muted;
    ctx.fillText(data.dateLabel!, width / 2, footerLineY + (isStory ? 44 : 28));
  }

  ctx.font = `800 ${isStory ? 25 : 22}px ${fontStack}`;
  ctx.fillStyle = colors.text;
  ctx.fillText(
    'Every Match. Every Player. Every Smash.',
    width / 2,
    footerLineY + (isStory ? (showFooterDate ? 92 : 60) : (showFooterDate ? 62 : 40))
  );

  ctx.font = `600 ${isStory ? 21 : 19}px ${fontStack}`;
  ctx.fillStyle = colors.accent;
  ctx.fillText(
    'smash-live.vercel.app',
    width / 2,
    footerLineY + (isStory ? (showFooterDate ? 132 : 102) : (showFooterDate ? 94 : 74))
  );
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate image'));
    }, 'image/png');
  });
}
