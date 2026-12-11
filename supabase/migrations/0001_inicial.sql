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
