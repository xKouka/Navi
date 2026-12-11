-- Devoluciones y cambios: una devolución es una venta con cantidad negativa que apunta a la venta original.
alter table ventas drop constraint if exists ventas_cantidad_check;
alter table ventas add constraint ventas_cantidad_check check (cantidad <> 0);
alter table ventas add column if not exists devolucion_de uuid references ventas (id) on delete cascade;
create index if not exists ventas_devolucion_de on ventas (devolucion_de);

-- Nadie puede devolver más piezas de las que se vendieron.
create or replace function cuidar_devolucion() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  vendidas int;
  devueltas int;
begin
  if new.devolucion_de is null then
    if new.cantidad < 0 then raise exception 'Una cantidad negativa tiene que ser la devolución de una venta.'; end if;
    return new;
  end if;
  if new.cantidad > 0 then raise exception 'Una devolución lleva cantidad negativa.'; end if;
  select cantidad into vendidas from ventas where id = new.devolucion_de;
  if vendidas is null or vendidas < 0 then raise exception 'La venta que se devuelve no existe.'; end if;
  select coalesce(-sum(cantidad), 0) into devueltas from ventas where devolucion_de = new.devolucion_de and id <> new.id;
  if devueltas - new.cantidad > vendidas then
    raise exception 'Solo quedan % piezas por devolver de esa venta.', vendidas - devueltas;
  end if;
  return new;
end $$;

drop trigger if exists cuidar_devolucion on ventas;
create trigger cuidar_devolucion before insert or update on ventas
  for each row execute function cuidar_devolucion();

-- Reportes: «Solo mirar» los puede ver; el Vendedor no.
update roles set permisos = permisos || '{"reportes": "ver"}'::jsonb where id = 'mirar';
update roles set permisos = permisos || '{"reportes": "no"}'::jsonb where id = 'vendedor';
