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

## Novidades (versão 2)
- Painel do mês (aprovado, fechamento, recebido, a receber, quem abriu e não respondeu)
- Link para o cliente ver e **aprovar o orçamento pelo celular**, sem login (/o/código)
- Cadastro automático de clientes com histórico
- Controle de pagamentos (sinal e parcelas) com barra de quanto falta
- Fotos da obra (privadas, comprimidas no celular antes de enviar)
- Logo da marmoraria no PDF e na página do cliente
- Condições padrão: pagamento, prazo e garantia
- PDF novo com QR code para aprovar e espaço para assinatura
- Tema escuro e claro

## Planos e Stripe (versão 3)
- Grátis: 5 orçamentos por mês (limite conferido no servidor). Mensal R$ 49. Vitalício R$ 397.
- Card de assinatura aparece pelo menos 5 vezes por dia para quem não paga (nunca no meio de um orçamento).
- Pagamento por Links de Pagamento da Stripe; o plano só é liberado pela função `stripe-webhook` (Supabase), que confere a assinatura da Stripe.
- Links da Stripe já ficam em `src/lib/planos.ts` (são públicos). Podem ser trocados pelas variáveis `VITE_STRIPE_LINK_MENSAL`, `VITE_STRIPE_LINK_VITALICIO`, `VITE_STRIPE_PORTAL`.
- Segredo no Supabase (Edge Functions → Secrets): `STRIPE_WEBHOOK_SECRET`. Nunca colocar chave secreta da Stripe na Vercel.
- Webhook: assinatura `Stripe-Signature` (HMAC-SHA256 do corpo bruto, tolerância de 5 min) conferida antes de tudo; sem assinatura válida → 400. Testado contra a SDK oficial (`tests/assinatura-sdk.test.mts`).
- Só os links de pagamento cadastrados em `privado.stripe_produtos` (com valor e moeda) liberam plano. Ao criar um link novo na Stripe, cadastre-o lá.
- Aviso de cookies (só essenciais) e página /privacidade.

## Segurança (feita antes do visual)
- **RLS em todas as tabelas:** cada marmoraria só vê os próprios dados. Visitante sem login não acessa nada.
- **Total calculado no banco:** o navegador não consegue mandar preço ou total falso.
- **Chaves compostas:** uma marmoraria não consegue usar pedra/serviço de outra.
- **Plano controlado no servidor:** ninguém muda o próprio plano; teste vencido bloqueia orçamento novo.
- **Validação no banco:** tamanhos, telefones e valores conferidos lá, não só na tela.
- **Login PKCE**, senha forte (8+ com letra e número), trava após 5 tentativas erradas.
- **Cabeçalhos de segurança** (vercel.json): CSP, HSTS, anti-iframe, nosniff, Referrer e Permissions Policy.
- Só a chave pública do Supabase vai para o navegador. **Nunca** coloque a `service_role` na Vercel.
- 121 testes automáticos de segurança: `npm run test:seguranca`
- Link do cliente: código aleatório de 122 bits; mostra só o necessário; não deixa forjar aprovação pelo painel.
- Fotos privadas (só a marmoraria vê); logos sem SVG; limites de tamanho e formato no servidor.

## Como colocar no ar
1. **Supabase** → crie um projeto → SQL Editor → rode os arquivos de `supabase/migrations/` em ordem (001 a 013).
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
