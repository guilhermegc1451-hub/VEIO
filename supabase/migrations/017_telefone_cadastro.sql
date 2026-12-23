-- 017 · Cadastro guarda o WhatsApp (opcional) da empresa. Número fora do padrão é ignorado, nunca trava a criação da conta.
create or replace function privado.tg_novo_usuario()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_empresa uuid; v_nome text; v_ramo text; v_tel text;
begin
  v_nome := left(btrim(coalesce(new.raw_user_meta_data ->> 'empresa', '')), 120);
  if char_length(v_nome) < 2 then v_nome := 'Minha empresa'; end if;
  v_ramo := coalesce(new.raw_user_meta_data ->> 'ramo', '');
  if v_ramo not in ('marmoraria', 'vidracaria', 'marcenaria', 'serralheria', 'gesso', 'pisos', 'cortinas', 'outro') then
    v_ramo := 'outro';
  end if;
  v_tel := new.raw_user_meta_data ->> 'telefone';
  if v_tel is null or v_tel !~ '^[0-9]{10,13}$' then v_tel := null; end if;
  insert into public.empresas (nome, ramo, telefone) values (v_nome, v_ramo, v_tel) returning id into v_empresa;
  insert into public.membros (empresa_id, user_id, papel) values (v_empresa, new.id, 'dono');
  return new;
end $$;
revoke execute on function privado.tg_novo_usuario() from public, anon, authenticated;
