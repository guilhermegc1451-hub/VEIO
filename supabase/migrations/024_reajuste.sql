-- VEIO · 024 · Reajuste: muda vários preços do catálogo de uma vez, tudo ou nada.
-- Roda com as permissões do usuário (RLS). Cada item leva o preço que a pessoa viu ("de"):
-- se alguém mudou nesse meio tempo, nada é gravado. Orçamentos já feitos não mudam.
create or replace function public.reajustar_precos(p_itens jsonb)
returns integer language plpgsql security invoker set search_path = ''
as $$
declare v_total int; v_feitos int := 0; v_n int;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then raise exception 'REAJUSTE_INVALIDO' using errcode = 'P0001'; end if;
  v_total := jsonb_array_length(p_itens);
  if v_total < 1 or v_total > 2000 then raise exception 'REAJUSTE_INVALIDO' using errcode = 'P0001'; end if;

  update public.pedras x set preco_m2 = i.para
    from jsonb_to_recordset(p_itens) as i(t text, id uuid, de numeric, para numeric)
   where i.t = 'p' and x.id = i.id and x.preco_m2 = i.de;
  get diagnostics v_n = row_count; v_feitos := v_feitos + v_n;

  update public.servicos x set preco = i.para
    from jsonb_to_recordset(p_itens) as i(t text, id uuid, de numeric, para numeric)
   where i.t = 's' and x.id = i.id and x.preco = i.de;
  get diagnostics v_n = row_count; v_feitos := v_feitos + v_n;

  if v_feitos <> v_total then raise exception 'PRECO_MUDOU' using errcode = 'P0001'; end if;
  return v_feitos;
end $$;
revoke execute on function public.reajustar_precos(jsonb) from public, anon;
grant execute on function public.reajustar_precos(jsonb) to authenticated;
