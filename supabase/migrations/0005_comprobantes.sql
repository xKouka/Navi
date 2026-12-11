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
