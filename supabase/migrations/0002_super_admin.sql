-- Plexus Fitness OS — Additive Super Admin Portal Schema
-- Non-destructive: preserves all existing tables and gym-owner RLS policies.

create type public.gym_account_status as enum ('active', 'suspended', 'pending');
create type public.subscription_status as enum ('active', 'trialing', 'past_due', 'expired', 'suspended', 'cancelled');
create type public.billing_interval as enum ('free', 'monthly', 'yearly');

-- Track gym account status separately from member/membership status.
alter table public.gyms
  add column if not exists status public.gym_account_status not null default 'active',
  add column if not exists owner_name text,
  add column if not exists owner_email text,
  add column if not exists last_active_at timestamptz not null default now(),
  add column if not exists suspended_at timestamptz,
  add column if not exists suspension_reason text;

-- Strictly isolated platform Super Admin accounts (never assignable by public signup).
create table if not exists public.super_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null,
  active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- SaaS subscription plans managed by Super Admin (separate from gym public.plans).
create table if not exists public.platform_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  billing_interval public.billing_interval not null,
  price_paise integer not null check (price_paise >= 0),
  member_limit integer not null check (member_limit > 0),
  storage_limit_mb integer not null check (storage_limit_mb > 0),
  api_limit_monthly integer not null check (api_limit_monthly > 0),
  automation_limit_monthly integer not null check (automation_limit_monthly > 0),
  whatsapp_limit_monthly integer not null check (whatsapp_limit_monthly > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Per-gym SaaS subscription assignment.
create table if not exists public.gym_subscriptions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null unique references public.gyms(id) on delete cascade,
  platform_plan_id uuid not null references public.platform_plans(id) on delete restrict,
  status public.subscription_status not null default 'active',
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  auto_renew boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Per-gym platform resource usage snapshots (updated by server jobs/triggers).
create table if not exists public.gym_usage_snapshots (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  period_month char(7) not null, -- YYYY-MM
  members_count integer not null default 0,
  storage_used_mb integer not null default 0,
  api_requests_count integer not null default 0,
  automation_executions_count integer not null default 0,
  whatsapp_messages_count integer not null default 0,
  daily_active_users integer not null default 0,
  login_sessions_count integer not null default 0,
  database_size_mb numeric(10, 2) not null default 0,
  updated_at timestamptz not null default now(),
  unique (gym_id, period_month)
);

-- Configurable usage warning thresholds & platform settings.
create table if not exists public.platform_settings (
  id smallint primary key default 1 check (id = 1),
  normal_threshold_pct smallint not null default 50 check (normal_threshold_pct between 1 and 99),
  warning_threshold_pct smallint not null default 75 check (warning_threshold_pct between 1 and 99),
  critical_threshold_pct smallint not null default 90 check (critical_threshold_pct between 1 and 100),
  hosting_provider_label text not null default 'Not Configured',
  updated_at timestamptz not null default now()
);

-- Super Admin platform notifications.
create table if not exists public.platform_notifications (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid references public.gyms(id) on delete set null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Helper: check if current authenticated user is an active Super Admin.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.super_admins
    where user_id = auth.uid() and active = true
  );
$$;

alter table public.super_admins enable row level security;
alter table public.platform_plans enable row level security;
alter table public.gym_subscriptions enable row level security;
alter table public.gym_usage_snapshots enable row level security;
alter table public.platform_settings enable row level security;
alter table public.platform_notifications enable row level security;

create policy super_admin_self_read on public.super_admins
  for select using (user_id = auth.uid() or public.is_super_admin());

create policy super_admin_plans_manage on public.platform_plans
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy super_admin_subs_manage on public.gym_subscriptions
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy super_admin_usage_manage on public.gym_usage_snapshots
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy super_admin_settings_manage on public.platform_settings
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy super_admin_notifications_manage on public.platform_notifications
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- Seed default SaaS platform plans (idempotent).
insert into public.platform_plans (
  code, name, billing_interval, price_paise, member_limit,
  storage_limit_mb, api_limit_monthly, automation_limit_monthly, whatsapp_limit_monthly
) values
  ('free', 'Free Plan', 'free', 0, 50, 512, 10000, 500, 250),
  ('monthly', 'Monthly Plan', 'monthly', 199900, 500, 5120, 100000, 5000, 3000),
  ('yearly', 'Yearly Plan', 'yearly', 1999000, 2000, 20480, 500000, 25000, 15000)
on conflict (code) do nothing;

insert into public.platform_settings (id) values (1) on conflict (id) do nothing;
