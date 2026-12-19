import type { AvailabilityStatus } from '../types/index.ts';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T23:59:59`).getTime();
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

export function getLevelInfo(xp: number): { level: number; title: string; progressPct: number; nextLevelXp: number } {
  const thresholds = [
    { level: 1, title: 'Explorer', min: 0, max: 300 },
    { level: 2, title: 'Contributor', min: 300, max: 700 },
    { level: 3, title: 'Builder', min: 700, max: 1200 },
    { level: 4, title: 'Lead Architect', min: 1200, max: 1800 },
    { level: 5, title: 'Campus Legend', min: 1800, max: 2600 },
  ];
  const current = thresholds.find((t) => xp < t.max) ?? thresholds[thresholds.length - 1];
  const span = Math.max(1, current.max - current.min);
  const progressPct = Math.min(100, Math.max(0, Math.round(((xp - current.min) / span) * 100)));
  return { level: current.level, title: current.title, progressPct, nextLevelXp: current.max };
}

export function getAvailabilityStyle(status: AvailabilityStatus): string {
  if (status === 'Available') return 'text-emerald-600 dark:text-emerald-400';
  if (status === 'Open to Teams') return 'text-violet-600 dark:text-violet-400';
  return 'text-amber-600 dark:text-amber-400';
}

export function safeExternalHref(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
