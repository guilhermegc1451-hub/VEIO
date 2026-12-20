-- =====================================================================
-- VEIO — endurecimento: funções internas saem da API pública
-- As funções de permissão e de gatilho vão para o schema "privado",
-- que o Supabase não expõe em /rest/v1/rpc.
-- =====================================================================

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create or replace function privado.e_membro(p_empresa uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.empresa_id = p_empresa and m.user_id = (select auth.uid())
  );
$$;

create or replace function privado.e_dono(p_empresa uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.empresa_id = p_empresa and m.user_id = (select auth.uid()) and m.papel = 'dono'
  );
$$;
revoke execute on function privado.e_membro(uuid), privado.e_dono(uuid) from public, anon;
grant  execute on function privado.e_membro(uuid), privado.e_dono(uuid) to authenticated;

-- Gatilho de novo orçamento (usa a função privada)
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
for each row execute function privado.tg_orcamento_antes_inserir();

-- Demais gatilhos também saem do schema público
alter function public.tg_orcamento_antes_atualizar() set schema privado;
alter function public.tg_item_calcular() set schema privado;
alter function public.tg_item_recalcular_total() set schema privado;
alter function public.tg_novo_usuario() set schema privado;
revoke execute on all functions in schema privado from public, anon;
grant execute on function privado.e_membro(uuid), privado.e_dono(uuid) to authenticated;

-- salvar_orcamento usa a função privada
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
  if not privado.e_membro(v_empresa) then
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

  update public.orcamentos set atualizado_em = now() where id = v_id;
  return v_id;
end $$;
revoke execute on function public.salvar_orcamento(jsonb) from public, anon;
grant  execute on function public.salvar_orcamento(jsonb) to authenticated;

-- Regras de acesso passam a usar as funções privadas
drop policy if exists empresas_ver on public.empresas;
create policy empresas_ver on public.empresas for select to authenticated using (privado.e_membro(id));
drop policy if exists empresas_editar on public.empresas;
create policy empresas_editar on public.empresas for update to authenticated
  using (privado.e_dono(id)) with check (privado.e_dono(id));
drop policy if exists membros_ver on public.membros;
create policy membros_ver on public.membros for select to authenticated using (privado.e_membro(empresa_id));

do $$
declare t text;
begin
  foreach t in array array['pedras','servicos','clientes','orcamentos','orcamento_itens'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ver', t);
    execute format('create policy %I on public.%I for select to authenticated using (privado.e_membro(empresa_id))', t || '_ver', t);
    execute format('drop policy if exists %I on public.%I', t || '_criar', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (privado.e_membro(empresa_id))', t || '_criar', t);
    execute format('drop policy if exists %I on public.%I', t || '_editar', t);
    execute format('create policy %I on public.%I for update to authenticated using (privado.e_membro(empresa_id)) with check (privado.e_membro(empresa_id))', t || '_editar', t);
    execute format('drop policy if exists %I on public.%I', t || '_apagar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (privado.e_membro(empresa_id))', t || '_apagar', t);
  end loop;
end $$;

-- Remove as versões antigas, agora sem uso
drop function if exists public.tg_orcamento_antes_inserir();
drop function if exists public.e_membro(uuid);
drop function if exists public.e_dono(uuid);
