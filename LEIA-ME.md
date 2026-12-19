# VEIO — orçamento de marmoraria em 1 minuto

App real (React + Vite + TypeScript) com banco e login no Supabase, publicado na Vercel.

## O que já está pronto
- Tela de carregamento animada com a logo
- Login, criar conta (14 dias grátis), esqueci a senha, trocar senha, sair de todos os aparelhos
- Orçamentos: lista com busca e filtro, criar, editar, duplicar, apagar, situação (rascunho → instalado)
- Cálculo de m² e total ao vivo; valor oficial recalculado no servidor
- PDF com os dados da marmoraria + envio pelo WhatsApp
- Cadastro de pedras (preço do m²) e serviços (saia, rodobanca, furo de cuba…)
- Funciona no celular e no computador, pode ser instalado na tela inicial do celular

## Segurança (feita antes do visual)
- **RLS em todas as tabelas:** cada marmoraria só vê os próprios dados. Visitante sem login não acessa nada.
- **Total calculado no banco:** o navegador não consegue mandar preço ou total falso.
- **Chaves compostas:** uma marmoraria não consegue usar pedra/serviço de outra.
- **Plano controlado no servidor:** ninguém muda o próprio plano; teste vencido bloqueia orçamento novo.
- **Validação no banco:** tamanhos, telefones e valores conferidos lá, não só na tela.
- **Login PKCE**, senha forte (8+ com letra e número), trava após 5 tentativas erradas.
- **Cabeçalhos de segurança** (vercel.json): CSP, HSTS, anti-iframe, nosniff, Referrer e Permissions Policy.
- Só a chave pública do Supabase vai para o navegador. **Nunca** coloque a `service_role` na Vercel.
- 16 testes automáticos de segurança: `npm run test:seguranca`

## Como colocar no ar
1. **Supabase** → crie um projeto → SQL Editor → cole todo o arquivo `supabase/migrations/001_veio_schema.sql` → Run.
2. **Supabase → Authentication:**
   - Providers → Email: deixe "Confirm email" ligado.
   - Password: mínimo 8 caracteres, exigir letras e números.
   - URL Configuration: Site URL = endereço da Vercel; adicione o mesmo em Redirect URLs.
3. **Vercel** → importe o repositório → Environment Variables:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = chave anon/publishable
4. Deploy.

## Liberar um cliente pagante
No Supabase → Table Editor → `empresas` → mude `plano` para `basico` ou `pro`.
