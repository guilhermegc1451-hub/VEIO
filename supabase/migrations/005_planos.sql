-- VEIO · 005 · Planos (Grátis, Mensal, Vitalício) e pagamentos pela Stripe
-- Regras:
--  * Grátis: até 5 orçamentos por mês (horário de Brasília).
--  * Teste (primeiros 14 dias), Mensal em dia e Vitalício: sem limite.
--  * Só o servidor muda o plano (webhook da Stripe com assinatura conferida).

alter table public.empresas drop constraint if exists empresas_plano_check;
alter table public.empresas add constraint empresas_plano_check
  check (plano in ('teste', 'gratis', 'mensal', 'vitalicio', 'basico', 'pro', 'bloqueado'));

alter table public.empresas
  add column if not exists plano_ate timestamptz,
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

create unique index if not exists empresas_stripe_sub_idx on public.empresas (stripe_subscription_id) where stripe_subscription_id is not null;

-- O usuário continua sem poder alterar plano, datas ou dados da Stripe:
-- o grant de update é por coluna (003) e essas colunas não estão nele.

-- ---------- Acesso sem limite? ----------
create or replace function privado.sem_limite(p_plano text, p_teste timestamptz, p_ate timestamptz)
returns boolean language sql stable set search_path = ''
as $$
  select case
    when p_plano = 'vitalicio' then true
    when p_plano in ('mensal', 'basico', 'pro') then p_ate is null or p_ate > now()
    when p_plano = 'teste' then p_teste > now()
    else false
  end
$$;

create or replace function privado.inicio_do_mes()
returns timestamptz language sql stable set search_path = ''
as $$ select (date_trunc('month', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo' $$;

-- ---------- Novo orçamento respeita o limite do grátis ----------
create or replace function privado.tg_orcamento_antes_inserir()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_num integer; v_validade integer; v_plano text; v_teste timestamptz; v_ate timestamptz; v_qtd integer;
begin
  if not privado.e_membro(new.empresa_id) then
    raise exception 'Sem permissão para esta empresa' using errcode = '42501';
  end if;
  -- A atualização trava a linha da empresa: dois cliques ao mesmo tempo não furam o limite.
  update public.empresas set proximo_numero = proximo_numero + 1
   where id = new.empresa_id
   returning proximo_numero - 1, validade_dias, plano, teste_ate, plano_ate
        into v_num, v_validade, v_plano, v_teste, v_ate;
  if v_plano = 'bloqueado' then
    raise exception 'PLANO_EXPIRADO' using errcode = 'P0001';
  end if;
  if not privado.sem_limite(v_plano, v_teste, v_ate) then
    select count(*) into v_qtd from public.orcamentos o
     where o.empresa_id = new.empresa_id and o.criado_em >= privado.inicio_do_mes();
    if v_qtd >= 5 then
      raise exception 'LIMITE_GRATIS' using errcode = 'P0001';
    end if;
  end if;
  new.numero := v_num;
  new.criado_por := auth.uid();
  new.criado_em := now();
  new.atualizado_em := now();
  new.subtotal := 0;
  new.total := 0;
  new.token_publico := gen_random_uuid();
  new.visto_em := null;
  new.aprovado_em := null;
  new.aprovado_por := null;
  if new.validade_dias is null then new.validade_dias := v_validade; end if;
  return new;
end $$;

-- ---------- Eventos da Stripe (cada evento é aplicado uma vez só) ----------
create table if not exists privado.stripe_eventos (
  id          text primary key,
  tipo        text not null,
  resultado   text,
  recebido_em timestamptz not null default now()
);
revoke all on privado.stripe_eventos from public;

create or replace function public.stripe_processar(p_id text, p_tipo text, p_obj jsonb)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_emp uuid; v_fim timestamptz; v_sub text; v_res text := 'ignorado';
begin
  if p_id is null or p_tipo is null then return 'invalido'; end if;
  insert into privado.stripe_eventos (id, tipo) values (p_id, p_tipo) on conflict (id) do nothing;
  if not found then return 'repetido'; end if;

  if p_tipo in ('checkout.session.completed', 'checkout.session.async_payment_succeeded') then
    if coalesce(p_obj->>'payment_status', '') not in ('paid', 'no_payment_required') then
      v_res := 'aguardando_pagamento';
    else
      begin
        v_emp := (p_obj->>'client_reference_id')::uuid;
      exception when others then v_emp := null;
      end;
      if v_emp is null or not exists (select 1 from public.empresas where id = v_emp) then
        v_res := 'sem_empresa';
      elsif p_obj->>'mode' = 'payment' then
        update public.empresas
           set plano = 'vitalicio', plano_ate = null,
               stripe_customer_id = coalesce(p_obj->>'customer', stripe_customer_id)
         where id = v_emp;
        v_res := 'vitalicio';
      elsif p_obj->>'mode' = 'subscription' then
        update public.empresas
           set plano = case when plano = 'vitalicio' then plano else 'mensal' end,
               plano_ate = greatest(coalesce(plano_ate, now()), now() + interval '33 days'),
               stripe_customer_id = coalesce(p_obj->>'customer', stripe_customer_id),
               stripe_subscription_id = coalesce(p_obj->>'subscription', stripe_subscription_id)
         where id = v_emp;
        v_res := 'mensal';
      end if;
    end if;

  elsif p_tipo = 'invoice.paid' then
    v_sub := coalesce(p_obj->>'subscription', p_obj #>> '{parent,subscription_details,subscription}');
    v_fim := to_timestamp(nullif(p_obj #>> '{lines,data,0,period,end}', '')::bigint) + interval '3 days';
    if v_sub is not null and v_fim is not null then
      update public.empresas
         set plano = case when plano = 'vitalicio' then plano else 'mensal' end,
             plano_ate = greatest(coalesce(plano_ate, now()), v_fim)
       where stripe_subscription_id = v_sub;
      v_res := case when found then 'renovado' else 'sem_empresa' end;
    end if;

  elsif p_tipo = 'customer.subscription.deleted' then
    update public.empresas
       set plano = 'gratis', plano_ate = null, stripe_subscription_id = null
     where stripe_subscription_id = p_obj->>'id' and plano = 'mensal';
    v_res := case when found then 'cancelado' else 'sem_empresa' end;
  end if;

  update privado.stripe_eventos set resultado = v_res where id = p_id;
  return v_res;
end $$;

-- Só o servidor (service_role, usado pela função do webhook) pode chamar.
revoke all on function public.stripe_processar(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.stripe_processar(text, text, jsonb) to service_role;
