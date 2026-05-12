-- ============================================================
-- ProtectAnimals — Supabase schema
-- Run this in your Supabase project: SQL Editor → New query → paste → Run.
-- ============================================================

create extension if not exists "pgcrypto";

-- Reports table: stores metadata. Actual video lives on Cloudinary.
create table if not exists public.reports (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  video_url             text not null,
  cloudinary_public_id  text not null,
  duration              integer,
  location              text,
  description           text,
  reporter_name         text
);

create index if not exists reports_created_at_idx on public.reports (created_at desc);

-- Admins table: any user_id present here can DELETE reports.
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  added_at   timestamptz not null default now(),
  note       text
);

-- ============ Row Level Security ============
alter table public.reports enable row level security;
alter table public.admins  enable row level security;

-- Anyone (even unauthenticated) can read reports — public feed.
drop policy if exists "reports_select_public" on public.reports;
create policy "reports_select_public"
  on public.reports for select
  using (true);

-- Anyone can insert a new report (anonymous reporting).
drop policy if exists "reports_insert_public" on public.reports;
create policy "reports_insert_public"
  on public.reports for insert
  with check (true);

-- Only admins can delete.
drop policy if exists "reports_delete_admins" on public.reports;
create policy "reports_delete_admins"
  on public.reports for delete
  using (auth.uid() in (select user_id from public.admins));

-- No updates allowed at all (immutability).
-- (No policy = no access under RLS.)

-- Admins table: only admins can see who else is an admin.
drop policy if exists "admins_select_self_or_admin" on public.admins;
create policy "admins_select_self_or_admin"
  on public.admins for select
  using (auth.uid() = user_id or auth.uid() in (select user_id from public.admins));

-- ============ Realtime ============
-- Publish the reports table so the feed receives live INSERT/DELETE events.
alter publication supabase_realtime add table public.reports;

-- ============================================================
-- After running this:
-- 1) Authentication → Users → "Add user" to create your superuser
--    (or use the Sign-up flow once, then promote via SQL below).
-- 2) Run this to make that user an admin:
--      insert into public.admins (user_id, note)
--      select id, 'founding superuser' from auth.users where email = 'you@example.com';
-- 3) That user can now sign in at /admin.html and delete reports.
-- ============================================================
