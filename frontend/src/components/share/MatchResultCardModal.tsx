import React, { useEffect, useMemo, useRef, useState } from 'react';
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

export const MatchResultCardModal: React.FC<MatchResultCardModalProps> = ({
  open,
  onClose,
  match,
  shareUrl,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [format, setFormat] = useState<CardFormat>('square');
  const [theme, setTheme] = useState<CardTheme>('dark');
  const [busy, setBusy] = useState(false);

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
    const winLine =
      cardData.winner === 1
        ? `🏆 ${cardData.sideAName} wins!`
        : cardData.winner === 2
        ? `🏆 ${cardData.sideBName} wins!`
        : '';
    return [
      `🏸 ${cardData.name}`,
      `${cardData.sideAName} ${cardData.setsWon[0]}-${cardData.setsWon[1]} ${cardData.sideBName}`,
      games,
      winLine,
      shareUrl,
    ]
      .filter(Boolean)
      .join('\n');
  }, [cardData, shareUrl]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    renderMatchResultCard(canvasRef.current, cardData, format, theme);
  }, [open, cardData, format, theme]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    setBusy(true);
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showSuccess('Result card downloaded!');
    } catch {
      showError('Failed to download result card');
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    if (!canvasRef.current) return;
    setBusy(true);
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: cardData.name || 'SmashLive Match Result',
          text: shareText,
          files: [file],
        });
      } else {
        await handleDownload();
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showError('Unable to share image directly — downloaded instead');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleWhatsApp = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareText)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showSuccess('Match link copied!');
    } catch {
      showError('Could not copy link');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share Match Result Card"
    >
      <div
        className="bg-card text-foreground border border-border rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-sky-500/15 flex items-center justify-center text-sky-500">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black uppercase italic leading-tight">
                Match Result Card
              </h2>
              <p className="text-xs font-medium text-muted-foreground">
                Ready for WhatsApp, Instagram Posts &amp; Stories
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-xl border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1 gap-1">
            <button
              onClick={() => setFormat('square')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all',
                format === 'square'
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Square className="h-3.5 w-3.5" /> Post 1:1
            </button>
            <button
              onClick={() => setFormat('story')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all',
                format === 'story'
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Smartphone className="h-3.5 w-3.5" /> Story 9:16
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1 gap-1">
            <button
              onClick={() => setTheme('dark')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all',
                theme === 'dark'
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Moon className="h-3.5 w-3.5" /> Dark
            </button>
            <button
              onClick={() => setTheme('light')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all',
                theme === 'light'
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Sun className="h-3.5 w-3.5" /> Light
            </button>
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="flex justify-center bg-muted/40 border border-border rounded-2xl p-4">
          <canvas
            ref={canvasRef}
            className={cn(
              'rounded-2xl shadow-xl object-contain transition-all',
              format === 'square'
                ? 'w-full max-w-[380px] aspect-square'
                : 'h-[400px] sm:h-[440px] w-auto aspect-[9/16]'
            )}
          />
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Button
            onClick={handleDownload}
            disabled={busy}
            className="h-11 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white font-black text-xs uppercase tracking-wider gap-2"
          >
            <Download className="h-4 w-4" /> Download
          </Button>
          <Button
            onClick={handleNativeShare}
            disabled={busy}
            variant="outline"
            className="h-11 rounded-xl font-black text-xs uppercase tracking-wider gap-2 border-border"
          >
            <Share2 className="h-4 w-4 text-sky-500" /> Share
          </Button>
          <Button
            onClick={handleWhatsApp}
            className="h-11 rounded-xl bg-green-600 hover:bg-green-700 text-white font-black text-xs uppercase tracking-wider gap-2 border-none"
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </Button>
          <Button
            onClick={handleCopy}
            variant="outline"
            className="h-11 rounded-xl font-black text-xs uppercase tracking-wider gap-2 border-border"
          >
            <Copy className="h-4 w-4" /> Copy Link
          </Button>
        </div>
      </div>
    </div>
  );
};

export default MatchResultCardModal;
