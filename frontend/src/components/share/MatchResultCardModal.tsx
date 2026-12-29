import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  X,
  Download,
  Share2,
  MessageCircle,
  Copy,
  Sun,
  Moon,
  Square,
  Smartphone,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { showError, showSuccess } from '@/utils/toast';
import {
  CardFormat,
  CardTheme,
  canvasToBlob,
  extractMatchCardData,
  renderMatchResultCard,
} from '@/utils/matchCardCanvas';

interface MatchResultCardModalProps {
  open: boolean;
  onClose: () => void;
  match: any;
  shareUrl: string;
}

/**
 * Locks window/document scrolling while open, preserving exact scroll position
 * and compensating scrollbar width so desktop layout does not shift.
 */
function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;

    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    const prev = {
      htmlOverflow: html.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      bodyPaddingRight: body.style.paddingRight,
      bodyOverscroll: body.style.overscrollBehavior,
    };

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overscrollBehavior = 'none';
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      html.style.overflow = prev.htmlOverflow;
      html.style.overscrollBehavior = prev.htmlOverscroll;
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.left = prev.bodyLeft;
      body.style.right = prev.bodyRight;
      body.style.width = prev.bodyWidth;
      body.style.paddingRight = prev.bodyPaddingRight;
      body.style.overscrollBehavior = prev.bodyOverscroll;
      window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
    };
  }, [locked]);
}

