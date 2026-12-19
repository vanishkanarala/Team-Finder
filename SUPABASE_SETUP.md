# TeamFinder – Setup Instructions & Supabase Guide

This app runs out of the box with a full-stack **Express + WebSocket + Gemini AI** backend and persistent local server storage (`data/store.json`), so every feature works immediately without requiring external database setup.

When you are ready to connect your own **Supabase** project (Auth, Postgres, Realtime, Storage, Row Level Security), follow the steps below.

---

## 1. Project Folder Structure

```text
/server.ts                        Express + WebSocket server entrypoint (port 3000)
/server/
  ai.ts                           Gemini API teammate match insights & skill-gap advice
  matching.ts                     Deterministic 0–100% compatibility scoring & skill gap math
  realtime.ts                     WebSocket room hub (chat, tasks, notifications, presence)
  routes.ts                       REST API routes with auth & ownership validation
  seed.ts                         Initial demo accounts, projects, hackathons & tasks
  store.ts                        Persistent JSON store & scrypt password hashing
  types.ts                        Shared backend domain types
/supabase/
  schema.sql                      Complete PostgreSQL schema, triggers, views, RLS, Storage & Realtime
  seed.sql                        Seed data for achievements & hackathons
/src/
  components/
    Auth/                         Sign up, login, password reset & demo profile entry
    Dashboard/                    KPI overview, Top Matches, Active Teams, Deadlines
    Discover/                     Student search with multi-facet filters & profile drawer
    Hackathons/                   Event discovery, bookmarks & "Find team for this event"
    Layout/                       Responsive sidebar + top bar + mobile bottom navigation
    Notifications/                Realtime notification drawer with read/unread sync
    Portfolio/                    Public builder portfolio, badges, XP & Global/College leaderboard
    Profile/                      Profile editor with avatar upload, skills, links & availability
    Projects/                     Project creation, join requests, accept/reject & Skill Gap Analyzer
    UI/                           Reusable accessible modal, avatar, banner, score & empty states
    Workspace/                    Realtime chat, Kanban task board, deadline reminders & members
  context/                        AuthContext, ThemeContext (dark/light), ToastContext
  lib/                            API client, WebSocket hook, formatting helpers
```

---

## 2. Environment Variables

Configure these keys in your `.env` (or **Settings > Secrets** in AI Studio):

```env
GEMINI_API_KEY="your_gemini_api_key"
APP_URL="http://localhost:3000"

# Optional – only needed when wiring your own Supabase project
VITE_SUPABASE_URL="https://your-project-id.supabase.co"
VITE_SUPABASE_ANON_KEY="your-anon-public-key"
```

---

## 3. Supabase Database Setup (Optional Migration)

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**.
3. Paste and run `/supabase/schema.sql`. This creates:
   - All normalized tables (`profiles`, `user_skills`, `hackathons`, `saved_hackathons`, `projects`, `project_roles`, `team_members`, `join_requests`, `messages`, `tasks`, `notifications`, `achievements`, `user_achievements`, `xp_events`).
   - Triggers for automatic owner membership and join-request acceptance workflows.
   - `leaderboard_view` for global and per-college rankings.
   - Strict **Row Level Security (RLS)** policies on every table (team chat and task boards are restricted strictly to verified team members).
   - Public `avatars` Storage bucket with user-scoped upload policies.
   - Realtime publication for `messages`, `tasks`, `notifications`, and `join_requests`.
4. Run `/supabase/seed.sql` to populate achievements and upcoming hackathons.
5. In **Authentication → Providers**, enable Email/Password (and optionally GitHub or Google OAuth).
6. Install `@supabase/supabase-js` if replacing the built-in `/api/*` + WebSocket layer with direct Supabase client queries and `supabase.channel(...)` subscriptions.

---

## 4. Running Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`. Use the quick demo student profiles on the sign-in screen or create your own account right away.
