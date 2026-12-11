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
