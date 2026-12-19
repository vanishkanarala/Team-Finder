import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Compass, Layers, Moon, Plus, Sun, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { AvailabilityStatus, DemoAccount, SkillItem, SkillLevel, UserProfile } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';

const QUICK_SKILLS = ['React', 'Python', 'TypeScript', 'Figma', 'PyTorch', 'Node.js', 'SQL', 'Docker'];
const QUICK_INTERESTS = ['AI & ML', 'Climate Tech', 'HealthTech', 'FinTech', 'Web3', 'EdTech', 'Developer Tools', 'Robotics'];

type Mode = 'login' | 'signup' | 'forgot' | 'reset';

export function AuthView() {
  const { login, signup, loginDemo } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mode, setMode] = useState<Mode>('login');
  const [demos, setDemos] = useState<DemoAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [college, setCollege] = useState('Stanford University');
  const [year, setYear] = useState<UserProfile['year']>('Junior');
  const [major, setMajor] = useState('Computer Science');
  const [availability, setAvailability] = useState<AvailabilityStatus>('Available');
  const [signupSkills, setSignupSkills] = useState<SkillItem[]>([
    { name: 'React', level: 'Intermediate' },
  ]);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<SkillLevel>('Intermediate');
  const [signupInterests, setSignupInterests] = useState<string[]>(['AI & ML']);
  const [newInterestName, setNewInterestName] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const addSignupSkill = (name: string, level: SkillLevel = newSkillLevel) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (signupSkills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) return;
    setSignupSkills((prev) => [...prev, { name: trimmed, level }].slice(0, 12));
    setNewSkillName('');
  };

  const addSignupInterest = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (signupInterests.some((i) => i.toLowerCase() === trimmed.toLowerCase())) return;
    setSignupInterests((prev) => [...prev, trimmed].slice(0, 12));
    setNewInterestName('');
  };

  useEffect(() => {
    apiFetch<{ accounts: DemoAccount[] }>('/api/auth/demo-accounts')
      .then((res) => setDemos(res.accounts))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        showToast('Welcome back to TeamFinder.', 'success');
      } else if (mode === 'signup') {
        await signup({
          fullName,
          email,
          password,
          college,
          year,
          major,
          availability,
          skills: signupSkills,
          interests: signupInterests,
        });
        showToast('Account created. Welcome to TeamFinder!', 'success');
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; previewCode?: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setResetPreviewCode(res.previewCode || null);
        if (res.previewCode) setResetCode(res.previewCode);
        showToast(res.message, 'info');
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, code: resetCode, newPassword }),
        });
        showToast(res.message, 'success');
        setMode('login');
        setPassword('');
        setResetPreviewCode(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (userId: string) => {
    setError(null);
    setLoading(true);
    try {
      await loginDemo(userId);
      showToast('Signed in to demo workspace.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enter demo account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors">
      <div className="mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-12 items-stretch">
        {/* Left Navy + Violet Brand Showcase */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-[#0F172A] px-6 py-8 text-white sm:px-10 lg:col-span-6 lg:px-14 lg:py-12">
          <img
            src="/src/assets/images/hack_ai_summit_1797687633205.jpg"
            alt="Students collaborating at a college hackathon"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-20"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/95 via-[#1E1B4B]/88 to-[#4C1D95]/72" />

          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white shadow-lg shadow-violet-600/30">
                <Layers className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">TeamFinder</span>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-100 hover:bg-white/20 transition-colors"
              aria-label="Toggle color mode"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="relative z-10 my-10 lg:my-0 max-w-xl">
            <p className="text-sm font-medium text-violet-300 mb-3">Built for college builders</p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold leading-[1.1] tracking-tight text-balance">
              Find Your People. Build Your Ideas.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-300 max-w-lg">
              Match with complementary student engineers, designers, and researchers for hackathons, research sprints, and semester capstones.
            </p>

            <div className="mt-8 space-y-3.5 text-sm text-slate-200">
              <div className="flex items-center gap-3">
                <Compass className="h-4.5 w-4.5 text-violet-300 shrink-0" />
                <span>Compatibility matching across skills, interests, and availability</span>
              </div>
              <div className="flex items-center gap-3">
                <Users className="h-4.5 w-4.5 text-violet-300 shrink-0" />
                <span>Skill gap analysis that pinpoints the exact teammate role you need</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-4.5 w-4.5 text-violet-300 shrink-0" />
                <span>Realtime team chat, sprint task board, and deadline reminders</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-4 border-t border-white/10 text-xs text-slate-400">
            Stanford · MIT · UC Berkeley · Carnegie Mellon · Georgia Tech
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-6 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-6 flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 p-1">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(null); }}
                className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === 'login' || mode === 'forgot' || mode === 'reset'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(null); }}
                className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create account
              </button>
            </div>

            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {mode === 'login' && 'Sign in to your workspace'}
                {mode === 'signup' && 'Create your student profile'}
                {mode === 'forgot' && 'Reset your password'}
                {mode === 'reset' && 'Enter verification code'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {mode === 'login' && 'Use your college email or jump right in with a demo builder profile.'}
                {mode === 'signup' && 'Start finding hackathon teammates and shipping projects.'}
                {mode === 'forgot' && 'We will generate a one-time 6-digit verification code for your account.'}
                {mode === 'reset' && 'Choose a new password with at least 6 characters.'}
              </p>

              {error && (
                <div role="alert" className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-200">
                  {error}
                </div>
              )}

              {resetPreviewCode && mode === 'reset' && (
                <div className="mt-4 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 px-3.5 py-2.5 text-xs text-violet-900 dark:text-violet-200">
                  Preview reset code: <span className="font-mono font-semibold">{resetPreviewCode}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {mode === 'signup' && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Full name</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Jordan Kim"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">College</label>
                        <input
                          type="text"
                          required
                          value={college}
                          onChange={(e) => setCollege(e.target.value)}
                          placeholder="University"
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Year</label>
                        <select
                          value={year}
                          onChange={(e) => setYear(e.target.value as UserProfile['year'])}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                        >
                          <option value="Freshman">Freshman</option>
                          <option value="Sophomore">Sophomore</option>
                          <option value="Junior">Junior</option>
                          <option value="Senior">Senior</option>
                          <option value="Graduate">Graduate</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Major</label>
                        <input
                          type="text"
                          value={major}
                          onChange={(e) => setMajor(e.target.value)}
                          placeholder="Computer Science"
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Availability</label>
                        <select
                          value={availability}
                          onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                        >
                          <option value="Available">Available</option>
                          <option value="Open to Teams">Open to Teams</option>
                          <option value="Busy">Busy</option>
                        </select>
                      </div>
                    </div>

                    {/* Your Skills Picker */}
                    <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Your skills (used to match you with teammates)
                      </label>
                      {signupSkills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {signupSkills.map((sk) => (
                            <button
                              key={sk.name}
                              type="button"
                              onClick={() => setSignupSkills((prev) => prev.filter((item) => item.name !== sk.name))}
                              className="inline-flex items-center gap-1 rounded-lg border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-rose-300"
                              title="Remove skill"
                            >
                              <span>{sk.name} · {sk.level}</span>
                              <X className="h-3 w-3 text-slate-400" />
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newSkillName}
                          onChange={(e) => setNewSkillName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addSignupSkill(newSkillName);
                            }
                          }}
                          placeholder="Add skill (e.g. Figma)"
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:border-violet-600 focus:outline-none"
                        />
                        <select
                          value={newSkillLevel}
                          onChange={(e) => setNewSkillLevel(e.target.value as SkillLevel)}
                          aria-label="Skill proficiency"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                        >
                          <option value="Beginner">Beginner</option>
                          <option value="Intermediate">Intermediate</option>
                          <option value="Advanced">Advanced</option>
                          <option value="Expert">Expert</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => addSignupSkill(newSkillName)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Quick add:</span>
                        {QUICK_SKILLS.filter((s) => !signupSkills.some((x) => x.name.toLowerCase() === s.toLowerCase()))
                          .slice(0, 5)
                          .map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => addSignupSkill(s, 'Intermediate')}
                              className="font-medium text-violet-600 hover:underline dark:text-violet-400"
                            >
                              +{s}
                            </button>
                          ))}
                      </div>
                    </div>

                    {/* Your Interests Picker */}
                    <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Your interests (combined with skills for teammate matching)
                      </label>
                      {signupInterests.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {signupInterests.map((item) => (
                            <button
                              key={item}
                              type="button"
                              onClick={() => setSignupInterests((prev) => prev.filter((x) => x !== item))}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-rose-300"
                              title="Remove interest"
                            >
                              <span>{item}</span>
                              <X className="h-3 w-3 text-slate-400" />
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newInterestName}
                          onChange={(e) => setNewInterestName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addSignupInterest(newInterestName);
                            }
                          }}
                          placeholder="Add interest (e.g. Climate Tech)"
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:border-violet-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => addSignupInterest(newInterestName)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Quick add:</span>
                        {QUICK_INTERESTS.filter((i) => !signupInterests.some((x) => x.toLowerCase() === i.toLowerCase()))
                          .slice(0, 5)
                          .map((i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => addSignupInterest(i)}
                              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              +{i}
                            </button>
                          ))}
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Email address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                  />
                </div>

                {(mode === 'login' || mode === 'signup') && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Password</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => { setMode('forgot'); setError(null); }}
                          className="text-xs font-medium text-violet-600 hover:text-violet-700 dark:text-violet-400"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                    />
                  </div>
                )}

                {mode === 'reset' && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">6-digit code</label>
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="123456"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">New password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition-colors shadow-sm"
                >
                  <span>
                    {loading
                      ? 'Please wait...'
                      : mode === 'login'
                        ? 'Sign in'
                        : mode === 'signup'
                          ? 'Create account'
                          : mode === 'forgot'
                            ? 'Send reset code'
                            : 'Update password'}
                  </span>
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>

                {(mode === 'forgot' || mode === 'reset') && (
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setError(null); }}
                    className="w-full py-1.5 text-center text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Back to sign in
                  </button>
                )}
              </form>
            </motion.div>

            {/* Quick Demo Student Profiles */}
            {demos.length > 0 && mode === 'login' && (
              <div className="mt-8 border-t border-slate-200 dark:border-slate-800 pt-6">
                <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Or explore instantly with a student demo profile
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {demos.map((acct) => (
                    <button
                      key={acct.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin(acct.id)}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-left hover:border-violet-400 dark:hover:border-violet-600 transition-colors disabled:opacity-60"
                    >
                      <Avatar src={acct.avatarUrl} name={acct.fullName} color={acct.avatarColor} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {acct.fullName}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {acct.college}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
