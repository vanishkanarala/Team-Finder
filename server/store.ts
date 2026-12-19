import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSchema, NotificationItem, StoredUserRecord, UserProfile } from './types.ts';
import { createInitialSeed, hashPassword, verifyPassword } from './seed.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SESSIONS_PATH = path.join(DATA_DIR, 'sessions.json');

let db: DatabaseSchema;
const sessions = new Map<string, { userId: string; expiresAt: number }>();
const resetCodes = new Map<string, { email: string; code: string; expiresAt: number }>();

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function loadSessions(): void {
  sessions.clear();
  if (!fs.existsSync(SESSIONS_PATH)) return;
  try {
    const raw = fs.readFileSync(SESSIONS_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, { userId: string; expiresAt: number }>;
    const now = Date.now();
    for (const [tokenHash, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.userId === 'string' && typeof entry.expiresAt === 'number' && entry.expiresAt > now) {
        sessions.set(tokenHash, entry);
      }
    }
  } catch (err) {
    console.error('Failed to read existing sessions:', err);
  }
}

function persistSessions(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, { userId: string; expiresAt: number }> = {};
    const now = Date.now();
    for (const [tokenHash, entry] of sessions.entries()) {
      if (entry.expiresAt > now) {
        obj[tokenHash] = entry;
      }
    }
    const tmp = `${SESSIONS_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj), 'utf-8');
    fs.renameSync(tmp, SESSIONS_PATH);
  } catch (err) {
    console.error('Failed to persist sessions:', err);
  }
}

export function sanitizeUser(record: StoredUserRecord): UserProfile {
  const { passwordHash: _ignored, ...safe } = record;
  return safe;
}

export function initStore(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  loadSessions();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      db = JSON.parse(raw) as DatabaseSchema;
      return db;
    } catch (err) {
      console.error('Failed to read existing store, re-seeding:', err);
    }
  }
  db = createInitialSeed();
  persistStore();
  return db;
}

export function getStore(): DatabaseSchema {
  if (!db) {
    initStore();
  }
  return db;
}

export function persistStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function createSession(userId: string): string {
  const token = crypto.randomBytes(24).toString('base64url');
  sessions.set(hashSessionToken(token), { userId, expiresAt: Date.now() + 7 * 24 * 3600 * 1000 });
  persistSessions();
  return token;
}

export function getSessionUserId(token: string | undefined | null): string | null {
  if (!token) return null;
  const key = hashSessionToken(token);
  const session = sessions.get(key);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(key);
    persistSessions();
    return null;
  }
  return session.userId;
}

export function revokeSession(token: string | undefined | null): void {
  if (!token) return;
  if (sessions.delete(hashSessionToken(token))) {
    persistSessions();
  }
}

export function revokeAllSessionsForUser(userId: string): void {
  let changed = false;
  for (const [tokenHash, session] of sessions.entries()) {
    if (session.userId === userId) {
      sessions.delete(tokenHash);
      changed = true;
    }
  }
  if (changed) {
    persistSessions();
  }
}

export function deleteUserAccount(userId: string): boolean {
  const store = getStore();
  if (!Array.isArray(store.users)) return false;
  const userIdx = store.users.findIndex((u) => u.id === userId);
  if (userIdx === -1) return false;

  const [removedUser] = store.users.splice(userIdx, 1);
  const removedProjectIds = new Set<string>();

  // Transfer ownership of shared projects; remove solo projects owned by this user
  store.projects = (store.projects || []).filter((project) => {
    const memberIds = Array.isArray(project.memberIds) ? project.memberIds : [];
    project.memberIds = memberIds.filter((id) => id !== userId);
    if (Array.isArray(project.roles)) {
      for (const role of project.roles) {
        role.filledBy = Array.isArray(role.filledBy)
          ? role.filledBy.filter((id) => id !== userId)
          : [];
      }
    }
    if (project.ownerId === userId) {
      if (project.memberIds.length > 0) {
        project.ownerId = project.memberIds[0];
        return true;
      }
      removedProjectIds.add(project.id);
      return false;
    }
    return true;
  });

  // Cascade cleanup across dependent collections
  store.joinRequests = (store.joinRequests || []).filter(
    (r) => r.applicantId !== userId && !removedProjectIds.has(r.projectId)
  );
  store.messages = (store.messages || []).filter(
    (m) => m.senderId !== userId && !removedProjectIds.has(m.projectId)
  );
  store.tasks = (store.tasks || [])
    .filter((t) => !removedProjectIds.has(t.projectId))
    .map((t) => ({
      ...t,
      assigneeId: t.assigneeId === userId ? null : t.assigneeId,
    }));
  store.savedHackathons = (store.savedHackathons || []).filter((s) => s.userId !== userId);
  store.notifications = (store.notifications || []).filter(
    (n) =>
      n.userId !== userId &&
      n.relatedUserId !== userId &&
      !(n.relatedProjectId && removedProjectIds.has(n.relatedProjectId))
  );
  store.xpEvents = (store.xpEvents || []).filter((e) => e.userId !== userId);

  if (removedUser && typeof removedUser.email === 'string') {
    resetCodes.delete(removedUser.email.trim().toLowerCase());
  }
  revokeAllSessionsForUser(userId);
  persistStore();
  return true;
}

export function createPasswordReset(email: string): { code: string; expiresAt: number } | null {
  const normalized = email.trim().toLowerCase();
  const user = getStore().users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) return null;
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = Date.now() + 15 * 60 * 1000;
  resetCodes.set(normalized, { email: normalized, code, expiresAt });
  return { code, expiresAt };
}

export function applyPasswordReset(email: string, code: string, newPassword: string): boolean {
  const normalized = email.trim().toLowerCase();
  const entry = resetCodes.get(normalized);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    resetCodes.delete(normalized);
    return false;
  }
  if (entry.code !== code.trim()) return false;
  const user = getStore().users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) return false;
  user.passwordHash = hashPassword(newPassword);
  resetCodes.delete(normalized);
  persistStore();
  return true;
}

export function awardXp(userId: string, amount: number, reason: string, achievementId?: string): NotificationItem[] {
  const store = getStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return [];

  const createdNotifications: NotificationItem[] = [];
  user.xp += amount;
  store.xpEvents.unshift({
    id: makeId('xp'),
    userId,
    amount,
    reason,
    createdAt: new Date().toISOString(),
  });

  if (achievementId && !user.achievementIds.includes(achievementId)) {
    const ach = store.achievements.find((a) => a.id === achievementId);
    if (ach) {
      user.achievementIds.push(achievementId);
      user.xp += ach.xpReward;
      const notif: NotificationItem = {
        id: makeId('notif'),
        userId,
        type: 'achievement',
        title: `Unlocked badge: ${ach.title}`,
        body: `${ach.description} (+${ach.xpReward} XP)`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      store.notifications.unshift(notif);
      createdNotifications.push(notif);
    }
  }

  if (user.xp >= 1000 && !user.achievementIds.includes('ach-top-builder')) {
    const ach = store.achievements.find((a) => a.id === 'ach-top-builder');
    if (ach) {
      user.achievementIds.push('ach-top-builder');
      const notif: NotificationItem = {
        id: makeId('notif'),
        userId,
        type: 'achievement',
        title: `Unlocked badge: ${ach.title}`,
        body: ach.description,
        read: false,
        createdAt: new Date().toISOString(),
      };
      store.notifications.unshift(notif);
      createdNotifications.push(notif);
    }
  }

  persistStore();
  return createdNotifications;
}

export { hashPassword, verifyPassword };
