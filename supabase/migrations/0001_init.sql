-- =============================================================
-- Genesis Montaje Industrial â€” Esquema inicial
-- =============================================================
-- Ejecutar en el editor SQL de Supabase o con `supabase db push`.
-- =============================================================

create extension if not exists "pgcrypto";

-- -------------------------------------------------------------
-- Perfiles
-- -------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role text not null default 'operador'
    check (role in ('admin', 'supervisor', 'operador', 'bodega')),
  cargo text,
  area text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Crea el perfil automÃ¡ticamente al registrar un usuario en Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role, cargo, area)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    'operador',
    new.raw_user_meta_data ->> 'cargo',
    new.raw_user_meta_data ->> 'area'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Rol del usuario actual (security definer para evitar recursiÃ³n en RLS)
create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'supervisor') from public.profiles where id = auth.uid()), false);
$$;

-- -------------------------------------------------------------
-- Ã“rdenes de trabajo
-- -------------------------------------------------------------
create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text not null default '',
  status text not null default 'pendiente'
    check (status in ('pendiente', 'en_progreso', 'en_revision', 'completada', 'cancelada')),
  priority text not null default 'media'
    check (priority in ('baja', 'media', 'alta', 'urgente')),
  client text not null default '',
  location text not null default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  requested_by text not null default '',
  reception_date date,
  delivery_date date,
  observations text not null default '',
  reception jsonb not null default '{"received_by":"","guide_number":"","date":""}'::jsonb,
  items jsonb not null default '[]'::jsonb,
  signature_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists work_orders_status_idx on public.work_orders (status);
create index if not exists work_orders_assigned_idx on public.work_orders (assigned_to);
create index if not exists work_orders_created_at_idx on public.work_orders (created_at desc);

-- -------------------------------------------------------------
-- VehÃ­culos
-- -------------------------------------------------------------
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  plate text not null unique,
  brand text not null default '',
  model text not null default '',
  year integer,
  kms integer not null default 0,
  status text not null default 'operativo'
    check (status in ('operativo', 'en_chequeo', 'en_mantencion', 'fuera_servicio')),
  assigned_to uuid references public.profiles(id) on delete set null,
  last_checklist_at timestamptz,
  created_at timestamptz not null default now()
);

-- -------------------------------------------------------------
-- MÃ¡quinas en cargo
-- -------------------------------------------------------------
create table if not exists public.machines (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  brand text,
  model text,
  serial text,
  location text,
  status text not null default 'en_cargo'
    check (status in ('en_cargo', 'operativa', 'en_mantencion', 'fuera_servicio')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- -------------------------------------------------------------
-- Entregas de máquinas y equipos
-- -------------------------------------------------------------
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

-- -------------------------------------------------------------
-- Checklists
-- -------------------------------------------------------------
create table if not exists public.checklists (
  id uuid primary key default gen_random_uuid(),
  type text not null
    check (type in ('vehiculo', 'bodega', 'conductor', 'epp', 'revision_tecnica', 'grua_horquilla')),
  title text not null,
  status text not null default 'pendiente'
    check (status in ('pendiente', 'completado', 'aprobado', 'rechazado')),
  vehicle_id uuid references public.vehicles(id) on delete set null,
  work_order_id uuid references public.work_orders(id) on delete set null,
  result text check (result in ('si', 'no')),
  data jsonb not null default '{}'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  observations text not null default '',
  performed_by text not null default '',
  performed_cargo text not null default '',
  area text not null default '',
  performed_at timestamptz not null default now(),
  signature_url text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists checklists_type_idx on public.checklists (type);
create index if not exists checklists_status_idx on public.checklists (status);
create index if not exists checklists_vehicle_idx on public.checklists (vehicle_id);

-- -------------------------------------------------------------
-- Notificaciones
-- -------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  message text not null default '',
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'error')),
  read boolean not null default false,
  link text,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, read);

-- -------------------------------------------------------------
-- Historial de actividad
-- -------------------------------------------------------------
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  action text not null,
  description text not null default '',
  user_id uuid references public.profiles(id) on delete set null,
  user_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists activity_log_entity_idx on public.activity_log (entity_type, entity_id);
create index if not exists activity_log_created_at_idx on public.activity_log (created_at desc);

