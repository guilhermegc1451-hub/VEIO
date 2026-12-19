-- =====================================================================
-- VEIO — esquema do banco com segurança multiempresa
-- Regras:
--  * Cada marmoraria (empresa) só enxerga os próprios dados (RLS).
--  * Visitantes sem login (anon) não acessam nenhuma tabela.
--  * Preços e totais são calculados NO SERVIDOR (o navegador não consegue
--    mandar um total falso).
--  * Referências entre tabelas sempre conferem a mesma empresa
--    (chaves compostas), impedindo vazamento entre marmorarias.
-- =====================================================================

-- gen_random_uuid() já vem no Postgres 13+

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type public.papel_membro as enum ('dono', 'membro');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.status_orcamento as enum ('rascunho', 'enviado', 'aprovado', 'producao', 'instalado', 'recusado');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.unidade_servico as enum ('m', 'un', 'm2');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.tipo_item as enum ('peca', 'servico');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Empresas e membros
-- ---------------------------------------------------------------------
create table if not exists public.empresas (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null check (char_length(btrim(nome)) between 2 and 120),
  telefone        text check (telefone is null or telefone ~ '^[0-9]{10,13}$'),
  cidade          text check (cidade is null or char_length(cidade) <= 80),
  documento       text check (documento is null or documento ~ '^[0-9]{11,14}$'),
  validade_dias   integer not null default 7 check (validade_dias between 1 and 90),
  plano           text not null default 'teste' check (plano in ('teste', 'basico', 'pro', 'bloqueado')),
  teste_ate       timestamptz not null default (now() + interval '14 days'),
  proximo_numero  integer not null default 1 check (proximo_numero >= 1),
  criado_em       timestamptz not null default now()
);

create table if not exists public.membros (
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  papel       public.papel_membro not null default 'membro',
  criado_em   timestamptz not null default now(),
  primary key (empresa_id, user_id)
);
create index if not exists membros_user_idx on public.membros(user_id);

-- Funções auxiliares de permissão.
-- SECURITY DEFINER para evitar recursão de RLS; search_path vazio contra sequestro de função.
create or replace function public.e_membro(p_empresa uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.empresa_id = p_empresa and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.e_dono(p_empresa uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.empresa_id = p_empresa and m.user_id = (select auth.uid()) and m.papel = 'dono'
  );
$$;

-- ---------------------------------------------------------------------
-- Cadastros: pedras, serviços/acabamentos, clientes
-- ---------------------------------------------------------------------
create table if not exists public.pedras (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  nome        text not null check (char_length(btrim(nome)) between 1 and 80),
  tipo        text not null default 'granito' check (tipo in ('granito', 'marmore', 'quartzo', 'porcelanato', 'outro')),
  preco_m2    numeric(12,2) not null check (preco_m2 >= 0 and preco_m2 <= 1000000),
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now(),
  unique (id, empresa_id)
);
create index if not exists pedras_empresa_idx on public.pedras(empresa_id);

create table if not exists public.servicos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  nome        text not null check (char_length(btrim(nome)) between 1 and 80),
  unidade     public.unidade_servico not null default 'un',
  preco       numeric(12,2) not null check (preco >= 0 and preco <= 1000000),
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now(),
  unique (id, empresa_id)
);
create index if not exists servicos_empresa_idx on public.servicos(empresa_id);

create table if not exists public.clientes (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  nome        text not null check (char_length(btrim(nome)) between 1 and 120),
  telefone    text check (telefone is null or telefone ~ '^[0-9]{10,13}$'),
  criado_em   timestamptz not null default now(),
  unique (id, empresa_id)
);
create index if not exists clientes_empresa_idx on public.clientes(empresa_id);

-- ---------------------------------------------------------------------
-- Orçamentos e itens
-- ---------------------------------------------------------------------
create table if not exists public.orcamentos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references public.empresas(id) on delete cascade,
  numero          integer not null,
  cliente_id      uuid,
  cliente_nome    text not null check (char_length(btrim(cliente_nome)) between 1 and 120),
  cliente_telefone text check (cliente_telefone is null or cliente_telefone ~ '^[0-9]{10,13}$'),
  status          public.status_orcamento not null default 'rascunho',
  observacoes     text check (observacoes is null or char_length(observacoes) <= 1000),
  desconto        numeric(12,2) not null default 0 check (desconto >= 0),
  subtotal        numeric(14,2) not null default 0,
  total           numeric(14,2) not null default 0,
  validade_dias   integer not null default 7 check (validade_dias between 1 and 90),
  criado_por      uuid references auth.users(id) on delete set null,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  unique (id, empresa_id),
  unique (empresa_id, numero),
  foreign key (cliente_id, empresa_id) references public.clientes(id, empresa_id) on delete set null (cliente_id)
);
create index if not exists orcamentos_empresa_idx on public.orcamentos(empresa_id, criado_em desc);

