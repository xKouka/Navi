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
