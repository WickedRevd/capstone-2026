import { Ticket } from 'lucide-react';
import { useState } from 'react';

export function formatCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe / 100);
}

export function formatEventDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatEventTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatCountdown(expiresAtIso: string | null, nowMs: number): string {
  if (!expiresAtIso) return '00:00';
  const remainingSec = Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function EventCoverImage({
  src,
  alt,
  category,
  className = '',
}: {
  src: string;
  alt: string;
  category: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`bg-zinc-900 text-zinc-100 flex flex-col justify-between p-6 ${className}`}
        aria-label={alt}
      >
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>{category}</span>
          <Ticket className="w-4 h-4 text-zinc-400" />
        </div>
        <div className="text-lg font-display font-semibold tracking-tight text-white [text-wrap:balance]">
          {alt}
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
