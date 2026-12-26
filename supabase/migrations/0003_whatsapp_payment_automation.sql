-- Plexus Fitness OS — Additive WhatsApp Payment Screenshot Automation Migration
-- Reuses existing public.payment_submissions, public.payments, public.invoices,
-- public.memberships, public.outbox, public.whatsapp_messages, and public.audit_logs.

alter table public.payment_submissions
  add column if not exists whatsapp_message_id text,
  add column if not exists image_sha256 text,
  add column if not exists caption text,
  add column if not exists no_pending_renewal boolean not null default false,
  add column if not exists submission_source text not null default 'web'
    check (submission_source in ('web', 'whatsapp'));

-- Prevent duplicate webhook processing of the same WhatsApp message.
create unique index if not exists payment_submissions_wa_msg_idx
  on public.payment_submissions (whatsapp_message_id)
  where whatsapp_message_id is not null;

-- Fast duplicate screenshot lookup scoped per gym (tenant-isolated).
create index if not exists payment_submissions_gym_img_hash_idx
  on public.payment_submissions (gym_id, image_sha256)
  where image_sha256 is not null;

-- Ensure reminder schedule preferences exist per gym without modifying core columns.
create table if not exists public.gym_reminder_settings (
  gym_id uuid primary key references public.gyms(id) on delete cascade,
  remind_3_days_before boolean not null default true,
  remind_1_day_before boolean not null default true,
  remind_on_expiry boolean not null default true,
  remind_after_expiry_days integer not null default 3 check (remind_after_expiry_days between 0 and 30),
  updated_at timestamptz not null default now()
);

alter table public.gym_reminder_settings enable row level security;

create policy gym_reminder_settings_rw on public.gym_reminder_settings
  for all using (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]))
  with check (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]));

-- Private Supabase Storage bucket for payment screenshots (owner/manager scoped).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-screenshots', 'payment-screenshots', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
