-- BrainPlexus Gym Automation - foundational Supabase schema
-- All money is stored as integer paise. Dates use exclusive end dates for memberships.

create extension if not exists "pgcrypto";

create type public.gym_role as enum ('owner', 'manager', 'receptionist');
create type public.member_status as enum (
  'active', 'pending_payment', 'expiring_soon', 'expired', 'suspended', 'cancelled'
);
create type public.membership_status as enum (
  'pending', 'active', 'expired', 'suspended', 'cancelled'
);
create type public.invoice_status as enum ('draft', 'open', 'paid', 'void', 'uncollectible');
create type public.payment_status as enum (
  'pending', 'pending_verification', 'paid', 'rejected', 'failed', 'refunded', 'reversed'
);
create type public.payment_method as enum ('upi_qr', 'cash', 'other');
create type public.ledger_direction as enum ('credit', 'debit');
create type public.submission_status as enum ('pending_verification', 'approved', 'rejected', 'expired');
create type public.message_status as enum ('queued', 'sent', 'delivered', 'read', 'failed', 'cancelled');
create type public.outbox_status as enum ('pending', 'processing', 'completed', 'failed', 'cancelled');

create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 120),
  address text,
  phone_e164 text,
  timezone text not null default 'Asia/Kolkata',
  currency_code char(3) not null default 'INR',
  public_join_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role public.gym_role not null,
  permissions jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, user_id)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  full_name text not null check (char_length(full_name) between 2 and 160),
  phone_e164 text not null,
  whatsapp_number_e164 text,
  email text,
  date_of_birth date,
  status public.member_status not null default 'pending_payment',
  whatsapp_consent_at timestamptz,
  whatsapp_opted_out_at timestamptz,
  registered_at timestamptz not null default now(),
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, phone_e164)
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  duration_days integer not null check (duration_days between 1 and 3660),
  price_paise integer not null check (price_paise >= 0),
  description text,
  features jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, name)
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  plan_id uuid references public.plans(id) on delete set null,
  plan_name_snapshot text not null,
  duration_days_snapshot integer not null check (duration_days_snapshot > 0),
  price_paise_snapshot integer not null check (price_paise_snapshot >= 0),
  status public.membership_status not null default 'pending',
  start_on date not null,
  end_on date not null,
  activated_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_on > start_on)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  invoice_number bigint not null,
  amount_paise integer not null check (amount_paise >= 0),
  currency_code char(3) not null default 'INR',
  status public.invoice_status not null default 'open',
  issued_at timestamptz not null default now(),
  due_at timestamptz,
  paid_at timestamptz,
  voided_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, invoice_number)
);

-- payments is an immutable, confirmed ledger. Unverified UTR/screenshot claims
-- live in payment_submissions and must never be treated as a payment here.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  submission_id uuid,
  direction public.ledger_direction not null default 'credit',
  status public.payment_status not null check (status in ('paid', 'refunded', 'reversed')),
  method public.payment_method not null,
  amount_paise integer not null check (amount_paise > 0),
  currency_code char(3) not null default 'INR',
  external_reference text,
  occurred_at timestamptz not null,
  recorded_by uuid references auth.users(id) on delete set null,
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    (direction = 'credit' and status = 'paid')
    or (direction = 'debit' and status in ('refunded', 'reversed'))
  ),
  unique (gym_id, idempotency_key)
);

create table public.payment_submissions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  utr text not null check (char_length(trim(utr)) between 4 and 128),
  submitted_amount_paise integer not null check (submitted_amount_paise > 0),
  paid_on date not null,
  screenshot_path text,
  status public.submission_status not null default 'pending_verification',
  rejection_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  approved_payment_id uuid,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, utr),
  unique (gym_id, idempotency_key),
  check (
    (status = 'rejected' and rejection_reason is not null)
    or status <> 'rejected'
  )
);

