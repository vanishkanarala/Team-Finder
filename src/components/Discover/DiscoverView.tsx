import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Filter, Loader2, Plus, Search, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { getAvailabilityStyle, safeExternalHref } from '../../lib/utils.ts';
import type { AiMatchInsight, MatchedStudent, MatchMode, SkillItem, SkillLevel, UserProfile } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';
import { Modal } from '../UI/Modal.tsx';
import { ScoreBadge } from '../UI/ScoreBadge.tsx';

const SUGGESTED_SKILLS = ['Python', 'React', 'TypeScript', 'PyTorch', 'Figma', 'FastAPI', 'Rust', 'SQL', 'Docker', 'AWS'];
const SUGGESTED_INTERESTS = ['AI & ML', 'Climate Tech', 'HealthTech', 'FinTech', 'Web3', 'EdTech', 'Developer Tools', 'Robotics', 'UI/UX Design', 'Mobile Apps'];

interface DiscoverViewProps {
  initialStudentId?: string | null;
  onClearInitialStudent?: () => void;
  onViewPortfolio: (studentId: string) => void;
}

interface Facets {
  colleges: string[];
  skills: string[];
  interests: string[];
}

export function DiscoverView({ initialStudentId, onClearInitialStudent, onViewPortfolio }: DiscoverViewProps) {
  const { user, updateUserLocal } = useAuth();
  const { showToast } = useToast();

  const [students, setStudents] = useState<MatchedStudent[]>([]);
  const [facets, setFacets] = useState<Facets>({ colleges: [], skills: [], interests: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [matchMode, setMatchMode] = useState<MatchMode>('complementary');
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<SkillLevel>('Intermediate');
  const [savingSkills, setSavingSkills] = useState(false);

  const [newInterestName, setNewInterestName] = useState('');
  const [savingInterests, setSavingInterests] = useState(false);

  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('All');
  const [college, setCollege] = useState('All');
  const [year, setYear] = useState('All');
  const [interest, setInterest] = useState('All');
  const [availability, setAvailability] = useState('All');
  const [showFilters, setShowFilters] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const [selected, setSelected] = useState<MatchedStudent | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInsight, setAiInsight] = useState<AiMatchInsight | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('matchMode', matchMode);
      if (q.trim()) params.set('q', q.trim());
      if (skill !== 'All') params.set('skill', skill);
      if (college !== 'All') params.set('college', college);
      if (year !== 'All') params.set('year', year);
      if (interest !== 'All') params.set('interest', interest);
      if (availability !== 'All') params.set('availability', availability);

      const res = await apiFetch<{ students: MatchedStudent[]; facets: Facets }>(`/api/students?${params.toString()}`);
      setStudents(res.students);
      setFacets(res.facets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [matchMode, q, skill, college, year, interest, availability]);

  const persistSkills = async (nextSkills: SkillItem[], toastMsg: string) => {
    setSavingSkills(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ skills: nextSkills }),
      });
      updateUserLocal(res.user);
      showToast(toastMsg, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save skills.', 'error');
    } finally {
      setSavingSkills(false);
    }
  };

  const handleAddMySkill = async (e?: FormEvent, presetName?: string) => {
    e?.preventDefault();
    const name = (presetName ?? newSkillName).trim();
    if (!name || !user) return;
    if (user.skills.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      showToast(`${name} is already in your skills.`, 'info');
      return;
    }
    const nextSkills: SkillItem[] = [...user.skills, { name, level: presetName ? 'Intermediate' : newSkillLevel }];
    setNewSkillName('');
    await persistSkills(nextSkills, `Added ${name} — matches updated.`);
  };

  const handleRemoveMySkill = async (name: string) => {
    if (!user) return;
    const nextSkills = user.skills.filter((s) => s.name !== name);
    await persistSkills(nextSkills, `Removed ${name} — matches updated.`);
  };

  const persistInterests = async (nextInterests: string[], toastMsg: string) => {
    setSavingInterests(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ interests: nextInterests }),
      });
      updateUserLocal(res.user);
      showToast(toastMsg, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save interests.', 'error');
    } finally {
      setSavingInterests(false);
    }
  };

  const handleAddMyInterest = async (e?: FormEvent, presetName?: string) => {
    e?.preventDefault();
    const name = (presetName ?? newInterestName).trim();
    if (!name || !user) return;
    if (user.interests.some((i) => i.toLowerCase() === name.toLowerCase())) {
      showToast(`${name} is already in your interests.`, 'info');
      return;
    }
    const nextInterests = [...user.interests, name].slice(0, 12);
    setNewInterestName('');
    await persistInterests(nextInterests, `Added "${name}" — matches updated.`);
  };

  const handleRemoveMyInterest = async (name: string) => {
    if (!user) return;
    const nextInterests = user.interests.filter((i) => i !== name);
    await persistInterests(nextInterests, `Removed "${name}" — matches updated.`);
  };

  useEffect(() => {
    const timer = window.setTimeout(load, 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (initialStudentId && students.length > 0) {
      const match = students.find((s) => s.student.id === initialStudentId);
      if (match) {
        setSelected(match);
        setAiInsight(null);
        setAiError(null);
      }
      onClearInitialStudent?.();
    }
  }, [initialStudentId, students, onClearInitialStudent]);

  const resetFilters = () => {
    setQ('');
    setSkill('All');
    setCollege('All');
    setYear('All');
    setInterest('All');
    setAvailability('All');
  };

  const hasActiveFilters =
    q.trim() !== '' || skill !== 'All' || college !== 'All' || year !== 'All' || interest !== 'All' || availability !== 'All';

  const handleGenerateInsight = async (candidateId: string) => {
    setAiLoading(true);
    setAiError(null);
    setAiInsight(null);
    try {
      const res = await apiFetch<{ insight: AiMatchInsight }>('/api/ai/match-insight', {
        method: 'POST',
        body: JSON.stringify({ candidateId }),
      });
      setAiInsight(res.insight);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI insight.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Your Skills, Interests & Match Mode Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Your Skills, Interests & Match Mode
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Keep your skills and interests updated here to recalculate teammate matches live.
            </p>
          </div>
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-800 p-1 self-start lg:self-auto shrink-0 gap-0.5">
            <button
              type="button"
              onClick={() => setMatchMode('complementary')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                matchMode === 'complementary'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Complementary
            </button>
            <button
              type="button"
              onClick={() => setMatchMode('shared')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                matchMode === 'shared'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Shared skills
            </button>
            <button
              type="button"
              onClick={() => setMatchMode('interests')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                matchMode === 'interests'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Interests + skills
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:divide-x lg:divide-slate-100 dark:lg:divide-slate-800">
          {/* Skills Column */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Your skills
            </p>
            <div className="flex flex-wrap items-center gap-2 min-h-[28px]">
              {(user?.skills ?? []).length === 0 ? (
                <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                  No skills added yet — add at least one skill to match accurately.
                </span>
              ) : (
                (user?.skills ?? []).map((sk) => (
                  <button
                    key={sk.name}
                    type="button"
                    disabled={savingSkills}
                    onClick={() => handleRemoveMySkill(sk.name)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-rose-300 hover:text-rose-700 dark:hover:border-rose-800 dark:hover:text-rose-300 transition-colors disabled:opacity-60"
                    title="Click to remove skill"
                  >
                    <span>{sk.name}</span>
                    <span className="text-slate-400">· {sk.level}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))
              )}
            </div>

            <form onSubmit={(e) => handleAddMySkill(e)} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="Add skill (e.g. Flutter, Go)"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm focus:border-violet-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
              <select
                value={newSkillLevel}
                onChange={(e) => setNewSkillLevel(e.target.value as SkillLevel)}
                aria-label="Proficiency level"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
              <button
                type="submit"
                disabled={savingSkills || !newSkillName.trim()}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {savingSkills ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>Add</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Quick add:</span>
              {SUGGESTED_SKILLS.filter((s) => !(user?.skills ?? []).some((x) => x.name.toLowerCase() === s.toLowerCase()))
                .slice(0, 5)
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={savingSkills}
                    onClick={() => handleAddMySkill(undefined, s)}
                    className="font-medium text-violet-600 hover:underline dark:text-violet-400 disabled:opacity-50"
                  >
                    +{s}
                  </button>
                ))}
            </div>
          </div>

          {/* Interests Column */}
          <div className="space-y-3 lg:pl-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Your interests
            </p>
            <div className="flex flex-wrap items-center gap-2 min-h-[28px]">
              {(user?.interests ?? []).length === 0 ? (
                <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                  No interests added yet — add topics you care about to boost matches.
                </span>
              ) : (
                (user?.interests ?? []).map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={savingInterests}
                    onClick={() => handleRemoveMyInterest(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 px-2.5 py-1 text-xs font-medium text-indigo-900 dark:text-indigo-200 hover:border-rose-300 hover:text-rose-700 dark:hover:border-rose-800 dark:hover:text-rose-300 transition-colors disabled:opacity-60"
                    title="Click to remove interest"
                  >
                    <span>{item}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))
              )}
            </div>

            <form onSubmit={(e) => handleAddMyInterest(e)} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={newInterestName}
                onChange={(e) => setNewInterestName(e.target.value)}
                placeholder="Add interest (e.g. Climate Tech, Robotics)"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm focus:border-indigo-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingInterests || !newInterestName.trim()}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {savingInterests ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>Add</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Quick add:</span>
              {SUGGESTED_INTERESTS.filter((i) => !(user?.interests ?? []).some((x) => x.toLowerCase() === i.toLowerCase()))
                .slice(0, 5)
                .map((i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={savingInterests}
                    onClick={() => handleAddMyInterest(undefined, i)}
                    className="font-medium text-indigo-600 hover:underline dark:text-indigo-400 disabled:opacity-50"
                  >
                    +{i}
                  </button>
                ))}
            </div>
          </div>
        </div>
      </section>

      {/* Search + Filters Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, skill, college, or interest..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-2.5 pl-10 pr-4 text-sm focus:border-violet-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowFilters((s) => !s)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                showFilters
                  ? 'border-violet-600 bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Filter className="h-4 w-4" />
              <span>Filters</span>
            </button>
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {(showFilters || typeof window === 'undefined') && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              aria-label="Filter by skill"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="All">All skills</option>
              {facets.skills.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              aria-label="Filter by college"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="All">All colleges</option>
              {facets.colleges.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              aria-label="Filter by academic year"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="All">All years</option>
              <option value="Freshman">Freshman</option>
              <option value="Sophomore">Sophomore</option>
              <option value="Junior">Junior</option>
              <option value="Senior">Senior</option>
              <option value="Graduate">Graduate</option>
            </select>
            <select
              value={interest}
              onChange={(e) => setInterest(e.target.value)}
              aria-label="Filter by interest"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="All">All interests</option>
              {facets.interests.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              aria-label="Filter by availability"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="All">Any availability</option>
              <option value="Available">Available</option>
              <option value="Open to Teams">Open to Teams</option>
              <option value="Busy">Busy</option>
            </select>
          </div>
        )}
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span className="font-mono tabular-nums">{students.length} matching students</span>
        <span>
          Sorted by{' '}
          {matchMode === 'shared'
            ? 'shared skill & interest score'
            : matchMode === 'interests'
              ? 'interest & skill match score'
              : 'complementary skill & interest score'}
        </span>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : students.length === 0 ? (
        <EmptyState
          title="No students match those filters"
          description="Try broadening your college, skill, or availability filter to discover more teammates."
          action={
            <button
              onClick={resetFilters}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {students.map((entry) => {
            const { student, match } = entry;
            return (
              <motion.article
                key={student.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                onClick={() => {
                  setSelected(entry);
                  setAiInsight(null);
                  setAiError(null);
                }}
                className="group flex cursor-pointer flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-violet-300 dark:hover:border-violet-700 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={student.avatarUrl} name={student.fullName} color={student.avatarColor} size="md" />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                        {student.fullName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {student.college} · {student.year}
                      </p>
                    </div>
                  </div>
                  <ScoreBadge score={match.score} size="sm" />
                </div>

                <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-1">
                  {student.headline}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2 flex-1">
                  {match.reason}
                </p>

                <div className="mt-4 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {matchMode === 'shared' ? (
                      <>
                        <span className="font-semibold text-violet-600 dark:text-violet-400">Shared: </span>
                        {match.sharedSkills.length > 0 ? match.sharedSkills.join(' · ') : 'None yet'}
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">Adds: </span>
                        {match.complementarySkills.length > 0
                          ? match.complementarySkills.slice(0, 3).join(' · ')
                          : student.skills.slice(0, 3).map((s) => s.name).join(' · ')}
                      </>
                    )}
                  </p>
                  {match.sharedInterests.length > 0 && (
                    <p className="text-xs text-indigo-600 dark:text-indigo-400 truncate">
                      <span className="font-semibold">Shared interests: </span>
                      {match.sharedInterests.slice(0, 3).join(' · ')}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${getAvailabilityStyle(student.availability)}`}>
                      {student.availability}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {student.xp.toLocaleString()} XP
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Student Detail & AI Compatibility Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.student.fullName || ''}
        subtitle={selected ? `${selected.student.college} · ${selected.student.year} · ${selected.student.major}` : undefined}
        maxWidth="xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <Avatar
                  src={selected.student.avatarUrl}
                  name={selected.student.fullName}
                  color={selected.student.avatarColor}
                  size="lg"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{selected.student.headline}</p>
                  <p className={`mt-0.5 text-xs font-medium ${getAvailabilityStyle(selected.student.availability)}`}>
                    {selected.student.availability}
                  </p>
                </div>
              </div>
              <ScoreBadge score={selected.match.score} label="Match" />
            </div>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{selected.student.bio}</p>

            {/* Score Breakdown Bars */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-y border-slate-100 dark:border-slate-800 py-4">
              <div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Complement</span>
                  <span className="font-mono tabular-nums">{selected.match.skillComplementarity}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-violet-600" style={{ width: `${selected.match.skillComplementarity}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Shared skills</span>
                  <span className="font-mono tabular-nums">{selected.match.skillOverlap}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-purple-500" style={{ width: `${selected.match.skillOverlap}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Interests</span>
                  <span className="font-mono tabular-nums">{selected.match.interestOverlap}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-indigo-500" style={{ width: `${selected.match.interestOverlap}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Availability</span>
                  <span className="font-mono tabular-nums">{selected.match.availabilityScore}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${selected.match.availabilityScore}%` }} />
                </div>
              </div>
            </div>

            {/* Skills Table */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Skills & proficiency</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {selected.student.skills.map((s) => (
                  <div key={s.name} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 py-1.5">
                    <span className="text-slate-800 dark:text-slate-200">{s.name}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{s.level}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Interests */}
            {selected.student.interests.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Interests{selected.match.sharedInterests.length > 0 ? ` (${selected.match.sharedInterests.length} shared)` : ''}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selected.student.interests.map((item) => {
                    const isShared = selected.match.sharedInterests.some(
                      (s) => s.toLowerCase() === item.toLowerCase()
                    );
                    return (
                      <span
                        key={item}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                          isShared
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {item}
                        {isShared ? ' · shared' : ''}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI Compatibility Brief */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">AI Collaboration Brief</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generate a role-split plan and tailored intro message.
                  </p>
                </div>
                <button
                  onClick={() => handleGenerateInsight(selected.student.id)}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60 whitespace-nowrap"
                >
                  {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  <span>{aiInsight ? 'Refresh brief' : 'Analyze match'}</span>
                </button>
              </div>
              {aiError && <p className="text-xs text-rose-600 dark:text-rose-400">{aiError}</p>}
              {aiInsight && (
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200 pt-2 border-t border-slate-200/80 dark:border-slate-700">
                  <p className="font-medium text-slate-900 dark:text-white">{aiInsight.headline}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">Role split:</span> {aiInsight.collaborationTip}
                  </p>
                  <p className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 text-xs italic text-slate-600 dark:text-slate-300">
                    &ldquo;{aiInsight.suggestedFirstMessage}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {/* Links + Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-4 text-xs font-medium">
                {safeExternalHref(selected.student.githubUrl) && (
                  <a
                    href={safeExternalHref(selected.student.githubUrl)!}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-violet-600 dark:text-slate-300 dark:hover:text-violet-400"
                  >
                    <span>GitHub</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {safeExternalHref(selected.student.linkedinUrl) && (
                  <a
                    href={safeExternalHref(selected.student.linkedinUrl)!}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-violet-600 dark:text-slate-300 dark:hover:text-violet-400"
                  >
                    <span>LinkedIn</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <button
                onClick={() => {
                  const id = selected.student.id;
                  setSelected(null);
                  onViewPortfolio(id);
                }}
                className="rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
              >
                View full portfolio
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
