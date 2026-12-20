-- =====================================================================
-- VEIO 003 — clientes, pagamentos, condições, logo e link de aprovação
-- =====================================================================

-- ---------- Empresa: logo e condições padrão ----------
alter table public.empresas add column if not exists logo_path text;
alter table public.empresas add column if not exists cond_pagamento text;
alter table public.empresas add column if not exists prazo_entrega text;
alter table public.empresas add column if not exists garantia text;
do $$ begin
  alter table public.empresas add constraint empresas_logo_ok
    check (logo_path is null or (char_length(logo_path) <= 200 and logo_path like id::text || '/%'));
  alter table public.empresas add constraint empresas_textos_ok
    check (coalesce(char_length(cond_pagamento),0) <= 300 and coalesce(char_length(prazo_entrega),0) <= 120 and coalesce(char_length(garantia),0) <= 120);
exception when duplicate_object then null; end $$;
grant update (nome, telefone, cidade, documento, validade_dias, logo_path, cond_pagamento, prazo_entrega, garantia)
  on public.empresas to authenticated;

-- ---------- Orçamento: condições + link público ----------
alter table public.orcamentos add column if not exists cond_pagamento text;
alter table public.orcamentos add column if not exists prazo_entrega text;
alter table public.orcamentos add column if not exists garantia text;
alter table public.orcamentos add column if not exists token_publico uuid not null default gen_random_uuid();
alter table public.orcamentos add column if not exists visto_em timestamptz;
alter table public.orcamentos add column if not exists aprovado_em timestamptz;
alter table public.orcamentos add column if not exists aprovado_por text;
do $$ begin
  alter table public.orcamentos add constraint orcamentos_token_unico unique (token_publico);
  alter table public.orcamentos add constraint orcamentos_textos_ok
    check (coalesce(char_length(cond_pagamento),0) <= 300 and coalesce(char_length(prazo_entrega),0) <= 120
       and coalesce(char_length(garantia),0) <= 120 and coalesce(char_length(aprovado_por),0) <= 120);
exception when duplicate_object then null; end $$;

-- ---------- Clientes: busca por telefone ----------
create index if not exists clientes_tel_idx on public.clientes(empresa_id, telefone);

-- ---------- Pagamentos ----------
create table if not exists public.pagamentos (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null,
  orcamento_id  uuid not null,
  valor         numeric(12,2) not null check (valor > 0 and valor <= 10000000),
  forma         text not null default 'pix' check (forma in ('pix','dinheiro','cartao','boleto','transferencia','outro')),
  pago_em       date not null default current_date,
  observacao    text check (observacao is null or char_length(observacao) <= 200),
  criado_em     timestamptz not null default now(),
  foreign key (orcamento_id, empresa_id) references public.orcamentos(id, empresa_id) on delete cascade
);
create index if not exists pagamentos_orc_idx on public.pagamentos(orcamento_id);
create index if not exists pagamentos_emp_idx on public.pagamentos(empresa_id, pago_em desc);
alter table public.pagamentos enable row level security;
revoke all on public.pagamentos from anon;
grant select, insert, update, delete on public.pagamentos to authenticated;
drop policy if exists pagamentos_ver on public.pagamentos;
create policy pagamentos_ver on public.pagamentos for select to authenticated using (privado.e_membro(empresa_id));
drop policy if exists pagamentos_criar on public.pagamentos;
create policy pagamentos_criar on public.pagamentos for insert to authenticated with check (privado.e_membro(empresa_id));
drop policy if exists pagamentos_editar on public.pagamentos;
create policy pagamentos_editar on public.pagamentos for update to authenticated using (privado.e_membro(empresa_id)) with check (privado.e_membro(empresa_id));
drop policy if exists pagamentos_apagar on public.pagamentos;
create policy pagamentos_apagar on public.pagamentos for delete to authenticated using (privado.e_membro(empresa_id));

-- ---------- Gatilhos: protege link e aprovação ----------
create or replace function privado.tg_orcamento_antes_inserir()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_num integer; v_validade integer; v_plano text; v_teste timestamptz;
begin
  if not privado.e_membro(new.empresa_id) then
    raise exception 'Sem permissão para esta empresa' using errcode = '42501';
  end if;
  select e.plano, e.teste_ate into v_plano, v_teste from public.empresas e where e.id = new.empresa_id;
  if v_plano = 'bloqueado' or (v_plano = 'teste' and v_teste < now()) then
    raise exception 'PLANO_EXPIRADO' using errcode = 'P0001';
  end if;
  update public.empresas set proximo_numero = proximo_numero + 1
   where id = new.empresa_id
   returning proximo_numero - 1, validade_dias into v_num, v_validade;
  new.numero := v_num;
  new.criado_por := auth.uid();
  new.criado_em := now();
  new.atualizado_em := now();
  new.subtotal := 0;
  new.total := 0;
  new.token_publico := gen_random_uuid();   -- link sempre gerado pelo servidor
  new.visto_em := null;
  new.aprovado_em := null;
  new.aprovado_por := null;
  if new.validade_dias is null then new.validade_dias := v_validade; end if;
  return new;
