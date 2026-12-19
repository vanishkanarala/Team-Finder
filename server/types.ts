export type AvailabilityStatus = 'Available' | 'Open to Teams' | 'Busy';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type NotificationType =
  | 'join_request'
  | 'request_accepted'
  | 'request_rejected'
  | 'message'
  | 'task_assigned'
  | 'deadline_reminder'
  | 'achievement';

export interface SkillItem {
  name: string;
  level: SkillLevel;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: 'trophy' | 'rocket' | 'users' | 'zap' | 'star' | 'target' | 'award' | 'flame';
  xpReward: number;
  category: 'collaboration' | 'projects' | 'hackathons' | 'community';
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  headline: string;
  avatarUrl: string;
  avatarColor: string;
  bio: string;
  college: string;
  year: 'Freshman' | 'Sophomore' | 'Junior' | 'Senior' | 'Graduate';
  major: string;
  skills: SkillItem[];
  interests: string[];
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl?: string;
  availability: AvailabilityStatus;
  xp: number;
  streakDays: number;
  achievementIds: string[];
  isDemo?: boolean;
  createdAt: string;
}

export interface StoredUserRecord extends UserProfile {
  passwordHash: string;
}

export interface ProjectRole {
  id: string;
  title: string;
  requiredSkills: string[];
  slots: number;
  filledBy: string[];
}

export interface Project {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  description: string;
  techStack: string[];
  category: 'AI & ML' | 'Climate & Hardware' | 'FinTech' | 'EdTech' | 'HealthTech' | 'Web3 & Security' | 'Developer Tools';
  deadline: string;
  status: 'Recruiting' | 'In Progress' | 'Shipped';
  hackathonId?: string;
  repoUrl?: string;
  demoUrl?: string;
  memberIds: string[];
  roles: ProjectRole[];
  createdAt: string;
}

export interface JoinRequest {
  id: string;
  projectId: string;
  roleId: string;
  roleTitle: string;
  applicantId: string;
  message: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  respondedAt?: string;
}

export interface Hackathon {
  id: string;
  title: string;
  organizer: string;
  description: string;
  mode: 'Online' | 'Offline' | 'Hybrid';
  location: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  prizePool: string;
  themes: string[];
  bannerUrl?: string;
  bannerTone: 'violet' | 'navy' | 'indigo' | 'slate';
  websiteUrl: string;
  participantsCount: number;
}

export interface SavedHackathon {
  userId: string;
  hackathonId: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

export interface TeamTask {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: 'low' | 'medium' | 'high';
  assigneeId: string | null;
  dueDate: string;
  reminderSent?: boolean;
  createdBy: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedProjectId?: string;
  relatedUserId?: string;
  read: boolean;
  createdAt: string;
}

export interface XpEvent {
  id: string;
  userId: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export type MatchMode = 'complementary' | 'shared' | 'interests';

export interface MatchBreakdown {
  score: number;
  matchMode: MatchMode;
  skillComplementarity: number;
  skillOverlap: number;
  interestOverlap: number;
  availabilityScore: number;
  sharedInterests: string[];
  sharedSkills: string[];
  complementarySkills: string[];
  reason: string;
}

export interface SkillGapResult {
  projectId: string;
  requiredSkills: string[];
  coveredSkills: string[];
  missingSkills: string[];
  coveragePercent: number;
  teamMembersCount: number;
  suggestedStudents: Array<{
    student: UserProfile;
    fillsSkills: string[];
    matchScore: number;
    reason: string;
  }>;
}

export interface DatabaseSchema {
  users: StoredUserRecord[];
  projects: Project[];
  joinRequests: JoinRequest[];
  hackathons: Hackathon[];
  savedHackathons: SavedHackathon[];
  messages: ChatMessage[];
  tasks: TeamTask[];
  notifications: NotificationItem[];
  achievements: Achievement[];
  xpEvents: XpEvent[];
}