create table public.payment_settings (
  gym_id uuid primary key references public.gyms(id) on delete cascade,
  upi_enabled boolean not null default false,
  cash_enabled boolean not null default true,
  upi_id text,
  account_holder_name text,
  instructions text,
  qr_storage_path text,
  qr_uploaded_at timestamptz,
  qr_uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (upi_enabled = false)
    or (upi_id is not null and account_holder_name is not null and qr_storage_path is not null)
  )
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  checked_in_at timestamptz not null default now(),
  checked_out_at timestamptz,
  recorded_by uuid references auth.users(id) on delete set null,
  source text not null default 'staff' check (source in ('staff', 'member_qr', 'kiosk', 'import')),
  created_at timestamptz not null default now(),
  check (checked_out_at is null or checked_out_at >= checked_in_at)
);

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  event_key text not null,
  template_name text not null,
  language_code text not null default 'en',
  enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, event_key, language_code)
);

create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  member_id uuid references public.members(id) on delete set null,
  template_id uuid references public.whatsapp_templates(id) on delete set null,
  idempotency_key text not null,
  status public.message_status not null default 'queued',
  provider_message_id text,
  payload jsonb not null default '{}'::jsonb,
  error_code text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, idempotency_key),
  unique (provider_message_id)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  event_type text not null,
  aggregate_type text not null,
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete restrict,
  topic text not null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  status public.outbox_status not null default 'pending',
  attempts smallint not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  completed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (gym_id, idempotency_key)
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  gym_id uuid references public.gyms(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  request_id uuid,
  created_at timestamptz not null default now()
);

-- Composite tenant keys make it impossible to accidentally connect rows from
-- different gyms even when writes are performed by a trusted server process.
alter table public.members add unique (id, gym_id);
alter table public.plans add unique (id, gym_id);
alter table public.memberships add unique (id, gym_id);
alter table public.invoices add unique (id, gym_id);
alter table public.payments add unique (id, gym_id);
alter table public.payment_submissions add unique (id, gym_id);
alter table public.whatsapp_templates add unique (id, gym_id);

alter table public.memberships
  add constraint memberships_member_gym_fk
  foreign key (member_id, gym_id) references public.members(id, gym_id),
  add constraint memberships_plan_gym_fk
  foreign key (plan_id, gym_id) references public.plans(id, gym_id);
alter table public.invoices
  add constraint invoices_member_gym_fk
  foreign key (member_id, gym_id) references public.members(id, gym_id),
  add constraint invoices_membership_gym_fk
  foreign key (membership_id, gym_id) references public.memberships(id, gym_id);
alter table public.payments
  add constraint payments_member_gym_fk
  foreign key (member_id, gym_id) references public.members(id, gym_id),
  add constraint payments_invoice_gym_fk
  foreign key (invoice_id, gym_id) references public.invoices(id, gym_id);
alter table public.payment_submissions
  add constraint payment_submissions_member_gym_fk
  foreign key (member_id, gym_id) references public.members(id, gym_id),
  add constraint payment_submissions_invoice_gym_fk
  foreign key (invoice_id, gym_id) references public.invoices(id, gym_id),
  add constraint payment_submissions_approved_payment_gym_fk
  foreign key (approved_payment_id, gym_id) references public.payments(id, gym_id);
alter table public.payments
  add constraint payments_submission_gym_fk
  foreign key (submission_id, gym_id) references public.payment_submissions(id, gym_id);
alter table public.attendance
  add constraint attendance_member_gym_fk
  foreign key (member_id, gym_id) references public.members(id, gym_id);
alter table public.whatsapp_messages
  add constraint whatsapp_messages_member_gym_fk
  foreign key (member_id, gym_id) references public.members(id, gym_id),
  add constraint whatsapp_messages_template_gym_fk
  foreign key (template_id, gym_id) references public.whatsapp_templates(id, gym_id);

create index staff_gym_user_active_idx on public.staff (gym_id, user_id) where active;
create index members_gym_status_idx on public.members (gym_id, status);
create index members_gym_name_idx on public.members (gym_id, full_name);
create index memberships_gym_member_status_idx on public.memberships (gym_id, member_id, status);
create index memberships_expiry_idx on public.memberships (gym_id, end_on) where status = 'active';
create index invoices_gym_status_idx on public.invoices (gym_id, status, issued_at desc);
create index payments_invoice_idx on public.payments (invoice_id, created_at desc);
create unique index payments_external_reference_idx on public.payments (gym_id, external_reference)
  where external_reference is not null;
