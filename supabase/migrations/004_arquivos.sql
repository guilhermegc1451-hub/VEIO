-- =====================================================================
-- VEIO 004 — arquivos: fotos da obra (privadas) e logo da marmoraria
-- Caminho dos arquivos: <empresa_id>/...  — a pasta define o dono.
-- =====================================================================

-- Lê a empresa da primeira pasta do caminho sem quebrar com texto inválido.
create or replace function privado.empresa_da_pasta(p_nome text)
returns uuid language sql immutable set search_path = ''
as $$
  select case when split_part(p_nome, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_nome, '/', 1)::uuid end;
$$;
revoke execute on function privado.empresa_da_pasta(text) from public, anon;
grant  execute on function privado.empresa_da_pasta(text) to authenticated;

-- Fotos: privadas, até 8 MB, só imagens.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Logos: leitura pública (aparece no link do cliente e no PDF), até 2 MB, sem SVG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists veio_fotos_ver on storage.objects;
create policy veio_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and privado.e_membro(privado.empresa_da_pasta(name)));
drop policy if exists veio_fotos_enviar on storage.objects;
create policy veio_fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and privado.e_membro(privado.empresa_da_pasta(name)));
drop policy if exists veio_fotos_apagar on storage.objects;
create policy veio_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and privado.e_membro(privado.empresa_da_pasta(name)));

drop policy if exists veio_logos_ver on storage.objects;
create policy veio_logos_ver on storage.objects for select to authenticated
  using (bucket_id = 'logos' and privado.e_membro(privado.empresa_da_pasta(name)));
drop policy if exists veio_logos_enviar on storage.objects;
create policy veio_logos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and privado.e_dono(privado.empresa_da_pasta(name)));
drop policy if exists veio_logos_trocar on storage.objects;
create policy veio_logos_trocar on storage.objects for update to authenticated
  using (bucket_id = 'logos' and privado.e_dono(privado.empresa_da_pasta(name)))
  with check (bucket_id = 'logos' and privado.e_dono(privado.empresa_da_pasta(name)));
drop policy if exists veio_logos_apagar on storage.objects;
create policy veio_logos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and privado.e_dono(privado.empresa_da_pasta(name)));
