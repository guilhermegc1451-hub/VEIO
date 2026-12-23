-- 019 · Suporte dentro do VEIO: a assistente responde primeiro e chama uma pessoa quando não sabe.
-- As conversas ficam no esquema privado: ninguém lê nem escreve direto, só pelas funções abaixo.

create table if not exists privado.suporte_conversas (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  status        text not null default 'ia' check (status in ('ia', 'pessoa', 'resolvida')),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  cliente_leu   timestamptz not null default now(),
  dono_leu      timestamptz
);
create index if not exists suporte_conversas_user on privado.suporte_conversas (user_id, criado_em desc);
create index if not exists suporte_conversas_status on privado.suporte_conversas (status, atualizado_em desc);

create table if not exists privado.suporte_mensagens (
  id          bigint generated always as identity primary key,
  conversa_id uuid not null references privado.suporte_conversas(id) on delete cascade,
  autor       text not null check (autor in ('cliente', 'ia', 'dono', 'sistema')),
  texto       text not null check (char_length(texto) between 1 and 2000),
  tela        text check (tela is null or char_length(tela) <= 40),
  criado_em   timestamptz not null default clock_timestamp()
);
create index if not exists suporte_mensagens_conversa on privado.suporte_mensagens (conversa_id, id);
alter table privado.suporte_conversas enable row level security;
alter table privado.suporte_mensagens enable row level security;
revoke all on privado.suporte_conversas, privado.suporte_mensagens from public, anon, authenticated, service_role;

-- Avisa o celular do dono pela mesma fila dos cadastros. Se falhar, a conversa continua normal.
create or replace function privado.suporte_avisar(p_empresa uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from privado.avisos_fila where tipo = 'suporte' and conta = p_empresa and criado_em > now() - interval '2 minutes') then return; end if;
  insert into privado.avisos_fila (tipo, conta) values ('suporte', p_empresa);
  perform net.http_post(url := 'https://madideal.vercel.app/api/avisar', body := '{}'::jsonb, timeout_milliseconds := 10000);
exception when others then null;
end $$;

-- Conversa aberta da pessoa logada; uma resolvida ou parada há 7 dias dá lugar a uma nova.
create or replace function privado.suporte_aberta(p_criar boolean)
returns privado.suporte_conversas language plpgsql security definer set search_path = ''
as $$
declare c privado.suporte_conversas; v_emp uuid;
begin
  if auth.uid() is null then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into c from privado.suporte_conversas where user_id = auth.uid() order by criado_em desc limit 1;
  if p_criar and (c.id is null or c.status = 'resolvida' or (c.status = 'ia' and c.atualizado_em < now() - interval '7 days')) then
    select empresa_id into v_emp from public.membros where user_id = auth.uid() limit 1;
    if v_emp is null then raise exception 'Sem permissão' using errcode = '42501'; end if;
    insert into privado.suporte_conversas (empresa_id, user_id) values (v_emp, auth.uid()) returning * into c;
  end if;
  return c;
end $$;

-- Cliente manda mensagem. Devolve o histórico recente para a assistente responder.
create or replace function public.suporte_enviar(p_texto text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas; v text := btrim(coalesce(p_texto, ''));
begin
  if auth.uid() is null then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if char_length(v) not between 1 and 1000 then raise exception 'MENSAGEM_INVALIDA' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from privado.suporte_mensagens m join privado.suporte_conversas x on x.id = m.conversa_id
       where x.user_id = auth.uid() and m.autor = 'cliente' and m.criado_em > now() - interval '1 day') >= 40
  then raise exception 'LIMITE_SUPORTE' using errcode = 'P0001'; end if;
  c := privado.suporte_aberta(true);
  insert into privado.suporte_mensagens (conversa_id, autor, texto) values (c.id, 'cliente', v);
  update privado.suporte_conversas set atualizado_em = now(), cliente_leu = clock_timestamp() where id = c.id;
  if c.status = 'pessoa' then perform privado.suporte_avisar(c.empresa_id); end if;
  return jsonb_build_object('conversa', c.id, 'status', c.status,
    'ramo', (select ramo from public.empresas where id = c.empresa_id),
    'historico', (select jsonb_agg(jsonb_build_object('autor', h.autor, 'texto', h.texto) order by h.id)
                    from (select id, autor, texto from privado.suporte_mensagens where conversa_id = c.id and autor <> 'sistema' order by id desc limit 8) h));
end $$;

-- Cliente pede uma pessoa.
create or replace function public.suporte_chamar()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas;
begin
  c := privado.suporte_aberta(true);
  if c.status = 'pessoa' then return; end if;
  update privado.suporte_conversas set status = 'pessoa', atualizado_em = now() where id = c.id;
  insert into privado.suporte_mensagens (conversa_id, autor, texto) values (c.id, 'sistema', 'Chamei o Guilherme. A resposta dele aparece aqui.');
  perform privado.suporte_avisar(c.empresa_id);
end $$;

-- Cliente lê a própria conversa. p_ler marca as respostas como lidas.
create or replace function public.suporte_minha(p_ler boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas; v_novas integer;
begin
  c := privado.suporte_aberta(false);
  if c.id is null then return jsonb_build_object('status', null, 'novas', 0, 'mensagens', '[]'::jsonb); end if;
  select count(*) into v_novas from privado.suporte_mensagens where conversa_id = c.id and autor = 'dono' and criado_em > c.cliente_leu;
  if p_ler and v_novas > 0 then update privado.suporte_conversas set cliente_leu = clock_timestamp() where id = c.id; end if;
  return jsonb_build_object('status', c.status, 'novas', v_novas, 'mensagens', coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'autor', m.autor, 'texto', m.texto, 'tela', m.tela, 'criado_em', m.criado_em) order by m.id)
      from (select * from privado.suporte_mensagens where conversa_id = c.id order by id desc limit 80) m), '[]'::jsonb));
