-- VEIO · 010 · Acompanhamento: retomar orçamento parado, cobrar saldo e pedir avaliação.

alter table public.empresas add column if not exists link_avaliacao text;
alter table public.empresas drop constraint if exists empresas_link_avaliacao_check;
alter table public.empresas add constraint empresas_link_avaliacao_check
  check (link_avaliacao is null or (link_avaliacao ~ '^https://[^\s<>"]+$' and char_length(link_avaliacao) <= 300));
grant update (link_avaliacao) on public.empresas to authenticated;

alter table public.orcamentos
  add column if not exists lembrete_em timestamptz,
  add column if not exists cobranca_em timestamptz,
  add column if not exists avaliacao_em timestamptz;

-- As datas de acompanhamento só podem ser marcadas com a hora do servidor.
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
    if new.lembrete_em  is distinct from old.lembrete_em  then new.lembrete_em  := case when new.lembrete_em  is null then null else now() end; end if;
    if new.cobranca_em  is distinct from old.cobranca_em  then new.cobranca_em  := case when new.cobranca_em  is null then null else now() end; end if;
    if new.avaliacao_em is distinct from old.avaliacao_em then new.avaliacao_em := case when new.avaliacao_em is null then null else now() end; end if;
  end if;
  select coalesce(sum(i.subtotal), 0) into v_sub from public.orcamento_itens i where i.orcamento_id = old.id;
  new.subtotal := v_sub;
  new.desconto := least(new.desconto, v_sub);
  new.total := greatest(v_sub - new.desconto, 0);
  return new;
end $$;

-- Marca que a mensagem foi enviada (ou que o dono resolveu). Roda com as permissões do usuário (RLS).
create or replace function public.marcar_acompanhamento(p_orcamento uuid, p_tipo text)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if p_tipo = 'retomar' then
    update public.orcamentos set lembrete_em = now() where id = p_orcamento;
  elsif p_tipo = 'cobrar' then
    update public.orcamentos set cobranca_em = now() where id = p_orcamento;
  elsif p_tipo = 'avaliar' then
    update public.orcamentos set avaliacao_em = now() where id = p_orcamento;
  else
    raise exception 'TIPO_INVALIDO' using errcode = 'P0001';
  end if;
  if not found then raise exception 'NAO_ENCONTRADO' using errcode = 'P0001'; end if;
end $$;
revoke execute on function public.marcar_acompanhamento(uuid, text) from public, anon;
grant execute on function public.marcar_acompanhamento(uuid, text) to authenticated;
