-- Catálogo web (repo Navi-web): lectura pública sin costos, cuentas de clientes,
-- favoritos y pedidos web que apartan las piezas 24 horas.
-- Los clientes entran con correo y contraseña; el personal de Navi Caja entra con código.

-- 0) Seguridad: los clientes crean cuenta con contraseña y sin confirmar el correo, así que alguien
--    podría registrarse con el correo de una persona del personal. Por eso el acceso del personal
--    solo cuenta en sesiones abiertas con el código del correo (Supabase lo anota en cada sesión).
create or replace function correo_actual() returns text
language sql stable security definer set search_path = '' as $$
  select lower(auth.jwt() ->> 'email')
  where exists (
    select 1 from auth.mfa_amr_claims c
    where c.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and c.authentication_method in ('otp', 'magiclink')
  );
$$;
revoke execute on function correo_actual() from public, anon;
grant execute on function correo_actual() to authenticated;

-- 1) Fecha de alta de cada producto («Más nuevos» y «Nuevos esta semana»).
alter table productos add column if not exists creado_el timestamptz;
alter table productos alter column creado_el set default now();

-- 2) Perfil del cliente web (datos de entrega que se guardan para la próxima vez).
create table if not exists clientes_web (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  whatsapp text not null default '',
  zona text not null default '',
  direccion text not null default '',
  creado_el timestamptz not null default now()
);
alter table clientes_web enable row level security;
drop policy if exists "propio" on clientes_web;
create policy "propio" on clientes_web for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "personal lee" on clientes_web;
create policy "personal lee" on clientes_web for select to authenticated using (es_miembro());

-- 3) Favoritos.
create table if not exists favoritos (
  usuario uuid not null default auth.uid() references auth.users (id) on delete cascade,
  codigo text not null references productos (codigo) on update cascade on delete cascade,
  creado_el timestamptz not null default now(),
  primary key (usuario, codigo)
);
alter table favoritos enable row level security;
drop policy if exists "propio" on favoritos;
create policy "propio" on favoritos for all to authenticated
  using (usuario = auth.uid()) with check (usuario = auth.uid());

-- 4) Pedidos web. Solo se crean con crear_pedido_web(); apartan las piezas 24 horas.
create sequence if not exists pedidos_web_numero;
create table if not exists pedidos_web (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default ('NV-' || lpad(nextval('pedidos_web_numero')::text, 4, '0')),
  usuario uuid references auth.users (id) on delete set null,
  correo text not null default '',
  nombre text not null,
  whatsapp text not null,
  entrega text not null check (entrega in ('Margarita', 'Nacional')),
  zona text not null default '',
  direccion text not null default '',
  metodo text not null check (metodo in ('Pago Móvil', 'Transferencia', 'Binance', 'Efectivo')),
  nota text not null default '',
  items jsonb not null,           -- [{codigo, descripcion, cantidad, precio}]
  total numeric not null,          -- en dólares
  tasa numeric not null,           -- BCV del momento
  total_bs numeric not null,
  estado text not null default 'Esperando' check (estado in ('Esperando', 'Confirmado', 'Cancelado')),
  aparta_hasta timestamptz not null default now() + interval '24 hours',
  creado_el timestamptz not null default now(),
  atendido_el timestamptz,
  atendido_por text
);
create index if not exists pedidos_web_esperando on pedidos_web (aparta_hasta) where estado = 'Esperando';
alter table pedidos_web enable row level security;
drop policy if exists "cliente lee los suyos" on pedidos_web;
create policy "cliente lee los suyos" on pedidos_web for select to authenticated using (usuario = auth.uid());
drop policy if exists "personal lee" on pedidos_web;
create policy "personal lee" on pedidos_web for select to authenticated using (es_miembro());
drop policy if exists "personal atiende" on pedidos_web;
create policy "personal atiende" on pedidos_web for update to authenticated
  using (puede('vender', 'editar') or puede('ventas', 'editar'))
  with check (puede('vender', 'editar') or puede('ventas', 'editar'));

-- El personal solo cambia el estado; el resto del pedido no se toca.
create or replace function cuidar_pedido_web() returns trigger
language plpgsql set search_path = public as $$
declare e text := new.estado;
begin
  if e = old.estado then raise exception 'Solo se puede confirmar o cancelar el pedido.'; end if;
  if old.estado <> 'Esperando' then raise exception 'Ese pedido ya fue atendido.'; end if;
  new := old;
  new.estado := e; new.atendido_el := now(); new.atendido_por := correo_actual();
  return new;
end $$;
drop trigger if exists cuidar_pedido_web on pedidos_web;
create trigger cuidar_pedido_web before update on pedidos_web
  for each row execute function cuidar_pedido_web();

-- Piezas apartadas ahora mismo por pedidos web.
create or replace function apartadas() returns table (codigo text, cantidad bigint)
language sql stable security definer set search_path = public as $$
  select i->>'codigo', sum((i->>'cantidad')::int)
  from pedidos_web p, jsonb_array_elements(p.items) i
  where p.estado = 'Esperando' and p.aparta_hasta > now()
  group by 1;
