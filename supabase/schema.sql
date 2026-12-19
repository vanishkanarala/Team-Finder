-- =============================================================================
-- TeamFinder - Complete Supabase PostgreSQL Schema with Row Level Security (RLS)
-- =============================================================================
-- Run this script inside the Supabase SQL Editor (Project -> SQL Editor -> New Query).
-- Includes: tables, constraints, indexes, triggers, views, Storage bucket, Realtime.

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ENUMS
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.availability_status as enum ('Available', 'Open to Teams', 'Busy');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.skill_level as enum ('Beginner', 'Intermediate', 'Advanced', 'Expert');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.academic_year as enum ('Freshman', 'Sophomore', 'Junior', 'Senior', 'Graduate');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_status as enum ('Recruiting', 'In Progress', 'Shipped');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.request_status as enum ('pending', 'accepted', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_status as enum ('todo', 'in_progress', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'medium', 'high');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.hackathon_mode as enum ('Online', 'Offline', 'Hybrid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_type as enum (
    'join_request',
    'request_accepted',
    'request_rejected',
    'message',
    'task_assigned',
    'deadline_reminder',
    'achievement'
  );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. PROFILES & SKILLS
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  headline text not null default '',
  avatar_url text not null default '',
  bio text not null default '',
  college text not null,
  year public.academic_year not null default 'Sophomore',
  major text not null default 'Computer Science',
  interests text[] not null default '{}',
  github_url text not null default '',
  linkedin_url text not null default '',
  portfolio_url text not null default '',
  availability public.availability_status not null default 'Available',
  xp integer not null default 100 check (xp >= 0),
  streak_days integer not null default 1 check (streak_days >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_college on public.profiles(college);
create index if not exists idx_profiles_availability on public.profiles(availability);
create index if not exists idx_profiles_xp_desc on public.profiles(xp desc);

create table if not exists public.user_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  level public.skill_level not null default 'Intermediate',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists idx_user_skills_user on public.user_skills(user_id);
create index if not exists idx_user_skills_name on public.user_skills(lower(name));

-- -----------------------------------------------------------------------------
-- 3. HACKATHONS & BOOKMARKS
-- -----------------------------------------------------------------------------
create table if not exists public.hackathons (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  organizer text not null,
  description text not null,
  mode public.hackathon_mode not null default 'Online',
  location text not null,
  start_date date not null,
  end_date date not null,
  registration_deadline date not null,
  prize_pool text not null default '',
  themes text[] not null default '{}',
  banner_url text not null default '',
  website_url text not null default '',
  participants_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_hackathons_start_date on public.hackathons(start_date);
create index if not exists idx_hackathons_mode on public.hackathons(mode);

create table if not exists public.saved_hackathons (
  user_id uuid not null references public.profiles(id) on delete cascade,
  hackathon_id uuid not null references public.hackathons(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hackathon_id)
);

-- -----------------------------------------------------------------------------
-- 4. PROJECTS, ROLES, TEAM MEMBERS & JOIN REQUESTS
-- -----------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  hackathon_id uuid references public.hackathons(id) on delete set null,
  title text not null,
  summary text not null default '',
  description text not null,
  category text not null default 'AI & ML',
  tech_stack text[] not null default '{}',
  deadline date not null,
  status public.project_status not null default 'Recruiting',
  repo_url text not null default '',
  demo_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_owner on public.projects(owner_id);
create index if not exists idx_projects_hackathon on public.projects(hackathon_id);
create index if not exists idx_projects_deadline on public.projects(deadline);

create table if not exists public.project_roles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  required_skills text[] not null default '{}',
  slots integer not null default 1 check (slots between 1 and 10),
  created_at timestamptz not null default now()
);

create index if not exists idx_project_roles_project on public.project_roles(project_id);

create table if not exists public.team_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid references public.project_roles(id) on delete set null,
  role_title text not null default 'Contributor',
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index if not exists idx_team_members_user on public.team_members(user_id);

create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  role_id uuid not null references public.project_roles(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (project_id, applicant_id, status)
);

create index if not exists idx_join_requests_project on public.join_requests(project_id);
create index if not exists idx_join_requests_applicant on public.join_requests(applicant_id);

-- -----------------------------------------------------------------------------
-- 5. WORKSPACE: REALTIME CHAT & TASK BOARD
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_project_created on public.messages(project_id, created_at);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date date not null,
  reminder_sent boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_project on public.tasks(project_id);
create index if not exists idx_tasks_assignee on public.tasks(assignee_id);
create index if not exists idx_tasks_due_date on public.tasks(due_date);

-- -----------------------------------------------------------------------------
-- 6. NOTIFICATIONS & GAMIFICATION
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.notification_type not null,
  title text not null,
  body text not null,
  related_project_id uuid references public.projects(id) on delete set null,
  related_user_id uuid references public.profiles(id) on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_read on public.notifications(user_id, read, created_at desc);

create table if not exists public.achievements (
  id text primary key,
  title text not null,
  description text not null,
  icon text not null,
  xp_reward integer not null default 100,
  category text not null
);

create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null references public.achievements(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table if not exists public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_xp_events_user on public.xp_events(user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 7. HELPER FUNCTIONS & TRIGGERS
-- -----------------------------------------------------------------------------
create or replace function public.is_project_member(p_project_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members tm
    where tm.project_id = p_project_id and tm.user_id = p_user_id
  ) or exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.owner_id = p_user_id
  );
$$;

-- Automatically add project owner to team_members on project insert
create or replace function public.handle_new_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.team_members (project_id, user_id, role_title)
  values (new.id, new.owner_id, 'Owner')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists trg_on_project_created on public.projects;
create trigger trg_on_project_created
after insert on public.projects
for each row execute function public.handle_new_project();

-- Auto-accept join request -> add to team_members + send notification
create or replace function public.handle_join_request_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_title text;
  v_role_title text;
begin
  if old.status = 'pending' and new.status in ('accepted', 'rejected') then
    new.responded_at := now();
    select title into v_project_title from public.projects where id = new.project_id;
    select title into v_role_title from public.project_roles where id = new.role_id;

    if new.status = 'accepted' then
      insert into public.team_members (project_id, user_id, role_id, role_title)
      values (new.project_id, new.applicant_id, new.role_id, coalesce(v_role_title, 'Contributor'))
      on conflict do nothing;

      insert into public.notifications (user_id, type, title, body, related_project_id)
      values (
        new.applicant_id,
        'request_accepted',
        'Accepted into ' || coalesce(v_project_title, 'project'),
        'Welcome! Your workspace is now unlocked for ' || coalesce(v_role_title, 'your role') || '.',
        new.project_id
      );

      update public.profiles set xp = xp + 90 where id = new.applicant_id;
      insert into public.xp_events (user_id, amount, reason)
      values (new.applicant_id, 90, 'Joined ' || coalesce(v_project_title, 'project'));
    else
      insert into public.notifications (user_id, type, title, body, related_project_id)
      values (
        new.applicant_id,
        'request_rejected',
        'Update on ' || coalesce(v_project_title, 'project'),
        'Your request for ' || coalesce(v_role_title, 'the role') || ' was not accepted this time.',
        new.project_id
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_on_join_request_decision on public.join_requests;
create trigger trg_on_join_request_decision
before update on public.join_requests
for each row execute function public.handle_join_request_decision();

-- Global & college leaderboard view
create or replace view public.leaderboard_view as
select
  p.id,
  p.full_name,
  p.college,
  p.year,
  p.avatar_url,
  p.availability,
  p.xp,
  p.streak_days,
  count(distinct tm.project_id) as projects_count,
  count(distinct ua.achievement_id) as badges_count,
  rank() over (order by p.xp desc) as global_rank,
  rank() over (partition by p.college order by p.xp desc) as college_rank
from public.profiles p
left join public.team_members tm on tm.user_id = p.id
left join public.user_achievements ua on ua.user_id = p.id
group by p.id;

-- -----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_skills enable row level security;
alter table public.hackathons enable row level security;
alter table public.saved_hackathons enable row level security;
alter table public.projects enable row level security;
alter table public.project_roles enable row level security;
alter table public.team_members enable row level security;
alter table public.join_requests enable row level security;
alter table public.messages enable row level security;
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.xp_events enable row level security;

-- Profiles: authenticated users can browse all profiles; users edit only their own
create policy "Profiles readable by authenticated users"
  on public.profiles for select to authenticated using (true);
create policy "Users insert own profile"
  on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Users update own profile"
  on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- User Skills
create policy "Skills readable by authenticated users"
  on public.user_skills for select to authenticated using (true);
create policy "Users manage own skills"
  on public.user_skills for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Hackathons
create policy "Hackathons publicly readable"
  on public.hackathons for select using (true);

-- Saved Hackathons
create policy "Users read own saved hackathons"
  on public.saved_hackathons for select to authenticated using (auth.uid() = user_id);
create policy "Users manage own saved hackathons"
  on public.saved_hackathons for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Projects & Roles
create policy "Projects readable by authenticated users"
  on public.projects for select to authenticated using (true);
create policy "Users create own projects"
  on public.projects for insert to authenticated with check (auth.uid() = owner_id);
create policy "Owners update own projects"
  on public.projects for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners delete own projects"
  on public.projects for delete to authenticated using (auth.uid() = owner_id);

create policy "Project roles readable"
  on public.project_roles for select to authenticated using (true);
create policy "Owners manage project roles"
  on public.project_roles for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));

-- Team Members
create policy "Team members readable by authenticated users"
  on public.team_members for select to authenticated using (true);
create policy "Owners manage team members"
  on public.team_members for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));

