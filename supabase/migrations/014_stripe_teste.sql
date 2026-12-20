-- 014 · Pagamentos de teste da Stripe (cartão falso), aceitos só na empresa do admin.
alter table privado.stripe_eventos add column if not exists teste boolean not null default false;

create or replace function privado.empresa_admin(p_emp uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.membros m join privado.admins a on a.user_id = m.user_id where m.empresa_id = p_emp) $$;
revoke all on function privado.empresa_admin(uuid) from public, anon, authenticated;

drop function if exists public.stripe_processar(text, text, jsonb);

create or replace function public.stripe_processar(p_id text, p_tipo text, p_obj jsonb, p_teste boolean default false)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_teste boolean := coalesce(p_teste, false); v_emp uuid; v_fim timestamptz; v_sub text; v_res text := 'ignorado'; v_prod record;
begin
  if p_id is null or p_tipo is null then return 'invalido'; end if;
  insert into privado.stripe_eventos (id, tipo, teste) values (p_id, p_tipo, v_teste) on conflict (id) do nothing;
  if not found then return 'repetido'; end if;

  if p_tipo in ('checkout.session.completed', 'checkout.session.async_payment_succeeded') then
    if coalesce(p_obj->>'payment_status', '') not in ('paid', 'no_payment_required') then
      v_res := 'aguardando_pagamento';
    else
      begin
        v_emp := (p_obj->>'client_reference_id')::uuid;
      exception when others then v_emp := null;
      end;
      if v_teste then
        -- Pagamento de teste: vale qualquer link do modo de teste, mas com o mesmo valor do plano real.
        select * into v_prod from privado.stripe_produtos
         where plano = case p_obj->>'mode' when 'subscription' then 'mensal' when 'payment' then 'vitalicio' end;
      else
        select * into v_prod from privado.stripe_produtos where payment_link = p_obj->>'payment_link';
      end if;
      if v_emp is null or not exists (select 1 from public.empresas where id = v_emp) then
        v_res := 'sem_empresa';
      elsif v_teste and not privado.empresa_admin(v_emp) then
        v_res := 'teste_recusado';
      -- Só libera plano se o pagamento veio de um link do VEIO, com o modo, a moeda e o valor certos.
      elsif v_prod is null
         or (v_prod.plano = 'vitalicio' and p_obj->>'mode' is distinct from 'payment')
         or (v_prod.plano = 'mensal' and p_obj->>'mode' is distinct from 'subscription') then
        v_res := 'produto_desconhecido';
      elsif lower(coalesce(p_obj->>'currency', '')) <> v_prod.moeda
         or coalesce(nullif(p_obj->>'amount_total', '')::bigint, 0) < v_prod.valor_centavos then
        v_res := 'valor_incorreto';
      elsif v_prod.plano = 'vitalicio' then
        update public.empresas
           set plano = 'vitalicio', plano_ate = null,
               stripe_customer_id = coalesce(p_obj->>'customer', stripe_customer_id)
         where id = v_emp;
        v_res := 'vitalicio';
      elsif v_prod.plano = 'mensal' then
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
       where stripe_subscription_id = v_sub and (not v_teste or privado.empresa_admin(id));
      v_res := case when found then 'renovado' else 'sem_empresa' end;
    end if;

  elsif p_tipo = 'customer.subscription.deleted' then
    update public.empresas
       set plano = 'gratis', plano_ate = null, stripe_subscription_id = null
     where stripe_subscription_id = p_obj->>'id' and plano = 'mensal' and (not v_teste or privado.empresa_admin(id));
    v_res := case when found then 'cancelado' else 'sem_empresa' end;

  elsif p_tipo = 'charge.refunded' then
    -- Só reembolso total de pagamento avulso (Vitalício); cobranças de assinatura têm fatura.
    if coalesce((p_obj->>'refunded')::boolean, false) and p_obj->>'customer' is not null
       and coalesce(p_obj->>'invoice', '') = '' then
      update public.empresas
         set plano = 'gratis', plano_ate = null
       where stripe_customer_id = p_obj->>'customer' and plano = 'vitalicio' and (not v_teste or privado.empresa_admin(id));
      v_res := case when found then 'reembolsado' else 'sem_empresa' end;
    end if;
  end if;

  update privado.stripe_eventos set resultado = v_res where id = p_id;
  return v_res;
end $$;

revoke all on function public.stripe_processar(text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.stripe_processar(text, text, jsonb, boolean) to service_role;