end $$;

-- Só o servidor: grava a resposta da assistente e, se ela não souber, chama a pessoa.
create or replace function public.suporte_ia(p_conversa uuid, p_texto text, p_tela text, p_chamar boolean)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas;
begin
  select * into c from privado.suporte_conversas where id = p_conversa for update;
  if c.id is null or c.status <> 'ia' then return; end if; -- a pessoa já assumiu: a assistente não fala mais
  if btrim(coalesce(p_texto, '')) <> '' then
    insert into privado.suporte_mensagens (conversa_id, autor, texto, tela) values (c.id, 'ia', left(btrim(p_texto), 2000), left(p_tela, 40));
  end if;
  if p_chamar then
    update privado.suporte_conversas set status = 'pessoa' where id = c.id;
    insert into privado.suporte_mensagens (conversa_id, autor, texto) values (c.id, 'sistema', 'Chamei o Guilherme. A resposta dele aparece aqui.');
    perform privado.suporte_avisar(c.empresa_id);
  end if;
  update privado.suporte_conversas set atualizado_em = now() where id = c.id;
end $$;

-- ---------- QG (só com a chave do servidor) ----------
create or replace function public.painel_suporte()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.j order by x.ord, x.atualizado_em desc), '[]'::jsonb) from (
    select c.atualizado_em, case c.status when 'pessoa' then 0 when 'ia' then 1 else 2 end ord,
      jsonb_build_object('id', c.id, 'status', c.status, 'atualizado_em', c.atualizado_em, 'nome', e.nome, 'ramo', e.ramo, 'whatsapp', e.telefone, 'email', u.email,
        'ultima', (select jsonb_build_object('autor', m.autor, 'texto', left(m.texto, 160)) from privado.suporte_mensagens m where m.conversa_id = c.id and m.autor <> 'sistema' order by m.id desc limit 1),
        'novas', (select count(*) from privado.suporte_mensagens m where m.conversa_id = c.id and m.autor = 'cliente' and m.criado_em > coalesce(c.dono_leu, '-infinity'))) j
      from privado.suporte_conversas c join public.empresas e on e.id = c.empresa_id join auth.users u on u.id = c.user_id
     where exists (select 1 from privado.suporte_mensagens m where m.conversa_id = c.id)
     order by 2, 1 desc limit 100) x
$$;
create or replace function public.painel_suporte_ver(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
begin
  update privado.suporte_conversas set dono_leu = clock_timestamp() where id = p_id;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'autor', m.autor, 'texto', m.texto, 'criado_em', m.criado_em) order by m.id)
    from (select * from privado.suporte_mensagens where conversa_id = p_id order by id desc limit 200) m), '[]'::jsonb);
end $$;
create or replace function public.painel_suporte_responder(p_id uuid, p_texto text)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_texto, ''))) not between 1 and 2000 then raise exception 'MENSAGEM_INVALIDA' using errcode = 'P0001'; end if;
  update privado.suporte_conversas set status = 'pessoa', atualizado_em = now(), dono_leu = clock_timestamp() where id = p_id;
  if not found then return false; end if;
  insert into privado.suporte_mensagens (conversa_id, autor, texto) values (p_id, 'dono', btrim(p_texto));
  return true;
end $$;
create or replace function public.painel_suporte_resolver(p_id uuid)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
begin
  update privado.suporte_conversas set status = 'resolvida', atualizado_em = now(), dono_leu = clock_timestamp() where id = p_id and status <> 'resolvida';
  if not found then return false; end if;
  insert into privado.suporte_mensagens (conversa_id, autor, texto) values (p_id, 'sistema', 'Atendimento encerrado. Se precisar, é só escrever de novo.');
  return true;
end $$;

revoke all on function privado.suporte_avisar(uuid), privado.suporte_aberta(boolean) from public, anon, authenticated, service_role;
revoke all on function public.suporte_enviar(text), public.suporte_chamar(), public.suporte_minha(boolean), public.suporte_ia(uuid, text, text, boolean),
  public.painel_suporte(), public.painel_suporte_ver(uuid), public.painel_suporte_responder(uuid, text), public.painel_suporte_resolver(uuid) from public, anon, authenticated, service_role;
grant execute on function public.suporte_enviar(text), public.suporte_chamar(), public.suporte_minha(boolean) to authenticated;
grant execute on function public.suporte_ia(uuid, text, text, boolean), public.painel_suporte(), public.painel_suporte_ver(uuid),
  public.painel_suporte_responder(uuid, text), public.painel_suporte_resolver(uuid) to service_role;

-- A fila de avisos (criada pelo QG) passa a aceitar o tipo "suporte".
do $$ begin
  if to_regclass('privado.avisos_fila') is not null then
    alter table privado.avisos_fila drop constraint if exists avisos_fila_tipo_check;
    alter table privado.avisos_fila add constraint avisos_fila_tipo_check check (tipo in ('cadastro', 'pagamento', 'avaliacao', 'suporte'));
  end if;
end $$;