-- Join Requests: visible to applicant and project owner; applicant inserts; owner responds
create policy "Applicants and owners read join requests"
  on public.join_requests for select to authenticated
  using (
    applicant_id = auth.uid() or
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
  );
create policy "Applicants create join requests"
  on public.join_requests for insert to authenticated
  with check (applicant_id = auth.uid());
create policy "Project owners update join requests"
  on public.join_requests for update to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));

-- Workspace Messages: strictly scoped to project members
create policy "Members read workspace messages"
  on public.messages for select to authenticated
  using (public.is_project_member(project_id, auth.uid()));
create policy "Members send workspace messages"
  on public.messages for insert to authenticated
  with check (public.is_project_member(project_id, auth.uid()) and sender_id = auth.uid());

-- Workspace Tasks: strictly scoped to project members
create policy "Members read workspace tasks"
  on public.tasks for select to authenticated
  using (public.is_project_member(project_id, auth.uid()));
create policy "Members create workspace tasks"
  on public.tasks for insert to authenticated
  with check (public.is_project_member(project_id, auth.uid()) and created_by = auth.uid());
create policy "Members update workspace tasks"
  on public.tasks for update to authenticated
  using (public.is_project_member(project_id, auth.uid()));
create policy "Members delete workspace tasks"
  on public.tasks for delete to authenticated
  using (public.is_project_member(project_id, auth.uid()));

-- Notifications: private per user
create policy "Users read own notifications"
  on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Users update own notifications"
  on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Achievements & XP
create policy "Achievements readable" on public.achievements for select using (true);
create policy "User achievements readable" on public.user_achievements for select to authenticated using (true);
create policy "XP events readable by owner" on public.xp_events for select to authenticated using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 9. STORAGE BUCKET (AVATARS)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "Avatar images are publicly accessible"
  on storage.objects for select using (bucket_id = 'avatars');
create policy "Users can upload their own avatar"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users can update their own avatar"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- -----------------------------------------------------------------------------
-- 10. REALTIME PUBLICATION
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.tasks;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.join_requests;
