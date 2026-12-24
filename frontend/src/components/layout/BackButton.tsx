import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useSmartBack } from '@/hooks/use-smart-back';

interface BackButtonProps {
  fallback?: string;
  label?: string;
  className?: string;
  iconOnly?: boolean;
}

export const BackButton: React.FC<BackButtonProps> = ({
  fallback,
  label = 'Back',
  className,
  iconOnly = false,
}) => {
  const goBack = useSmartBack(fallback);

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={goBack}
      aria-label={label}
      title={label}
      className={cn(
        'border border-border bg-card hover:bg-muted text-foreground rounded-xl font-black uppercase tracking-wider transition-colors shrink-0',
        iconOnly ? 'h-9 w-9 p-0' : 'h-9 px-3 text-[10px] gap-1',
        className
      )}
    >
      <ChevronLeft className="h-4 w-4 shrink-0" />
      {!iconOnly && <span>{label}</span>}
    </Button>
  );
};

export default BackButton;