-- -------------------------------------------------------------
-- Trigger updated_at
-- -------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists work_orders_touch on public.work_orders;
create trigger work_orders_touch
  before update on public.work_orders
  for each row execute function public.touch_updated_at();

-- -------------------------------------------------------------
-- RLS
-- -------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.work_orders enable row level security;
alter table public.vehicles enable row level security;
alter table public.machines enable row level security;
alter table public.checklists enable row level security;
alter table public.machine_assignments enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_log enable row level security;

-- Profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated using (true);

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (
    (id = auth.uid() and role = public.current_role())
    or public.is_admin()
  );

drop policy if exists "profiles_admin_insert" on public.profiles;
create policy "profiles_admin_insert" on public.profiles
  for insert to authenticated with check (public.is_admin());

-- Work orders
drop policy if exists "wo_select" on public.work_orders;
create policy "wo_select" on public.work_orders
  for select to authenticated
  using (
    public.is_staff()
    or (public.current_role() = 'bodega')
    or assigned_to = auth.uid()
    or created_by = auth.uid()
  );

drop policy if exists "wo_insert_staff" on public.work_orders;
create policy "wo_insert_staff" on public.work_orders
  for insert to authenticated with check (public.is_staff());

drop policy if exists "wo_update_staff" on public.work_orders;
create policy "wo_update_staff" on public.work_orders
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "wo_delete_admin" on public.work_orders;
create policy "wo_delete_admin" on public.work_orders
  for delete to authenticated using (public.is_admin());

-- Vehicles
drop policy if exists "vehicles_select" on public.vehicles;
create policy "vehicles_select" on public.vehicles
  for select to authenticated using (true);

drop policy if exists "vehicles_write_staff" on public.vehicles;
create policy "vehicles_write_staff" on public.vehicles
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Machines
drop policy if exists "machines_select" on public.machines;
create policy "machines_select" on public.machines
  for select to authenticated using (true);

drop policy if exists "machines_write_staff" on public.machines;
create policy "machines_write_staff" on public.machines
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Machine assignments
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

-- Checklists
drop policy if exists "checklists_select" on public.checklists;
create policy "checklists_select" on public.checklists
  for select to authenticated
  using (
    public.is_staff()
    or created_by = auth.uid()
    or (public.current_role() = 'bodega' and type = 'bodega')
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

drop policy if exists "checklists_delete_admin" on public.checklists;
create policy "checklists_delete_admin" on public.checklists
  for delete to authenticated using (public.is_admin());

-- Notifications
drop policy if exists "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications
  for select to authenticated
  using (user_id is null or user_id = auth.uid());

drop policy if exists "notifications_insert" on public.notifications;
create policy "notifications_insert" on public.notifications
  for insert to authenticated with check (true);

drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications
  for update to authenticated
  using (user_id is null or user_id = auth.uid())
  with check (user_id is null or user_id = auth.uid());

-- Activity log
drop policy if exists "activity_select" on public.activity_log;
create policy "activity_select" on public.activity_log
  for select to authenticated using (true);

drop policy if exists "activity_insert" on public.activity_log;
create policy "activity_insert" on public.activity_log
  for insert to authenticated with check (true);

-- -------------------------------------------------------------
-- Storage: firmas digitales
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('signatures', 'signatures', true)
on conflict (id) do nothing;

drop policy if exists "signatures_public_read" on storage.objects;
create policy "signatures_public_read" on storage.objects
  for select using (bucket_id = 'signatures');

drop policy if exists "signatures_authenticated_insert" on storage.objects;
create policy "signatures_authenticated_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'signatures');

-- =============================================================
-- CÃ“MO ASIGNAR EL PRIMER ADMIN (ejecutar en SQL Editor de Supabase)
-- =============================================================
-- 1) Registra tu usuario desde /register en la app.
-- 2) Ejecuta una de estas opciones:

-- OpciÃ³n A: por correo
-- update public.profiles set role = 'admin' where email = 'tu-correo@dominio.com';

-- OpciÃ³n B: por id de usuario (Auth > Users)
-- update public.profiles set role = 'admin' where id = 'UUID-DEL-USUARIO';

-- OpciÃ³n C: hacer admin al primer usuario registrado
-- update public.profiles set role = 'admin'
-- where id = (select id from public.profiles order by created_at asc limit 1);

-- Verifica:
-- select id, email, full_name, role from public.profiles;