export const MatchResultCardModal: React.FC<MatchResultCardModalProps> = ({
  open,
  onClose,
  match,
  shareUrl,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const busyRef = useRef(false);
  const [format, setFormat] = useState<CardFormat>('square');
  const [theme, setTheme] = useState<CardTheme>('dark');
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);

  useBodyScrollLock(open);

  const cardData = useMemo(
    () => extractMatchCardData(match, shareUrl),
    [match, shareUrl]
  );

  const fileName = useMemo(() => {
    const slug = (cardData.name || 'smashlive-match')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    return `${slug || 'smashlive-match'}-${format}.png`;
  }, [cardData.name, format]);

  const shareText = useMemo(() => {
    const games = cardData.gameScores
      .map((g, i) => `G${i + 1}: ${g.scoreA}-${g.scoreB}`)
      .join(' | ');
    const headline =
      cardData.variant === 'live'
        ? `LIVE: ${cardData.sideAName} ${cardData.currentScore[0]}-${cardData.currentScore[1]} ${cardData.sideBName}`
        : cardData.variant === 'scheduled'
        ? `UPCOMING: ${cardData.sideAName} vs ${cardData.sideBName}`
        : `${cardData.sideAName} ${cardData.setsWon[0]}-${cardData.setsWon[1]} ${cardData.sideBName}`;
    const winLine =
      cardData.variant === 'completed' && cardData.winner === 1
        ? `Winner: ${cardData.sideAName}`
        : cardData.variant === 'completed' && cardData.winner === 2
        ? `Winner: ${cardData.sideBName}`
        : '';
    return [cardData.name, headline, games, winLine, shareUrl]
      .filter(Boolean)
      .join('\n');
  }, [cardData, shareUrl]);

  // Render asynchronously so fonts and avatars are guaranteed loaded before preview & export
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const draw = async () => {
      // Allow portal mount frame to attach canvasRef
      await new Promise((r) => window.requestAnimationFrame(r));
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      setRendering(true);
      try {
        await renderMatchResultCard(canvas, cardData, format, theme);
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    draw();
    return () => {
      cancelled = true;
    };
  }, [open, cardData, format, theme]);

  const ensureLatestCanvas = useCallback(async (): Promise<HTMLCanvasElement | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    await renderMatchResultCard(canvas, cardData, format, theme);
    return canvas;
  }, [cardData, format, theme]);

  const triggerDownload = async (canvas: HTMLCanvasElement) => {
    const blob = await canvasToBlob(canvas);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleDownload = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const canvas = await ensureLatestCanvas();
      if (!canvas) throw new Error('Canvas unavailable');
      await triggerDownload(canvas);
      showSuccess(`Downloaded ${format === 'story' ? '1080×1920' : '1080×1080'} PNG`);
    } catch {
      showError('Failed to download result card');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const canvas = await ensureLatestCanvas();
      if (!canvas) throw new Error('Canvas unavailable');
      const blob = await canvasToBlob(canvas);
      const file = new File([blob], fileName, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: cardData.name || 'SmashLive Match Card',
          text: shareText,
          files: [file],
        });
        showSuccess('Result card image shared');
      } else if (navigator.share) {
        await navigator.share({
          title: cardData.name || 'SmashLive Match Card',
          text: shareText,
          url: shareUrl,
        });
        showSuccess('Match link shared (image share not supported on this browser)');
      } else {
        await triggerDownload(canvas);
        showSuccess('Image downloaded — share it directly to your app');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showError('Could not open native share — try Download instead');
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleWhatsApp = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const canvas = await ensureLatestCanvas();
      if (canvas) {
        const blob = await canvasToBlob(canvas);
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: cardData.name || 'SmashLive Match Card',
            text: shareText,
            files: [file],
          });
          showSuccess('Result card image shared');
          return;
        }
        // Desktop fallback: download full PNG so user can attach it directly in WhatsApp Web
        await triggerDownload(canvas);
        showSuccess('Full card PNG downloaded — attach it in WhatsApp');
      }
      window.open(
        `https://wa.me/?text=${encodeURIComponent(shareText)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        window.open(
          `https://wa.me/?text=${encodeURIComponent(shareText)}`,
          '_blank',
          'noopener,noreferrer'
        );
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showSuccess('Match link copied!');
    } catch {
      showError('Could not copy link');
    }
  };

  const resolutionLabel = format === 'story' ? '1080 × 1920 px PNG' : '1080 × 1080 px PNG';

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      modal={true}
    >
      <DialogPrimitive.Portal>
        {/* Full-viewport overlay outside AppShell stacking context */}
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-[200] bg-slate-950/75 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          style={{ overscrollBehavior: 'none', touchAction: 'none' }}
        />

        {/* Three-section centered modal (desktop) / full-screen sheet (mobile) */}
        <DialogPrimitive.Content
          className={cn(
            'fixed z-[201] flex flex-col bg-card text-foreground shadow-2xl outline-none overflow-hidden',
            // Mobile: full-screen responsive sheet honoring safe areas
            'inset-0 h-[100dvh] w-screen rounded-none border-0',
            // Desktop: centered modal fitted closely to the selected card format
            'sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2',
            'sm:h-auto sm:max-h-[92dvh] sm:w-[calc(100vw-2rem)]',
            format === 'square' ? 'sm:max-w-[540px]' : 'sm:max-w-[460px]',
            'sm:rounded-2xl sm:border sm:border-border',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95'
          )}
        >
          {/* 1. Fixed Header */}
          <header
            className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 pb-4 border-b border-border bg-card"
            style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogPrimitive.Title className="text-base sm:text-lg font-bold tracking-tight text-foreground leading-tight truncate">
                  Match Result Card
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-xs text-muted-foreground leading-snug truncate">
                  High-res graphic for LinkedIn, Instagram &amp; WhatsApp
                </DialogPrimitive.Description>
              </div>
            </div>

            <DialogPrimitive.Close
              aria-label="Close match result card"
              className="h-10 w-10 rounded-xl border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </header>

          {/* 2. Compact Controls + Full-Fit Card Preview */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col">
            {/* Format & Theme Segmented Controls */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-border bg-card">
              <div
                role="radiogroup"
                aria-label="Card aspect ratio"
                className="inline-flex rounded-xl border border-border bg-muted/60 p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={format === 'square'}
                  onClick={() => setFormat('square')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                    format === 'square'
                      ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Square className="h-3.5 w-3.5" /> Post 1:1
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={format === 'story'}
                  onClick={() => setFormat('story')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                    format === 'story'
                      ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Smartphone className="h-3.5 w-3.5" /> Story 9:16
                </button>
              </div>

              <div
                role="radiogroup"
                aria-label="Card theme"
                className="inline-flex rounded-xl border border-border bg-muted/60 p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'dark'}
                  onClick={() => setTheme('dark')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                    theme === 'dark'
                      ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Moon className="h-3.5 w-3.5" /> Dark
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'light'}
                  onClick={() => setTheme('light')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                    theme === 'light'
                      ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Sun className="h-3.5 w-3.5" /> Light
                </button>
              </div>
            </div>

            {/* Full-fit Card Preview — zero wasted box padding */}
            <div className="relative flex-1 flex flex-col items-center justify-center bg-muted/30">
              <canvas
                ref={canvasRef}
                className={cn(
                  'block transition-opacity duration-150',
                  rendering ? 'opacity-60' : 'opacity-100',
                  format === 'square'
                    ? 'w-full max-w-[min(540px,64dvh)] aspect-square'
                    : 'w-auto h-[min(64dvh,580px)] max-w-full aspect-[9/16]'
                )}
              />

              {rendering && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#0B1F3A]/90 text-white px-4 py-2 text-xs font-semibold shadow-lg">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                    Rendering graphic…
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Fixed Footer */}
          <footer
            className="shrink-0 border-t border-border bg-card px-4 sm:px-5 pt-3 space-y-2"
            style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
          >
            <p className="text-center text-[10px] font-medium text-muted-foreground tabular-nums">
              {resolutionLabel}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Button
                type="button"
                onClick={handleDownload}
                disabled={busy || rendering}
                className="h-11 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 dark:hover:bg-sky-400 text-white font-semibold text-xs gap-2"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Download
              </Button>
              <Button
                type="button"
                onClick={handleNativeShare}
                disabled={busy || rendering}
                variant="outline"
                className="h-11 rounded-xl font-semibold text-xs gap-2 border-border"
              >
                <Share2 className="h-4 w-4 text-sky-500" /> Share
              </Button>
              <Button
                type="button"
                onClick={handleWhatsApp}
                disabled={busy || rendering}
                className="h-10 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-xs gap-2 border-none"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </Button>
              <Button
                type="button"
                onClick={handleCopy}
                variant="outline"
                className="h-11 rounded-xl font-semibold text-xs gap-2 border-border"
              >
                <Copy className="h-4 w-4" /> Copy Link
              </Button>
            </div>
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default MatchResultCardModal;
