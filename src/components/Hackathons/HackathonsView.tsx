import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Bookmark, BookmarkCheck, Search, Users } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { formatShortDate } from '../../lib/utils.ts';
import type { Hackathon } from '../../types/index.ts';
import { BannerVisual } from '../UI/BannerVisual.tsx';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';

interface HackathonsViewProps {
  onFindTeam: (hackathonId: string) => void;
}

export function HackathonsView({ onFindTeam }: HackathonsViewProps) {
  const { showToast } = useToast();
  const [hackathons, setHackathons] = useState<Hackathon[]>([]);
  const [themes, setThemes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [mode, setMode] = useState('All');
  const [theme, setTheme] = useState('All');
  const [savedOnly, setSavedOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (mode !== 'All') params.set('mode', mode);
      if (theme !== 'All') params.set('theme', theme);
      if (savedOnly) params.set('saved', 'true');

      const res = await apiFetch<{ hackathons: Hackathon[]; themes: string[] }>(`/api/hackathons?${params.toString()}`);
      setHackathons(res.hackathons);
      setThemes(res.themes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hackathons.');
    } finally {
      setLoading(false);
    }
  }, [q, mode, theme, savedOnly]);

  useEffect(() => {
    const t = window.setTimeout(load, 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const toggleSave = async (hackId: string) => {
    try {
      const res = await apiFetch<{ hackathonId: string; isSaved: boolean }>(`/api/hackathons/${hackId}/toggle-save`, {
        method: 'POST',
      });
      setHackathons((prev) =>
        prev
          .map((h) => (h.id === hackId ? { ...h, isSaved: res.isSaved } : h))
          .filter((h) => (!savedOnly ? true : h.isSaved))
      );
      showToast(res.isSaved ? 'Saved to your hackathon list.' : 'Removed from saved events.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save event.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search hackathons, organizers, or themes..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-2.5 pl-10 pr-4 text-sm focus:border-violet-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            aria-label="Filter by format"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
          >
            <option value="All">All formats</option>
            <option value="Online">Online</option>
            <option value="Offline">Offline</option>
            <option value="Hybrid">Hybrid</option>
          </select>
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            aria-label="Filter by theme"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
          >
            <option value="All">All themes</option>
            {themes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button
            onClick={() => setSavedOnly((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              savedOnly
                ? 'border-violet-600 bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Saved</span>
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : hackathons.length === 0 ? (
        <EmptyState
          title="No hackathons match your filters"
          description="Clear search or format filters to see upcoming collegiate competitions."
          action={
            <button
              onClick={() => {
                setQ('');
                setMode('All');
                setTheme('All');
                setSavedOnly(false);
              }}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Show all events
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {hackathons.map((hack) => (
            <motion.article
              key={hack.id}
              whileHover={{ y: -2 }}
              transition={{ duration: 0.16 }}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <BannerVisual
                src={hack.bannerUrl}
                tone={hack.bannerTone}
                title={hack.title}
                mode={hack.mode}
                startDate={hack.startDate}
                location={hack.location}
              />

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{hack.organizer}</p>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-violet-600 dark:text-violet-400">
                      {hack.prizePool} in prizes
                    </p>
                  </div>
                  <button
                    onClick={() => toggleSave(hack.id)}
                    aria-label={hack.isSaved ? 'Remove bookmark' : 'Bookmark event'}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      hack.isSaved
                        ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {hack.isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  </button>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 flex-1">
                  {hack.description}
                </p>

                <div className="mt-4 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{hack.themes.join(' · ')}</span>
                    <span className="font-mono tabular-nums">Reg. by {formatShortDate(hack.registrationDeadline)}</span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <Users className="h-3.5 w-3.5" />
                      {hack.participantsCount} registered · {hack.activeProjectsCount ?? 0} teams
                    </span>
                    <button
                      onClick={() => onFindTeam(hack.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700 transition-colors whitespace-nowrap"
                    >
                      <span>Find team</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
