-- FUNIL · contador de visitas do VEIO. Guarda só a QUANTIDADE por dia: nada sobre a pessoa, o aparelho ou o IP.
-- "meta" = a visita chegou por um link do Instagram ou do Facebook.
-- Para desfazer: drop function public.contar_visita(boolean), public.painel_visitas(); drop table privado.visitas;
create table if not exists privado.visitas (
  dia date not null, meta boolean not null, total integer not null default 0,
  minuto timestamptz not null default date_trunc('minute', now()), no_minuto integer not null default 0,
  primary key (dia, meta)
);
alter table privado.visitas enable row level security;
revoke all on privado.visitas from public, anon, authenticated, service_role;
insert into privado.visitas (dia, meta) values ((now() at time zone 'America/Sao_Paulo')::date, false) on conflict do nothing;

create or replace function public.contar_visita(p_meta boolean default false)
returns void language sql volatile security definer set search_path = ''
as $$
  -- No máximo 120 por minuto em cada origem, para ninguém inflar o número com um robô.
  insert into privado.visitas as v (dia, meta, total, no_minuto)
  values ((now() at time zone 'America/Sao_Paulo')::date, coalesce(p_meta, false), 1, 1)
  on conflict (dia, meta) do update set
    total = v.total + 1, minuto = excluded.minuto,
    no_minuto = case when v.minuto = excluded.minuto then v.no_minuto + 1 else 1 end
  where v.minuto <> excluded.minuto or v.no_minuto < 120;
$$;
revoke all on function public.contar_visita(boolean) from public, anon, authenticated, service_role;
grant execute on function public.contar_visita(boolean) to anon;

create or replace function public.painel_visitas()
returns jsonb language sql stable security definer set search_path = ''
as $$ select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'meta', meta, 'total', total) order by dia), '[]'::jsonb) from privado.visitas $$;
revoke all on function public.painel_visitas() from public, anon, authenticated, service_role;
grant execute on function public.painel_visitas() to service_role;