create index payment_submissions_pending_idx on public.payment_submissions (gym_id, created_at desc)
  where status = 'pending_verification';
create index attendance_member_day_idx on public.attendance (gym_id, member_id, checked_in_at desc);
create index messages_pending_idx on public.whatsapp_messages (gym_id, status, created_at);
create index events_aggregate_idx on public.events (gym_id, aggregate_type, aggregate_id, occurred_at desc);
create index outbox_ready_idx on public.outbox (available_at, id) where status = 'pending';
create index audit_logs_gym_created_idx on public.audit_logs (gym_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger gyms_set_updated_at before update on public.gyms
for each row execute function public.set_updated_at();
create trigger staff_set_updated_at before update on public.staff
for each row execute function public.set_updated_at();
create trigger members_set_updated_at before update on public.members
for each row execute function public.set_updated_at();
create trigger plans_set_updated_at before update on public.plans
for each row execute function public.set_updated_at();
create trigger memberships_set_updated_at before update on public.memberships
for each row execute function public.set_updated_at();
create trigger invoices_set_updated_at before update on public.invoices
for each row execute function public.set_updated_at();
create trigger payment_submissions_set_updated_at before update on public.payment_submissions
for each row execute function public.set_updated_at();
create trigger payment_settings_set_updated_at before update on public.payment_settings
for each row execute function public.set_updated_at();
create trigger whatsapp_templates_set_updated_at before update on public.whatsapp_templates
for each row execute function public.set_updated_at();
create trigger whatsapp_messages_set_updated_at before update on public.whatsapp_messages
for each row execute function public.set_updated_at();

create or replace function public.prevent_payment_ledger_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'payments is an immutable ledger; create an offsetting refund or reversal instead';
end;
$$;

create trigger payments_immutable
before update or delete on public.payments
for each row execute function public.prevent_payment_ledger_mutation();

-- Role helpers are SECURITY DEFINER so they can be safely used in RLS policies.
create or replace function public.current_gym_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.gym_id
  from public.staff s
  where s.user_id = auth.uid() and s.active;
$$;

create or replace function public.has_gym_role(p_gym_id uuid, p_roles public.gym_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.staff s
    where s.gym_id = p_gym_id
      and s.user_id = auth.uid()
      and s.active
      and s.role = any(p_roles)
  );
$$;

create or replace function public.can_access_gym(p_gym_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_gym_id in (select public.current_gym_ids());
$$;

-- Owners may bootstrap their first gym after Supabase email verification.
-- This is the only authenticated client operation allowed to create a gym
-- membership; managers/receptionists are added by the owner in a later release.
create or replace function public.bootstrap_owner_gym(
  p_slug text,
  p_name text,
  p_owner_name text,
  p_address text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gym_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication is required';
  end if;
  if exists (select 1 from public.staff s where s.user_id = auth.uid() and s.active) then
    raise exception 'this owner account already has a gym';
  end if;

  insert into public.gyms (slug, name, address)
  values (lower(trim(p_slug)), trim(p_name), nullif(trim(p_address), ''))
  returning id into v_gym_id;

  insert into public.staff (gym_id, user_id, display_name, role)
  values (v_gym_id, auth.uid(), trim(p_owner_name), 'owner');

  insert into public.payment_settings (gym_id, cash_enabled)
  values (v_gym_id, true);

  return v_gym_id;
end;
$$;

revoke all on function public.bootstrap_owner_gym(text, text, text, text) from public, anon;
grant execute on function public.bootstrap_owner_gym(text, text, text, text) to authenticated;

alter table public.gyms enable row level security;
alter table public.staff enable row level security;
alter table public.members enable row level security;
alter table public.plans enable row level security;
alter table public.memberships enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.payment_submissions enable row level security;
alter table public.payment_settings enable row level security;
alter table public.attendance enable row level security;
alter table public.whatsapp_templates enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.events enable row level security;
alter table public.outbox enable row level security;
alter table public.audit_logs enable row level security;

-- Public registration can see only the specific gym's non-sensitive identity and active plans.
create policy "public may read joinable gyms" on public.gyms
for select to anon, authenticated
using (public_join_enabled or public.can_access_gym(id));
create policy "staff may update their gym" on public.gyms
for update to authenticated using (public.has_gym_role(id, array['owner']::public.gym_role[]))
with check (public.has_gym_role(id, array['owner']::public.gym_role[]));

create policy "staff may read staff" on public.staff
for select to authenticated using (public.can_access_gym(gym_id));
create policy "owners may manage staff" on public.staff
for all to authenticated using (public.has_gym_role(gym_id, array['owner']::public.gym_role[]))
with check (public.has_gym_role(gym_id, array['owner']::public.gym_role[]));

create policy "staff may read members" on public.members
for select to authenticated using (public.can_access_gym(gym_id));
-- Member writes are server-action only so phone normalization, consent and
-- member-state transitions cannot be forged by a browser write.

create policy "public may read active plans of joinable gyms" on public.plans
for select to anon, authenticated using (
  (active and exists (select 1 from public.gyms g where g.id = gym_id and g.public_join_enabled))
  or public.can_access_gym(gym_id)
);
create policy "owners and managers may manage plans" on public.plans
for all to authenticated using (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]))
with check (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]));