create table if not exists public.orcamento_itens (
  id            uuid primary key default gen_random_uuid(),
  orcamento_id  uuid not null,
  empresa_id    uuid not null,
  ordem         integer not null default 0 check (ordem between 0 and 500),
  tipo          public.tipo_item not null,
  descricao     text not null check (char_length(btrim(descricao)) between 1 and 120),
  pedra_id      uuid,
  servico_id    uuid,
  comprimento_cm numeric(8,1) check (comprimento_cm is null or (comprimento_cm > 0 and comprimento_cm <= 2000)),
  largura_cm    numeric(8,1) check (largura_cm is null or (largura_cm > 0 and largura_cm <= 2000)),
  quantidade    numeric(10,2) not null default 1 check (quantidade > 0 and quantidade <= 10000),
  preco_unit    numeric(12,2) not null default 0,   -- copiado do cadastro pelo servidor
  area_m2       numeric(12,4) not null default 0,   -- calculada pelo servidor
  subtotal      numeric(14,2) not null default 0,   -- calculado pelo servidor
  foreign key (orcamento_id, empresa_id) references public.orcamentos(id, empresa_id) on delete cascade,
  foreign key (pedra_id, empresa_id)     references public.pedras(id, empresa_id),
  foreign key (servico_id, empresa_id)   references public.servicos(id, empresa_id),
  check (
    (tipo = 'peca'    and pedra_id is not null and servico_id is null and comprimento_cm is not null and largura_cm is not null)
    or
    (tipo = 'servico' and servico_id is not null and pedra_id is null)
  )
);
create index if not exists itens_orcamento_idx on public.orcamento_itens(orcamento_id);

-- ---------------------------------------------------------------------
-- Gatilhos: cálculos e campos protegidos
-- ---------------------------------------------------------------------

-- Novo orçamento: número sequencial por empresa, autor e validade padrão.
create or replace function public.tg_orcamento_antes_inserir()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_num integer; v_validade integer; v_plano text; v_teste timestamptz;
begin
  if not public.e_membro(new.empresa_id) then
    raise exception 'Sem permissão para esta empresa' using errcode = '42501';
  end if;
  -- Assinatura: teste vencido ou conta bloqueada não cria orçamento novo.
  select e.plano, e.teste_ate into v_plano, v_teste from public.empresas e where e.id = new.empresa_id;
  if v_plano = 'bloqueado' or (v_plano = 'teste' and v_teste < now()) then
    raise exception 'PLANO_EXPIRADO' using errcode = 'P0001';
  end if;
  update public.empresas
     set proximo_numero = proximo_numero + 1
   where id = new.empresa_id
   returning proximo_numero - 1, validade_dias into v_num, v_validade;
  new.numero := v_num;
  new.criado_por := auth.uid();
  new.criado_em := now();
  new.atualizado_em := now();
  new.subtotal := 0;
  new.total := 0;
  if new.validade_dias is null then new.validade_dias := v_validade; end if;
  return new;
end $$;

drop trigger if exists orcamento_antes_inserir on public.orcamentos;
create trigger orcamento_antes_inserir before insert on public.orcamentos
for each row execute function public.tg_orcamento_antes_inserir();

-- Atualização: campos protegidos não podem ser alterados pelo navegador.
create or replace function public.tg_orcamento_antes_atualizar()
returns trigger language plpgsql set search_path = ''
as $$
declare v_sub numeric(14,2);
begin
  new.id := old.id;
  new.empresa_id := old.empresa_id;
  new.numero := old.numero;
  new.criado_por := old.criado_por;
  new.criado_em := old.criado_em;
  new.atualizado_em := now();
  select coalesce(sum(i.subtotal), 0) into v_sub
    from public.orcamento_itens i where i.orcamento_id = old.id;
  new.subtotal := v_sub;
  new.desconto := least(new.desconto, v_sub);
  new.total := greatest(v_sub - new.desconto, 0);
  return new;
