-- =============================================================
-- Genesis Montaje Industrial - Gestion integral de Ordenes de Trabajo
-- =============================================================
-- Esta migracion es incremental y no elimina datos. Extiende el
-- esquema existente con ciclo de vida, asignaciones, avances,
-- materiales, evidencias, historial de estados y codigos atomicos.
-- =============================================================

-- -------------------------------------------------------------
-- 1. Columnas nuevas en work_orders
-- -------------------------------------------------------------
alter table public.work_orders
  add column if not exists work_type text,
  add column if not exists scheduled_date date,
  add column if not exists start_date date,
  add column if not exists started_at timestamptz,
  add column if not exists finished_at timestamptz,
  add column if not exists progress integer not null default 0,
  add column if not exists vehicle_id uuid references public.vehicles(id) on delete set null,
  add column if not exists machine_id uuid references public.machines(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists closed_at timestamptz,
  add column if not exists closed_by uuid references public.profiles(id) on delete set null,
  add column if not exists close_notes text,
  add column if not exists close_result text,
  add column if not exists reopened_at timestamptz,
  add column if not exists reopened_by uuid references public.profiles(id) on delete set null,
  add column if not exists reopen_reason text,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles(id) on delete set null,
  add column if not exists cancellation_reason text;

alter table public.work_orders
  drop constraint if exists work_orders_progress_check;
alter table public.work_orders
  add constraint work_orders_progress_check check (progress between 0 and 100);

-- -------------------------------------------------------------
-- 2. Migracion de estados al nuevo ciclo de vida
-- -------------------------------------------------------------
alter table public.work_orders
  drop constraint if exists work_orders_status_check;

update public.work_orders set status = case status
  when 'pendiente' then 'pendiente_aprobacion'
  when 'en_progreso' then 'en_ejecucion'
  when 'en_revision' then 'en_espera'
  when 'completada' then 'finalizada'
  when 'cancelada' then 'cancelada'
  else status
end
where status in ('pendiente', 'en_progreso', 'en_revision', 'completada');

alter table public.work_orders
  add constraint work_orders_status_check
  check (status in (
    'borrador', 'pendiente_aprobacion', 'aprobada', 'asignada',
    'en_ejecucion', 'en_espera', 'finalizada', 'cerrada', 'cancelada'
  ));

update public.work_orders
  set progress = case
    when status in ('borrador', 'pendiente_aprobacion', 'aprobada', 'asignada') then 0
    when status in ('finalizada', 'cerrada') then 100
    when status = 'cancelada' then progress
    else greatest(1, least(99, progress))
  end
where true;

update public.work_orders
  set scheduled_date = delivery_date
where scheduled_date is null and delivery_date is not null;

create index if not exists work_orders_vehicle_idx on public.work_orders (vehicle_id);
create index if not exists work_orders_machine_idx on public.work_orders (machine_id);
create index if not exists work_orders_scheduled_idx on public.work_orders (scheduled_date);

-- -------------------------------------------------------------
-- 3. Codigos unicos y atomicos
-- -------------------------------------------------------------
create table if not exists public.work_order_code_counters (
  year integer primary key,
  last_value integer not null default 0
);

alter table public.work_order_code_counters enable row level security;

create or replace function public.next_work_order_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer := extract(year from now())::integer;
  v_value integer;
begin
  insert into public.work_order_code_counters (year, last_value)
  values (v_year, 1)
  on conflict (year) do update
    set last_value = public.work_order_code_counters.last_value + 1
  returning last_value into v_value;

  return format('OT-%s-%s', v_year, lpad(v_value::text, 3, '0'));
end;
$$;

-- Inicializa el contador a partir de los codigos existentes
insert into public.work_order_code_counters (year, last_value)
select
  year,
  max(value)
from (
  select
    extract(year from created_at)::integer as year,
    nullif(regexp_replace(code, '^OT-[0-9]{4}-', ''), code)::integer as value
  from public.work_orders
) existing
where value is not null
group by year
on conflict (year) do update
  set last_value = greatest(public.work_order_code_counters.last_value, excluded.last_value);

create or replace function public.set_work_order_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := public.next_work_order_code();
  end if;
  return new;
end;
$$;

drop trigger if exists work_orders_set_code on public.work_orders;
create trigger work_orders_set_code
  before insert on public.work_orders
  for each row execute function public.set_work_order_code();

-- -------------------------------------------------------------
-- 4. Tablas de asignacion, avances, materiales y evidencias
-- -------------------------------------------------------------
create table if not exists public.work_order_workers (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  user_name text not null default '',
  is_lead boolean not null default false,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_by_name text not null default '',
  assigned_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles(id) on delete set null,
  removed_by_name text not null default ''
);

create index if not exists work_order_workers_order_idx
  on public.work_order_workers (work_order_id, removed_at);
create index if not exists work_order_workers_user_idx
  on public.work_order_workers (user_id, removed_at);
create unique index if not exists work_order_workers_active_unique
  on public.work_order_workers (work_order_id, user_id)
  where removed_at is null and user_id is not null;

create table if not exists public.work_order_status_history (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references public.profiles(id) on delete set null,
  changed_by_name text not null default '',
  observation text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists work_order_status_history_order_idx
  on public.work_order_status_history (work_order_id, created_at);

create table if not exists public.work_order_updates (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  description text not null,
  observation text not null default '',
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'en_ejecucion',
  user_id uuid references public.profiles(id) on delete set null,
  user_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists work_order_updates_order_idx
  on public.work_order_updates (work_order_id, created_at);

-- Mantiene el progreso de la OT sincronizado con el ultimo avance registrado
create or replace function public.apply_work_order_progress_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.work_orders
    set progress = greatest(1, least(99, new.progress))
    where id = new.work_order_id
      and status in ('en_ejecucion', 'en_espera');
  return new;
end;
$$;

drop trigger if exists work_order_updates_apply_progress on public.work_order_updates;
create trigger work_order_updates_apply_progress
  after insert on public.work_order_updates
  for each row execute function public.apply_work_order_progress_update();

create table if not exists public.work_order_materials (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  name text not null,
  description text not null default '',
  quantity numeric(14, 3) not null check (quantity > 0),
  unit text not null default 'unidad',
  observations text not null default '',
  inventory_item_id uuid,
  registered_by uuid references public.profiles(id) on delete set null,
  registered_by_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists work_order_materials_order_idx
  on public.work_order_materials (work_order_id, created_at);

create table if not exists public.work_order_files (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  file_size bigint not null default 0,
  mime_type text not null default '',
  category text not null default 'evidencia'
    check (category in ('evidencia', 'documento', 'informe', 'otro')),
  uploaded_by uuid references public.profiles(id) on delete set null,
  uploaded_by_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists work_order_files_order_idx
  on public.work_order_files (work_order_id, created_at);

-- -------------------------------------------------------------
-- 5. Notificaciones idempotentes
-- -------------------------------------------------------------
alter table public.notifications
  add column if not exists dedupe_key text;

alter table public.notifications
  drop constraint if exists notifications_dedupe_key_key;
alter table public.notifications
  add constraint notifications_dedupe_key_key unique (dedupe_key);

-- -------------------------------------------------------------
-- 6. Funciones de autorizacion y transiciones
-- -------------------------------------------------------------
create or replace function public.is_work_order_worker(p_work_order uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.work_order_workers
    where work_order_id = p_work_order
      and user_id = auth.uid()
      and removed_at is null
  );
$$;

create or replace function public.can_access_work_order(p_work_order uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_staff()
    or public.current_role() = 'bodega'
    or exists (
      select 1 from public.work_orders w
      where w.id = p_work_order
        and (w.assigned_to = auth.uid() or w.created_by = auth.uid())
    )
    or public.is_work_order_worker(p_work_order),
    false
  );
$$;

create or replace function public.can_manage_work_order(p_work_order uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_staff()
    or exists (
      select 1 from public.work_orders w
      where w.id = p_work_order
        and (w.assigned_to = auth.uid() or w.created_by = auth.uid())
    )
    or public.is_work_order_worker(p_work_order),
    false
  );
$$;

create or replace function public.can_execute_work_order(p_work_order uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_staff()
    or exists (
      select 1 from public.work_orders w
      where w.id = p_work_order and w.assigned_to = auth.uid()
    )
    or public.is_work_order_worker(p_work_order),
    false
  );
$$;

create or replace function public.work_order_transition_allowed(p_from text, p_to text)
returns boolean
language sql
immutable
as $$
  select case p_from
    when 'borrador' then p_to in ('pendiente_aprobacion', 'aprobada', 'cancelada')
    when 'pendiente_aprobacion' then p_to in ('aprobada', 'borrador', 'cancelada')
    when 'aprobada' then p_to in ('asignada', 'cancelada')
    when 'asignada' then p_to in ('en_ejecucion', 'aprobada', 'cancelada')
    when 'en_ejecucion' then p_to in ('en_espera', 'finalizada', 'cancelada')
    when 'en_espera' then p_to in ('en_ejecucion', 'cancelada')
    when 'finalizada' then p_to in ('cerrada', 'en_ejecucion', 'cancelada')
    when 'cerrada' then p_to in ('finalizada')
    when 'cancelada' then false
    else false
  end;
$$;

create or replace function public.guard_work_order_status()
returns trigger
language plpgsql
as $$
begin
  if new.status is distinct from old.status then
    if coalesce(current_setting('genesis.wo_transition', true), '') <> 'on' then
      raise exception 'Los cambios de estado deben realizarse mediante transition_work_order';
    end if;
    if not public.work_order_transition_allowed(old.status, new.status) then
      raise exception 'Transicion no permitida: % -> %', old.status, new.status;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists work_orders_guard_status on public.work_orders;
create trigger work_orders_guard_status
  before update of status on public.work_orders
  for each row execute function public.guard_work_order_status();

create or replace function public.transition_work_order(
  p_work_order_id uuid,
  p_to_status text,
  p_observation text default '',
  p_payload jsonb default '{}'::jsonb
)
returns public.work_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wo public.work_orders;
  v_from text;
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_progress integer;
  v_history_id uuid := gen_random_uuid();
  v_notify_user uuid;
  v_target uuid;
  v_reason text;
begin
  select * into v_wo from public.work_orders where id = p_work_order_id for update;
  if not found then
    raise exception 'Orden de trabajo no encontrada';
  end if;
  if v_actor is null then
    raise exception 'Sesion no valida';
  end if;
  if not public.can_manage_work_order(p_work_order_id) then
    raise exception 'No tienes permisos para gestionar esta orden de trabajo';
  end if;

  -- Reintentos idempotentes: si ya esta en el estado destino, no duplica registros
  if v_wo.status = p_to_status then
    return v_wo;
  end if;

  if not public.work_order_transition_allowed(v_wo.status, p_to_status) then
    raise exception 'Transicion no permitida: % -> %', v_wo.status, p_to_status;
  end if;

  -- Permisos por tipo de accion (ademas de la visibilidad sobre la orden)
  if p_to_status in ('borrador', 'pendiente_aprobacion', 'aprobada', 'asignada', 'cancelada')
     and not public.is_staff() then
    raise exception 'Solo administradores y supervisores pueden aprobar, asignar o cancelar';
  end if;

  if p_to_status in ('en_ejecucion', 'en_espera', 'finalizada', 'cerrada')
     and not public.can_execute_work_order(p_work_order_id) then
    raise exception 'No tienes permisos para ejecutar o cerrar esta orden';
  end if;

  select coalesce(nullif(full_name, ''), email, 'Sistema') into v_actor_name
  from public.profiles where id = v_actor;

  if p_to_status in ('asignada', 'en_ejecucion') then
    if v_wo.assigned_to is null and not exists (
      select 1 from public.work_order_workers
      where work_order_id = p_work_order_id and removed_at is null
    ) then
      raise exception 'Debes asignar un responsable o trabajador antes de continuar';
    end if;
  end if;

  if p_to_status = 'cerrada' then
    if coalesce(p_payload ->> 'close_notes', '') = '' then
      raise exception 'El cierre requiere la descripcion del trabajo realizado';
    end if;
    v_wo.close_notes := p_payload ->> 'close_notes';
    v_wo.close_result := p_payload ->> 'close_result';
    v_wo.closed_at := now();
    v_wo.closed_by := v_actor;
  end if;

  if p_to_status = 'cancelada' then
    v_reason := coalesce(nullif(p_payload ->> 'cancellation_reason', ''), nullif(p_observation, ''));
    if coalesce(v_reason, '') = '' then
      raise exception 'La cancelacion requiere un motivo';
    end if;
    v_wo.cancellation_reason := v_reason;
    v_wo.cancelled_at := now();
    v_wo.cancelled_by := v_actor;
  end if;

  if p_to_status = 'finalizada' and v_wo.status = 'cerrada' then
    if not public.is_admin() then
      raise exception 'Solo un administrador puede reabrir una orden cerrada';
    end if;
    v_reason := coalesce(p_payload ->> 'reopen_reason', '');
    if v_reason = '' then
      raise exception 'La reapertura requiere un motivo';
    end if;
    v_wo.reopen_reason := v_reason;
    v_wo.reopened_at := now();
    v_wo.reopened_by := v_actor;
    v_wo.closed_at := null;
    v_wo.closed_by := null;
    v_wo.close_notes := null;
    v_wo.close_result := null;
  end if;

  if p_payload ? 'progress' then
    v_progress := greatest(0, least(100, coalesce((p_payload ->> 'progress')::integer, v_wo.progress)));
  else
    v_progress := v_wo.progress;
  end if;

  if p_to_status in ('borrador', 'pendiente_aprobacion', 'aprobada', 'asignada') then
    v_progress := 0;
  elsif p_to_status = 'en_ejecucion' then
    if v_progress >= 100 then v_progress := 99; end if;
    if v_progress <= 0 then v_progress := greatest(1, least(99, v_wo.progress)); end if;
    v_wo.started_at := coalesce(v_wo.started_at, now());
    v_wo.start_date := coalesce(v_wo.start_date, current_date);
  elsif p_to_status in ('finalizada', 'cerrada') then
    v_progress := 100;
    v_wo.finished_at := coalesce(v_wo.finished_at, now());
  end if;

  if p_to_status = 'aprobada' then
    v_wo.approved_at := now();
    v_wo.approved_by := v_actor;
  end if;

  v_from := v_wo.status;
  v_wo.status := p_to_status;
  v_wo.progress := v_progress;

  perform set_config('genesis.wo_transition', 'on', true);

  update public.work_orders set
    status = v_wo.status,
    progress = v_wo.progress,
    work_type = v_wo.work_type,
    scheduled_date = v_wo.scheduled_date,
    start_date = v_wo.start_date,
    started_at = v_wo.started_at,
    finished_at = v_wo.finished_at,
    approved_at = v_wo.approved_at,
    approved_by = v_wo.approved_by,
    closed_at = v_wo.closed_at,
    closed_by = v_wo.closed_by,
    close_notes = v_wo.close_notes,
    close_result = v_wo.close_result,
    reopened_at = v_wo.reopened_at,
    reopened_by = v_wo.reopened_by,
    reopen_reason = v_wo.reopen_reason,
    cancelled_at = v_wo.cancelled_at,
    cancelled_by = v_wo.cancelled_by,
    cancellation_reason = v_wo.cancellation_reason
  where id = p_work_order_id
  returning * into v_wo;

  insert into public.work_order_status_history (
    id, work_order_id, from_status, to_status, changed_by, changed_by_name, observation
  ) values (
    v_history_id, p_work_order_id, v_from, p_to_status, v_actor, coalesce(v_actor_name, 'Sistema'), coalesce(p_observation, '')
  );

  insert into public.activity_log (entity_type, entity_id, action, description, user_id, user_name)
  values (
    'work_order', p_work_order_id, 'estado',
    format('%s cambio de %s a %s', v_wo.code, v_from, p_to_status),
    v_actor, coalesce(v_actor_name, 'Sistema')
  );

  for v_notify_user in
    select distinct target from (
      select v_wo.assigned_to as target
      union
      select user_id from public.work_order_workers
        where work_order_id = p_work_order_id and removed_at is null
    ) people where target is not null
  loop
    insert into public.notifications (user_id, title, message, type, read, link, dedupe_key)
    values (
      v_notify_user,
      format('OT %s: %s', v_wo.code, p_to_status),
      format('La orden %s cambio al estado %s.', v_wo.code, p_to_status),
      'info', false, '/work-orders/' || p_work_order_id::text,
      format('wo_transition:%s:%s', v_history_id, v_notify_user)
    )
    on conflict (dedupe_key) do nothing;
  end loop;

  return v_wo;
end;
$$;

-- -------------------------------------------------------------
-- 7. Auditoria inmutable
-- -------------------------------------------------------------
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Los registros de auditoria son inmutables';
end;
$$;

drop trigger if exists activity_log_immutable on public.activity_log;
create trigger activity_log_immutable
  before update or delete on public.activity_log
  for each row execute function public.prevent_audit_mutation();

-- -------------------------------------------------------------
-- 8. RLS de nuevas tablas
-- -------------------------------------------------------------
alter table public.work_order_workers enable row level security;
alter table public.work_order_status_history enable row level security;
alter table public.work_order_updates enable row level security;
alter table public.work_order_materials enable row level security;
alter table public.work_order_files enable row level security;

-- Amplia la visibilidad de work_orders a trabajadores asignados
drop policy if exists "wo_select" on public.work_orders;
create policy "wo_select" on public.work_orders
  for select to authenticated
  using (
    public.is_staff()
    or public.current_role() = 'bodega'
    or assigned_to = auth.uid()
    or created_by = auth.uid()
    or public.is_work_order_worker(id)
  );

-- La edicion directa de la OT queda restringida a staff. Los cambios de
-- estado de trabajadores se canalizan por transition_work_order (security definer).
drop policy if exists "wo_update_staff" on public.work_orders;
create policy "wo_update_staff" on public.work_orders
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- Trabajadores
drop policy if exists "work_order_workers_select" on public.work_order_workers;
create policy "work_order_workers_select" on public.work_order_workers
  for select to authenticated
  using (public.can_access_work_order(work_order_id));

drop policy if exists "work_order_workers_write" on public.work_order_workers;
create policy "work_order_workers_write" on public.work_order_workers
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- Historial de estados (solo lectura; escritura via funcion definer)
drop policy if exists "work_order_status_history_select" on public.work_order_status_history;
create policy "work_order_status_history_select" on public.work_order_status_history
  for select to authenticated
  using (public.can_access_work_order(work_order_id));

-- Avances (append-only)
drop policy if exists "work_order_updates_select" on public.work_order_updates;
create policy "work_order_updates_select" on public.work_order_updates
  for select to authenticated
  using (public.can_access_work_order(work_order_id));

drop policy if exists "work_order_updates_insert" on public.work_order_updates;
create policy "work_order_updates_insert" on public.work_order_updates
  for insert to authenticated
  with check (public.can_execute_work_order(work_order_id));

-- Materiales
drop policy if exists "work_order_materials_select" on public.work_order_materials;
create policy "work_order_materials_select" on public.work_order_materials
  for select to authenticated
  using (public.can_access_work_order(work_order_id));

drop policy if exists "work_order_materials_insert" on public.work_order_materials;
create policy "work_order_materials_insert" on public.work_order_materials
  for insert to authenticated
  with check (
    public.can_execute_work_order(work_order_id)
    or public.current_role() = 'bodega'
  );

drop policy if exists "work_order_materials_update" on public.work_order_materials;
create policy "work_order_materials_update" on public.work_order_materials
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "work_order_materials_delete" on public.work_order_materials;
create policy "work_order_materials_delete" on public.work_order_materials
  for delete to authenticated
  using (
    public.is_staff()
    or public.can_manage_work_order(work_order_id)
    or public.current_role() = 'bodega'
  );

-- Evidencias
drop policy if exists "work_order_files_select" on public.work_order_files;
create policy "work_order_files_select" on public.work_order_files
  for select to authenticated
  using (public.can_access_work_order(work_order_id));

drop policy if exists "work_order_files_insert" on public.work_order_files;
create policy "work_order_files_insert" on public.work_order_files
  for insert to authenticated
  with check (
    public.can_execute_work_order(work_order_id)
    or public.current_role() = 'bodega'
  );

drop policy if exists "work_order_files_delete" on public.work_order_files;
create policy "work_order_files_delete" on public.work_order_files
  for delete to authenticated
  using (
    public.is_staff()
    or public.can_manage_work_order(work_order_id)
    or public.current_role() = 'bodega'
    or uploaded_by = auth.uid()
  );

-- -------------------------------------------------------------
-- 9. Storage privado para evidencias
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'work-order-files',
  'work-order-files',
  false,
  10485760,
  array[
    'image/jpeg', 'image/png', 'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "work_order_files_storage_read" on storage.objects;
create policy "work_order_files_storage_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'work-order-files'
    and (storage.foldername(name))[1] = 'work-orders'
    and (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    and public.can_access_work_order(((storage.foldername(name))[2])::uuid)
  );

drop policy if exists "work_order_files_storage_insert" on storage.objects;
create policy "work_order_files_storage_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'work-order-files'
    and (storage.foldername(name))[1] = 'work-orders'
    and (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    and (
      public.can_execute_work_order(((storage.foldername(name))[2])::uuid)
      or public.current_role() = 'bodega'
    )
  );

drop policy if exists "work_order_files_storage_delete" on storage.objects;
create policy "work_order_files_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'work-order-files'
    and (storage.foldername(name))[1] = 'work-orders'
    and (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    and (
      public.can_manage_work_order(((storage.foldername(name))[2])::uuid)
      or public.current_role() = 'bodega'
    )
  );

-- =============================================================
-- FIN DE MIGRACION
-- =============================================================
