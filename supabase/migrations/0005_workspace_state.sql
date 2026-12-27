-- Shared live workspace state synced across PC, mobile PWA, and public QR registration pages
create table if not exists public.gym_workspace_state (
  gym_id uuid primary key references public.gyms(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.gym_workspace_state enable row level security;

create policy workspace_staff_rw on public.gym_workspace_state
  for all to authenticated
  using (public.can_access_gym(gym_id))
  with check (public.can_access_gym(gym_id));