create policy "staff may read memberships" on public.memberships
for select to authenticated using (public.can_access_gym(gym_id));
-- Membership creation and state changes are server-action only. In
-- particular, a direct client update must never activate a membership.

create policy "staff may read invoices" on public.invoices
for select to authenticated using (public.can_access_gym(gym_id));
-- Invoice creation and status changes are server-action / RPC only. Direct
-- PostgREST writes would otherwise allow a browser to bypass price checks.

create policy "staff may read payments" on public.payments
for select to authenticated using (public.can_access_gym(gym_id));
create policy "staff may read submissions" on public.payment_submissions
for select to authenticated using (public.can_access_gym(gym_id));
-- Submission review transitions are RPC-only, so approved ledger entries
-- cannot be created by updating a status from the client.

create policy "staff may read payment settings" on public.payment_settings
for select to authenticated using (public.can_access_gym(gym_id));
create policy "owner may manage payment settings" on public.payment_settings
for all to authenticated using (public.has_gym_role(gym_id, array['owner']::public.gym_role[]))
with check (public.has_gym_role(gym_id, array['owner']::public.gym_role[]));

create policy "staff may read attendance" on public.attendance
for select to authenticated using (public.can_access_gym(gym_id));
create policy "staff may record attendance" on public.attendance
for insert to authenticated with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']::public.gym_role[]));
create policy "staff may update attendance" on public.attendance
for update to authenticated using (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']::public.gym_role[]))
with check (public.has_gym_role(gym_id, array['owner', 'manager', 'receptionist']::public.gym_role[]));

create policy "staff may read templates" on public.whatsapp_templates
for select to authenticated using (public.can_access_gym(gym_id));
create policy "owner and manager may manage templates" on public.whatsapp_templates
for all to authenticated using (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]))
with check (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]));
create policy "staff may read messages" on public.whatsapp_messages
for select to authenticated using (public.can_access_gym(gym_id));
create policy "staff may read events" on public.events
for select to authenticated using (public.can_access_gym(gym_id));
create policy "staff may read outbox" on public.outbox
for select to authenticated using (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]));
create policy "staff may read audit logs" on public.audit_logs
for select to authenticated using (public.has_gym_role(gym_id, array['owner', 'manager']::public.gym_role[]));

-- Objects are private. Signed URLs must be minted by a server-side role-checked action.
insert into storage.buckets (id, name, public)
values ('gym-payment-qr', 'gym-payment-qr', false), ('payment-proofs', 'payment-proofs', false)
on conflict (id) do update set public = excluded.public;

create policy "owners can manage their payment QR objects" on storage.objects
for all to authenticated
using (
  bucket_id = 'gym-payment-qr'
  and public.has_gym_role((storage.foldername(name))[1]::uuid, array['owner']::public.gym_role[])
)
with check (
  bucket_id = 'gym-payment-qr'
  and public.has_gym_role((storage.foldername(name))[1]::uuid, array['owner']::public.gym_role[])
);

