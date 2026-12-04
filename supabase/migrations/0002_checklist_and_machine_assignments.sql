-- Extend existing installations with the forklift checklist and machine handover form.
alter table public.checklists
  drop constraint if exists checklists_type_check;

alter table public.checklists
  add constraint checklists_type_check
  check (type in ('vehiculo', 'bodega', 'conductor', 'epp', 'revision_tecnica', 'grua_horquilla'));

create table if not exists public.machine_assignments (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid references public.machines(id) on delete set null,
  requested_by text not null,
  delivery_date date not null,
  items jsonb not null default '[]'::jsonb,
  observations text not null default '',
  reception jsonb not null default '{"received_by":"","guide_number":"","date":""}'::jsonb,
  signature_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists machine_assignments_created_at_idx
  on public.machine_assignments (created_at desc);

alter table public.machine_assignments enable row level security;

drop policy if exists "machine_assignments_select" on public.machine_assignments;
create policy "machine_assignments_select" on public.machine_assignments
  for select to authenticated
  using (public.is_staff() or public.current_role() = 'bodega' or created_by = auth.uid());

drop policy if exists "machine_assignments_insert" on public.machine_assignments;
create policy "machine_assignments_insert" on public.machine_assignments
  for insert to authenticated
  with check (public.is_staff() or public.current_role() = 'bodega');

drop policy if exists "machine_assignments_update" on public.machine_assignments;
create policy "machine_assignments_update" on public.machine_assignments
  for update to authenticated
  using (public.is_staff() or public.current_role() = 'bodega')
  with check (public.is_staff() or public.current_role() = 'bodega');

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (
    (id = auth.uid() and role = public.current_role())
    or public.is_admin()
  );

drop policy if exists "checklists_insert" on public.checklists;
create policy "checklists_insert" on public.checklists
  for insert to authenticated
  with check (
    public.is_staff()
    or (public.current_role() = 'operador' and type <> 'bodega')
    or (public.current_role() = 'bodega' and type = 'bodega')
  );

drop policy if exists "checklists_update" on public.checklists;
create policy "checklists_update" on public.checklists
  for update to authenticated
  using (
    public.is_staff()
    or (
      created_by = auth.uid()
      and status in ('pendiente', 'completado')
      and reviewed_by is null
      and reviewed_at is null
      and (
        (public.current_role() = 'operador' and type <> 'bodega')
        or (public.current_role() = 'bodega' and type = 'bodega')
      )
    )
  )
  with check (
    public.is_staff()
    or (
      created_by = auth.uid()
      and status in ('pendiente', 'completado')
      and reviewed_by is null
      and reviewed_at is null
      and (
        (public.current_role() = 'operador' and type <> 'bodega')
        or (public.current_role() = 'bodega' and type = 'bodega')
      )
    )
  );
