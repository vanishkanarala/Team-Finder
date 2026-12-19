import { useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Eye, EyeOff, LogOut, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import type { AvailabilityStatus, SkillItem, SkillLevel, UserProfile } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { Modal } from '../UI/Modal.tsx';

export function ProfileSettingsView() {
  const { user, updateUserLocal, logout, deleteAccount } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [headline, setHeadline] = useState(user?.headline ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [college, setCollege] = useState(user?.college ?? '');
  const [year, setYear] = useState<UserProfile['year']>(user?.year ?? 'Junior');
  const [major, setMajor] = useState(user?.major ?? '');
  const [availability, setAvailability] = useState<AvailabilityStatus>(user?.availability ?? 'Available');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [githubUrl, setGithubUrl] = useState(user?.githubUrl ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(user?.linkedinUrl ?? '');
  const [portfolioUrl, setPortfolioUrl] = useState(user?.portfolioUrl ?? '');
  const [skills, setSkills] = useState<SkillItem[]>(user?.skills ?? []);
  const [interestsRaw, setInterestsRaw] = useState((user?.interests ?? []).join(', '));

  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<SkillLevel>('Intermediate');
  const [saving, setSaving] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleteSessionExpired, setDeleteSessionExpired] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 240_000) {
      showToast('Please select an image under 240KB (PNG, JPG, or WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddSkill = () => {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    if (skills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      showToast('That skill is already listed.', 'info');
      return;
    }
    setSkills((prev) => [...prev, { name: trimmed, level: newSkillLevel }]);
    setNewSkillName('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          headline,
          bio,
          college,
          year,
          major,
          availability,
          avatarUrl,
          githubUrl,
          linkedinUrl,
          portfolioUrl,
          skills,
          interests: interestsRaw.split(',').map((i) => i.trim()).filter(Boolean),
        }),
      });
      updateUserLocal(res.user);
      showToast('Profile saved. Your AI match scores will reflect the updates.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openDeleteModal = () => {
    setDeleteConfirmText('');
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteError('');
    setDeleteSessionExpired(false);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    setDeleteSessionExpired(false);

    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE to confirm permanent account deletion.');
      return;
    }
    if (!user?.isDemo && !deletePassword) {
      setDeleteError('Enter your current password to confirm.');
      return;
    }

    setDeleting(true);
    try {
      await deleteAccount({
        confirmation: deleteConfirmText.trim(),
        password: user?.isDemo ? undefined : deletePassword,
      });
      showToast('Your account has been permanently deleted.', 'info');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setDeleteSessionExpired(true);
        setDeleteError('Your session expired. Please sign in again, then delete your account.');
      } else {
        setDeleteError(err instanceof Error ? err.message : 'Unable to delete account.');
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
    <form onSubmit={handleSave} className="space-y-6">
      {/* Photo & Status */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar src={avatarUrl} name={fullName || 'Student'} color={user?.avatarColor} size="xl" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Profile photo</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Upload an image (max 240KB) or paste an HTTPS URL.</p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload photo</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoUpload} className="sr-only" />
              </label>
            </div>
          </div>
          <div className="sm:text-right">
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Availability status</label>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium"
            >
              <option value="Available">Available</option>
              <option value="Open to Teams">Open to Teams</option>
              <option value="Busy">Busy</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Full name</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Headline</label>
            <input type="text" value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Full-Stack Engineer & AI Builder" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Bio</label>
          <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">College</label>
            <input type="text" required value={college} onChange={(e) => setCollege(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Major</label>
            <input type="text" value={major} onChange={(e) => setMajor(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Year</label>
            <select value={year} onChange={(e) => setYear(e.target.value as UserProfile['year'])} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
              <option value="Freshman">Freshman</option>
              <option value="Sophomore">Sophomore</option>
              <option value="Junior">Junior</option>
              <option value="Senior">Senior</option>
              <option value="Graduate">Graduate</option>
            </select>
          </div>
        </div>
      </section>

      {/* Skills with Levels */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Skills & proficiency</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {skills.map((skill, idx) => (
            <div key={skill.name} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{skill.name}</span>
              <div className="flex items-center gap-2">
                <select
                  value={skill.level}
                  onChange={(e) =>
                    setSkills((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, level: e.target.value as SkillLevel } : s))
                    )
                  }
                  aria-label={`${skill.name} level`}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Expert">Expert</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSkills((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-slate-400 hover:text-rose-600 p-1"
                  aria-label={`Remove ${skill.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row pt-2">
          <input
            type="text"
            value={newSkillName}
            onChange={(e) => setNewSkillName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddSkill();
              }
            }}
            placeholder="Add a skill (e.g. FastAPI, Figma)"
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
          <select
            value={newSkillLevel}
            onChange={(e) => setNewSkillLevel(e.target.value as SkillLevel)}
            aria-label="New skill level"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
            <option value="Expert">Expert</option>
          </select>
          <button
            type="button"
            onClick={handleAddSkill}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-violet-600 px-4 py-2 text-sm font-medium text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/40 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>

        <div className="pt-2">
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Interests (comma-separated)</label>
          <input
            type="text"
            value={interestsRaw}
            onChange={(e) => setInterestsRaw(e.target.value)}
            placeholder="AI & ML, Climate Tech, HealthTech"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
        </div>
      </section>

      {/* External Links */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Links</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">GitHub URL</label>
            <input type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/username" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">LinkedIn URL</label>
            <input type="url" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/username" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Personal portfolio URL (optional)</label>
          <input type="url" value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://yourdomain.dev" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm" />
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition-colors"
        >
          {saving ? 'Saving changes...' : 'Save profile'}
        </button>
      </div>
    </form>

      {/* Account Session */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Account session</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as {user?.email}. Logging out ends your current session on this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="h-4 w-4" />
          <span>Log out</span>
        </button>
      </section>

      {/* Delete Account */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-rose-900 dark:text-rose-200">Delete account</h2>
          <p className="mt-0.5 text-xs text-rose-700/90 dark:text-rose-300/80">
            Permanently remove your profile, skills, saved hackathons, join requests, and solo projects. Shared projects transfer ownership to another teammate.
          </p>
        </div>
        <button
          type="button"
          onClick={openDeleteModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-4 w-4" />
          <span>Delete account</span>
        </button>
      </section>

      <Modal
        open={deleteModalOpen}
        onClose={() => !deleting && setDeleteModalOpen(false)}
        title="Delete your account?"
        subtitle="This action cannot be undone."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmDelete} noValidate className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <p>
              Deleting <span className="font-semibold">{user?.email}</span> will immediately sign you out and permanently remove your profile, skills, messages, notifications, and solo projects.
            </p>
          </div>

          {!user?.isDemo && (
            <div>
              <label htmlFor="delete-password" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Current password
              </label>
              <div className="relative">
                <input
                  id="delete-password"
                  type={showDeletePassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 pr-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowDeletePassword((v) => !v)}
                  aria-label={showDeletePassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showDeletePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="delete-confirm" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Type <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">DELETE</span> to confirm
            </label>
            <input
              id="delete-confirm"
              type="text"
              autoComplete="off"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>

          {deleteError && (
            <div className="flex flex-col gap-2 rounded-lg bg-rose-100/70 dark:bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
              <p>{deleteError}</p>
              {deleteSessionExpired && (
                <button
                  type="button"
                  onClick={logout}
                  className="self-start rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Sign in again
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deleting}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE' || (!user?.isDemo && !deletePassword)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              <span>{deleting ? 'Deleting...' : 'Permanently delete'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
