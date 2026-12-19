-- =============================================================================
-- TeamFinder - Seed Data for Supabase (Achievements & Hackathons)
-- =============================================================================
-- Run after /supabase/schema.sql.
-- Note: Student profile rows reference auth.users(id). Create user accounts via
-- Supabase Auth signup first, or insert sample rows with real auth UUIDs below.

insert into public.achievements (id, title, description, icon, xp_reward, category) values
  ('ach-first-project', 'Idea Launcher', 'Created or led your first collaborative project.', 'rocket', 150, 'projects'),
  ('ach-team-builder', 'Team Builder', 'Welcomed teammates into an active build squad.', 'users', 200, 'collaboration'),
  ('ach-hack-finalist', 'Hackathon Finalist', 'Shipped a working prototype before event deadline.', 'trophy', 350, 'hackathons'),
  ('ach-streak-7', 'Momentum Keeper', 'Stayed active in team workspaces for 7 straight days.', 'flame', 180, 'collaboration'),
  ('ach-skill-gap-hero', 'Gap Closer', 'Joined a project filling a critical missing skill.', 'target', 250, 'projects'),
  ('ach-task-finisher', 'Execution Engine', 'Completed 5 or more assigned sprint tasks on time.', 'zap', 220, 'collaboration'),
  ('ach-mentor-spark', 'Campus Catalyst', 'Connected across 2 or more universities on a team.', 'star', 280, 'community'),
  ('ach-top-builder', 'Verified Builder', 'Earned over 1,000 XP across shipped projects.', 'award', 400, 'community')
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  xp_reward = excluded.xp_reward;

insert into public.hackathons (
  title, organizer, description, mode, location,
  start_date, end_date, registration_deadline,
  prize_pool, themes, website_url, participants_count
) values
  (
    'Apex Collegiate AI Summit',
    'Stanford AI Club & Partners',
    'Build practical, human-centered AI applications across developer tooling, healthcare diagnostics, and campus productivity in 36 hours.',
    'Hybrid',
    'Palo Alto, CA & Global Discord',
    current_date + interval '14 days',
    current_date + interval '16 days',
    current_date + interval '10 days',
    '$45,000',
    array['AI & ML', 'Developer Tools', 'HealthTech'],
    'https://example.edu/apex-ai-summit',
    840
  ),
  (
    'GreenGrid Hardware & Climate Buildathon',
    'MIT Energy Initiative',
    'Combine clean data engineering, grid modeling, and low-cost IoT sensors to tackle urban energy waste and water conservation.',
    'Offline',
    'Cambridge, MA',
    current_date + interval '24 days',
    current_date + interval '26 days',
    current_date + interval '18 days',
    '$30,000',
    array['Climate Tech', 'Hardware', 'Data Science'],
    'https://example.edu/greengrid-buildathon',
    420
  ),
  (
    'OpenCampus Learning Hack',
    'Berkeley SkyDeck Student Guild',
    'Reimagine study collaboration, adaptive tutoring, and accessible coursework for 20 million university learners worldwide.',
    'Online',
    'Remote Worldwide',
    current_date + interval '8 days',
    current_date + interval '10 days',
    current_date + interval '5 days',
    '$18,000',
    array['EdTech', 'Accessibility', 'AI & ML'],
    'https://example.edu/opencampus-hack',
    1120
  ),
  (
    'ZeroTrust FinTech & Security Cup',
    'Georgia Tech Cyber Alliance',
    'Design transparent student banking tools, fraud-detection models, and zero-knowledge verification prototypes.',
    'Online',
    'Remote Worldwide',
    current_date + interval '36 days',
    current_date + interval '38 days',
    current_date + interval '29 days',
    '$25,000',
    array['FinTech', 'Web3 & Security', 'Distributed Systems'],
    'https://example.edu/zerotrust-cup',
    650
  ),
  (
    'PulseMed Innovation Weekend',
    'CMU Biomedical Society',
    'Ship rapid triage interfaces, wearable analytics, and accessible patient communication tools reviewed by clinicians.',
    'Offline',
    'Pittsburgh, PA',
    current_date + interval '45 days',
    current_date + interval '47 days',
    current_date + interval '35 days',
    '$22,000',
    array['HealthTech', 'Mobile Apps', 'Robotics'],
    'https://example.edu/pulsemed-weekend',
    310
  );
