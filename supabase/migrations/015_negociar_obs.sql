-- VEIO · 015 · O texto "Quer explicar melhor?" do cliente fica salvo no pedido de negociação,
-- para a empresa ler no orçamento e responder (antes ia só na mensagem de WhatsApp).

alter table public.orcamentos add column if not exists negociar_obs text;
alter table public.orcamentos drop constraint if exists orcamentos_negociar_obs_check;
alter table public.orcamentos add constraint orcamentos_negociar_obs_check
  check (negociar_obs is null or char_length(negociar_obs) <= 500);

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
    if new.negociar_em is not null then
      new.negociar_em := old.negociar_em; new.negociar_motivo := old.negociar_motivo; new.negociar_obs := old.negociar_obs;
    end if;
    if new.negociar_em is null then new.negociar_motivo := null; new.negociar_obs := null; end if;
  end if;
  select coalesce(sum(i.subtotal), 0) into v_sub from public.orcamento_itens i where i.orcamento_id = old.id;
  new.subtotal := v_sub;
  new.desconto := least(new.desconto, v_sub);
  new.total := greatest(v_sub - new.desconto, 0);
  return new;
end $$;

drop function if exists public.pedir_negociacao(uuid, text);

-- Chamado pelo link do cliente (sem login).
create or replace function public.pedir_negociacao(p_token uuid, p_motivo text, p_obs text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare o public.orcamentos%rowtype; v_obs text;
begin
  if p_motivo is null or p_motivo not in ('valor', 'pagamento', 'prazo', 'itens') then
    raise exception 'MOTIVO_INVALIDO' using errcode = 'P0001';
  end if;
  -- texto livre: sem caracteres de controle (exceto quebra de linha), no máximo 500 caracteres
  v_obs := nullif(btrim(left(regexp_replace(coalesce(p_obs, ''), '[\x00-\x09\x0B-\x1F\x7F]', '', 'g'), 500)), '');
  select * into o from public.orcamentos where token_publico = p_token for update;
  if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
  if o.aprovado_em is not null or o.status not in ('rascunho', 'enviado') then
    raise exception 'JA_RESPONDIDO' using errcode = 'P0001';
  end if;
  -- Evita repetição: um novo pedido só substitui o anterior depois de 10 minutos.
  if o.negociar_em is null or o.negociar_em < now() - interval '10 minutes' then
    update public.orcamentos
       set negociar_em = now(), negociar_motivo = p_motivo, negociar_obs = v_obs, visto_em = coalesce(visto_em, now())
     where id = o.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.pedir_negociacao(uuid, text, text) from public;
grant execute on function public.pedir_negociacao(uuid, text, text) to anon, authenticated;
