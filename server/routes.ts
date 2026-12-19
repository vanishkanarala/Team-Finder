import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  applyPasswordReset,
  awardXp,
  createPasswordReset,
  createSession,
  deleteUserAccount,
  getSessionUserId,
  getStore,
  hashPassword,
  makeId,
  persistStore,
  revokeSession,
  sanitizeUser,
  verifyPassword,
} from './store.ts';
import { analyzeProjectSkillGap, computeCompatibility } from './matching.ts';
import { generateMatchInsight, generateSkillGapAdvice } from './ai.ts';
import { realtimeHub } from './realtime.ts';
import type {
  AvailabilityStatus,
  JoinRequest,
  NotificationItem,
  Project,
  SkillItem,
  TaskStatus,
  TeamTask,
  UserProfile,
} from './types.ts';

interface AuthedRequest extends Request {
  userId?: string;
  sessionToken?: string;
}

function isSafeUrl(url: string | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed.length < 350_000;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const userId = getSessionUserId(token);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.userId = userId;
  req.sessionToken = token ?? undefined;
  next();
}

function getCurrentUser(userId: string) {
  return getStore().users.find((u) => u.id === userId) ?? null;
}

function emitNotification(notif: NotificationItem): void {
  realtimeHub.emitToUser(notif.userId, { type: 'notification:created', notification: notif });
}