-- Public membership creation/submission should happen through server-side actions
-- using the service role after validation, rate limiting and CAPTCHA where enabled.

create or replace function public.approve_payment_submission(
  p_submission_id uuid,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_submission public.payment_submissions%rowtype;
  v_invoice public.invoices%rowtype;
  v_membership public.memberships%rowtype;
  v_payment_id uuid;
begin
  if char_length(trim(coalesce(p_idempotency_key, ''))) < 8 then
    raise exception 'A non-empty idempotency key is required';
  end if;
  select * into v_submission
  from public.payment_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Payment submission not found';
  end if;
  if not public.has_gym_role(v_submission.gym_id, array['owner', 'manager']::public.gym_role[]) then
    raise exception 'Not authorized to approve payments';
  end if;

  select id into v_payment_id
  from public.payments
  where gym_id = v_submission.gym_id and idempotency_key = p_idempotency_key;
  if found then
    return v_payment_id;
  end if;

  if v_submission.status = 'approved' and v_submission.approved_payment_id is not null then
    return v_submission.approved_payment_id;
  end if;
  if v_submission.status <> 'pending_verification' then
    raise exception 'Only pending submissions can be approved';
  end if;

  select * into v_invoice from public.invoices where id = v_submission.invoice_id for update;
  if not found or v_invoice.gym_id <> v_submission.gym_id or v_invoice.member_id <> v_submission.member_id then
    raise exception 'Invalid invoice relationship';
  end if;
  if v_invoice.status <> 'open' then
    raise exception 'Invoice is not open';
  end if;
  if v_submission.submitted_amount_paise <> v_invoice.amount_paise then
    raise exception 'Submitted amount must exactly match the invoice amount';
  end if;

  select * into v_membership from public.memberships where id = v_invoice.membership_id for update;
  if not found then
    raise exception 'Membership not found';
  end if;

  insert into public.payments (
    gym_id, invoice_id, member_id, submission_id, direction, status, method,
    amount_paise, currency_code, external_reference, occurred_at, recorded_by,
    idempotency_key, metadata
  ) values (
    v_submission.gym_id, v_invoice.id, v_submission.member_id, v_submission.id,
    'credit', 'paid', 'upi_qr', v_submission.submitted_amount_paise, v_invoice.currency_code,
    v_submission.utr, (v_submission.paid_on::timestamp at time zone 'Asia/Kolkata'), auth.uid(),
    p_idempotency_key, jsonb_build_object('verification', 'manual', 'submission_id', v_submission.id)
  ) returning id into v_payment_id;

  update public.payment_submissions
  set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), approved_payment_id = v_payment_id
  where id = v_submission.id;

  update public.invoices set status = 'paid', paid_at = now() where id = v_invoice.id;
  update public.memberships set status = 'active', activated_at = coalesce(activated_at, now()) where id = v_membership.id;
  update public.members set status = 'active' where id = v_submission.member_id;

  insert into public.events (gym_id, event_type, aggregate_type, aggregate_id, payload)
  values (v_submission.gym_id, 'payment.approved', 'payment_submission', v_submission.id,
    jsonb_build_object('payment_id', v_payment_id, 'invoice_id', v_invoice.id));
  insert into public.outbox (gym_id, topic, payload, idempotency_key)
  values (v_submission.gym_id, 'whatsapp.payment_approved',
    jsonb_build_object('member_id', v_submission.member_id, 'payment_id', v_payment_id),
    'payment-approved:' || v_payment_id::text);
  insert into public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, after_state)
  values (v_submission.gym_id, auth.uid(), 'approve', 'payment_submission', v_submission.id,
    jsonb_build_object('payment_id', v_payment_id, 'invoice_id', v_invoice.id));

  return v_payment_id;
end;
$$;

revoke all on function public.approve_payment_submission(uuid, text) from public, anon;
grant execute on function public.approve_payment_submission(uuid, text) to authenticated;

