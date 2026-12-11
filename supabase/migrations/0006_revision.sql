-- 0006: revisión de seguridad y de cálculos (11 dic 2026).
-- Ventas: cada acción con su permiso, quién la anotó lo pone la base, sin montos negativos ni devoluciones falsas.
-- Abonos: guardan su tasa. Ajustes: solo quien tiene permiso; la tasa BCV entra por una función aparte.
-- Capturas: solo el administrador puede borrarlas. Funciones: no se pueden llamar sin entrar.

alter table abonos add column if not exists tasa numeric;

-- ventas: split by operation
drop policy if exists "escribir" on ventas;
create policy "ventas: crear" on ventas for insert to authenticated
  with check (puede('vender','editar') or puede('ventas','editar') or puede('fiados','editar'));
create policy "ventas: cambiar" on ventas for update to authenticated
  using (puede('ventas','editar') or puede('fiados','editar'))
  with check (puede('ventas','editar') or puede('fiados','editar'));
create policy "ventas: borrar" on ventas for delete to authenticated using (puede('ventas','editar'));

create or replace function cuidar_venta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Una devolución devuelve su parte del descuento (en negativo); una venta normal nunca lleva montos negativos.
  if new.precio < 0 or new.delivery < 0 or new.costo_unit < 0
     or (new.devolucion_de is null and new.descuento < 0)
     or (new.devolucion_de is not null and new.descuento > 0) then
    raise exception 'Montos negativos no permitidos.';
  end if;
  if tg_op = 'INSERT' then
    new.creado_por := correo_actual(); new.creado_el := now();
  else
    new.creado_por := old.creado_por; new.creado_el := old.creado_el;
    if not puede('ventas','editar') then
      if (new.fecha, new.cliente, new.codigo, new.cantidad, new.precio, new.descuento, new.delivery, new.costo_unit, new.devolucion_de)
         is distinct from
         (old.fecha, old.cliente, old.codigo, old.cantidad, old.precio, old.descuento, old.delivery, old.costo_unit, old.devolucion_de) then
        raise exception 'Solo quien edita ventas puede cambiar los datos de una venta.';
      end if;
      -- Cobrar un fiado sí cambia el método y la tasa; una venta ya pagada no.
      if (new.metodo, new.tasa) is distinct from (old.metodo, old.tasa) and old.estado <> 'Fiado' then
        raise exception 'Solo quien edita ventas puede cambiar cómo se pagó una venta.';
      end if;
    end if;
    if old.devolucion_de is null and new.cantidad < (select coalesce(-sum(cantidad),0) from ventas where devolucion_de = old.id) then
      raise exception 'Ya se devolvieron más piezas.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists cuidar_venta on ventas;
create trigger cuidar_venta before insert or update on ventas for each row execute function cuidar_venta();

create or replace function cuidar_devolucion() returns trigger
language plpgsql security definer set search_path = public as $$
declare orig ventas; devueltas int;
begin
  if new.devolucion_de is null then
    if new.cantidad < 0 then raise exception 'Una cantidad negativa tiene que ser la devolución de una venta.'; end if;
    return new;
  end if;
  if new.cantidad > 0 then raise exception 'Una devolución lleva cantidad negativa.'; end if;
  select * into orig from ventas where id = new.devolucion_de for update;
  if orig.id is null or orig.cantidad < 0 then raise exception 'La venta que se devuelve no existe.'; end if;
  if new.codigo <> orig.codigo or new.precio > orig.precio then
    raise exception 'La devolución tiene que ser del mismo producto y al mismo precio o menos.';
  end if;
  select coalesce(-sum(cantidad), 0) into devueltas from ventas where devolucion_de = new.devolucion_de and id <> new.id;
  if devueltas - new.cantidad > orig.cantidad then
    raise exception 'Solo quedan % piezas por devolver de esa venta.', orig.cantidad - devueltas;
  end if;
  return new;
end $$;

-- abonos: no delete except ventas editors / admin
drop policy if exists "escribir" on abonos;
create policy "abonos: crear" on abonos for insert to authenticated with check (puede('fiados','editar'));
create policy "abonos: cambiar" on abonos for update to authenticated using (puede('fiados','editar')) with check (puede('fiados','editar'));
create policy "abonos: borrar" on abonos for delete to authenticated using (puede('ventas','editar'));

-- ajustes: only ajustes:editar; BCV rate through a narrow RPC
drop policy if exists "escribir" on ajustes;
create policy "escribir" on ajustes for update to authenticated
  using (puede('ajustes','editar')) with check (puede('ajustes','editar'));
create or replace function actualizar_tasa_bcv(p_tasa numeric, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_miembro() then raise exception 'No autorizado.'; end if;
  if p_tasa is null or p_tasa <= 0 or p_tasa > 1000000 then raise exception 'Tasa inválida.'; end if;
  update ajustes set tasa_hoy = p_tasa, tasa_fecha = p_fecha, tasa_fuente = 'bcv', actualizado_el = now()
   where id = 1 and (tasa_fuente = 'bcv' or tasa_fecha is null or p_fecha > tasa_fecha);
end $$;

-- storage: app never deletes comprobantes
drop policy if exists "comprobantes: borrar" on storage.objects;
create policy "comprobantes: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and public.es_admin());

-- functions: no anon RPC, fixed search_path
alter function correo_actual() set search_path = '';
alter function correo_admin() set search_path = '';
revoke execute on function es_miembro(), es_admin(), puede(text,text), hay_miembros(), correo_actual(), actualizar_tasa_bcv(numeric,date) from public, anon;
grant execute on function es_miembro(), es_admin(), puede(text,text), hay_miembros(), correo_actual(), actualizar_tasa_bcv(numeric,date) to authenticated;
-- miembros: one row per lowercase email
create unique index if not exists miembros_email_lower on miembros (lower(email));