end $$;

create or replace function privado.tg_orcamento_antes_atualizar()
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
  -- Pelo navegador ninguém mexe no link nem forja uma aprovação do cliente.
  if current_user in ('authenticated', 'anon') then
    new.token_publico := old.token_publico;
    new.visto_em := old.visto_em;
    new.aprovado_em := old.aprovado_em;
    new.aprovado_por := old.aprovado_por;
  end if;
  select coalesce(sum(i.subtotal), 0) into v_sub from public.orcamento_itens i where i.orcamento_id = old.id;
  new.subtotal := v_sub;
  new.desconto := least(new.desconto, v_sub);
  new.total := greatest(v_sub - new.desconto, 0);
  return new;
end $$;

-- ---------- Salvar orçamento (agora com cliente e condições) ----------
create or replace function public.salvar_orcamento(dados jsonb)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := nullif(dados ->> 'id', '')::uuid;
  v_empresa uuid := (dados ->> 'empresa_id')::uuid;
  v_cliente uuid := nullif(dados ->> 'cliente_id', '')::uuid;
  v_nome text := btrim(coalesce(dados ->> 'cliente_nome', ''));
  v_tel text := nullif(dados ->> 'cliente_telefone', '');
  v_item jsonb;
  v_ordem integer := 0;
begin
  if auth.uid() is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  if not privado.e_membro(v_empresa) then raise exception 'Sem permissão para esta empresa' using errcode = '42501'; end if;
  if jsonb_typeof(dados -> 'itens') <> 'array' or jsonb_array_length(dados -> 'itens') > 200 then
    raise exception 'Itens inválidos';
  end if;

  -- Cliente: usa o escolhido, ou acha pelo telefone/nome, ou cadastra.
  if v_cliente is not null then
    select c.id into v_cliente from public.clientes c where c.id = v_cliente and c.empresa_id = v_empresa;
  end if;
  if v_cliente is null and v_tel is not null then
    select c.id into v_cliente from public.clientes c where c.empresa_id = v_empresa and c.telefone = v_tel limit 1;
  end if;
  if v_cliente is null then
    select c.id into v_cliente from public.clientes c
     where c.empresa_id = v_empresa and lower(c.nome) = lower(v_nome) and (v_tel is null or c.telefone is null) limit 1;
  end if;
  if v_cliente is null then
    insert into public.clientes (empresa_id, nome, telefone) values (v_empresa, v_nome, v_tel) returning id into v_cliente;
  else
    update public.clientes set nome = v_nome, telefone = coalesce(v_tel, telefone) where id = v_cliente;
  end if;

  if v_id is null then
    insert into public.orcamentos (empresa_id, cliente_id, cliente_nome, cliente_telefone, observacoes, desconto, validade_dias, status,
                                   cond_pagamento, prazo_entrega, garantia)
    values (v_empresa, v_cliente, v_nome, v_tel, nullif(dados ->> 'observacoes', ''),
            coalesce((dados ->> 'desconto')::numeric, 0), nullif(dados ->> 'validade_dias', '')::integer,
            coalesce(nullif(dados ->> 'status', ''), 'rascunho')::public.status_orcamento,
            nullif(dados ->> 'cond_pagamento', ''), nullif(dados ->> 'prazo_entrega', ''), nullif(dados ->> 'garantia', ''))
    returning id into v_id;
  else
    update public.orcamentos set
      cliente_id = v_cliente,
      cliente_nome = v_nome,
      cliente_telefone = v_tel,
      observacoes = nullif(dados ->> 'observacoes', ''),
      desconto = coalesce((dados ->> 'desconto')::numeric, 0),
      validade_dias = coalesce(nullif(dados ->> 'validade_dias', '')::integer, validade_dias),
      cond_pagamento = nullif(dados ->> 'cond_pagamento', ''),
      prazo_entrega = nullif(dados ->> 'prazo_entrega', ''),
      garantia = nullif(dados ->> 'garantia', '')
    where id = v_id and empresa_id = v_empresa;
    if not found then raise exception 'Orçamento não encontrado'; end if;
    delete from public.orcamento_itens where orcamento_id = v_id;
  end if;

  for v_item in select * from jsonb_array_elements(dados -> 'itens') loop
    insert into public.orcamento_itens
      (orcamento_id, empresa_id, ordem, tipo, descricao, pedra_id, servico_id, comprimento_cm, largura_cm, quantidade)
    values (v_id, v_empresa, v_ordem, (v_item ->> 'tipo')::public.tipo_item, v_item ->> 'descricao',
            nullif(v_item ->> 'pedra_id', '')::uuid, nullif(v_item ->> 'servico_id', '')::uuid,
            nullif(v_item ->> 'comprimento_cm', '')::numeric, nullif(v_item ->> 'largura_cm', '')::numeric,
            coalesce(nullif(v_item ->> 'quantidade', '')::numeric, 1));
    v_ordem := v_ordem + 1;
  end loop;

  update public.orcamentos set atualizado_em = now() where id = v_id;
  return v_id;