end $$;

drop trigger if exists orcamento_antes_atualizar on public.orcamentos;
create trigger orcamento_antes_atualizar before update on public.orcamentos
for each row execute function public.tg_orcamento_antes_atualizar();

-- Item: preço vem do cadastro, área e subtotal calculados aqui.
create or replace function public.tg_item_calcular()
returns trigger language plpgsql set search_path = ''
as $$
declare v_preco numeric(12,2);
begin
  if new.tipo = 'peca' then
    select p.preco_m2 into v_preco from public.pedras p
     where p.id = new.pedra_id and p.empresa_id = new.empresa_id;
    if v_preco is null then raise exception 'Pedra inválida'; end if;
    new.preco_unit := v_preco;
    new.area_m2 := round((new.comprimento_cm / 100.0) * (new.largura_cm / 100.0) * new.quantidade, 4);
    new.subtotal := round(new.area_m2 * v_preco, 2);
  else
    select s.preco into v_preco from public.servicos s
     where s.id = new.servico_id and s.empresa_id = new.empresa_id;
    if v_preco is null then raise exception 'Serviço inválido'; end if;
    new.preco_unit := v_preco;
    new.area_m2 := 0;
    new.comprimento_cm := null;
    new.largura_cm := null;
    new.subtotal := round(new.quantidade * v_preco, 2);
  end if;
  return new;
end $$;

drop trigger if exists item_calcular on public.orcamento_itens;
create trigger item_calcular before insert or update on public.orcamento_itens
for each row execute function public.tg_item_calcular();

-- Depois de mexer nos itens, recalcula o total do orçamento.
create or replace function public.tg_item_recalcular_total()
returns trigger language plpgsql set search_path = ''
as $$
begin
  update public.orcamentos set atualizado_em = now()
   where id = coalesce(new.orcamento_id, old.orcamento_id);
  return null;
end $$;

drop trigger if exists item_recalcular_total on public.orcamento_itens;
create trigger item_recalcular_total after insert or update or delete on public.orcamento_itens
for each row execute function public.tg_item_recalcular_total();

-- ---------------------------------------------------------------------
-- Cadastro: cria a empresa e o dono quando a conta nasce.
-- ---------------------------------------------------------------------
create or replace function public.tg_novo_usuario()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_empresa uuid; v_nome text;
begin
  v_nome := left(btrim(coalesce(new.raw_user_meta_data ->> 'empresa', '')), 120);
  if char_length(v_nome) < 2 then v_nome := 'Minha marmoraria'; end if;
  insert into public.empresas (nome) values (v_nome) returning id into v_empresa;
  insert into public.membros (empresa_id, user_id, papel) values (v_empresa, new.id, 'dono');
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
for each row execute function public.tg_novo_usuario();

