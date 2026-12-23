-- 020 · Suporte: a assistente segue ajudando até uma pessoa responder, sabe em que ponto do uso a conta está
-- (só quantidades, nunca nomes nem valores) e as mensagens não citam nome de ninguém.

-- A assistente pode falar enquanto ninguém da equipe respondeu nesta conversa.
create or replace function privado.suporte_com_ia(p_conversa uuid, p_status text)
returns boolean language sql stable security definer set search_path = ''
as $$ select p_status <> 'resolvida' and not exists (select 1 from privado.suporte_mensagens where conversa_id = p_conversa and autor = 'dono') $$;

create or replace function privado.suporte_passar(p_conversa uuid, p_empresa uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update privado.suporte_conversas set status = 'pessoa', atualizado_em = now() where id = p_conversa and status = 'ia';
  if found then
    insert into privado.suporte_mensagens (conversa_id, autor, texto)
      values (p_conversa, 'sistema', 'Pronto, já avisei nossa equipe. A resposta chega por aqui mesmo. Enquanto isso, pode continuar perguntando.');
  end if;
  perform privado.suporte_avisar(p_empresa);
end $$;

create or replace function public.suporte_enviar(p_texto text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas; v text := btrim(coalesce(p_texto, '')); v_ia boolean;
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
  v_ia := privado.suporte_com_ia(c.id, c.status);
  if not v_ia then perform privado.suporte_avisar(c.empresa_id); end if;
  return jsonb_build_object('conversa', c.id, 'status', c.status, 'com_ia', v_ia,
    'ramo', (select ramo from public.empresas where id = c.empresa_id),
    'conta', (select jsonb_build_object('plano', e.plano, 'dias_teste', case when e.plano = 'teste' then greatest(0, ceil(extract(epoch from e.teste_ate - now()) / 86400))::int end,
        'logo', e.logo_path is not null, 'pix', e.chave_pix is not null,
        'materiais', (select count(*) from public.pedras where empresa_id = e.id and ativo),
        'servicos', (select count(*) from public.servicos where empresa_id = e.id and ativo),
        'orcamentos', (select count(*) from public.orcamentos where empresa_id = e.id),
        'enviados', (select count(*) from public.orcamentos where empresa_id = e.id and status <> 'rascunho'))
      from public.empresas e where e.id = c.empresa_id),
    'historico', (select jsonb_agg(jsonb_build_object('autor', h.autor, 'texto', h.texto) order by h.id)
                    from (select id, autor, texto from privado.suporte_mensagens where conversa_id = c.id and autor <> 'sistema' order by id desc limit 10) h));
end $$;

create or replace function public.suporte_chamar()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas;
begin
  c := privado.suporte_aberta(true);
  if c.status = 'ia' then perform privado.suporte_passar(c.id, c.empresa_id); end if;
end $$;

create or replace function public.suporte_ia(p_conversa uuid, p_texto text, p_tela text, p_chamar boolean)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas;
begin
  select * into c from privado.suporte_conversas where id = p_conversa for update;
  if c.id is null or not privado.suporte_com_ia(c.id, c.status) then return; end if; -- a pessoa já respondeu: a assistente não fala mais
  if btrim(coalesce(p_texto, '')) <> '' then
    insert into privado.suporte_mensagens (conversa_id, autor, texto, tela) values (c.id, 'ia', left(btrim(p_texto), 2000), left(p_tela, 40));
  end if;
  update privado.suporte_conversas set atualizado_em = now() where id = c.id;
  if p_chamar then perform privado.suporte_passar(c.id, c.empresa_id); end if;
end $$;

update privado.suporte_mensagens set texto = 'Pronto, já avisei nossa equipe. A resposta chega por aqui mesmo.' where autor = 'sistema' and texto like 'Chamei o %';

revoke all on function privado.suporte_com_ia(uuid, text), privado.suporte_passar(uuid, uuid) from public, anon, authenticated, service_role;
