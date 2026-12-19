import { useCallback, useEffect, useState } from 'react';
import { Award, ExternalLink, Flame, Rocket, Star, Target, Trophy, Users, Zap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { formatRelativeTime, formatShortDate, getLevelInfo, safeExternalHref } from '../../lib/utils.ts';
import type { Achievement, LeaderboardEntry, MatchBreakdown, Project, UserProfile, XpEvent } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';
import { ScoreBadge } from '../UI/ScoreBadge.tsx';

interface PortfolioViewProps {
  studentId: string | null;
  onSelectStudent: (id: string) => void;
}

const ICON_MAP = {
  trophy: Trophy,
  rocket: Rocket,
  users: Users,
  zap: Zap,
  star: Star,
  target: Target,
  award: Award,
  flame: Flame,
};

export function PortfolioView({ studentId, onSelectStudent }: PortfolioViewProps) {
  const { user } = useAuth();
  const [view, setView] = useState<'leaderboard' | 'portfolio'>(studentId ? 'portfolio' : 'leaderboard');

  // Leaderboard state
  const [scope, setScope] = useState<'global' | 'college'>('global');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [colleges, setColleges] = useState<string[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(true);
  const [lbError, setLbError] = useState<string | null>(null);

  // Portfolio state
  const targetId = studentId || user?.id || '';
  const [portfolio, setPortfolio] = useState<{
    student: UserProfile;
    projects: Project[];
    achievements: Achievement[];
    xpHistory: XpEvent[];
    match: MatchBreakdown | null;
  } | null>(null);
  const [pfLoading, setPfLoading] = useState(false);
  const [pfError, setPfError] = useState<string | null>(null);

  useEffect(() => {
    if (studentId) {
      setView('portfolio');
    }
  }, [studentId]);

  const loadLeaderboard = useCallback(async () => {
    setLbLoading(true);
    setLbError(null);
    try {
      const params = new URLSearchParams({ scope });
      if (scope === 'college' && collegeFilter) params.set('college', collegeFilter);
      const res = await apiFetch<{
        leaderboard: LeaderboardEntry[];
        colleges: string[];
        viewerCollege?: string;
      }>(`/api/leaderboard?${params.toString()}`);
      setLeaderboard(res.leaderboard);
      setColleges(res.colleges);
      if (!collegeFilter && res.viewerCollege) setCollegeFilter(res.viewerCollege);
    } catch (err) {
      setLbError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
    } finally {
      setLbLoading(false);
    }
  }, [scope, collegeFilter]);

  const loadPortfolio = useCallback(async (id: string) => {
    if (!id) return;
    setPfLoading(true);
    setPfError(null);
    try {
      const res = await apiFetch<{
        student: UserProfile;
        projects: Project[];
        achievements: Achievement[];
        xpHistory: XpEvent[];
        match: MatchBreakdown | null;
      }>(`/api/students/${id}/portfolio`);
      setPortfolio(res);
    } catch (err) {
      setPfError(err instanceof Error ? err.message : 'Unable to load portfolio.');
    } finally {
      setPfLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'leaderboard') loadLeaderboard();
  }, [view, loadLeaderboard]);

  useEffect(() => {
    if (view === 'portfolio' && targetId) loadPortfolio(targetId);
  }, [view, targetId, loadPortfolio]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800/70 p-1">
          <button
            onClick={() => setView('leaderboard')}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'leaderboard'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Leaderboard
          </button>
          <button
            onClick={() => {
              if (!studentId && user) onSelectStudent(user.id);
              setView('portfolio');
            }}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'portfolio'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {studentId && studentId !== user?.id ? 'Student Portfolio' : 'My Portfolio'}
          </button>
        </div>

        {view === 'leaderboard' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
              <button
                onClick={() => setScope('global')}
                className={`rounded-lg px-3 py-1 text-xs font-medium ${
                  scope === 'global' ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Global
              </button>
              <button
                onClick={() => setScope('college')}
                className={`rounded-lg px-3 py-1 text-xs font-medium ${
                  scope === 'college' ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                By college
              </button>
            </div>
            {scope === 'college' && (
              <select
                value={collegeFilter}
                onChange={(e) => setCollegeFilter(e.target.value)}
                aria-label="Filter leaderboard by college"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
              >
                {colleges.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {view === 'leaderboard' ? (
        lbLoading ? (
          <LoadingSkeleton rows={4} />
        ) : lbError ? (
          <ErrorBanner message={lbError} onRetry={loadLeaderboard} />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5 w-16">Rank</th>
                    <th className="px-5 py-3.5">Builder</th>
                    <th className="px-5 py-3.5 hidden sm:table-cell">College</th>
                    <th className="px-5 py-3.5 text-right hidden md:table-cell">Projects</th>
                    <th className="px-5 py-3.5 text-right hidden md:table-cell">Badges</th>
                    <th className="px-5 py-3.5 text-right">XP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {leaderboard.map((entry) => {
                    const isSelf = entry.id === user?.id;
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => {
                          onSelectStudent(entry.id);
                          setView('portfolio');
                        }}
                        className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                          isSelf ? 'bg-violet-50/50 dark:bg-violet-950/20' : ''
                        }`}
                      >
                        <td className="px-5 py-3.5 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                          #{entry.rank}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar src={entry.avatarUrl} name={entry.fullName} color={entry.avatarColor} size="sm" />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {entry.fullName} {isSelf && <span className="text-xs font-normal text-violet-600 dark:text-violet-400">(You)</span>}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate sm:hidden">{entry.college}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">{entry.year} · {entry.major}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 hidden sm:table-cell">{entry.college}</td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                          {entry.projectsCount}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                          {entry.badgesCount}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold text-violet-600 dark:text-violet-400">
                          {entry.xp.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : pfLoading ? (
        <LoadingSkeleton rows={4} />
      ) : pfError || !portfolio ? (
        <ErrorBanner message={pfError || 'Unable to load portfolio.'} onRetry={() => loadPortfolio(targetId)} />
      ) : (
        <div className="space-y-6">
          {/* Public Portfolio Hero */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Avatar
                  src={portfolio.student.avatarUrl}
                  name={portfolio.student.fullName}
                  color={portfolio.student.avatarColor}
                  size="xl"
                />
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {portfolio.student.fullName}
                  </h2>
                  <p className="mt-0.5 text-sm font-medium text-violet-600 dark:text-violet-400">
                    {portfolio.student.headline}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {portfolio.student.college} · {portfolio.student.year} · {portfolio.student.major}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium">
                    {safeExternalHref(portfolio.student.githubUrl) && (
                      <a href={safeExternalHref(portfolio.student.githubUrl)!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-600 hover:text-violet-600 dark:text-slate-300">
                        <span>GitHub</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {safeExternalHref(portfolio.student.linkedinUrl) && (
                      <a href={safeExternalHref(portfolio.student.linkedinUrl)!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-600 hover:text-violet-600 dark:text-slate-300">
                        <span>LinkedIn</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {safeExternalHref(portfolio.student.portfolioUrl) && (
                      <a href={safeExternalHref(portfolio.student.portfolioUrl)!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-600 hover:text-violet-600 dark:text-slate-300">
                        <span>Website</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
              {portfolio.match && <ScoreBadge score={portfolio.match.score} label="Compatibility" />}
            </div>

            <p className="mt-5 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {portfolio.student.bio}
            </p>

            {/* XP Progress Strip */}
            {(() => {
              const lvl = getLevelInfo(portfolio.student.xp);
              return (
                <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Level {lvl.level} · {lvl.title}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {portfolio.student.xp.toLocaleString()} / {lvl.nextLevelXp.toLocaleString()} XP · {portfolio.student.streakDays}-day streak
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-violet-600 transition-all duration-500" style={{ width: `${lvl.progressPct}%` }} />
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Achievements Grid */}
          <section className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Achievements & Badges</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {portfolio.achievements.map((ach) => {
                const Icon = ICON_MAP[ach.icon] ?? Trophy;
                return (
                  <div
                    key={ach.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      ach.unlocked
                        ? 'border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900'
                        : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${ach.unlocked ? 'bg-violet-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        +{ach.xpReward} XP
                      </span>
                    </div>
                    <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">{ach.title}</h4>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{ach.description}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Projects + XP History */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="lg:col-span-7 space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Shipped & Active Projects ({portfolio.projects.length})
              </h3>
              <div className="space-y-3">
                {portfolio.projects.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{p.category} · {p.status}</span>
                      <span className="font-mono tabular-nums">{formatShortDate(p.deadline)}</span>
                    </div>
                    <h4 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">{p.title}</h4>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{p.summary}</p>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{p.techStack.join(' · ')}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-5 space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Recent XP Activity</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {portfolio.xpHistory.length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">Complete tasks or launch a project to earn XP.</p>
                ) : (
                  portfolio.xpHistory.map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="text-sm text-slate-800 dark:text-slate-200 truncate">{ev.reason}</p>
                        <p className="text-xs text-slate-400">{formatRelativeTime(ev.createdAt)}</p>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-violet-600 dark:text-violet-400 shrink-0">
                        +{ev.amount}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
