-- VEIO · 006 · Excluir a própria conta (LGPD: direito de eliminação)
-- Apaga a marmoraria (pedras, serviços, clientes, orçamentos, itens, pagamentos) e o login.
-- As fotos e a logo são apagadas antes pelo app (API de arquivos do Supabase).
create or replace function public.excluir_minha_conta(p_confirmacao text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_emp uuid;
begin
  if v_uid is null then raise exception 'NAO_AUTENTICADO' using errcode = '42501'; end if;
  if p_confirmacao is distinct from 'EXCLUIR' then raise exception 'CONFIRMACAO_INVALIDA' using errcode = 'P0001'; end if;

  -- Assinatura mensal ativa precisa ser cancelada antes (senão a Stripe continua cobrando).
  if exists (
    select 1 from public.membros m join public.empresas e on e.id = m.empresa_id
     where m.user_id = v_uid and m.papel = 'dono'
       and e.plano = 'mensal' and e.stripe_subscription_id is not null
       and (e.plano_ate is null or e.plano_ate > now())
  ) then
    raise exception 'ASSINATURA_ATIVA' using errcode = 'P0001';
  end if;

  for v_emp in select m.empresa_id from public.membros m where m.user_id = v_uid and m.papel = 'dono' loop
    delete from public.orcamentos where empresa_id = v_emp;   -- leva itens e pagamentos junto
    delete from public.empresas where id = v_emp;             -- leva pedras, serviços, clientes e membros
  end loop;
  delete from auth.users where id = v_uid;
end $$;

revoke all on function public.excluir_minha_conta(text) from public, anon;
grant execute on function public.excluir_minha_conta(text) to authenticated;
