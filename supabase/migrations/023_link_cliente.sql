-- VEIO · 023 · Link da empresa: veioapp.com.br/<empresa> e, em cada orçamento, veioapp.com.br/<empresa>/<codigo>
--  * <empresa>: nasce do nome e a empresa pode trocar. Nomes antigos continuam dela para sempre, então link já
--    enviado nunca quebra nem passa a abrir a página de outra empresa.
--  * <codigo>: 8 letras/números sorteados no servidor. É o que impede alguém de adivinhar o orçamento dos outros.
-- Os links antigos (/o/<token>) continuam valendo.

-- "Marmoraria do João" vira "marmoraria-do-joao"
create or replace function privado.apelido(p text)
returns text language sql immutable set search_path = ''
as $$
  select btrim(left(btrim(regexp_replace(translate(lower(coalesce(p, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'), '-'), 40), '-')
$$;

-- Endereços do próprio site e nomes que serviriam para golpe usando o nosso domínio.
create or replace function privado.apelido_proibido(p text)
returns boolean language sql immutable set search_path = ''
as $$
  select p in ('o', 'inicio', 'orcamentos', 'orcamento', 'clientes', 'cliente', 'catalogo', 'pedras', 'materiais', 'servicos', 'ajustes',
               'planos', 'sugestoes', 'acompanhamento', 'obras', 'obra', 'comecar', 'criar', 'entrar', 'instalar', 'termos', 'privacidade',
               'reembolso', 'assets', 'telas', 'api', 'empresa', 'link')
      or string_to_array(p, '-') && array['veio', 'veioapp', 'admin', 'suporte', 'login', 'senha', 'pix', 'boleto', 'pagamento', 'cobranca',
               'banco', 'itau', 'bradesco', 'santander', 'nubank', 'picpay', 'mercadopago', 'stripe', 'receita', 'gov', 'detran', 'correios',
               'whatsapp', 'google', 'facebook', 'instagram']
$$;

create table if not exists privado.empresa_links (
  link       text primary key check (link ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(link) between 3 and 40),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  criado_em  timestamptz not null default now()
);
create index if not exists empresa_links_empresa_idx on privado.empresa_links (empresa_id);
revoke all on privado.empresa_links from public, anon, authenticated;

alter table public.empresas add column if not exists link text;
create unique index if not exists empresas_link_idx on public.empresas (link);

-- Toda empresa já nasce com um link feito do nome dela.
create or replace function privado.link_livre(p_empresa uuid, p_nome text)
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare v_base text := privado.apelido(p_nome); v_link text; i integer := 1;
begin
  if char_length(v_base) < 3 or privado.apelido_proibido(v_base) then v_base := 'minha-empresa'; end if;
  v_link := v_base;
  loop
    insert into privado.empresa_links (link, empresa_id) values (v_link, p_empresa) on conflict (link) do nothing;
    if found then return v_link; end if;
    i := i + 1;
    v_link := btrim(left(v_base, 33), '-') || '-' || case when i <= 9 then i::text else substr(replace(gen_random_uuid()::text, '-', ''), 1, 6) end;
  end loop;
end $$;
create or replace function privado.tg_empresa_link()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin update public.empresas set link = privado.link_livre(new.id, new.nome) where id = new.id and link is null; return null; end $$;
drop trigger if exists empresa_link on public.empresas;
create trigger empresa_link after insert on public.empresas for each row execute function privado.tg_empresa_link();
update public.empresas set link = privado.link_livre(id, nome) where link is null;

-- Mudou o nome da empresa e nunca escolheu um link: o link acompanha o nome.
alter table public.empresas add column if not exists link_escolhido boolean not null default false;
create or replace function privado.tg_empresa_nome()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v text := privado.apelido(new.nome);
begin
  if not new.link_escolhido and v <> privado.apelido(old.nome) and char_length(v) >= 3 and not privado.apelido_proibido(v)
     and (select count(*) from privado.empresa_links where empresa_id = new.id) < 10 then
    if exists (select 1 from privado.empresa_links where link = v and empresa_id = new.id) then new.link := v;
    else new.link := privado.link_livre(new.id, new.nome); end if;
  end if;
  return new;
end $$;
drop trigger if exists empresa_nome on public.empresas;
create trigger empresa_nome before update of nome on public.empresas for each row execute function privado.tg_empresa_nome();

-- Página da empresa (veioapp.com.br/<empresa>): só vai ao ar se a empresa ligar, porque mostra o WhatsApp dela.
alter table public.empresas add column if not exists pagina boolean not null default false;
grant update (pagina) on public.empresas to authenticated;

-- A empresa troca o próprio link. Até 10 nomes, para ninguém guardar nome dos outros.
create or replace function public.definir_link_empresa(p_empresa uuid, p_link text)
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare v text := privado.apelido(p_link); v_dona uuid;
begin
  if auth.uid() is null or not privado.e_membro(p_empresa) then raise exception 'Sem permissão para esta empresa' using errcode = '42501'; end if;
  if char_length(v) < 3 then raise exception 'LINK_CURTO' using errcode = 'P0001'; end if;
  if privado.apelido_proibido(v) then raise exception 'LINK_PROIBIDO' using errcode = 'P0001'; end if;
  perform 1 from public.empresas where id = p_empresa for update;
  select empresa_id into v_dona from privado.empresa_links where link = v;
  if v_dona is null then
    if (select count(*) from privado.empresa_links where empresa_id = p_empresa) >= 10 then raise exception 'LINK_MUITAS_TROCAS' using errcode = 'P0001'; end if;
    insert into privado.empresa_links (link, empresa_id) values (v, p_empresa) on conflict (link) do nothing;
    if not found then raise exception 'LINK_EM_USO' using errcode = 'P0001'; end if;
  elsif v_dona <> p_empresa then raise exception 'LINK_EM_USO' using errcode = 'P0001';
  end if;
  update public.empresas set link = v, link_escolhido = true where id = p_empresa;
  return v;
end $$;
revoke all on function public.definir_link_empresa(uuid, text) from public, anon;
grant execute on function public.definir_link_empresa(uuid, text) to authenticated;

-- ---------- Orçamento ----------
-- 32 símbolos, sem 0/o e 1/l para não confundir. São 40 bits de sorteio (vêm do gen_random_uuid, que é seguro).
create or replace function privado.codigo_link()
returns text language sql volatile set search_path = ''
as $$
  select string_agg(substr('abcdefghijkmnpqrstuvwxyz23456789', (get_byte(b, i) & 31) + 1, 1), '')
    from (select decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex') as b) x,
         unnest(array[0, 1, 2, 3, 4, 5, 16, 17]) as i
$$;
alter table public.orcamentos add column if not exists link_codigo text not null default privado.codigo_link();
alter table public.orcamentos alter column link_codigo drop default;
create unique index if not exists orcamentos_link_codigo_idx on public.orcamentos (link_codigo);

create or replace function privado.tg_orcamento_link()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then new.link_codigo := privado.codigo_link(); else new.link_codigo := old.link_codigo; end if;
  return new;
end $$;
drop trigger if exists orcamento_link on public.orcamentos;
create trigger orcamento_link before insert or update of link_codigo on public.orcamentos for each row execute function privado.tg_orcamento_link();

-- Acha o orçamento pelo link. Só devolve se o código for da empresa que está no endereço.
create or replace function privado.achar_link(p_empresa text, p_codigo text)
returns public.orcamentos language sql stable security definer set search_path = ''
as $$
  select o.* from public.orcamentos o
    join privado.empresa_links l on l.empresa_id = o.empresa_id and l.link = lower(p_empresa)
   where o.link_codigo = lower(p_codigo)
$$;
create or replace function public.orcamento_por_link(p_empresa text, p_codigo text)
returns uuid language sql stable security definer set search_path = ''
as $$ select (privado.achar_link(p_empresa, p_codigo)).token_publico $$;
-- Prévia do WhatsApp: só o nome e a logo. Não mostra valor nem cliente, e não conta como "cliente abriu".
create or replace function public.previa_link(p_empresa text, p_codigo text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('nome', e.nome, 'logo_path', e.logo_path)
    from public.empresas e where e.id = (privado.achar_link(p_empresa, p_codigo)).empresa_id
$$;
revoke all on function public.orcamento_por_link(text, text), public.previa_link(text, text) from public;
grant execute on function public.orcamento_por_link(text, text), public.previa_link(text, text) to anon, authenticated;
create or replace function public.pagina_empresa(p_link text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('nome', e.nome, 'cidade', e.cidade, 'telefone', e.telefone, 'logo_path', e.logo_path)
    from public.empresas e join privado.empresa_links l on l.empresa_id = e.id
   where l.link = lower(p_link) and e.pagina and e.plano <> 'bloqueado'
$$;
revoke all on function public.pagina_empresa(text) from public;
grant execute on function public.pagina_empresa(text) to anon, authenticated;
revoke all on function privado.tg_empresa_nome(), privado.apelido(text), privado.apelido_proibido(text), privado.link_livre(uuid, text), privado.tg_empresa_link(),
  privado.codigo_link(), privado.tg_orcamento_link(), privado.achar_link(text, text) from public, anon, authenticated;
