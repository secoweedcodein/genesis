-- =============================================================
-- Genesis Montaje Industrial - Endurecimiento de la capa de servicios OT
-- =============================================================
-- Migración incremental: índices para filtros/orden, unicidad del
-- responsable principal y permisos de bodega para actualizar materiales.
-- No elimina datos.
-- =============================================================

-- -------------------------------------------------------------
-- 1. Índices para búsqueda, filtros y ordenamiento
-- -------------------------------------------------------------
create index if not exists work_orders_status_created_idx
  on public.work_orders (status, created_at desc);

create index if not exists work_orders_priority_idx
  on public.work_orders (priority);

create index if not exists work_orders_delivery_idx
  on public.work_orders (delivery_date);

create index if not exists work_orders_assigned_idx
  on public.work_orders (assigned_to, status);

create index if not exists work_orders_finished_idx
  on public.work_orders (finished_at desc);

-- -------------------------------------------------------------
-- 2. Unicidad del responsable principal por OT
-- -------------------------------------------------------------
-- Limpia posibles duplicados históricos antes de crear el índice.
with ranked as (
  select id,
         row_number() over (
           partition by work_order_id
           order by assigned_at asc, id asc
         ) as position
  from public.work_order_workers
  where is_lead = true and removed_at is null
)
update public.work_order_workers w
set is_lead = false
from ranked r
where w.id = r.id and r.position > 1;

create unique index if not exists work_order_workers_one_lead
  on public.work_order_workers (work_order_id)
  where is_lead = true and removed_at is null;

-- -------------------------------------------------------------
-- 3. Bodega puede actualizar materiales (además de staff)
-- -------------------------------------------------------------
drop policy if exists "work_order_materials_update" on public.work_order_materials;
create policy "work_order_materials_update" on public.work_order_materials
  for update to authenticated
  using (
    public.is_staff()
    or public.current_role() = 'bodega'
  )
  with check (
    public.is_staff()
    or public.current_role() = 'bodega'
  );

-- -------------------------------------------------------------
-- 4. Historial de estados inmutable (se permite el borrado en
--    cascada cuando se elimina la OT)
-- -------------------------------------------------------------
drop trigger if exists work_order_status_history_immutable on public.work_order_status_history;
create trigger work_order_status_history_immutable
  before update on public.work_order_status_history
  for each row execute function public.prevent_audit_mutation();

-- -------------------------------------------------------------
-- 5. Avances append-only (sin edición; el borrado en cascada de la
--    OT sigue permitido)
-- -------------------------------------------------------------
drop trigger if exists work_order_updates_immutable on public.work_order_updates;
create trigger work_order_updates_immutable
  before update on public.work_order_updates
  for each row execute function public.prevent_audit_mutation();

-- =============================================================
-- FIN DE MIGRACIÓN
-- =============================================================
