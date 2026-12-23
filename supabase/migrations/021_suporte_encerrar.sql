-- 021 · O cliente também pode encerrar a conversa da Ajuda. Para ele, a próxima começa limpa; no painel do dono, o histórico fica.
alter table privado.suporte_conversas add column if not exists encerrada_pelo_cliente boolean not null default false;

create or replace function public.suporte_encerrar()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas;
begin
  c := privado.suporte_aberta(false);
  if c.id is null or c.encerrada_pelo_cliente then return; end if;
  update privado.suporte_conversas set status = 'resolvida', encerrada_pelo_cliente = true, atualizado_em = now() where id = c.id;
  if c.status <> 'resolvida' then
    insert into privado.suporte_mensagens (conversa_id, autor, texto) values (c.id, 'sistema', 'O cliente encerrou a conversa.');
  end if;
end $$;

create or replace function public.suporte_minha(p_ler boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare c privado.suporte_conversas; v_novas integer;
begin
  c := privado.suporte_aberta(false);
  if c.id is null or c.encerrada_pelo_cliente then return jsonb_build_object('status', null, 'novas', 0, 'mensagens', '[]'::jsonb); end if;
  select count(*) into v_novas from privado.suporte_mensagens where conversa_id = c.id and autor = 'dono' and criado_em > c.cliente_leu;
  if p_ler and v_novas > 0 then update privado.suporte_conversas set cliente_leu = clock_timestamp() where id = c.id; end if;
  return jsonb_build_object('status', c.status, 'novas', v_novas, 'mensagens', coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'autor', m.autor, 'texto', m.texto, 'tela', m.tela, 'criado_em', m.criado_em) order by m.id)
      from (select * from privado.suporte_mensagens where conversa_id = c.id order by id desc limit 80) m), '[]'::jsonb));
end $$;

-- Se a equipe responder uma conversa que o cliente encerrou, ela volta a aparecer para ele.
create or replace function public.painel_suporte_responder(p_id uuid, p_texto text)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_texto, ''))) not between 1 and 2000 then raise exception 'MENSAGEM_INVALIDA' using errcode = 'P0001'; end if;
  update privado.suporte_conversas set status = 'pessoa', encerrada_pelo_cliente = false, atualizado_em = now(), dono_leu = clock_timestamp() where id = p_id;
  if not found then return false; end if;
  insert into privado.suporte_mensagens (conversa_id, autor, texto) values (p_id, 'dono', btrim(p_texto));
  return true;
end $$;

revoke all on function public.suporte_encerrar() from public, anon, authenticated, service_role;
grant execute on function public.suporte_encerrar() to authenticated;