export function createApiRouter(): Router {
  const router = Router();

  // ---- Health ----
  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---- Demo account list (public non-sensitive cards for quick preview login) ----
  router.get('/auth/demo-accounts', (_req, res) => {
    const demos = getStore()
      .users.filter((u) => u.isDemo)
      .slice(0, 4)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        college: u.college,
        headline: u.headline,
        avatarUrl: u.avatarUrl,
        avatarColor: u.avatarColor,
      }));
    res.json({ accounts: demos });
  });

  // ---- Auth ----
  router.post('/auth/signup', (req, res) => {
    const { fullName, email, password, college, year, major, availability, skills, interests } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
      college?: string;
      year?: UserProfile['year'];
      major?: string;
      availability?: AvailabilityStatus;
      skills?: SkillItem[];
      interests?: string[];
    };

    if (!fullName?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Name, valid email, and a password of at least 6 characters are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const store = getStore();
    if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const validLevels = new Set(['Beginner', 'Intermediate', 'Advanced', 'Expert']);
    const sanitizedSkills: SkillItem[] = Array.isArray(skills)
      ? skills
          .filter((s): s is SkillItem => Boolean(s && typeof s.name === 'string' && s.name.trim()))
          .map((s) => ({
            name: s.name.trim().slice(0, 40),
            level: validLevels.has(s.level) ? s.level : 'Intermediate',
          }))
          .filter((s, idx, arr) => arr.findIndex((x) => x.name.toLowerCase() === s.name.toLowerCase()) === idx)
          .slice(0, 20)
      : [];

    const sanitizedInterests: string[] = Array.isArray(interests)
      ? interests
          .filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
          .map((i) => i.trim().slice(0, 40))
          .filter((i, idx, arr) => arr.findIndex((x) => x.toLowerCase() === i.toLowerCase()) === idx)
          .slice(0, 12)
      : [];

    const palette = ['#7C3AED', '#4F46E5', '#0F172A', '#6D28D9', '#334155'];
    const newUser = {
      id: makeId('u'),
      email: normalizedEmail,
      fullName: fullName.trim().slice(0, 80),
      headline: `${year || 'Sophomore'} · ${major?.trim() || 'Student Builder'}`,
      avatarUrl: '',
      avatarColor: palette[store.users.length % palette.length],
      bio: `Builder at ${college?.trim() || 'University'} exploring hackathons and collaborative projects.`,
      college: college?.trim().slice(0, 100) || 'Stanford University',
      year: year || 'Sophomore',
      major: major?.trim().slice(0, 80) || 'Computer Science',
      skills: sanitizedSkills,
      interests: sanitizedInterests,
      githubUrl: '',
      linkedinUrl: '',
      availability: availability || 'Available',
      xp: 100,
      streakDays: 1,
      achievementIds: [],
      isDemo: false,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);
    store.notifications.unshift({
      id: makeId('notif'),
      userId: newUser.id,
      type: 'achievement',
      title: 'Welcome to TeamFinder',
      body: 'Complete your profile skills and interests to sharpen your AI teammate matches (+100 XP).',
      read: false,
      createdAt: new Date().toISOString(),
    });
    persistStore();

    const token = createSession(newUser.id);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  router.post('/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = getStore().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(user.id);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/auth/demo', (req, res) => {
    const { userId } = req.body as { userId?: string };
    const user = getStore().users.find((u) => u.isDemo && (userId ? u.id === userId : u.id === 'u-aria'));
    if (!user) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }
    const token = createSession(user.id);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    revokeSession(req.sessionToken);
    res.json({ ok: true });
  });

  router.post('/auth/forgot-password', (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Please enter your email address.' });
      return;
    }
    const reset = createPasswordReset(email);
    if (!reset) {
      res.status(404).json({ error: 'No account found with that email address.' });
      return;
    }
    // Returned directly in preview mode since SMTP is not configured
    res.json({
      message: 'A 6-digit reset code has been generated and expires in 15 minutes.',
      previewCode: reset.code,
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const { email, code, newPassword } = req.body as {
      email?: string;
      code?: string;
      newPassword?: string;
    };
    if (!email?.trim() || !code?.trim() || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Email, 6-digit code, and new password (6+ chars) are required.' });
      return;
    }
    const ok = applyPasswordReset(email, code, newPassword);
    if (!ok) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }
    res.json({ ok: true, message: 'Password updated. You can now sign in.' });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = getCurrentUser(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  // ---- Profile update ----
  router.put('/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = getCurrentUser(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = req.body as Partial<UserProfile>;
    if (body.avatarUrl !== undefined && !isSafeUrl(body.avatarUrl)) {
      res.status(400).json({ error: 'Invalid avatar URL or unsupported image format.' });
      return;
    }
    if (body.githubUrl !== undefined && !isSafeUrl(body.githubUrl)) {
      res.status(400).json({ error: 'GitHub link must be a valid http(s) URL.' });
      return;
    }
    if (body.linkedinUrl !== undefined && !isSafeUrl(body.linkedinUrl)) {
      res.status(400).json({ error: 'LinkedIn link must be a valid http(s) URL.' });
      return;
    }
    if (body.portfolioUrl !== undefined && !isSafeUrl(body.portfolioUrl)) {
      res.status(400).json({ error: 'Portfolio link must be a valid http(s) URL.' });
      return;
    }

    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      user.fullName = body.fullName.trim().slice(0, 80);
    }
    if (typeof body.headline === 'string') user.headline = body.headline.trim().slice(0, 120);
    if (typeof body.bio === 'string') user.bio = body.bio.trim().slice(0, 600);
    if (typeof body.college === 'string' && body.college.trim()) user.college = body.college.trim().slice(0, 100);
    if (typeof body.major === 'string') user.major = body.major.trim().slice(0, 80);
    if (body.year && ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Graduate'].includes(body.year)) {
      user.year = body.year;
    }
    if (body.availability && ['Available', 'Open to Teams', 'Busy'].includes(body.availability)) {
      user.availability = body.availability;
    }
    if (body.avatarUrl !== undefined) user.avatarUrl = body.avatarUrl.trim();
    if (body.githubUrl !== undefined) user.githubUrl = body.githubUrl.trim();
    if (body.linkedinUrl !== undefined) user.linkedinUrl = body.linkedinUrl.trim();
    if (body.portfolioUrl !== undefined) user.portfolioUrl = body.portfolioUrl.trim();

    if (Array.isArray(body.skills)) {
      const validLevels = new Set(['Beginner', 'Intermediate', 'Advanced', 'Expert']);
      user.skills = body.skills
        .filter((s): s is SkillItem => Boolean(s && typeof s.name === 'string' && s.name.trim()))
        .map((s) => ({
          name: s.name.trim().slice(0, 40),
          level: validLevels.has(s.level) ? s.level : 'Intermediate',
        }))
        .slice(0, 20);
    }

    if (Array.isArray(body.interests)) {
      user.interests = body.interests
        .filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
        .map((i) => i.trim().slice(0, 40))
        .slice(0, 12);
    }

    persistStore();
    res.json({ user: sanitizeUser(user) });
  });

  // ---- Account deletion ----
  // Primary endpoint uses POST so reverse proxies never drop the confirmation/password body.
  const handleDeleteAccount = (req: AuthedRequest, res: Response) => {
    try {
      const user = getCurrentUser(req.userId!);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { password, confirmation } = body as {
        password?: unknown;
        confirmation?: unknown;
      };

      if (typeof confirmation !== 'string' || confirmation.trim().toUpperCase() !== 'DELETE') {
        res.status(400).json({ error: 'Please type DELETE to confirm permanent account deletion.' });
        return;
      }

      if (!user.isDemo) {
        if (typeof password !== 'string' || !password) {
          res.status(400).json({ error: 'Please enter your current password to delete your account.' });
          return;
        }
        if (!verifyPassword(password, user.passwordHash)) {
          res.status(403).json({ error: 'Incorrect password. Your account was not deleted.' });
          return;
        }
      }

      const deleted = deleteUserAccount(user.id);
      if (!deleted) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      realtimeHub.disconnectUser(user.id);
      res.json({ ok: true });
    } catch (err) {
      console.error('Failed to delete account:', err);
      res.status(500).json({ error: 'Unable to delete account right now. Please try again.' });
    }
  };

  router.post('/profile/delete', requireAuth, handleDeleteAccount);
  router.delete('/profile', requireAuth, handleDeleteAccount);

  // ---- Students & Matching ----
  router.get('/students', requireAuth, (req: AuthedRequest, res) => {
    const viewer = getCurrentUser(req.userId!);
    if (!viewer) {
      res.status(404).json({ error: 'Viewer not found.' });
      return;
    }
    const safeViewer = sanitizeUser(viewer);
    const { q, skill, college, year, interest, availability, matchMode } = req.query as Record<string, string | undefined>;
    const resolvedMode =
      matchMode === 'shared' ? 'shared' : matchMode === 'interests' ? 'interests' : 'complementary';
    const store = getStore();
    const onlineSet = new Set(realtimeHub.getOnlineUserIds());

    const results = store.users
      .filter((u) => u.id !== viewer.id)
      .map((u) => {
        const student = sanitizeUser(u);
        const match = computeCompatibility(safeViewer, student, resolvedMode);
        return { student, match, isOnline: onlineSet.has(student.id) };
      })
      .filter(({ student }) => {
        if (q?.trim()) {
          const needle = q.trim().toLowerCase();
          const hit =
            student.fullName.toLowerCase().includes(needle) ||
            student.headline.toLowerCase().includes(needle) ||
            student.college.toLowerCase().includes(needle) ||
            student.major.toLowerCase().includes(needle) ||
            student.skills.some((s) => s.name.toLowerCase().includes(needle)) ||
            student.interests.some((i) => i.toLowerCase().includes(needle));
          if (!hit) return false;
        }
        if (skill?.trim() && skill !== 'All') {
          if (!student.skills.some((s) => s.name.toLowerCase() === skill.trim().toLowerCase())) return false;
        }
        if (college?.trim() && college !== 'All') {
          if (student.college.toLowerCase() !== college.trim().toLowerCase()) return false;
        }
        if (year?.trim() && year !== 'All') {
          if (student.year !== year) return false;
        }
        if (interest?.trim() && interest !== 'All') {
          if (!student.interests.some((i) => i.toLowerCase() === interest.trim().toLowerCase())) return false;
        }
        if (availability?.trim() && availability !== 'All') {
          if (student.availability !== availability) return false;
        }
        return true;
      })
      .sort((a, b) => b.match.score - a.match.score);

    const colleges = Array.from(new Set(store.users.map((u) => u.college))).sort();
    const skills = Array.from(new Set(store.users.flatMap((u) => u.skills.map((s) => s.name)))).sort();
    const interests = Array.from(new Set(store.users.flatMap((u) => u.interests))).sort();

    res.json({ students: results, facets: { colleges, skills, interests } });
  });

  router.get('/students/:id/portfolio', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const viewer = getCurrentUser(req.userId!);
    const safeTarget = sanitizeUser(target);
    const projects = store.projects.filter((p) => p.memberIds.includes(target.id) || p.ownerId === target.id);
    const achievements = store.achievements.map((a) => ({
      ...a,
      unlocked: target.achievementIds.includes(a.id),
    }));
    const xpHistory = store.xpEvents.filter((e) => e.userId === target.id).slice(0, 12);
    const match = viewer && viewer.id !== target.id ? computeCompatibility(sanitizeUser(viewer), safeTarget) : null;

    res.json({ student: safeTarget, projects, achievements, xpHistory, match });
  });

  // ---- Dashboard aggregate ----
  router.get('/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const viewer = getCurrentUser(req.userId!);
    if (!viewer) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const store = getStore();
    const safeViewer = sanitizeUser(viewer);
    const onlineSet = new Set(realtimeHub.getOnlineUserIds());

    const topMatches = store.users
      .filter((u) => u.id !== viewer.id)
      .map((u) => {
        const student = sanitizeUser(u);
        return {
          student,
          match: computeCompatibility(safeViewer, student),
          isOnline: onlineSet.has(u.id),
        };
      })
      .sort((a, b) => b.match.score - a.match.score)
      .slice(0, 4);

    const myProjects = store.projects.filter((p) => p.memberIds.includes(viewer.id) || p.ownerId === viewer.id);
    const ownedIds = new Set(store.projects.filter((p) => p.ownerId === viewer.id).map((p) => p.id));
    const pendingRequestsCount = store.joinRequests.filter(
      (r) => ownedIds.has(r.projectId) && r.status === 'pending'
    ).length;

    const myTasks = store.tasks
      .filter((t) => myProjects.some((p) => p.id === t.projectId) && t.status !== 'done')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5)
      .map((t) => ({
        ...t,
        projectTitle: myProjects.find((p) => p.id === t.projectId)?.title ?? 'Project',
      }));

    const unreadNotifications = store.notifications.filter((n) => n.userId === viewer.id && !n.read).length;

    res.json({
      stats: {
        activeTeams: myProjects.length,
        pendingRequests: pendingRequestsCount,
        unreadNotifications,
        xp: viewer.xp,
        streakDays: viewer.streakDays,
        badgesUnlocked: viewer.achievementIds.length,
      },
      topMatches,
      myProjects,
      upcomingTasks: myTasks,
      savedHackathons: store.hackathons.filter((h) =>
        store.savedHackathons.some((s) => s.userId === viewer.id && s.hackathonId === h.id)
      ),
    });
  });

  // ---- Projects & Join Requests ----
  router.get('/projects', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const { hackathonId, category, status, mine } = req.query as Record<string, string | undefined>;
    const usersById = new Map(store.users.map((u) => [u.id, sanitizeUser(u)]));

    const list = store.projects
      .filter((p) => {
        if (hackathonId && p.hackathonId !== hackathonId) return false;
        if (category && category !== 'All' && p.category !== category) return false;
        if (status && status !== 'All' && p.status !== status) return false;
        if (mine === 'true' && !p.memberIds.includes(req.userId!) && p.ownerId !== req.userId!) return false;
        return true;
      })
      .map((p) => {
        const requests = store.joinRequests
          .filter((r) => r.projectId === p.id)
          .map((r) => ({ ...r, applicant: usersById.get(r.applicantId) }));
        const myRequest = store.joinRequests.find((r) => r.projectId === p.id && r.applicantId === req.userId!);
        const hackathon = p.hackathonId ? store.hackathons.find((h) => h.id === p.hackathonId) : undefined;
        return {
          ...p,
          owner: usersById.get(p.ownerId),
          members: p.memberIds.map((id) => usersById.get(id)).filter(Boolean),
          hackathonTitle: hackathon?.title,
          myRequestStatus: myRequest?.status ?? null,
          pendingRequestsCount: requests.filter((r) => r.status === 'pending').length,
          joinRequests: p.ownerId === req.userId! ? requests : requests.filter((r) => r.applicantId === req.userId!),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ projects: list });
  });

  router.post('/projects', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as {
      title?: string;
      summary?: string;
      description?: string;
      techStack?: string[];
      category?: Project['category'];
      deadline?: string;
      hackathonId?: string;
      repoUrl?: string;
      roles?: Array<{ title: string; requiredSkills: string[]; slots?: number }>;
    };

    if (!body.title?.trim() || !body.description?.trim() || !body.deadline) {
      res.status(400).json({ error: 'Project title, description, and deadline are required.' });
      return;
    }
    if (body.repoUrl && !isSafeUrl(body.repoUrl)) {
      res.status(400).json({ error: 'Repository link must be a valid http(s) URL.' });
      return;
    }

    const store = getStore();
    const project: Project = {
      id: makeId('proj'),
      ownerId: req.userId!,
      title: body.title.trim().slice(0, 90),
      summary: (body.summary?.trim() || body.description.trim().slice(0, 110)).slice(0, 140),
      description: body.description.trim().slice(0, 1500),
      techStack: Array.isArray(body.techStack)
        ? body.techStack.map((s) => String(s).trim()).filter(Boolean).slice(0, 15)
        : [],
      category: body.category || 'AI & ML',
      deadline: body.deadline,
      status: 'Recruiting',
      hackathonId: body.hackathonId || undefined,
      repoUrl: body.repoUrl?.trim() || undefined,
      memberIds: [req.userId!],
      roles: Array.isArray(body.roles)
        ? body.roles
            .filter((r) => r && r.title?.trim())
            .map((r) => ({
              id: makeId('role'),
              title: r.title.trim().slice(0, 60),
              requiredSkills: Array.isArray(r.requiredSkills)
                ? r.requiredSkills.map((s) => String(s).trim()).filter(Boolean)
                : [],
              slots: Math.max(1, Math.min(5, Number(r.slots) || 1)),
              filledBy: [],
            }))
        : [],
      createdAt: new Date().toISOString(),
    };

    store.projects.unshift(project);
    const unlockedNotifs = awardXp(req.userId!, 150, `Launched project "${project.title}"`, 'ach-first-project');
    persistStore();
    unlockedNotifs.forEach(emitNotification);

    res.status(201).json({ project });
  });

  router.post('/projects/:id/apply', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.memberIds.includes(req.userId!)) {
      res.status(400).json({ error: 'You are already a member of this team.' });
      return;
    }
    const { roleId, message } = req.body as { roleId?: string; message?: string };
    const role = project.roles.find((r) => r.id === roleId);
    if (!role) {
      res.status(400).json({ error: 'Please select a valid open role.' });
      return;
    }
    if (!message?.trim() || message.trim().length < 8) {
      res.status(400).json({ error: 'Please write a short intro message (at least 8 characters).' });
      return;
    }
    const existing = store.joinRequests.find(
      (r) => r.projectId === project.id && r.applicantId === req.userId! && r.status === 'pending'
    );
    if (existing) {
      res.status(409).json({ error: 'You already have a pending request for this project.' });
      return;
    }

    const applicant = getCurrentUser(req.userId!);
    const joinReq: JoinRequest = {
      id: makeId('req'),
      projectId: project.id,
      roleId: role.id,
      roleTitle: role.title,
      applicantId: req.userId!,
      message: message.trim().slice(0, 500),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.joinRequests.unshift(joinReq);

    const notif: NotificationItem = {
      id: makeId('notif'),
      userId: project.ownerId,
      type: 'join_request',
      title: `New join request for ${project.title}`,
      body: `${applicant?.fullName || 'A student'} applied for ${role.title}.`,
      relatedProjectId: project.id,
      relatedUserId: req.userId!,
      read: false,
      createdAt: new Date().toISOString(),
    };
    store.notifications.unshift(notif);
    persistStore();
    emitNotification(notif);

    res.status(201).json({ request: joinReq });
  });

  router.post('/projects/:id/requests/:requestId/respond', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.ownerId !== req.userId!) {
      res.status(403).json({ error: 'Only the project owner can respond to join requests.' });
      return;
    }
    const joinReq = store.joinRequests.find((r) => r.id === req.params.requestId && r.projectId === project.id);
    if (!joinReq || joinReq.status !== 'pending') {
      res.status(404).json({ error: 'Pending join request not found.' });
      return;
    }

    const { decision } = req.body as { decision?: 'accept' | 'reject' };
    if (decision !== 'accept' && decision !== 'reject') {
      res.status(400).json({ error: 'Decision must be accept or reject.' });
      return;
    }

    joinReq.status = decision === 'accept' ? 'accepted' : 'rejected';
    joinReq.respondedAt = new Date().toISOString();

    if (decision === 'accept') {
      if (!project.memberIds.includes(joinReq.applicantId)) {
        project.memberIds.push(joinReq.applicantId);
      }
      const role = project.roles.find((r) => r.id === joinReq.roleId);
      if (role && !role.filledBy.includes(joinReq.applicantId)) {
        role.filledBy.push(joinReq.applicantId);
      }
      // System welcome message inside workspace chat
      const applicant = getCurrentUser(joinReq.applicantId);
      const welcomeMsg = {
        id: makeId('msg'),
        projectId: project.id,
        senderId: project.ownerId,
        content: `Welcome to the team, ${applicant?.fullName || 'builder'}! You joined as ${joinReq.roleTitle}.`,
        createdAt: new Date().toISOString(),
      };
      store.messages.push(welcomeMsg);
      realtimeHub.broadcastToRoom(project.id, { type: 'message:created', projectId: project.id, message: welcomeMsg });

      const ownerAch = awardXp(project.ownerId, 60, `Welcomed ${applicant?.fullName || 'a teammate'} to ${project.title}`, 'ach-team-builder');
      const memberAch = awardXp(joinReq.applicantId, 90, `Joined ${project.title} as ${joinReq.roleTitle}`, 'ach-skill-gap-hero');
      ownerAch.forEach(emitNotification);
      memberAch.forEach(emitNotification);
    }

    const notif: NotificationItem = {
      id: makeId('notif'),
      userId: joinReq.applicantId,
      type: decision === 'accept' ? 'request_accepted' : 'request_rejected',
      title: decision === 'accept' ? `Accepted into ${project.title}` : `Update on ${project.title}`,
      body:
        decision === 'accept'
          ? `Your application for ${joinReq.roleTitle} was accepted. Team workspace is now unlocked!`
          : `Your application for ${joinReq.roleTitle} was declined by the team owner.`,
      relatedProjectId: project.id,
      read: false,
      createdAt: new Date().toISOString(),
    };
    store.notifications.unshift(notif);
    persistStore();
    emitNotification(notif);

    res.json({ request: joinReq, project });
  });

  router.get('/projects/:id/skill-gap', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const viewer = getCurrentUser(req.userId!);
    const analysis = analyzeProjectSkillGap(
      project,
      store.users.map(sanitizeUser),
      viewer ? sanitizeUser(viewer) : undefined
    );
    res.json({ analysis });
  });

  // ---- Hackathons ----
  router.get('/hackathons', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const { q, mode, theme, saved } = req.query as Record<string, string | undefined>;
    const savedSet = new Set(
      store.savedHackathons.filter((s) => s.userId === req.userId!).map((s) => s.hackathonId)
    );

    const list = store.hackathons
      .filter((h) => {
        if (q?.trim()) {
          const needle = q.trim().toLowerCase();
          const hit =
            h.title.toLowerCase().includes(needle) ||
            h.organizer.toLowerCase().includes(needle) ||
            h.description.toLowerCase().includes(needle) ||
            h.themes.some((t) => t.toLowerCase().includes(needle));
          if (!hit) return false;
        }
        if (mode && mode !== 'All' && h.mode !== mode) return false;
        if (theme && theme !== 'All' && !h.themes.includes(theme)) return false;
        if (saved === 'true' && !savedSet.has(h.id)) return false;
        return true;
      })
      .map((h) => ({
        ...h,
        isSaved: savedSet.has(h.id),
        activeProjectsCount: store.projects.filter((p) => p.hackathonId === h.id).length,
      }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const themes = Array.from(new Set(store.hackathons.flatMap((h) => h.themes))).sort();
    res.json({ hackathons: list, themes });
  });

  router.post('/hackathons/:id/toggle-save', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const hackathon = store.hackathons.find((h) => h.id === req.params.id);
    if (!hackathon) {
      res.status(404).json({ error: 'Hackathon not found.' });
      return;
    }
    const idx = store.savedHackathons.findIndex(
      (s) => s.userId === req.userId! && s.hackathonId === hackathon.id
    );
    let saved = false;
    if (idx >= 0) {
      store.savedHackathons.splice(idx, 1);
      saved = false;
    } else {
      store.savedHackathons.push({
        userId: req.userId!,
        hackathonId: hackathon.id,
        createdAt: new Date().toISOString(),
      });
      saved = true;
    }
    persistStore();
    res.json({ hackathonId: hackathon.id, isSaved: saved });
  });

  // ---- Workspace (Chat, Tasks, Members) ----
  router.get('/workspace/:projectId', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project workspace not found.' });
      return;
    }
    if (!project.memberIds.includes(req.userId!) && project.ownerId !== req.userId!) {
      res.status(403).json({ error: 'You must join this team to access its workspace.' });
      return;
    }

    const usersById = new Map(store.users.map((u) => [u.id, sanitizeUser(u)]));
    const onlineSet = new Set(realtimeHub.getOnlineUserIds());
    const members = project.memberIds
      .map((id) => {
        const u = usersById.get(id);
        return u ? { ...u, isOwner: id === project.ownerId, isOnline: onlineSet.has(id) } : null;
      })
      .filter(Boolean);

    const messages = store.messages
      .filter((m) => m.projectId === project.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => ({ ...m, sender: usersById.get(m.senderId) }));

    const tasks = store.tasks
      .filter((t) => t.projectId === project.id)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    res.json({ project, members, messages, tasks });
  });

  router.post('/workspace/:projectId/messages', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project || (!project.memberIds.includes(req.userId!) && project.ownerId !== req.userId!)) {
      res.status(403).json({ error: 'Access denied to this workspace.' });
      return;
    }
    const { content } = req.body as { content?: string };
    if (!content?.trim()) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const sender = getCurrentUser(req.userId!);
    const message = {
      id: makeId('msg'),
      projectId: project.id,
      senderId: req.userId!,
      content: content.trim().slice(0, 1200),
      createdAt: new Date().toISOString(),
    };
    store.messages.push(message);

    // Notify other team members
    for (const memberId of project.memberIds) {
      if (memberId === req.userId!) continue;
      const notif: NotificationItem = {
        id: makeId('notif'),
        userId: memberId,
        type: 'message',
        title: `${sender?.fullName || 'Teammate'} in ${project.title}`,
        body: message.content.slice(0, 110),
        relatedProjectId: project.id,
        relatedUserId: req.userId!,
        read: false,
        createdAt: new Date().toISOString(),
      };
      store.notifications.unshift(notif);
      emitNotification(notif);
    }

    persistStore();
    const enriched = { ...message, sender: sender ? sanitizeUser(sender) : undefined };
    realtimeHub.broadcastToRoom(project.id, { type: 'message:created', projectId: project.id, message: enriched });
    res.status(201).json({ message: enriched });
  });

  router.post('/workspace/:projectId/tasks', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project || (!project.memberIds.includes(req.userId!) && project.ownerId !== req.userId!)) {
      res.status(403).json({ error: 'Access denied to this workspace.' });
      return;
    }
    const { title, description, status, priority, assigneeId, dueDate } = req.body as {
      title?: string;
      description?: string;
      status?: TaskStatus;
      priority?: TeamTask['priority'];
      assigneeId?: string | null;
      dueDate?: string;
    };
    if (!title?.trim() || !dueDate) {
      res.status(400).json({ error: 'Task title and due date are required.' });
      return;
    }

    const validAssignee = assigneeId && project.memberIds.includes(assigneeId) ? assigneeId : null;
    const task: TeamTask = {
      id: makeId('task'),
      projectId: project.id,
      title: title.trim().slice(0, 100),
      description: (description || '').trim().slice(0, 400),
      status: status && ['todo', 'in_progress', 'done'].includes(status) ? status : 'todo',
      priority: priority && ['low', 'medium', 'high'].includes(priority) ? priority : 'medium',
      assigneeId: validAssignee,
      dueDate,
      createdBy: req.userId!,
      createdAt: new Date().toISOString(),
    };
    store.tasks.push(task);

    if (validAssignee && validAssignee !== req.userId!) {
      const notif: NotificationItem = {
        id: makeId('notif'),
        userId: validAssignee,
        type: 'task_assigned',
        title: `New task in ${project.title}`,
        body: `Assigned: "${task.title}" (due ${task.dueDate}).`,
        relatedProjectId: project.id,
        relatedUserId: req.userId!,
        read: false,
        createdAt: new Date().toISOString(),
      };
      store.notifications.unshift(notif);
      emitNotification(notif);
    }

    persistStore();
    realtimeHub.broadcastToRoom(project.id, { type: 'task:created', projectId: project.id, task });
    res.status(201).json({ task });
  });

  router.patch('/workspace/:projectId/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project || (!project.memberIds.includes(req.userId!) && project.ownerId !== req.userId!)) {
      res.status(403).json({ error: 'Access denied to this workspace.' });
      return;
    }
    const task = store.tasks.find((t) => t.id === req.params.taskId && t.projectId === project.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const prevStatus = task.status;
    const prevAssignee = task.assigneeId;
    const { status, assigneeId, title, description, priority, dueDate } = req.body as Partial<TeamTask>;

    if (status && ['todo', 'in_progress', 'done'].includes(status)) task.status = status;
    if (priority && ['low', 'medium', 'high'].includes(priority)) task.priority = priority;
    if (typeof title === 'string' && title.trim()) task.title = title.trim().slice(0, 100);
    if (typeof description === 'string') task.description = description.trim().slice(0, 400);
    if (typeof dueDate === 'string' && dueDate) task.dueDate = dueDate;
    if (assigneeId !== undefined) {
      task.assigneeId = assigneeId && project.memberIds.includes(assigneeId) ? assigneeId : null;
    }

    if (task.assigneeId && task.assigneeId !== prevAssignee && task.assigneeId !== req.userId!) {
      const notif: NotificationItem = {
        id: makeId('notif'),
        userId: task.assigneeId,
        type: 'task_assigned',
        title: `Task assigned in ${project.title}`,
        body: `"${task.title}" is now assigned to you (due ${task.dueDate}).`,
        relatedProjectId: project.id,
        read: false,
        createdAt: new Date().toISOString(),
      };
      store.notifications.unshift(notif);
      emitNotification(notif);
    }

    // Reward XP when moving a task into Done
    if (prevStatus !== 'done' && task.status === 'done') {
      const earner = task.assigneeId || req.userId!;
      const unlocked = awardXp(earner, 35, `Completed "${task.title}"`);
      unlocked.forEach(emitNotification);
    }

    persistStore();
    realtimeHub.broadcastToRoom(project.id, { type: 'task:updated', projectId: project.id, task });
    res.json({ task });
  });

  router.delete('/workspace/:projectId/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project || (!project.memberIds.includes(req.userId!) && project.ownerId !== req.userId!)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const idx = store.tasks.findIndex((t) => t.id === req.params.taskId && t.projectId === project.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const [removed] = store.tasks.splice(idx, 1);
    persistStore();
    realtimeHub.broadcastToRoom(project.id, { type: 'task:deleted', projectId: project.id, taskId: removed.id });
    res.json({ ok: true });
  });

  router.post('/workspace/:projectId/tasks/:taskId/remind', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project || (!project.memberIds.includes(req.userId!) && project.ownerId !== req.userId!)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const task = store.tasks.find((t) => t.id === req.params.taskId && t.projectId === project.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const targetId = task.assigneeId || project.ownerId;
    const notif: NotificationItem = {
      id: makeId('notif'),
      userId: targetId,
      type: 'deadline_reminder',
      title: `Deadline reminder · ${project.title}`,
      body: `"${task.title}" is due on ${task.dueDate}.`,
      relatedProjectId: project.id,
      read: false,
      createdAt: new Date().toISOString(),
    };
    task.reminderSent = true;
    store.notifications.unshift(notif);
    persistStore();
    emitNotification(notif);
    res.json({ ok: true, notification: notif });
  });

  // ---- Leaderboard ----
  router.get('/leaderboard', requireAuth, (req: AuthedRequest, res) => {
    const store = getStore();
    const { scope, college } = req.query as { scope?: string; college?: string };
    const viewer = getCurrentUser(req.userId!);
    const filterCollege = scope === 'college' ? (college || viewer?.college || '') : '';

    const ranked = store.users
      .filter((u) => !filterCollege || u.college.toLowerCase() === filterCollege.toLowerCase())
      .map((u) => {
        const projectsCount = store.projects.filter((p) => p.memberIds.includes(u.id)).length;
        return {
          ...sanitizeUser(u),
          projectsCount,
          badgesCount: u.achievementIds.length,
        };
      })
      .sort((a, b) => b.xp - a.xp)
      .map((u, idx) => ({ ...u, rank: idx + 1 }));

    const colleges = Array.from(new Set(store.users.map((u) => u.college))).sort();
    res.json({ leaderboard: ranked, colleges, viewerCollege: viewer?.college });
  });

  // ---- Notifications ----
  router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
    const list = getStore()
      .notifications.filter((n) => n.userId === req.userId!)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
    res.json({ notifications: list, unreadCount: list.filter((n) => !n.read).length });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const notif = getStore().notifications.find((n) => n.id === req.params.id && n.userId === req.userId!);
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    notif.read = true;
    persistStore();
    res.json({ notification: notif });
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    for (const n of getStore().notifications) {
      if (n.userId === req.userId!) n.read = true;
    }
    persistStore();
    res.json({ ok: true });
  });

  // ---- Gemini AI Endpoints ----
  router.post('/ai/match-insight', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { candidateId } = req.body as { candidateId?: string };
      const viewer = getCurrentUser(req.userId!);
      const candidate = getStore().users.find((u) => u.id === candidateId);
      if (!viewer || !candidate) {
        res.status(404).json({ error: 'Student profile not found.' });
        return;
      }
      const match = computeCompatibility(sanitizeUser(viewer), sanitizeUser(candidate));
      const insight = await generateMatchInsight(sanitizeUser(viewer), sanitizeUser(candidate), match.score);
      res.json({ insight, match });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate AI match insight right now.';
      res.status(502).json({ error: message });
    }
  });

  router.post('/ai/skill-gap-advice', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { projectId } = req.body as { projectId?: string };
      const store = getStore();
      const project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      const viewer = getCurrentUser(req.userId!);
      const gap = analyzeProjectSkillGap(
        project,
        store.users.map(sanitizeUser),
        viewer ? sanitizeUser(viewer) : undefined
      );
      const advice = await generateSkillGapAdvice(project, gap);
      res.json({ advice });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate AI skill-gap advice right now.';
      res.status(502).json({ error: message });
    }
  });

  return router;
}
