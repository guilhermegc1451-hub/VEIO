-- VEIO · 009 · Sugestões e feedback dos clientes, visíveis só para o dono do VEIO (admin).

create table if not exists privado.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
revoke all on privado.admins from public;

create or replace function privado.e_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from privado.admins a where a.user_id = auth.uid()) $$;
revoke execute on function privado.e_admin() from public, anon;
grant execute on function privado.e_admin() to authenticated;

create table if not exists public.sugestoes (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  tipo        text not null default 'sugestao' check (tipo in ('sugestao', 'problema', 'elogio', 'outro')),
  nota        smallint check (nota is null or nota between 1 and 5),
  mensagem    text not null check (char_length(btrim(mensagem)) between 5 and 2000),
  pagina      text check (pagina is null or char_length(pagina) <= 120),
  status      text not null default 'nova' check (status in ('nova', 'lida', 'feita')),
  criado_em   timestamptz not null default now()
);
create index if not exists sugestoes_criado_idx on public.sugestoes (criado_em desc);
alter table public.sugestoes enable row level security;

-- Quem envia só cria (na própria empresa, em seu nome) e vê o que mandou. Status é só do admin.
create or replace function privado.tg_sugestao_antes()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_qtd integer;
begin
  if not privado.e_membro(new.empresa_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select count(*) into v_qtd from public.sugestoes
   where user_id = auth.uid() and criado_em > now() - interval '1 day';
  if v_qtd >= 10 then raise exception 'MUITAS_SUGESTOES' using errcode = 'P0001'; end if;
  new.user_id := auth.uid();
  new.status := 'nova';
  new.criado_em := now();
  new.mensagem := btrim(new.mensagem);
  return new;
end $$;
drop trigger if exists sugestao_antes on public.sugestoes;
create trigger sugestao_antes before insert on public.sugestoes
for each row execute function privado.tg_sugestao_antes();

grant select, insert on public.sugestoes to authenticated;
grant update (status) on public.sugestoes to authenticated;

drop policy if exists sugestoes_criar on public.sugestoes;
create policy sugestoes_criar on public.sugestoes for insert to authenticated
  with check (privado.e_membro(empresa_id));
drop policy if exists sugestoes_ver on public.sugestoes;
create policy sugestoes_ver on public.sugestoes for select to authenticated
  using (user_id = auth.uid() or privado.e_admin());
drop policy if exists sugestoes_status on public.sugestoes;
create policy sugestoes_status on public.sugestoes for update to authenticated
  using (privado.e_admin()) with check (privado.e_admin());

-- Painel do admin: sugestões com nome da empresa, ramo e e-mail para responder.
create or replace function public.admin_sugestoes()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not privado.e_admin() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'tipo', s.tipo, 'nota', s.nota, 'mensagem', s.mensagem, 'pagina', s.pagina,
      'status', s.status, 'criado_em', s.criado_em,
      'empresa', e.nome, 'ramo', e.ramo, 'telefone', e.telefone, 'email', u.email
    ) order by s.criado_em desc)
    from public.sugestoes s
    join public.empresas e on e.id = s.empresa_id
    left join auth.users u on u.id = s.user_id
  ), '[]'::jsonb);
end $$;
revoke execute on function public.admin_sugestoes() from public, anon;
grant execute on function public.admin_sugestoes() to authenticated;

create or replace function public.sou_admin()
returns boolean language sql stable set search_path = ''
as $$ select privado.e_admin() $$;
revoke execute on function public.sou_admin() from public, anon;
grant execute on function public.sou_admin() to authenticated;

-- O admin é cadastrado à parte (fora do repositório), por SQL:
-- insert into privado.admins (user_id) select id from auth.users where email = '<e-mail do dono>';
