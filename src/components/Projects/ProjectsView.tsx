import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BarChart3, Calendar, Check, MessageSquare, Plus, Trash2, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { formatShortDate } from '../../lib/utils.ts';
import type { Hackathon, Project } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';
import { Modal } from '../UI/Modal.tsx';
import { SkillGapPanel } from './SkillGapPanel.tsx';

interface ProjectsViewProps {
  hackathonFilterId?: string | null;
  onClearHackathonFilter: () => void;
  openCreateSignal: number;
  onOpenWorkspace: (projectId: string) => void;
  onInspectStudent: (studentId: string) => void;
}

const CATEGORIES: Array<Project['category']> = [
  'AI & ML',
  'Climate & Hardware',
  'FinTech',
  'EdTech',
  'HealthTech',
  'Web3 & Security',
  'Developer Tools',
];

export function ProjectsView({
  hackathonFilterId,
  onClearHackathonFilter,
  openCreateSignal,
  onOpenWorkspace,
  onInspectStudent,
}: ProjectsViewProps) {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<Project[]>([]);
  const [hackathons, setHackathons] = useState<Hackathon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [category, setCategory] = useState('All');

  // Create project modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [projCategory, setProjCategory] = useState<Project['category']>('AI & ML');
  const [techStackRaw, setTechStackRaw] = useState('React, TypeScript, Python, PostgreSQL');
  const [deadline, setDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().split('T')[0];
  });
  const [linkedHackathonId, setLinkedHackathonId] = useState('');
  const [roles, setRoles] = useState<Array<{ title: string; requiredSkills: string }>>([
    { title: 'ML Engineer', requiredSkills: 'Python, PyTorch' },
    { title: 'Product Designer', requiredSkills: 'Figma, UI/UX Design' },
  ]);
  const [creating, setCreating] = useState(false);

  // Join request modal
  const [applyProject, setApplyProject] = useState<Project | null>(null);
  const [applyRoleId, setApplyRoleId] = useState('');
  const [applyMessage, setApplyMessage] = useState('');
  const [applying, setApplying] = useState(false);

  // Skill gap modal
  const [gapProject, setGapProject] = useState<Project | null>(null);

  // Owner request inbox modal
  const [requestsProject, setRequestsProject] = useState<Project | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (scope === 'mine') params.set('mine', 'true');
      if (category !== 'All') params.set('category', category);
      if (hackathonFilterId) params.set('hackathonId', hackathonFilterId);

      const [projRes, hackRes] = await Promise.all([
        apiFetch<{ projects: Project[] }>(`/api/projects?${params.toString()}`),
        apiFetch<{ hackathons: Hackathon[] }>('/api/hackathons'),
      ]);
      setProjects(projRes.projects);
      setHackathons(hackRes.hackathons);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load projects.');
    } finally {
      setLoading(false);
    }
  }, [scope, category, hackathonFilterId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setCreateOpen(true);
    }
  }, [openCreateSignal]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title,
          summary,
          description,
          category: projCategory,
          techStack: techStackRaw.split(',').map((s) => s.trim()).filter(Boolean),
          deadline,
          hackathonId: linkedHackathonId || undefined,
          roles: roles
            .filter((r) => r.title.trim())
            .map((r) => ({
              title: r.title.trim(),
              requiredSkills: r.requiredSkills.split(',').map((s) => s.trim()).filter(Boolean),
              slots: 1,
            })),
        }),
      });
      showToast('Project created! (+150 XP)', 'success');
      setCreateOpen(false);
      setTitle('');
      setSummary('');
      setDescription('');
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create project.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    if (!applyProject) return;
    setApplying(true);
    try {
      await apiFetch(`/api/projects/${applyProject.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({ roleId: applyRoleId, message: applyMessage }),
      });
      showToast(`Join request sent for ${applyProject.title}.`, 'success');
      setApplyProject(null);
      setApplyMessage('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send request.', 'error');
    } finally {
      setApplying(false);
    }
  };

  const handleRespond = async (projectId: string, requestId: string, decision: 'accept' | 'reject') => {
    try {
      await apiFetch(`/api/projects/${projectId}/requests/${requestId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      showToast(decision === 'accept' ? 'Teammate added to the workspace!' : 'Request declined.', 'success');
      await Promise.all([load(), refreshUser()]);
      setRequestsProject((prev) =>
        prev
          ? {
              ...prev,
              joinRequests: prev.joinRequests?.map((r) =>
                r.id === requestId ? { ...r, status: decision === 'accept' ? 'accepted' : 'rejected' } : r
              ),
            }
          : null
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update request.', 'error');
    }
  };

  const activeHackathonTitle = hackathonFilterId
    ? hackathons.find((h) => h.id === hackathonFilterId)?.title
    : null;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800/70 p-1">
            <button
              onClick={() => setScope('all')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                scope === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All projects
            </button>
            <button
              onClick={() => setScope('mine')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                scope === 'mine'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              My teams
            </button>
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter projects by category"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
          >
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Create project</span>
        </button>
      </div>

      {activeHackathonTitle && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/80 dark:bg-violet-950/40 px-4 py-2.5 text-sm text-violet-900 dark:text-violet-200">
          <span>
            Showing teams recruiting for <span className="font-semibold">{activeHackathonTitle}</span>
          </span>
          <button onClick={onClearHackathonFilter} className="text-xs font-medium underline underline-offset-2 whitespace-nowrap">
            Clear filter
          </button>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects found"
          description="Be the first to pitch a build idea and invite compatible student teammates."
          action={
            <button
              onClick={() => setCreateOpen(true)}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Create project
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {projects.map((proj) => {
            const isMember = Boolean(user && (proj.memberIds.includes(user.id) || proj.ownerId === user.id));
            const isOwner = Boolean(user && proj.ownerId === user.id);
            return (
              <article
                key={proj.id}
                className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{proj.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.status}</span>
                      {proj.hackathonTitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-violet-600 dark:text-violet-400 font-medium truncate">
                            {proj.hackathonTitle}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {proj.title}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatShortDate(proj.deadline)}
                  </span>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 flex-1">
                  {proj.description}
                </p>

                <div className="mt-4 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Stack: </span>
                    {proj.techStack.join(' · ')}
                  </div>

                  {proj.roles.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Open roles</p>
                      {proj.roles.map((r) => (
                        <div key={r.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-800 dark:text-slate-200 font-medium">{r.title}</span>
                          <span className="text-slate-500 dark:text-slate-400 truncate">
                            {r.requiredSkills.join(', ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center gap-2">
                      <div className="flex -space-x-2">
                        {(proj.members || []).slice(0, 4).map((m) => (
                          <Avatar key={m.id} src={m.avatarUrl} name={m.fullName} color={m.avatarColor} size="xs" className="ring-2 ring-white dark:ring-slate-900" />
                        ))}
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {proj.memberIds.length} on team
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        onClick={() => setGapProject(proj)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        <span>Skill gap</span>
                      </button>

                      {isOwner && (proj.pendingRequestsCount ?? 0) > 0 && (
                        <button
                          onClick={() => setRequestsProject(proj)}
                          className="inline-flex items-center gap-1 rounded-lg border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 whitespace-nowrap"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>Requests ({proj.pendingRequestsCount})</span>
                        </button>
                      )}

                      {isMember ? (
                        <button
                          onClick={() => onOpenWorkspace(proj.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Workspace</span>
                        </button>
                      ) : proj.myRequestStatus === 'pending' ? (
                        <span className="text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap px-2">
                          Pending review
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            setApplyProject(proj);
                            setApplyRoleId(proj.roles[0]?.id || '');
                            setApplyMessage('');
                          }}
                          disabled={proj.roles.length === 0}
                          className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 whitespace-nowrap"
                        >
                          Request to join
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Launch a new project"
        subtitle="Define your stack, deadline, and the roles you need to ship."
        maxWidth="xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Project title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. CampusTransit AI"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Category</label>
              <select
                value={projCategory}
                onChange={(e) => setProjCategory(e.target.value as Project['category'])}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">One-line summary</label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Live shuttle predictions and group ride coordination."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the problem, MVP scope, and how teammates will collaborate."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Tech stack (comma-separated)</label>
              <input
                type="text"
                value={techStackRaw}
                onChange={(e) => setTechStackRaw(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Deadline</label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Link to hackathon (optional)</label>
            <select
              value={linkedHackathonId}
              onChange={(e) => setLinkedHackathonId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">Independent project</option>
              {hackathons.map((h) => (
                <option key={h.id} value={h.id}>{h.title}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Open team roles</label>
              <button
                type="button"
                onClick={() => setRoles((prev) => [...prev, { title: '', requiredSkills: '' }])}
                className="text-xs font-medium text-violet-600 dark:text-violet-400"
              >
                + Add role
              </button>
            </div>
            {roles.map((r, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Role title"
                  value={r.title}
                  onChange={(e) =>
                    setRoles((prev) => prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)))
                  }
                  className="col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Skills (e.g. Python, Docker)"
                  value={r.requiredSkills}
                  onChange={(e) =>
                    setRoles((prev) => prev.map((item, i) => (i === idx ? { ...item, requiredSkills: e.target.value } : item)))
                  }
                  className="col-span-6 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setRoles((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                  aria-label="Remove role"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Join Request Modal */}
      <Modal
        open={Boolean(applyProject)}
        onClose={() => setApplyProject(null)}
        title={`Apply to ${applyProject?.title || ''}`}
        subtitle="Select an open role and share how you can help ship."
        maxWidth="md"
      >
        {applyProject && (
          <form onSubmit={handleApply} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Role</label>
              <select
                required
                value={applyRoleId}
                onChange={(e) => setApplyRoleId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
              >
                {applyProject.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.requiredSkills.join(', ')})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Message to owner</label>
              <textarea
                required
                minLength={8}
                rows={4}
                value={applyMessage}
                onChange={(e) => setApplyMessage(e.target.value)}
                placeholder="Share a quick intro, relevant experience, and your weekly availability."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApplyProject(null)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" disabled={applying} className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60">
                {applying ? 'Sending...' : 'Send request'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Skill Gap Analyzer Modal */}
      <Modal
        open={Boolean(gapProject)}
        onClose={() => setGapProject(null)}
        title={`Skill Gap Analyzer · ${gapProject?.title || ''}`}
        subtitle="Compare required project skills against current team capabilities."
        maxWidth="2xl"
      >
        {gapProject && (
          <SkillGapPanel
            projectId={gapProject.id}
            onInspectStudent={(studentId) => {
              setGapProject(null);
              onInspectStudent(studentId);
            }}
          />
        )}
      </Modal>

      {/* Owner Requests Inbox Modal */}
      <Modal
        open={Boolean(requestsProject)}
        onClose={() => setRequestsProject(null)}
        title={`Join requests · ${requestsProject?.title || ''}`}
        subtitle="Accepting a student automatically adds them to your team workspace."
        maxWidth="lg"
      >
        {requestsProject && (
          <div className="space-y-3">
            {(requestsProject.joinRequests || []).length === 0 ? (
              <p className="text-sm text-slate-500">No join requests yet.</p>
            ) : (
              requestsProject.joinRequests!.map((req) => (
                <div key={req.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={req.applicant?.avatarUrl}
                        name={req.applicant?.fullName || 'Student'}
                        color={req.applicant?.avatarColor}
                        size="sm"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {req.applicant?.fullName || 'Student'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {req.roleTitle} · {req.applicant?.college}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-medium capitalize text-slate-500 dark:text-slate-400">
                      {req.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{req.message}</p>
                  {req.status === 'pending' && (
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        onClick={() => handleRespond(requestsProject.id, req.id, 'reject')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Decline</span>
                      </button>
                      <button
                        onClick={() => handleRespond(requestsProject.id, req.id, 'accept')}
                        className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accept to team</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
