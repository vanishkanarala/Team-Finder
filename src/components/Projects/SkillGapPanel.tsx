import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { getAvailabilityStyle } from '../../lib/utils.ts';
import type { AiSkillGapAdvice, SkillGapResult } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';
import { ScoreBadge } from '../UI/ScoreBadge.tsx';

interface SkillGapPanelProps {
  projectId: string;
  onInspectStudent: (studentId: string) => void;
}

export function SkillGapPanel({ projectId, onInspectStudent }: SkillGapPanelProps) {
  const [analysis, setAnalysis] = useState<SkillGapResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [advice, setAdvice] = useState<AiSkillGapAdvice | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAdvice(null);
    setAiError(null);
    try {
      const res = await apiFetch<{ analysis: SkillGapResult }>(`/api/projects/${projectId}/skill-gap`);
      setAnalysis(res.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run skill gap analysis.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const requestAdvice = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ advice: AiSkillGapAdvice }>('/api/ai/skill-gap-advice', {
        method: 'POST',
        body: JSON.stringify({ projectId }),
      });
      setAdvice(res.advice);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate recruiting strategy.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={2} />;
  if (error || !analysis) return <ErrorBanner message={error || 'Unable to analyze skills.'} onRetry={load} />;

  return (
    <div className="space-y-6">
      {/* Coverage Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Team Skill Coverage</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analysis.coveragePercent}%
            </p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {analysis.coveredSkills.length} of {analysis.requiredSkills.length} required skills covered · {analysis.teamMembersCount} members
          </p>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className="h-full rounded-full bg-violet-600 transition-all duration-500"
            style={{ width: `${analysis.coveragePercent}%` }}
          />
        </div>
      </div>

      {/* Covered vs Missing Skills */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>Covered by team ({analysis.coveredSkills.length})</span>
          </div>
          {analysis.coveredSkills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No required skills covered yet.</p>
          ) : (
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {analysis.coveredSkills.join(' · ')}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400 mb-2">
            <AlertCircle className="h-4 w-4" />
            <span>Missing skills ({analysis.missingSkills.length})</span>
          </div>
          {analysis.missingSkills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Full coverage! Your squad covers every listed skill.</p>
          ) : (
            <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-medium">
              {analysis.missingSkills.join(' · ')}
            </p>
          )}
        </div>
      </div>

      {/* AI Recruiting Advice */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">AI Recruiting Strategy</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">Prioritize which roles to fill before your deadline.</p>
          </div>
          <button
            onClick={requestAdvice}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60 whitespace-nowrap"
          >
            {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>{advice ? 'Refresh advice' : 'Generate strategy'}</span>
          </button>
        </div>
        {aiError && <p className="text-xs text-rose-600 dark:text-rose-400">{aiError}</p>}
        {advice && (
          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-700 dark:text-slate-300">
            <p className="text-sm text-slate-900 dark:text-white">{advice.summary}</p>
            <p><span className="font-semibold">Priority hires:</span> {advice.priorityRoles.join(' · ')}</p>
            <p><span className="font-semibold">Delivery risk:</span> {advice.riskIfUnfilled}</p>
            <p><span className="font-semibold">Next step:</span> {advice.recommendedOutreach}</p>
          </div>
        )}
      </div>

      {/* Suggested Gap-Filling Students */}
      <div className="space-y-3">
        <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Suggested students who fill your gaps
        </h4>
        {analysis.suggestedStudents.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No additional candidates found matching missing skills yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {analysis.suggestedStudents.map(({ student, fillsSkills, matchScore, reason }) => (
              <div
                key={student.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Avatar src={student.avatarUrl} name={student.fullName} color={student.avatarColor} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">{student.fullName}</span>
                      <span className={`text-xs font-medium ${getAvailabilityStyle(student.availability)}`}>
                        {student.availability}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{student.college} · {student.year}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {reason}
                      {fillsSkills.length > 0 && (
                        <span className="ml-1 font-medium text-violet-600 dark:text-violet-400">
                          (+{fillsSkills.join(', ')})
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <ScoreBadge score={matchScore} size="sm" />
                  <button
                    onClick={() => onInspectStudent(student.id)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    View profile
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