end $$;
revoke execute on function public.salvar_orcamento(jsonb) from public, anon;
grant  execute on function public.salvar_orcamento(jsonb) to authenticated;

-- ---------- Link público: ver e aprovar sem login ----------
-- O link tem um código aleatório de 122 bits: impossível de adivinhar.
-- As funções devolvem só o necessário para o cliente (nada de custos internos).
create or replace function public.orcamento_publico(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare o public.orcamentos%rowtype;
begin
  select * into o from public.orcamentos where token_publico = p_token;
  if not found then return null; end if;
  -- Marca "cliente abriu" só quando quem abre não é da marmoraria.
  if o.visto_em is null and (auth.uid() is null or not privado.e_membro(o.empresa_id)) then
    update public.orcamentos set visto_em = now() where id = o.id;
  end if;
  return jsonb_build_object(
    'numero', o.numero, 'cliente_nome', o.cliente_nome, 'status', o.status, 'criado_em', o.criado_em,
    'validade_dias', o.validade_dias, 'subtotal', o.subtotal, 'desconto', o.desconto, 'total', o.total,
    'observacoes', o.observacoes, 'cond_pagamento', o.cond_pagamento, 'prazo_entrega', o.prazo_entrega,
    'garantia', o.garantia, 'aprovado_em', o.aprovado_em, 'aprovado_por', o.aprovado_por,
    'vencido', (o.criado_em + make_interval(days => o.validade_dias)) < now(),
    'empresa', (select jsonb_build_object('nome', e.nome, 'telefone', e.telefone, 'cidade', e.cidade, 'logo_path', e.logo_path)
                  from public.empresas e where e.id = o.empresa_id),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object(
                 'tipo', i.tipo, 'descricao', i.descricao, 'material', coalesce(p.nome, s.nome),
                 'comprimento_cm', i.comprimento_cm, 'largura_cm', i.largura_cm, 'quantidade', i.quantidade,
                 'area_m2', i.area_m2, 'unidade', s.unidade, 'subtotal', i.subtotal) order by i.ordem), '[]'::jsonb)
              from public.orcamento_itens i
              left join public.pedras p on p.id = i.pedra_id
              left join public.servicos s on s.id = i.servico_id
              where i.orcamento_id = o.id)
  );
end $$;

create or replace function public.aprovar_orcamento(p_token uuid, p_nome text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare o public.orcamentos%rowtype; v_nome text := left(btrim(coalesce(p_nome, '')), 120);
begin
  if char_length(v_nome) < 2 then raise exception 'NOME_INVALIDO'; end if;
  select * into o from public.orcamentos where token_publico = p_token for update;
  if not found then raise exception 'NAO_ENCONTRADO'; end if;
  if o.aprovado_em is not null then return jsonb_build_object('ok', true, 'ja_aprovado', true); end if;
  if o.status not in ('rascunho', 'enviado') then raise exception 'JA_RESPONDIDO'; end if;
  if (o.criado_em + make_interval(days => o.validade_dias)) < now() then raise exception 'VENCIDO'; end if;
  update public.orcamentos
     set status = 'aprovado', aprovado_em = now(), aprovado_por = v_nome, visto_em = coalesce(visto_em, now())
   where id = o.id;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.orcamento_publico(uuid), public.aprovar_orcamento(uuid, text) from public;
grant  execute on function public.orcamento_publico(uuid), public.aprovar_orcamento(uuid, text) to anon, authenticated;
