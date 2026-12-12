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
