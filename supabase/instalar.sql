-- Navi Caja: todo lo necesario para la base de Supabase, en un solo archivo.
-- Pégalo completo en Supabase > SQL Editor > New query y pulsa Run. Solo se ejecuta una vez.
-- Generado de supabase/migrations/*.sql. No trae datos: los datos viven solo en Supabase.

-- ===== 0001_inicial.sql =====
-- Navi Caja: tablas iniciales. Mismas columnas que la hoja «NAVI · Inventario y caja».
-- Solo las cuentas anotadas en «miembros» pueden leer o escribir.

create table miembros (
  email text primary key,
  nombre text not null
);

create or replace function es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where email = auth.jwt() ->> 'email');
$$;

create table ajustes (
  id int primary key default 1 check (id = 1),
  tasa_hoy numeric not null default 0,
  tasa_fecha date,
  tasa_fuente text not null default 'bcv' check (tasa_fuente in ('bcv', 'manual')),
  crec numeric not null default 0.5,
  sueldo numeric not null default 0.3,
  colchon numeric not null default 0.2,
  personas int not null default 2,
  stock_min int not null default 1,
  bolsa numeric not null default 0.05,
  impresion numeric not null default 0.23478,
  actualizado_el timestamptz not null default now()
);
insert into ajustes (id) values (1);

create table proveedores (
  nombre text primary key,
  whatsapp text,
  instagram text,
  dias_entrega text not null default '',
  pedido_min numeric not null default 0,
  ciudad text not null default ''
);

create table productos (
  codigo text primary key,
  categoria text not null,
  descripcion text not null,
  color text not null default '',
  material text not null default '',
  proveedor text references proveedores (nombre) on update cascade,
  costo numeric not null,
  precio numeric not null,
  stock_inicial int not null default 0,
  stock_minimo int,
  foto text,
  activo boolean not null default true
);

create table clientes (
  nombre text primary key,
  telefono text,
  instagram text,
  zona text,
  cumple text, -- MM-DD
  notas text not null default ''
);

create table ventas (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  cliente text not null default '',
  codigo text not null references productos (codigo) on update cascade,
  cantidad int not null check (cantidad > 0),
  precio numeric not null,
  descuento numeric not null default 0,
  delivery numeric not null default 0,
  metodo text,
  tasa numeric,
  canal text not null default 'En persona',
  entrega text not null default 'En persona',
  estado text not null check (estado in ('Pagado', 'Fiado')),
  cobrado_el date,
  costo_unit numeric not null,
  notas text not null default '',
  creado_el timestamptz not null default now(),
  creado_por text default (auth.jwt() ->> 'email')
);
create index ventas_fecha on ventas (fecha);
create index ventas_fiado on ventas (cliente) where estado = 'Fiado';

-- Un pedido grande al proveedor. Sus piezas suman al stock cuando llega (recibido_el).
create table pedidos (
  id text primary key,
  fecha date not null,
  proveedor text not null default '',
  pagado_en text not null default 'Bs' check (pagado_en in ('Bs', '$', 'USDT')),
  tasa numeric,
  gasto_envio uuid,
  recibido_el date,
  notas text not null default '',
  creado_el timestamptz not null default now()
);

create table compras (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  proveedor text not null default '',
  codigo text not null references productos (codigo) on update cascade,
  cantidad int not null check (cantidad > 0),
  costo numeric not null,
  tasa numeric,
  notas text not null default '',
  pedido text references pedidos (id) on delete cascade,
  creado_el timestamptz not null default now()
);

create table gastos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  concepto text not null,
  tipo text not null,
  pagado_en text not null check (pagado_en in ('Bs', '$', 'USDT')),
  monto numeric not null,
  tasa numeric,
  notas text not null default '',
  creado_el timestamptz not null default now()
);

create table abonos (
  id uuid primary key default gen_random_uuid(),
  fecha date,
  cliente text not null,
  monto numeric not null check (monto > 0),
  metodo text,
  notas text not null default '',
  saldado boolean not null default false,
  creado_el timestamptz not null default now()
);

create table cierres (
  semana date primary key check (extract(isodow from semana) = 1),
  bs_a_usdt numeric,
  tasa_cambio numeric,
  usdt_recibidos numeric,
  bs_en_banco numeric,
  notas text not null default '',
  cerrado_el date
);

do $$
declare t text;
begin
  foreach t in array array['ajustes','proveedores','productos','clientes','ventas','pedidos','compras','gastos','abonos','cierres'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "solo miembros" on %I for all to authenticated using (es_miembro()) with check (es_miembro())', t);
  end loop;
end $$;

alter table miembros enable row level security;
create policy "ver miembros" on miembros for select to authenticated using (es_miembro());


-- ===== 0002_roles_y_google.sql =====
-- Roles, permisos e inicio de sesión con Google.
-- Requiere activar el proveedor Google en Supabase: Authentication > Sign In / Providers > Google.
-- Cada persona entra con su cuenta de Google; solo puede usar la app si su correo está en «miembros».

create table roles (
  id text primary key,
  nombre text not null,
  admin boolean not null default false,
  permisos jsonb not null default '{}'
);

insert into roles (id, nombre, admin, permisos) values
  ('admin', 'Administrador', true, '{}'),
  ('vendedor', 'Vendedor', false, '{"hoy":"ver","vender":"editar","ventas":"ver","fiados":"editar","clientes":"editar","stock":"ver","compras":"no","cierre":"no","cuentas":"no","gastos":"no","ajustes":"no"}'),
  ('mirar', 'Solo mirar', false, '{"hoy":"ver","vender":"no","ventas":"ver","fiados":"ver","clientes":"ver","stock":"ver","compras":"ver","cierre":"ver","cuentas":"ver","gastos":"ver","ajustes":"no"}');

alter table miembros
  add column id uuid not null default gen_random_uuid() unique,
  add column rol text not null default 'vendedor' references roles (id),
  add column activo boolean not null default true,
  add column creado_el date not null default current_date;

create or replace function correo_actual() returns text
language sql stable as $$ select lower(auth.jwt() ->> 'email') $$;

create or replace function es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where lower(email) = correo_actual() and activo);
$$;

create or replace function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from miembros m join roles r on r.id = m.rol
    where lower(m.email) = correo_actual() and m.activo and r.admin
  );
$$;

create or replace function hay_miembros() returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from miembros) $$;

-- ¿El usuario llega a ese nivel («ver» o «editar») en el módulo? Mismo criterio que la app.
create or replace function puede(modulo text, nivel text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from miembros m join roles r on r.id = m.rol
    where lower(m.email) = correo_actual() and m.activo
      and (r.admin or case coalesce(r.permisos ->> modulo, 'no')
        when 'editar' then true
        when 'ver' then nivel = 'ver'
        else false end)
  );
$$;

-- Leer: cualquier miembro activo. Escribir: según su rol.
do $$
declare
  t record;
begin
  for t in select * from (values
    ('ventas', 'puede(''vender'',''editar'') or puede(''ventas'',''editar'') or puede(''fiados'',''editar'')'),
    ('abonos', 'puede(''fiados'',''editar'')'),
    ('clientes', 'puede(''clientes'',''editar'') or puede(''vender'',''editar'') or puede(''fiados'',''editar'')'),
    ('productos', 'puede(''stock'',''editar'') or puede(''compras'',''editar'')'),
    ('proveedores', 'puede(''stock'',''editar'') or puede(''compras'',''editar'')'),
    ('pedidos', 'puede(''compras'',''editar'')'),
    ('compras', 'puede(''compras'',''editar'')'),
    ('gastos', 'puede(''gastos'',''editar'') or puede(''compras'',''editar'')'),
    ('cierres', 'puede(''cierre'',''editar'')'),
    -- La tasa BCV la actualiza sola la app de cualquier miembro, por eso ajustes acepta a todos.
    ('ajustes', 'es_miembro()')
  ) as x(tabla, regla) loop
    execute format('drop policy if exists "solo miembros" on %I', t.tabla);
    execute format('create policy "leer" on %I for select to authenticated using (es_miembro())', t.tabla);
    execute format('create policy "escribir" on %I for all to authenticated using (%s) with check (%s)', t.tabla, t.regla, t.regla);
  end loop;
end $$;

-- Miembros y roles: todos los miembros los leen, solo los administradores los cambian.
drop policy if exists "ver miembros" on miembros;
create policy "leer" on miembros for select to authenticated using (es_miembro());
create policy "admin" on miembros for all to authenticated using (es_admin()) with check (es_admin());
-- La primera persona que entra se vuelve administradora (solo si todavía no hay nadie).
create policy "primer admin" on miembros for insert to authenticated
  with check (not hay_miembros() and lower(email) = correo_actual() and rol = 'admin');

alter table roles enable row level security;
create policy "leer" on roles for select to authenticated using (es_miembro());
create policy "admin" on roles for all to authenticated using (es_admin()) with check (es_admin());


-- ===== 0003_admin_unico.sql =====
-- Un solo administrador: navi.accesoriosinfo@gmail.com.
-- Nadie más puede tener un rol de administrador, y esa cuenta no se puede borrar, pausar ni bajar de rol.

insert into miembros (email, nombre, rol, activo)
values ('navi.accesoriosinfo@gmail.com', 'Navi', 'admin', true)
on conflict (email) do update set rol = 'admin', activo = true;

-- Ya no hace falta que «la primera persona que entra» se vuelva administradora.
drop policy if exists "primer admin" on miembros;

create or replace function correo_admin() returns text
language sql immutable as $$ select 'navi.accesoriosinfo@gmail.com'::text $$;

create or replace function cuidar_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if lower(old.email) = correo_admin() then
      raise exception 'La cuenta de administrador no se puede borrar.';
    end if;
    return old;
  end if;
  if lower(new.email) = correo_admin() then
    if not new.activo or not exists (select 1 from roles where id = new.rol and admin) then
      raise exception 'La cuenta de administrador tiene que seguir activa y con el rol de administrador.';
    end if;
  elsif exists (select 1 from roles where id = new.rol and admin) then
    raise exception 'Solo % puede ser administrador.', correo_admin();
  end if;
  if tg_op = 'UPDATE' and lower(old.email) = correo_admin() and lower(new.email) <> correo_admin() then
    raise exception 'El correo del administrador no se puede cambiar.';
  end if;
  return new;
end $$;

drop trigger if exists cuidar_admin on miembros;
create trigger cuidar_admin before insert or update or delete on miembros
  for each row execute function cuidar_admin();

-- Tampoco se puede crear otro rol de administrador ni quitarle ese poder al que hay.
create or replace function cuidar_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.admin then raise exception 'El rol de administrador no se puede borrar.'; end if;
    return old;
  end if;
  if new.admin and new.id <> 'admin' then
    raise exception 'Solo puede haber un rol de administrador.';
  end if;
  if tg_op = 'UPDATE' and old.admin and not new.admin then
    raise exception 'El rol de administrador no se puede cambiar.';
  end if;
  return new;
end $$;

drop trigger if exists cuidar_roles on roles;
create trigger cuidar_roles before insert or update or delete on roles
  for each row execute function cuidar_roles();


-- ===== 0004_devoluciones.sql =====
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


-- ===== 0005_comprobantes.sql =====
-- Capturas de pago (Pago móvil y transferencias) en ventas y abonos.
-- Las imágenes viven en un almacén privado de Supabase Storage; la tabla solo guarda la ruta.

alter table ventas add column if not exists comprobante text;
alter table abonos add column if not exists comprobante text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "comprobantes: ver" on storage.objects;
drop policy if exists "comprobantes: subir" on storage.objects;
drop policy if exists "comprobantes: borrar" on storage.objects;

-- Ver: cualquier miembro activo (para revisar pagos en el historial y en fiados).
create policy "comprobantes: ver" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and public.es_miembro());

-- Subir: quien puede vender, editar ventas o registrar abonos.
create policy "comprobantes: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (public.puede('vender', 'editar') or public.puede('ventas', 'editar') or public.puede('fiados', 'editar')));

-- Borrar: quien puede editar ventas o fiados.
create policy "comprobantes: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (public.puede('ventas', 'editar') or public.puede('fiados', 'editar')));


-- ===== 0006_revision.sql =====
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



-- ===== 0007_catalogo_web.sql =====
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

-- ===== 0008_textos_whatsapp.sql =====
-- 0008: textos de WhatsApp editables desde Navi Caja (Ajustes > Textos de WhatsApp).
-- Se guardan en ajustes.textos_wa; los que faltan usan el texto original de la app.

alter table ajustes add column if not exists textos_wa jsonb not null default '{}'::jsonb;
alter table ajustes drop constraint if exists textos_wa_valido;
alter table ajustes add constraint textos_wa_valido
  check (jsonb_typeof(textos_wa) = 'object' and length(textos_wa::text) < 30000);

-- La tienda web solo puede leer el texto de su propio mensaje, nada más de ajustes.
create or replace function mensaje_tienda()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(btrim(a.textos_wa ->> 'pedidoTienda'), '') from public.ajustes a where a.id = 1;
$$;
revoke all on function mensaje_tienda() from public;
grant execute on function mensaje_tienda() to anon, authenticated;
