import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calendar, Clock, Plus, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { daysUntil, formatShortDate, getAvailabilityStyle, getLevelInfo } from '../../lib/utils.ts';
import type { DashboardData, NavTab } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';
import { ScoreBadge } from '../UI/ScoreBadge.tsx';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onOpenProjectWorkspace: (projectId: string) => void;
  onOpenStudentProfile: (studentId: string) => void;
  onOpenCreateProject: () => void;
}

export function DashboardView({
  onNavigate,
  onOpenProjectWorkspace,
  onOpenStudentProfile,
  onOpenCreateProject,
}: DashboardViewProps) {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !data) return <ErrorBanner message={error || 'Unable to load dashboard.'} onRetry={load} />;

  const levelInfo = getLevelInfo(user?.xp ?? data.stats.xp);

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="relative overflow-hidden rounded-2xl bg-[#0F172A] px-6 py-7 text-white sm:px-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-600/35 blur-3xl"
        />
        <div className="relative z-10 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-medium text-violet-300">
              {user?.college} · {user?.year}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl text-balance">
              Welcome back, {user?.fullName.split(' ')[0]}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-300">
              {data.stats.pendingRequests > 0
                ? `You have ${data.stats.pendingRequests} pending join ${data.stats.pendingRequests === 1 ? 'request' : 'requests'} waiting for review and ${data.topMatches.length} high-compatibility matches ready to connect.`
                : 'Your compatibility feed is updated with students whose skills complement your stack.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={onOpenCreateProject}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>New project</span>
            </button>
            <button
              onClick={() => onNavigate('discover')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              <span>Browse students</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.section>

      {/* Single-elevation 4-Column Metric Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active teams</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {data.stats.activeTeams}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Workspaces unlocked</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending requests</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {data.stats.pendingRequests}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Awaiting owner decision</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Builder XP</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
            {data.stats.xp.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Level {levelInfo.level} · {levelInfo.title}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Badges earned</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {data.stats.badgesUnlocked}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.stats.streakDays}-day build streak
          </p>
        </div>
      </section>

      {/* Top Matches Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Top Matches
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {(user?.skills ?? []).length > 0 || (user?.interests ?? []).length > 0
                ? [
                    (user?.skills ?? []).length > 0
                      ? `Skills: ${(user?.skills ?? []).slice(0, 3).map((s) => s.name).join(' · ')}`
                      : null,
                    (user?.interests ?? []).length > 0
                      ? `Interests: ${(user?.interests ?? []).slice(0, 3).join(' · ')}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join('  |  ')
                : 'Add your skills and interests in Discover to match with compatible teammates.'}
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <button
              onClick={() => onNavigate('discover')}
              className="text-sm font-medium text-violet-600 hover:text-violet-700 dark:text-violet-400 whitespace-nowrap"
            >
              Update skills & interests
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.topMatches.map(({ student, match }) => (
            <motion.article
              key={student.id}
              whileHover={{ y: -2 }}
              transition={{ duration: 0.16 }}
              onClick={() => onOpenStudentProfile(student.id)}
              className="group cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-violet-300 dark:hover:border-violet-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={student.avatarUrl} name={student.fullName} color={student.avatarColor} size="md" />
                  <div className="min-w-0">
                    <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                      {student.fullName}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {student.college} · {student.year}
                    </p>
                  </div>
                </div>
                <ScoreBadge score={match.score} />
              </div>

              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
                {match.reason}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500 dark:text-slate-400 truncate max-w-[70%]">
                  {student.skills.slice(0, 3).map((s) => s.name).join(' · ')}
                </span>
                <span className={`font-medium whitespace-nowrap ${getAvailabilityStyle(student.availability)}`}>
                  {student.availability}
                </span>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      {/* Active Teams + Upcoming Deadlines */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Active Teams</h3>
            <button
              onClick={() => onNavigate('projects')}
              className="text-sm font-medium text-violet-600 hover:text-violet-700 dark:text-violet-400 whitespace-nowrap"
            >
              Manage projects
            </button>
          </div>

          {data.myProjects.length === 0 ? (
            <EmptyState
              title="No active teams yet"
              description="Create a project idea or apply to an open student role to unlock a realtime team workspace."
              action={
                <button
                  onClick={onOpenCreateProject}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 transition-colors"
                >
                  Create your first project
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {data.myProjects.map((proj) => (
                <button
                  key={proj.id}
                  onClick={() => onOpenProjectWorkspace(proj.id)}
                  className="flex w-full items-center justify-between gap-4 p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors first:rounded-t-2xl last:rounded-b-2xl"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{proj.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.status}</span>
                    </div>
                    <h4 className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                      {proj.title}
                    </h4>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Users className="h-3.5 w-3.5" />
                        {proj.memberIds.length} members
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="h-3.5 w-3.5" />
                        Due {formatShortDate(proj.deadline)}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Upcoming Deadlines</h3>
            <button
              onClick={() => onNavigate('workspace')}
              className="text-sm font-medium text-violet-600 hover:text-violet-700 dark:text-violet-400 whitespace-nowrap"
            >
              Task board
            </button>
          </div>

          {data.upcomingTasks.length === 0 ? (
            <EmptyState
              title="All clear for now"
              description="Assign sprint tasks in a team workspace to track upcoming due dates here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {data.upcomingTasks.map((task) => {
                const daysLeft = daysUntil(task.dueDate);
                const urgent = daysLeft <= 2;
                return (
                  <button
                    key={task.id}
                    onClick={() => onOpenProjectWorkspace(task.projectId)}
                    className="flex w-full items-start justify-between gap-3 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors first:rounded-t-2xl last:rounded-b-2xl"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{task.projectTitle}</p>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                        {task.title}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-mono tabular-nums font-medium whitespace-nowrap shrink-0 mt-0.5 ${
                        urgent ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {daysLeft <= 0 ? 'Due today' : `${daysLeft}d`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
