-- VEIO · 013 · Assinatura com o dedo na aprovação e chave Pix da empresa.

-- ---------- Pix ----------
alter table public.empresas
  add column if not exists chave_pix text,
  add column if not exists tipo_pix text;
alter table public.empresas drop constraint if exists empresas_pix_check;
alter table public.empresas add constraint empresas_pix_check check (
  (chave_pix is null and tipo_pix is null)
  or (tipo_pix in ('cpf', 'cnpj', 'celular', 'email', 'aleatoria') and char_length(chave_pix) between 3 and 77 and chave_pix !~ '[<>\s]')
);
grant update (chave_pix, tipo_pix) on public.empresas to authenticated;

-- ---------- Assinatura ----------
alter table public.orcamentos add column if not exists assinatura text;
alter table public.orcamentos drop constraint if exists orcamentos_assinatura_check;
alter table public.orcamentos add constraint orcamentos_assinatura_check check (
  assinatura is null or (assinatura like 'data:image/png;base64,%' and char_length(assinatura) <= 120000)
);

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
  if current_user in ('authenticated', 'anon') then
    new.token_publico := old.token_publico;
    new.visto_em := old.visto_em;
    new.aprovado_em := old.aprovado_em;
    new.aprovado_por := old.aprovado_por;
    new.assinatura := old.assinatura;
    if new.lembrete_em  is distinct from old.lembrete_em  then new.lembrete_em  := case when new.lembrete_em  is null then null else now() end; end if;
    if new.cobranca_em  is distinct from old.cobranca_em  then new.cobranca_em  := case when new.cobranca_em  is null then null else now() end; end if;
    if new.avaliacao_em is distinct from old.avaliacao_em then new.avaliacao_em := case when new.avaliacao_em is null then null else now() end; end if;
    -- O pedido de negociação vem só do cliente (link). A empresa pode apenas marcar como resolvido (limpar).
    if new.negociar_em is not null then new.negociar_em := old.negociar_em; new.negociar_motivo := old.negociar_motivo; end if;
    if new.negociar_em is null then new.negociar_motivo := null; end if;
  end if;
  select coalesce(sum(i.subtotal), 0) into v_sub from public.orcamento_itens i where i.orcamento_id = old.id;
  new.subtotal := v_sub;
  new.desconto := least(new.desconto, v_sub);
  new.total := greatest(v_sub - new.desconto, 0);
  return new;
end $$;



-- Aprovação pelo link, agora com assinatura opcional (desenho em PNG).
drop function if exists public.aprovar_orcamento(uuid, text);
create or replace function public.aprovar_orcamento(p_token uuid, p_nome text, p_assinatura text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare o public.orcamentos%rowtype; v_nome text := left(btrim(coalesce(p_nome, '')), 120);
begin
  if char_length(v_nome) < 2 then raise exception 'NOME_INVALIDO'; end if;
  if p_assinatura is not null and (p_assinatura not like 'data:image/png;base64,%' or char_length(p_assinatura) > 120000
     or substr(p_assinatura, 23) !~ '^[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'ASSINATURA_INVALIDA';
  end if;
  select * into o from public.orcamentos where token_publico = p_token for update;
  if not found then raise exception 'NAO_ENCONTRADO'; end if;
  if o.aprovado_em is not null then return jsonb_build_object('ok', true, 'ja_aprovado', true); end if;
  if o.status not in ('rascunho', 'enviado') then raise exception 'JA_RESPONDIDO'; end if;
  if (o.criado_em + make_interval(days => o.validade_dias)) < now() then raise exception 'VENCIDO'; end if;
  update public.orcamentos
     set status = 'aprovado', aprovado_em = now(), aprovado_por = v_nome, assinatura = p_assinatura,
         visto_em = coalesce(visto_em, now()), negociar_em = null, negociar_motivo = null
   where id = o.id;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.aprovar_orcamento(uuid, text, text) from public;
grant execute on function public.aprovar_orcamento(uuid, text, text) to anon, authenticated;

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
    'negociar_em', o.negociar_em, 'negociar_motivo', o.negociar_motivo,
    'assinado', o.assinatura is not null,
    'vencido', (o.criado_em + make_interval(days => o.validade_dias)) < now(),
    'empresa', (select jsonb_build_object('nome', e.nome, 'telefone', e.telefone, 'cidade', e.cidade, 'logo_path', e.logo_path, 'ramo', e.ramo, 'chave_pix', e.chave_pix, 'tipo_pix', e.tipo_pix)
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