-- ---------------------------------------------------------------------
-- Salvar orçamento inteiro numa transação (permissões do próprio usuário)
-- ---------------------------------------------------------------------
create or replace function public.salvar_orcamento(dados jsonb)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := nullif(dados ->> 'id', '')::uuid;
  v_empresa uuid := (dados ->> 'empresa_id')::uuid;
  v_item jsonb;
  v_ordem integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado' using errcode = '42501';
  end if;
  if not public.e_membro(v_empresa) then
    raise exception 'Sem permissão para esta empresa' using errcode = '42501';
  end if;
  if jsonb_typeof(dados -> 'itens') <> 'array' or jsonb_array_length(dados -> 'itens') > 200 then
    raise exception 'Itens inválidos';
  end if;

  if v_id is null then
    insert into public.orcamentos (empresa_id, cliente_nome, cliente_telefone, observacoes, desconto, validade_dias, status)
    values (
      v_empresa,
      dados ->> 'cliente_nome',
      nullif(dados ->> 'cliente_telefone', ''),
      nullif(dados ->> 'observacoes', ''),
      coalesce((dados ->> 'desconto')::numeric, 0),
      nullif(dados ->> 'validade_dias', '')::integer,
      coalesce(nullif(dados ->> 'status', ''), 'rascunho')::public.status_orcamento
    )
    returning id into v_id;
  else
    update public.orcamentos set
      cliente_nome = dados ->> 'cliente_nome',
      cliente_telefone = nullif(dados ->> 'cliente_telefone', ''),
      observacoes = nullif(dados ->> 'observacoes', ''),
      desconto = coalesce((dados ->> 'desconto')::numeric, 0),
      validade_dias = coalesce(nullif(dados ->> 'validade_dias', '')::integer, validade_dias)
    where id = v_id and empresa_id = v_empresa;
    if not found then raise exception 'Orçamento não encontrado'; end if;
    delete from public.orcamento_itens where orcamento_id = v_id;
  end if;

  for v_item in select * from jsonb_array_elements(dados -> 'itens') loop
    insert into public.orcamento_itens
      (orcamento_id, empresa_id, ordem, tipo, descricao, pedra_id, servico_id, comprimento_cm, largura_cm, quantidade)
    values (
      v_id, v_empresa, v_ordem,
      (v_item ->> 'tipo')::public.tipo_item,
      v_item ->> 'descricao',
      nullif(v_item ->> 'pedra_id', '')::uuid,
      nullif(v_item ->> 'servico_id', '')::uuid,
      nullif(v_item ->> 'comprimento_cm', '')::numeric,
      nullif(v_item ->> 'largura_cm', '')::numeric,
      coalesce(nullif(v_item ->> 'quantidade', '')::numeric, 1)
    );
    v_ordem := v_ordem + 1;
  end loop;

  -- força o recálculo final do total
  update public.orcamentos set atualizado_em = now() where id = v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- RLS: liga em tudo e só libera para membros logados da mesma empresa
-- ---------------------------------------------------------------------
alter table public.empresas        enable row level security;
alter table public.membros         enable row level security;
alter table public.pedras          enable row level security;
alter table public.servicos        enable row level security;
alter table public.clientes        enable row level security;
alter table public.orcamentos      enable row level security;
alter table public.orcamento_itens enable row level security;

-- Visitantes sem login não têm acesso a nada.
revoke all on public.empresas, public.membros, public.pedras, public.servicos,
              public.clientes, public.orcamentos, public.orcamento_itens from anon;
revoke execute on function public.salvar_orcamento(jsonb) from public, anon;
grant  execute on function public.salvar_orcamento(jsonb) to authenticated;
revoke execute on function public.e_membro(uuid), public.e_dono(uuid) from public, anon;
grant  execute on function public.e_membro(uuid), public.e_dono(uuid) to authenticated;
revoke execute on function public.tg_novo_usuario() from public, anon, authenticated;

-- Usuários logados: só colunas/ações necessárias.
revoke all on public.empresas, public.membros from authenticated;
grant select on public.empresas to authenticated;
grant update (nome, telefone, cidade, documento, validade_dias) on public.empresas to authenticated;
grant select on public.membros to authenticated;
grant select, insert, update, delete on public.pedras, public.servicos, public.clientes,
      public.orcamentos, public.orcamento_itens to authenticated;

-- empresas
drop policy if exists empresas_ver on public.empresas;
create policy empresas_ver on public.empresas for select to authenticated
  using (public.e_membro(id));
drop policy if exists empresas_editar on public.empresas;
create policy empresas_editar on public.empresas for update to authenticated
  using (public.e_dono(id)) with check (public.e_dono(id));

-- membros: cada um vê os membros das próprias empresas; ninguém altera pelo navegador
drop policy if exists membros_ver on public.membros;
create policy membros_ver on public.membros for select to authenticated
  using (public.e_membro(empresa_id));

-- tabelas da empresa: mesmo padrão
do $$
declare t text;
begin
  foreach t in array array['pedras','servicos','clientes','orcamentos','orcamento_itens'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ver', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.e_membro(empresa_id))', t || '_ver', t);
    execute format('drop policy if exists %I on public.%I', t || '_criar', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.e_membro(empresa_id))', t || '_criar', t);
    execute format('drop policy if exists %I on public.%I', t || '_editar', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.e_membro(empresa_id)) with check (public.e_membro(empresa_id))', t || '_editar', t);
    execute format('drop policy if exists %I on public.%I', t || '_apagar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.e_membro(empresa_id))', t || '_apagar', t);
  end loop;
end $$;

-- Pedra ou serviço usado em orçamento não pode ser apagado (só desativado).
-- (garantido pelas chaves estrangeiras sem "on delete")