create or replace function public.record_cash_payment(
  p_invoice_id uuid,
  p_amount_paise integer,
  p_occurred_at timestamptz,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices%rowtype;
  v_membership public.memberships%rowtype;
  v_payment_id uuid;
begin
  if p_amount_paise <= 0 or char_length(trim(coalesce(p_idempotency_key, ''))) < 8 then
    raise exception 'A positive amount and idempotency key are required';
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found'; end if;
  if not public.has_gym_role(v_invoice.gym_id, array['owner', 'manager', 'receptionist']::public.gym_role[]) then
    raise exception 'Not authorized to record cash payments';
  end if;

  select id into v_payment_id from public.payments
  where gym_id = v_invoice.gym_id and idempotency_key = p_idempotency_key;
  if found then return v_payment_id; end if;
  if v_invoice.status <> 'open' then raise exception 'Invoice is not open'; end if;
  if p_amount_paise <> v_invoice.amount_paise then
    raise exception 'Cash amount must exactly match the invoice amount';
  end if;
  select * into v_membership from public.memberships where id = v_invoice.membership_id for update;
  if not found then raise exception 'Membership not found'; end if;

  insert into public.payments (
    gym_id, invoice_id, member_id, direction, status, method, amount_paise,
    currency_code, occurred_at, recorded_by, idempotency_key, metadata
  ) values (
    v_invoice.gym_id, v_invoice.id, v_invoice.member_id, 'credit', 'paid', 'cash',
    p_amount_paise, v_invoice.currency_code, coalesce(p_occurred_at, now()), auth.uid(),
    p_idempotency_key, jsonb_build_object('collection', 'in_person')
  ) returning id into v_payment_id;

  update public.invoices set status = 'paid', paid_at = now() where id = v_invoice.id;
  update public.memberships set status = 'active', activated_at = coalesce(activated_at, now()) where id = v_membership.id;
  update public.members set status = 'active' where id = v_invoice.member_id;
  insert into public.events (gym_id, event_type, aggregate_type, aggregate_id, payload)
  values (v_invoice.gym_id, 'payment.cash_recorded', 'invoice', v_invoice.id,
    jsonb_build_object('payment_id', v_payment_id));
  insert into public.outbox (gym_id, topic, payload, idempotency_key)
  values (v_invoice.gym_id, 'whatsapp.payment_approved',
    jsonb_build_object('member_id', v_invoice.member_id, 'payment_id', v_payment_id),
    'payment-approved:' || v_payment_id::text);
  insert into public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, after_state)
  values (v_invoice.gym_id, auth.uid(), 'record_cash', 'invoice', v_invoice.id,
    jsonb_build_object('payment_id', v_payment_id, 'amount_paise', p_amount_paise));
  return v_payment_id;
end;
$$;

revoke all on function public.record_cash_payment(uuid, integer, timestamptz, text) from public, anon;
grant execute on function public.record_cash_payment(uuid, integer, timestamptz, text) to authenticated;

create or replace function public.reject_payment_submission(
  p_submission_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_submission public.payment_submissions%rowtype;
begin
  select * into v_submission from public.payment_submissions where id = p_submission_id for update;
  if not found then raise exception 'Payment submission not found'; end if;
  if not public.has_gym_role(v_submission.gym_id, array['owner', 'manager']::public.gym_role[]) then
    raise exception 'Not authorized to reject payments';
  end if;
  if v_submission.status <> 'pending_verification' then
    raise exception 'Only pending submissions can be rejected';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'A rejection reason is required';
  end if;

  update public.payment_submissions
  set status = 'rejected', rejection_reason = trim(p_reason), reviewed_by = auth.uid(), reviewed_at = now()
  where id = v_submission.id;
  insert into public.outbox (gym_id, topic, payload, idempotency_key)
  values (v_submission.gym_id, 'whatsapp.payment_rejected',
    jsonb_build_object('member_id', v_submission.member_id, 'submission_id', v_submission.id),
    'payment-rejected:' || v_submission.id::text);
end;
$$;

revoke all on function public.reject_payment_submission(uuid, text) from public, anon;
grant execute on function public.reject_payment_submission(uuid, text) to authenticated;
