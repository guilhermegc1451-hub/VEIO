-- VEIO · 008 · Vários ramos (marmoraria, vidraçaria, marcenaria...) e materiais por m², metro linear ou unidade.

-- ---------- Ramo da empresa ----------
alter table public.empresas add column if not exists ramo text not null default 'marmoraria';
alter table public.empresas drop constraint if exists empresas_ramo_check;
alter table public.empresas add constraint empresas_ramo_check
  check (ramo in ('marmoraria', 'vidracaria', 'marcenaria', 'serralheria', 'gesso', 'pisos', 'cortinas', 'outro'));
grant update (ramo) on public.empresas to authenticated;

-- ---------- Materiais (tabela "pedras"): tipo livre e unidade de venda ----------
alter table public.pedras drop constraint if exists pedras_tipo_check;
alter table public.pedras alter column tipo set default '';
alter table public.pedras add constraint pedras_tipo_check check (char_length(tipo) <= 40);
alter table public.pedras add column if not exists unidade text not null default 'm2';
alter table public.pedras drop constraint if exists pedras_unidade_check;
alter table public.pedras add constraint pedras_unidade_check check (unidade in ('m2', 'ml', 'un'));

-- ---------- Itens: unidade copiada do material; medidas conforme a unidade ----------
alter table public.orcamento_itens add column if not exists unidade text;
alter table public.orcamento_itens drop constraint if exists orcamento_itens_check;
alter table public.orcamento_itens add constraint orcamento_itens_check check (
  (tipo = 'peca' and pedra_id is not null and servico_id is null)
  or
  (tipo = 'servico' and servico_id is not null and pedra_id is null)
);
update public.orcamento_itens set unidade = 'm2' where tipo = 'peca' and unidade is null;

-- Item: preço e unidade vêm do cadastro; medida e subtotal calculados aqui.
-- area_m2 guarda a "medida" na unidade do material (m², metros ou unidades).
create or replace function privado.tg_item_calcular()
returns trigger language plpgsql set search_path = ''
as $$
declare v_preco numeric(12,2); v_un text;
begin
  if new.tipo = 'peca' then
    select p.preco_m2, p.unidade into v_preco, v_un from public.pedras p
     where p.id = new.pedra_id and p.empresa_id = new.empresa_id;
    if v_preco is null then raise exception 'Material inválido'; end if;
    new.preco_unit := v_preco;
    new.unidade := v_un;
    if v_un = 'm2' then
      if new.comprimento_cm is null or new.largura_cm is null then raise exception 'MEDIDA_INVALIDA'; end if;
      new.area_m2 := round((new.comprimento_cm / 100.0) * (new.largura_cm / 100.0) * new.quantidade, 4);
    elsif v_un = 'ml' then
      if new.comprimento_cm is null then raise exception 'MEDIDA_INVALIDA'; end if;
      new.largura_cm := null;
      new.area_m2 := round((new.comprimento_cm / 100.0) * new.quantidade, 4);
    else
      new.comprimento_cm := null;
      new.largura_cm := null;
      new.area_m2 := new.quantidade;
    end if;
    new.subtotal := round(new.area_m2 * v_preco, 2);
  else
    select s.preco into v_preco from public.servicos s
     where s.id = new.servico_id and s.empresa_id = new.empresa_id;
    if v_preco is null then raise exception 'Serviço inválido'; end if;
    new.preco_unit := v_preco;
    new.unidade := null;
    new.area_m2 := 0;
    new.comprimento_cm := null;
    new.largura_cm := null;
    new.subtotal := round(new.quantidade * v_preco, 2);
  end if;
  return new;
end $$;

-- ---------- Cadastro guarda o ramo escolhido ----------
create or replace function privado.tg_novo_usuario()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_empresa uuid; v_nome text; v_ramo text;
begin
  v_nome := left(btrim(coalesce(new.raw_user_meta_data ->> 'empresa', '')), 120);
  if char_length(v_nome) < 2 then v_nome := 'Minha empresa'; end if;
  v_ramo := coalesce(new.raw_user_meta_data ->> 'ramo', '');
  if v_ramo not in ('marmoraria', 'vidracaria', 'marcenaria', 'serralheria', 'gesso', 'pisos', 'cortinas', 'outro') then
    v_ramo := 'outro';
  end if;
  insert into public.empresas (nome, ramo) values (v_nome, v_ramo) returning id into v_empresa;
  insert into public.membros (empresa_id, user_id, papel) values (v_empresa, new.id, 'dono');
  return new;
end $$;
revoke execute on function privado.tg_novo_usuario(), privado.tg_item_calcular() from public, anon;

-- ---------- Link público mostra a unidade de cada item ----------
create or replace function public.orcamento_publico(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare o public.orcamentos%rowtype;
begin
  select * into o from public.orcamentos where token_publico = p_token;
  if not found then return null; end if;
  if o.visto_em is null and (auth.uid() is null or not privado.e_membro(o.empresa_id)) then
    update public.orcamentos set visto_em = now() where id = o.id;
  end if;
  return jsonb_build_object(
    'numero', o.numero, 'cliente_nome', o.cliente_nome, 'status', o.status, 'criado_em', o.criado_em,
    'validade_dias', o.validade_dias, 'subtotal', o.subtotal, 'desconto', o.desconto, 'total', o.total,
    'observacoes', o.observacoes, 'cond_pagamento', o.cond_pagamento, 'prazo_entrega', o.prazo_entrega,
    'garantia', o.garantia, 'aprovado_em', o.aprovado_em, 'aprovado_por', o.aprovado_por,
    'vencido', (o.criado_em + make_interval(days => o.validade_dias)) < now(),
    'empresa', (select jsonb_build_object('nome', e.nome, 'telefone', e.telefone, 'cidade', e.cidade, 'logo_path', e.logo_path, 'ramo', e.ramo)
                  from public.empresas e where e.id = o.empresa_id),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object(
                 'tipo', i.tipo, 'descricao', i.descricao, 'material', coalesce(p.nome, s.nome),
                 'comprimento_cm', i.comprimento_cm, 'largura_cm', i.largura_cm, 'quantidade', i.quantidade,
                 'area_m2', i.area_m2,
                 'unidade', case when i.tipo = 'peca' then coalesce(i.unidade, 'm2') else s.unidade::text end,
                 'subtotal', i.subtotal) order by i.ordem), '[]'::jsonb)
              from public.orcamento_itens i
              left join public.pedras p on p.id = i.pedra_id
              left join public.servicos s on s.id = i.servico_id
              where i.orcamento_id = o.id)
  );
end $$;
revoke execute on function public.orcamento_publico(uuid) from public;
grant  execute on function public.orcamento_publico(uuid) to anon, authenticated;