$$;

-- 5) Catálogo público: sin costo ni proveedor. Stock = inicial + compras recibidas − vendidas − apartadas.
create or replace function catalogo() returns table (
  codigo text, categoria text, descripcion text, color text, material text,
  precio numeric, foto text, stock int, creado_el timestamptz
)
language sql stable security definer set search_path = public as $$
  with entradas as (
    select c.codigo, sum(c.cantidad) n from compras c
    left join pedidos pe on pe.id = c.pedido
    where c.pedido is null or pe.recibido_el is not null
    group by 1
  ), vendidas as (
    select v.codigo, sum(v.cantidad) n from ventas v group by 1
  )
  select p.codigo, p.categoria, p.descripcion, p.color, p.material, p.precio, p.foto,
         (p.stock_inicial + coalesce(e.n, 0) - coalesce(v.n, 0) - coalesce(a.cantidad, 0))::int,
         p.creado_el
  from productos p
  left join entradas e on e.codigo = p.codigo
  left join vendidas v on v.codigo = p.codigo
  left join apartadas() a on a.codigo = p.codigo
  where p.activo;
$$;

-- Tasa BCV que usa la tienda.
create or replace function tasa_tienda() returns table (tasa numeric, fecha date)
language sql stable security definer set search_path = public as $$
  select tasa_hoy, tasa_fecha from ajustes where id = 1;
$$;

-- 6) Crear el pedido: precios y stock salen de la base, no del navegador.
create or replace function crear_pedido_web(
  p_items jsonb, p_nombre text, p_whatsapp text, p_entrega text, p_zona text,
  p_direccion text, p_metodo text, p_nota text
) returns table (numero text, total numeric, total_bs numeric, tasa numeric)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  it jsonb; cod text; cant int; disp int; prod record;
  lineas jsonb := '[]'::jsonb; suma numeric := 0; t numeric; num text;
begin
  if uid is null then raise exception 'Entra con tu cuenta para hacer el pedido.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Tu carrito está vacío.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Son demasiadas piezas distintas en un pedido.'; end if;
  if coalesce(trim(p_nombre), '') = '' or coalesce(trim(p_whatsapp), '') = '' then raise exception 'Faltan tu nombre o tu WhatsApp.'; end if;
  if (select count(*) from pedidos_web where usuario = uid and estado = 'Esperando' and aparta_hasta > now()) >= 3 then
    raise exception 'Ya tienes 3 pedidos esperando confirmación. Escríbenos por WhatsApp.';
  end if;
  select tasa_hoy into t from ajustes where id = 1;
  if t is null or t <= 0 then raise exception 'La tasa del día todavía no está lista. Intenta en unos minutos.'; end if;

  -- Un pedido a la vez, para que dos personas no se lleven la misma última pieza.
  perform pg_advisory_xact_lock(hashtext('pedidos_web'));

  for it in select * from jsonb_array_elements(p_items) loop
    cod := it->>'codigo'; cant := coalesce((it->>'cantidad')::int, 0);
    if cant < 1 or cant > 20 then raise exception 'Cantidad no válida.'; end if;
    select c.descripcion, c.precio, c.stock into prod from catalogo() c where c.codigo = cod;
    if not found then raise exception 'Una de las piezas ya no está en la tienda.'; end if;
    disp := prod.stock;
    if cant > disp then
      raise exception 'Solo quedan % de «%».', greatest(disp, 0), prod.descripcion;
    end if;
    lineas := lineas || jsonb_build_object('codigo', cod, 'descripcion', prod.descripcion, 'cantidad', cant, 'precio', prod.precio);
    suma := suma + cant * prod.precio;
  end loop;

  insert into pedidos_web (usuario, correo, nombre, whatsapp, entrega, zona, direccion, metodo, nota, items, total, tasa, total_bs)
  values (uid, coalesce(auth.jwt() ->> 'email', ''), trim(p_nombre), trim(p_whatsapp), p_entrega, coalesce(p_zona, ''),
          coalesce(p_direccion, ''), p_metodo, left(coalesce(p_nota, ''), 500), lineas, round(suma, 2), t, round(suma * t, 2))
  returning pedidos_web.numero into num;

  insert into clientes_web (id, nombre, whatsapp, zona, direccion)
  values (uid, trim(p_nombre), trim(p_whatsapp), coalesce(p_zona, ''), coalesce(p_direccion, ''))
  on conflict (id) do update set nombre = excluded.nombre, whatsapp = excluded.whatsapp,
    zona = excluded.zona, direccion = excluded.direccion;

  return query select num, round(suma, 2), round(suma * t, 2), t;
end $$;

-- 7) Permisos de las funciones.
revoke execute on function apartadas(), catalogo(), tasa_tienda(), crear_pedido_web(jsonb, text, text, text, text, text, text, text),
  cuidar_pedido_web() from public;
grant execute on function catalogo(), tasa_tienda() to anon, authenticated;
grant execute on function apartadas() to authenticated;
grant execute on function crear_pedido_web(jsonb, text, text, text, text, text, text, text) to authenticated;
