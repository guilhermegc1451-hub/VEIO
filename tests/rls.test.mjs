// Testa a migração num Postgres real (PGlite) simulando o Supabase:
// usuários anon/authenticated, auth.uid() e RLS.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
let falhas = 0;
const ok = (c, msg) => { console.log((c ? '✔ ' : '✘ ') + msg); if (!c) falhas++; };

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}', email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
for (const f of ['001_veio_schema.sql', '002_funcoes_privadas.sql', '003_ferramentas.sql', '005_planos.sql', '006_excluir_conta.sql', '007_reembolso.sql', '008_ramos.sql', '009_sugestoes.sql', '010_acompanhamento.sql', '011_negociar.sql', '012_webhook_produtos.sql', '013_assinatura_pix.sql', '014_stripe_teste.sql', '015_negociar_obs.sql', '016_boleto_folga.sql', '017_telefone_cadastro.sql', '018_preco_lancamento.sql', '019_suporte.sql', '020_suporte_melhor.sql', '021_suporte_encerrar.sql', '022_visitas.sql', '023_link_cliente.sql', '024_reajuste.sql'])
  await db.exec(readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8'));

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"empresa":"Marmoraria A"}'), ($2, '{"empresa":"Marmoraria B"}')`, [A, B]);

async function como(user, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
}
async function falha(fn) { try { await fn(); return false; } catch { return true; } }

// Empresas criadas no cadastro
const empA = (await como(A, () => db.query('select id, nome from empresas'))).rows;
ok(empA.length === 1 && empA[0].nome === 'Marmoraria A', 'Cadastro cria a empresa e o usuário só vê a dele');
const idA = empA[0].id;
const idB = (await como(B, () => db.query('select id from empresas'))).rows[0].id;

// Anon não vê nada
ok(await como(null, () => falha(() => db.query('select * from empresas'))), 'Visitante sem login não acessa empresas');
ok(await como(null, () => falha(() => db.query('select * from orcamentos'))), 'Visitante sem login não acessa orçamentos');

// Cadastros da A
const pedra = (await como(A, () => db.query(`insert into pedras (empresa_id, nome, preco_m2) values ($1, 'Granito teste', 500) returning id`, [idA]))).rows[0].id;
const serv = (await como(A, () => db.query(`insert into servicos (empresa_id, nome, unidade, preco) values ($1, 'Furo teste', 'un', 50) returning id`, [idA]))).rows[0].id;

// B não enxerga nem altera dados da A
ok((await como(B, () => db.query('select * from pedras'))).rows.length === 0, 'Marmoraria B não vê as pedras da A');
ok((await como(B, () => db.query(`update pedras set preco_m2 = 1 where id = $1 returning id`, [pedra]))).rows.length === 0, 'B não consegue alterar preço da A');
ok(await como(B, () => falha(() => db.query(`insert into pedras (empresa_id, nome, preco_m2) values ($1, 'invasão', 1)`, [idA]))), 'B não consegue inserir na empresa da A');

// Orçamento via RPC com total calculado no servidor
const dados = {
  empresa_id: idA, cliente_nome: 'Cliente X', cliente_telefone: '11999998888', desconto: 10,
  itens: [
    { tipo: 'peca', descricao: 'Bancada', pedra_id: pedra, comprimento_cm: 200, largura_cm: 60, quantidade: 1 },
    { tipo: 'servico', descricao: 'Furo', servico_id: serv, quantidade: 2 },
  ],
};
const orcId = (await como(A, () => db.query('select salvar_orcamento($1::jsonb) as id', [JSON.stringify(dados)]))).rows[0].id;
const orc = (await como(A, () => db.query('select numero, subtotal, total from orcamentos where id = $1', [orcId]))).rows[0];
// 2,0 x 0,6 = 1,2 m² x 500 = 600 + 2 x 50 = 700 - 10 = 690
ok(Number(orc.subtotal) === 700 && Number(orc.total) === 690 && orc.numero === 1, `Total calculado no servidor (${orc.subtotal} - 10 = ${orc.total})`);

// Navegador não consegue forçar total
const forcado = (await como(A, () => db.query('update orcamentos set total = 1, subtotal = 1, numero = 999 where id = $1 returning total, numero', [orcId]))).rows[0];
ok(Number(forcado.total) === 690 && forcado.numero === 1, 'Total e número não podem ser alterados pelo navegador');

// Desconto maior que o subtotal é limitado
const desc = (await como(A, () => db.query('update orcamentos set desconto = 99999 where id = $1 returning total', [orcId]))).rows[0];
ok(Number(desc.total) === 0, 'Desconto nunca deixa total negativo');

// B não consegue usar pedra da A em orçamento próprio (vazamento de preço)
const ataque = { ...dados, empresa_id: idB };
ok(await como(B, () => falha(() => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(ataque)]))), 'B não consegue usar a pedra da A no orçamento dele');
ok(await como(B, () => falha(() => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(dados)]))), 'B não consegue criar orçamento na empresa da A');
ok((await como(B, () => db.query('select * from orcamento_itens'))).rows.length === 0, 'B não vê itens de orçamento da A');

// B não consegue se colocar como membro da A nem mudar o próprio plano
ok(await como(B, () => falha(() => db.query(`insert into membros (empresa_id, user_id, papel) values ($1, $2, 'dono')`, [idA, B]))), 'Ninguém se adiciona como membro de outra empresa');
ok(await como(B, () => falha(() => db.query(`update empresas set plano = 'pro' where id = $1`, [idB]))), 'Usuário não consegue mudar o próprio plano');

// Conta bloqueada não cria orçamento
await db.query(`update empresas set plano = 'bloqueado' where id = $1`, [idA]);
ok(await como(A, () => falha(() => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(dados)]))), 'Conta bloqueada não cria orçamento novo');
await db.query(`update empresas set plano = 'teste' where id = $1`, [idA]);

// Telefone inválido é recusado
await db.query(`update empresas set teste_ate = now() + interval '1 day' where id = $1`, [idA]);
ok(await como(A, () => falha(() => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify({ ...dados, cliente_telefone: '<script>' })]))), 'Dados inválidos são recusados pelo banco');


// ===== 003: clientes, pagamentos e link público =====
const orc2 = (await como(A, () => db.query('select salvar_orcamento($1::jsonb) as id', [JSON.stringify({ ...dados, cliente_nome: 'Cliente Y', cliente_telefone: '11977776666', cond_pagamento: '50% de sinal' })]))).rows[0].id;
const cli = (await como(A, () => db.query("select id from clientes where telefone = '11977776666'"))).rows;
ok(cli.length === 1, 'Cliente é cadastrado automaticamente pelo orçamento');
await como(A, () => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify({ ...dados, cliente_nome: 'Cliente Y', cliente_telefone: '11977776666' })]));
ok((await como(A, () => db.query("select count(*)::int n from clientes where telefone = '11977776666'"))).rows[0].n === 1, 'Mesmo telefone não duplica cliente');
ok((await como(B, () => db.query('select * from clientes'))).rows.length === 0, 'B não vê os clientes da A');

await como(A, () => db.query(`insert into pagamentos (empresa_id, orcamento_id, valor, forma) values ($1, $2, 100, 'pix')`, [idA, orc2]));
ok((await como(B, () => db.query('select * from pagamentos'))).rows.length === 0, 'B não vê pagamentos da A');
ok(await como(B, () => falha(() => db.query(`insert into pagamentos (empresa_id, orcamento_id, valor) values ($1, $2, 1)`, [idB, orc2]))), 'B não lança pagamento em orçamento da A');

const tok = (await db.query('select token_publico from orcamentos where id = $1', [orc2])).rows[0].token_publico;
ok((await como(A, () => db.query(`update orcamentos set token_publico = gen_random_uuid(), aprovado_em = now(), aprovado_por = 'falso' where id = $1 returning token_publico, aprovado_em`, [orc2]))).rows[0].token_publico === tok, 'Link e aprovação não podem ser forjados pelo painel');
ok(await como(null, () => falha(() => db.query('select * from orcamentos'))), 'Visitante continua sem acesso direto às tabelas');

const pub = (await como(null, () => db.query('select orcamento_publico($1) as j', [tok]))).rows[0].j;
ok(pub && pub.numero && pub.itens.length === 2 && pub.empresa.nome === 'Marmoraria A' && !('preco_unit' in pub.itens[0]), 'Link público mostra o orçamento sem dados internos');
ok((await como(null, () => db.query("select orcamento_publico('00000000-0000-4000-8000-000000000000') as j"))).rows[0].j === null, 'Link inventado não mostra nada');
ok((await db.query('select visto_em from orcamentos where id = $1', [orc2])).rows[0].visto_em !== null, 'Marca quando o cliente abriu o link');
ok(await como(null, () => falha(() => db.query("select aprovar_orcamento($1, 'x')", [tok]))), 'Aprovação exige nome');
await como(null, () => db.query("select aprovar_orcamento($1, 'Cliente Y')", [tok]));
const ap = (await db.query('select status, aprovado_por from orcamentos where id = $1', [orc2])).rows[0];
ok(ap.status === 'aprovado' && ap.aprovado_por === 'Cliente Y', 'Cliente aprova pelo link sem login');
await db.exec(`set session_replication_role = replica`);
await db.query(`update orcamentos set criado_em = now() - interval '30 days' where id = $1`, [orcId]);
await db.exec(`set session_replication_role = origin`);
const tokV = (await db.query('select token_publico from orcamentos where id = $1', [orcId])).rows[0].token_publico;
ok(await como(null, () => falha(() => db.query("select aprovar_orcamento($1, 'Cliente X')", [tokV]))), 'Orçamento vencido não pode ser aprovado');


// ===== 005: plano grátis e Stripe =====
const erroDe = async (fn) => { try { await fn(); return ''; } catch (e) { return String(e.message); } };
await db.query(`update empresas set plano = 'gratis', teste_ate = now() - interval '1 day' where id = $1`, [idB]);
const dadosB = { empresa_id: idB, cliente_nome: 'Cliente B', itens: [] };
let criados = 0;
for (let i = 0; i < 5; i++) { if (!(await erroDe(() => como(B, () => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(dadosB)]))))) criados++; }
ok(criados === 5, 'Plano grátis cria 5 orçamentos no mês');
ok((await erroDe(() => como(B, () => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(dadosB)]))) ).includes('LIMITE_GRATIS'), 'O 6º orçamento do mês no grátis é recusado pelo servidor');
ok(await como(B, () => falha(() => db.query("select stripe_processar('evt_x', 'checkout.session.completed', $1::jsonb)", [JSON.stringify({ mode: 'payment', payment_status: 'paid', client_reference_id: idB })]))), 'Usuário não consegue se dar plano pago chamando a função da Stripe');
ok(await como(null, () => falha(() => db.query("select stripe_processar('evt_x', 'checkout.session.completed', '{}'::jsonb)"))), 'Visitante não chama a função da Stripe');

const stripe = async (id, tipo, obj, teste = false) => { await db.exec('reset role; set role service_role;'); try { return (await db.query('select stripe_processar($1, $2, $3::jsonb, $4) r', [id, tipo, JSON.stringify(obj), teste])).rows[0].r; } finally { await db.exec('reset role;'); } };
await db.exec('grant usage on schema public to service_role;');
ok(await stripe('evt_0', 'checkout.session.completed', { mode: 'subscription', payment_status: 'unpaid', client_reference_id: idB }) === 'aguardando_pagamento', 'Pagamento não confirmado não libera plano');
ok(await stripe('evt_1', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: '00000000-0000-4000-8000-000000000000' }) === 'sem_empresa', 'Pagamento sem empresa válida não libera ninguém');
ok(await stripe('evt_2', 'checkout.session.completed', { mode: 'subscription', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', subscription: 'sub_b', payment_link: 'plink_1UoYcnI8U0H9b25BSydXZ9iv', currency: 'brl', amount_total: 4900 }) === 'mensal', 'Assinatura mensal paga ativa o plano');
ok(await stripe('evt_l1', 'checkout.session.completed', { mode: 'subscription', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', subscription: 'sub_b', payment_link: 'plink_1Upu0GI8U0H9b25BjZctZHW8', currency: 'brl', amount_total: 4900 }) === 'mensal', 'Link novo do Mensal com cupom de lançamento libera');
ok(await stripe('evt_l2', 'checkout.session.completed', { mode: 'subscription', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', subscription: 'sub_b', payment_link: 'plink_1Upu0GI8U0H9b25BjZctZHW8', currency: 'brl', amount_total: 5990 }) === 'mensal', 'Link novo do Mensal com preço cheio libera');
ok(await stripe('evt_l3', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', payment_link: 'plink_1Upu0II8U0H9b25BoKqtgUwV', currency: 'brl', amount_total: 4900 }) === 'valor_incorreto', 'Link novo do Vitalício com valor menor não libera');
let eB = (await db.query('select plano, plano_ate from empresas where id = $1', [idB])).rows[0];
ok(eB.plano === 'mensal' && new Date(eB.plano_ate) > new Date(Date.now() + 30 * 864e5), 'Mensal fica liberado por um mês');
ok(!(await erroDe(() => como(B, () => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(dadosB)])))), 'Com o Mensal, o limite some');
ok(await stripe('evt_2', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB }) === 'repetido', 'Evento repetido da Stripe é ignorado');
const fim = Math.floor(Date.now() / 1000) + 60 * 864e2;
ok(await stripe('evt_3', 'invoice.paid', { parent: { subscription_details: { subscription: 'sub_b' } }, lines: { data: [{ period: { end: fim } }] } }) === 'renovado', 'Renovação mensal estende o plano');
ok(await stripe('evt_4', 'customer.subscription.deleted', { id: 'sub_b' }) === 'cancelado', 'Cancelamento da assinatura é aplicado');
eB = (await db.query('select plano from empresas where id = $1', [idB])).rows[0];
ok(eB.plano === 'gratis', 'Ao cancelar, volta para o grátis (dados continuam salvos)');
ok(await stripe('evt_x1', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', payment_link: 'plink_JAZZBIT_outro', currency: 'brl', amount_total: 100 }) === 'produto_desconhecido', 'Pagamento de outro link da conta (Jazzbit) não libera plano');
ok(await stripe('evt_x2', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', currency: 'brl', amount_total: 39700 }) === 'produto_desconhecido', 'Checkout sem link de pagamento não libera plano');
ok(await stripe('evt_x3', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', payment_link: 'plink_1UoYcpI8U0H9b25BI0a288MB', currency: 'brl', amount_total: 100 }) === 'valor_incorreto', 'Valor menor que o do plano não libera');
ok(await stripe('evt_x4', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', payment_link: 'plink_1UoYcpI8U0H9b25BI0a288MB', currency: 'usd', amount_total: 39700 }) === 'valor_incorreto', 'Moeda diferente não libera');
ok(await stripe('evt_x5', 'checkout.session.completed', { mode: 'subscription', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', payment_link: 'plink_1UoYcpI8U0H9b25BI0a288MB', currency: 'brl', amount_total: 39700 }) === 'produto_desconhecido', 'Modo trocado (assinatura no link do Vitalício) não libera');
ok((await db.query('select plano from empresas where id = $1', [idB])).rows[0].plano === 'gratis', 'Depois das tentativas, a empresa continua no Grátis');
ok(await stripe('evt_5', 'checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: idB, customer: 'cus_b', payment_link: 'plink_1UoYcpI8U0H9b25BI0a288MB', currency: 'brl', amount_total: 39700 }) === 'vitalicio', 'Pagamento único ativa o Vitalício');
ok(await stripe('evt_6', 'customer.subscription.deleted', { id: 'sub_b' }) === 'sem_empresa' && (await db.query('select plano from empresas where id = $1', [idB])).rows[0].plano === 'vitalicio', 'Cancelar assinatura não rebaixa o Vitalício');
ok(await stripe('evt_7', 'charge.refunded', { refunded: false, customer: 'cus_b', invoice: null }) === 'ignorado', 'Reembolso parcial não mexe no plano');
ok(await stripe('evt_8', 'charge.refunded', { refunded: true, customer: 'cus_b', invoice: null }) === 'reembolsado' && (await db.query('select plano from empresas where id = $1', [idB])).rows[0].plano === 'gratis', 'Reembolso total do Vitalício volta para o Grátis');


// ===== 008: ramos e unidades =====
ok((await db.query("select conname from pg_constraint where conname = 'orcamento_itens_check'")).rows.length === 1, 'Regra de itens foi trocada (nome confere)');
await db.query(`insert into auth.users (id, raw_user_meta_data) values ('33333333-3333-3333-3333-333333333333', '{"empresa":"Vidraçaria C","ramo":"vidracaria"}'), ('44444444-4444-4444-4444-444444444444', '{"empresa":"X","ramo":"hacker"}')`);
ok((await db.query("select e.ramo from empresas e join membros m on m.empresa_id = e.id where m.user_id = '33333333-3333-3333-3333-333333333333'")).rows[0].ramo === 'vidracaria', 'Cadastro guarda o ramo escolhido');
ok((await db.query("select e.ramo from empresas e join membros m on m.empresa_id = e.id where m.user_id = '44444444-4444-4444-4444-444444444444'")).rows[0].ramo === 'outro', 'Ramo inválido no cadastro vira "outro"');
ok(await como(B, () => falha(() => db.query(`update empresas set ramo = 'xyz' where id = $1`, [idB]))), 'Ramo inválido é recusado');
ok(!(await erroDe(() => como(B, () => db.query(`update empresas set ramo = 'marcenaria' where id = $1`, [idB])))), 'Empresa pode trocar o próprio ramo');
const mlId = (await como(B, () => db.query(`insert into pedras (empresa_id, nome, tipo, unidade, preco_m2) values ($1, 'Rodapé', 'MDF', 'ml', 30) returning id`, [idB]))).rows[0].id;
const unId = (await como(B, () => db.query(`insert into pedras (empresa_id, nome, tipo, unidade, preco_m2) values ($1, 'Puxador', '', 'un', 12.5) returning id`, [idB]))).rows[0].id;
const m2Id = (await como(B, () => db.query(`insert into pedras (empresa_id, nome, tipo, unidade, preco_m2) values ($1, 'Vidro 8mm', 'Temperado', 'm2', 200) returning id`, [idB]))).rows[0].id;
await db.query(`update empresas set plano = 'vitalicio' where id = $1`, [idB]);
const orcU = (await como(B, () => db.query('select salvar_orcamento($1::jsonb) as id', [JSON.stringify({ empresa_id: idB, cliente_nome: 'Cliente U', itens: [
  { tipo: 'peca', descricao: 'Rodapé sala', pedra_id: mlId, comprimento_cm: 250, quantidade: 2 },
  { tipo: 'peca', descricao: 'Puxadores', pedra_id: unId, quantidade: 4, comprimento_cm: 99, largura_cm: 99 },
  { tipo: 'peca', descricao: 'Box', pedra_id: m2Id, comprimento_cm: 100, largura_cm: 190, quantidade: 1 },
] })]))).rows[0].id;
const itU = (await db.query('select descricao, unidade, area_m2, subtotal, comprimento_cm, largura_cm from orcamento_itens where orcamento_id = $1 order by ordem', [orcU])).rows;
ok(itU[0].unidade === 'ml' && Number(itU[0].area_m2) === 5 && Number(itU[0].subtotal) === 150, 'Metro linear: 2,5 m × 2 × R$ 30 = R$ 150');
ok(itU[1].unidade === 'un' && Number(itU[1].subtotal) === 50 && itU[1].comprimento_cm === null, 'Unidade: 4 × R$ 12,50 = R$ 50 (medidas ignoradas)');
ok(itU[2].unidade === 'm2' && Number(itU[2].subtotal) === 380, 'm²: 1 × 1,9 m × R$ 200 = R$ 380');
ok(Number((await db.query('select total from orcamentos where id = $1', [orcU])).rows[0].total) === 580, 'Total soma as três unidades');
ok((await erroDe(() => como(B, () => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify({ empresa_id: idB, cliente_nome: 'Y', itens: [{ tipo: 'peca', descricao: 'Box', pedra_id: m2Id, comprimento_cm: 100, quantidade: 1 }] })])))).includes('MEDIDA_INVALIDA'), 'm² sem largura é recusado');
const tokU = (await db.query('select token_publico from orcamentos where id = $1', [orcU])).rows[0].token_publico;
const pubU = (await como(null, () => db.query('select orcamento_publico($1) as j', [tokU]))).rows[0].j;
ok(pubU.itens.map((i) => i.unidade).join(',') === 'ml,un,m2' && pubU.empresa.ramo === 'marcenaria', 'Link público mostra a unidade de cada item');

// ===== 009: sugestões =====
const C = '33333333-3333-3333-3333-333333333333';
const idC = (await db.query("select empresa_id from membros where user_id = $1", [C])).rows[0].empresa_id;
ok(!(await erroDe(() => como(B, () => db.query(`insert into sugestoes (empresa_id, tipo, nota, mensagem) values ($1, 'sugestao', 5, 'Seria bom ter relatório anual')`, [idB])))), 'Cliente envia sugestão');
ok(await como(B, () => falha(() => db.query(`insert into sugestoes (empresa_id, mensagem) values ($1, 'mensagem falsa em nome de outro')`, [idC]))), 'Ninguém envia sugestão em nome de outra empresa');
ok(await como(B, () => falha(() => db.query(`insert into sugestoes (empresa_id, mensagem) values ($1, 'oi')`, [idB]))), 'Mensagem curta demais é recusada');
await como(C, () => db.query(`insert into sugestoes (empresa_id, tipo, mensagem) values ($1, 'problema', 'O PDF não abriu no meu celular')`, [idC]));
ok((await como(B, () => db.query('select * from sugestoes'))).rows.length === 1, 'Cliente vê só as sugestões que ele mandou');
ok((await como(B, () => db.query(`update sugestoes set status = 'feita' returning id`))).rows.length === 0, 'Cliente não muda status');
ok(await como(B, () => falha(() => db.query('select admin_sugestoes()'))), 'Cliente não abre o painel de sugestões');
ok((await como(B, () => db.query('select sou_admin() a'))).rows[0].a === false, 'Cliente não é admin');
let limite = '';
for (let i = 0; i < 10 && !limite; i++) limite = await erroDe(() => como(B, () => db.query(`insert into sugestoes (empresa_id, mensagem) values ($1, 'mais uma sugestão')`, [idB])));
ok(limite.includes('MUITAS_SUGESTOES'), 'Limite de 10 sugestões por dia contra spam');
const ADM = '55555555-5555-5555-5555-555555555555';
await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"empresa":"VEIO admin"}')`, [ADM]);
await db.query('insert into privado.admins (user_id) values ($1)', [ADM]);
const lista = (await como(ADM, () => db.query('select admin_sugestoes() j'))).rows[0].j;
ok(lista.length === 11 && lista.some((x) => x.empresa === 'Vidraçaria C'), 'Admin vê todas as sugestões com o nome da empresa');
ok((await como(ADM, () => db.query(`update sugestoes set status = 'feita' where tipo = 'problema' returning id`))).rows.length === 1, 'Admin marca como feita');
ok(await como(null, () => falha(() => db.query('select * from sugestoes'))), 'Visitante não vê sugestões');

// ===== 014: pagamento de teste (cartão falso) só vale para o admin =====
const idAdm = (await db.query('select empresa_id from membros where user_id = $1', [ADM])).rows[0].empresa_id;
const pagTeste = (emp, extra = {}) => ({ mode: 'subscription', payment_status: 'paid', client_reference_id: emp, customer: 'cus_t', subscription: 'sub_t', payment_link: 'plink_TESTE', currency: 'brl', amount_total: 4900, ...extra });
ok(await stripe('evt_t1', 'checkout.session.completed', pagTeste(idB), true) === 'teste_recusado', 'Pagamento de teste numa empresa comum é recusado');
ok(await stripe('evt_t2', 'checkout.session.completed', pagTeste(idAdm, { amount_total: 100 }), true) === 'valor_incorreto', 'Pagamento de teste com valor errado é recusado');
ok(await stripe('evt_t3', 'checkout.session.completed', pagTeste(idAdm), true) === 'mensal', 'Pagamento de teste ativa o Mensal na empresa do admin');
ok(await stripe('evt_t4', 'checkout.session.completed', pagTeste(idAdm), false) === 'produto_desconhecido', 'Link de teste não vale como pagamento real');
await db.query("update empresas set plano = 'mensal', stripe_subscription_id = 'sub_b2' where id = $1", [idB]);
ok(await stripe('evt_t6', 'customer.subscription.deleted', { id: 'sub_b2' }, true) === 'sem_empresa', 'Cancelamento de teste não mexe em empresa comum');
ok(await stripe('evt_t5', 'customer.subscription.deleted', { id: 'sub_t' }, true) === 'cancelado', 'Cancelamento de teste é aplicado no admin');
ok((await db.query('select plano from empresas where id = $1', [idB])).rows[0].plano === 'mensal' && (await db.query('select plano from empresas where id = $1', [idAdm])).rows[0].plano === 'gratis', 'Cancelamento de teste só mexe na empresa do admin');

// ===== 017: WhatsApp no cadastro =====
const telDe = async (u, meta) => {
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [u, JSON.stringify(meta)]);
  return (await db.query('select e.telefone from empresas e join membros m on m.empresa_id = e.id where m.user_id = $1', [u])).rows[0];
};
ok((await telDe('66666666-6666-6666-6666-666666666661', { empresa: 'Com zap', telefone: '11999998888' })).telefone === '11999998888', 'Cadastro guarda o WhatsApp');
ok((await telDe('66666666-6666-6666-6666-666666666662', { empresa: 'Zap ruim', telefone: "1'; drop table x" })).telefone === null, 'WhatsApp inválido é ignorado e a conta nasce');
ok((await telDe('66666666-6666-6666-6666-666666666663', { empresa: 'Sem zap' })).telefone === null, 'WhatsApp é opcional');

// ===== 016: boleto no Mensal =====
await db.query("update empresas set plano = 'gratis', plano_ate = null, stripe_subscription_id = null, stripe_customer_id = null where id = $1", [idB]);
const boleto = (st) => ({ mode: 'subscription', payment_status: st, client_reference_id: idB, customer: 'cus_bol', subscription: 'sub_bol', payment_link: 'plink_1UoYcnI8U0H9b25BSydXZ9iv', currency: 'brl', amount_total: 4900 });
const planoB = async () => (await db.query("select plano, plano_ate, extract(epoch from plano_ate - now()) / 86400 as dias from empresas where id = $1", [idB])).rows[0];
ok(await stripe('evt_bo1', 'checkout.session.completed', boleto('unpaid')) === 'aguardando_pagamento' && (await planoB()).plano === 'gratis', 'Boleto gerado e não pago não libera o plano');
ok(await stripe('evt_bo2', 'checkout.session.async_payment_succeeded', boleto('paid')) === 'mensal' && (await planoB()).plano === 'mensal', 'Boleto pago libera o Mensal');
ok(Number((await planoB()).dias) >= 37, 'Boleto tem folga na renovação');
const fimBol = Math.floor(Date.now() / 1000) + 62 * 86400;
ok(await stripe('evt_bo3', 'invoice.paid', { parent: { subscription_details: { subscription: 'sub_bol' } }, lines: { data: [{ period: { end: fimBol } }] } }) === 'renovado' && Number((await planoB()).dias) >= 68, 'Boleto do mês seguinte renova com folga de 7 dias');
// Boleto no Vitalício
await db.query("update empresas set plano = 'gratis', plano_ate = null, stripe_subscription_id = null, stripe_customer_id = null where id = $1", [idB]);
const boletoV = (st) => ({ mode: 'payment', payment_status: st, client_reference_id: idB, customer: 'cus_bolv', payment_link: 'plink_1UoYcpI8U0H9b25BI0a288MB', currency: 'brl', amount_total: 39700 });
ok(await stripe('evt_bv1', 'checkout.session.completed', boletoV('unpaid')) === 'aguardando_pagamento' && (await planoB()).plano === 'gratis', 'Boleto do Vitalício não pago não libera');
ok(await stripe('evt_bv2', 'checkout.session.async_payment_succeeded', boletoV('paid')) === 'vitalicio' && (await planoB()).plano === 'vitalicio' && (await planoB()).plano_ate === null, 'Boleto pago libera o Vitalício');
await db.query("update empresas set plano = 'mensal', stripe_subscription_id = 'sub_b2' where id = $1", [idB]);

// ===== 010: acompanhamento =====
await como(B, () => db.query("select marcar_acompanhamento($1, 'retomar')", [orcU]));
const ac = (await db.query('select lembrete_em from orcamentos where id = $1', [orcU])).rows[0];
ok(ac.lembrete_em !== null, 'Marca retomada do orçamento');
await como(B, () => db.query(`update orcamentos set cobranca_em = '2000-01-01' where id = $1`, [orcU]));
ok(new Date((await db.query('select cobranca_em from orcamentos where id = $1', [orcU])).rows[0].cobranca_em).getFullYear() >= 2026, 'Datas de acompanhamento usam sempre a hora do servidor');
ok(await como(C, () => falha(() => db.query("select marcar_acompanhamento($1, 'avaliar')", [orcU]))), 'Outra empresa não marca acompanhamento');
ok(await como(B, () => falha(() => db.query("select marcar_acompanhamento($1, 'hackear')", [orcU]))), 'Tipo inválido é recusado');
ok(await como(B, () => falha(() => db.query(`update empresas set link_avaliacao = 'javascript:alert(1)' where id = $1`, [idB]))), 'Link de avaliação perigoso é recusado');
ok(!(await erroDe(() => como(B, () => db.query(`update empresas set link_avaliacao = 'https://g.page/r/teste/review' where id = $1`, [idB])))), 'Link de avaliação https é aceito');

// ===== 011: negociar =====
await db.exec(`set session_replication_role = replica`);
await db.query(`update orcamentos set status = 'enviado', aprovado_em = null where id = $1`, [orcU]);
await db.exec(`set session_replication_role = origin`);
ok(await como(null, () => falha(() => db.query("select pedir_negociacao($1, 'desconto_gratis')", [tokU]))), 'Motivo inválido é recusado');
ok(await como(null, () => falha(() => db.query("select pedir_negociacao('00000000-0000-4000-8000-000000000000', 'valor')"))), 'Link inventado não registra negociação');
await como(null, () => db.query("select pedir_negociacao($1, 'valor', $2)", [tokU, '  consigo fechar\u0007 se parcelar em 3x\n' + 'x'.repeat(600)]));
let ng = (await db.query('select negociar_em, negociar_motivo, negociar_obs from orcamentos where id = $1', [orcU])).rows[0];
ok(ng.negociar_em !== null && ng.negociar_motivo === 'valor', 'Cliente pede para negociar pelo link, sem login');
ok(ng.negociar_obs.startsWith('consigo fechar se parcelar em 3x') && ng.negociar_obs.length <= 500, 'Explicação do cliente fica salva, limpa e com no máximo 500 caracteres');
ok((await como(null, () => db.query('select orcamento_publico($1) j', [tokU]))).rows[0].j.negociar_obs === undefined, 'Link público não devolve a explicação');
await como(B, () => db.query(`update orcamentos set negociar_obs = 'texto forjado' where id = $1`, [orcU]));
ok((await db.query('select negociar_obs from orcamentos where id = $1', [orcU])).rows[0].negociar_obs.startsWith('consigo'), 'Empresa não consegue alterar a explicação do cliente');
ok((await como(null, () => db.query('select orcamento_publico($1) j', [tokU]))).rows[0].j.negociar_motivo === 'valor', 'Link mostra que o pedido foi feito');
await como(B, () => db.query(`update orcamentos set negociar_em = now() + interval '1 day', negociar_motivo = 'prazo' where id = $1`, [orcU]));
ng = (await db.query('select negociar_motivo from orcamentos where id = $1', [orcU])).rows[0];
ok(ng.negociar_motivo === 'valor', 'Empresa não consegue forjar pedido de negociação');
await como(B, () => db.query(`update orcamentos set negociar_em = null where id = $1`, [orcU]));
ng = (await db.query('select negociar_em, negociar_motivo, negociar_obs from orcamentos where id = $1', [orcU])).rows[0];
ok(ng.negociar_em === null && ng.negociar_motivo === null && ng.negociar_obs === null, 'Empresa marca a negociação como resolvida (explicação some junto)');
await como(null, () => db.query("select aprovar_orcamento($1, 'Cliente U')", [tokU]));
ok(await como(null, () => falha(() => db.query("select pedir_negociacao($1, 'valor')", [tokU]))), 'Depois de aprovado não dá para pedir negociação');

// ===== 013: assinatura e Pix =====
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const orcS = (await como(B, () => db.query('select salvar_orcamento($1::jsonb) as id', [JSON.stringify({ empresa_id: idB, cliente_nome: 'Cliente S', itens: [{ tipo: 'peca', descricao: 'Box', pedra_id: m2Id, comprimento_cm: 100, largura_cm: 100, quantidade: 1 }] })]))).rows[0].id;
const tokS = (await db.query('select token_publico from orcamentos where id = $1', [orcS])).rows[0].token_publico;
ok(await como(null, () => falha(() => db.query("select aprovar_orcamento($1, 'Cliente S', 'data:text/html;base64,PHNjcmlwdD4=')", [tokS]))), 'Assinatura que não é imagem PNG é recusada');
ok(await como(null, () => falha(() => db.query("select aprovar_orcamento($1, 'Cliente S', $2)", [tokS, 'data:image/png;base64,' + 'A'.repeat(130000)]))), 'Assinatura grande demais é recusada');
await como(null, () => db.query("select aprovar_orcamento($1, 'Cliente S', $2)", [tokS, PNG]));
ok((await db.query('select assinatura from orcamentos where id = $1', [orcS])).rows[0].assinatura === PNG, 'Cliente aprova com assinatura');
ok((await como(null, () => db.query('select orcamento_publico($1) j', [tokS]))).rows[0].j.assinado === true, 'Link mostra que foi assinado (sem expor a imagem)');
await como(B, () => db.query(`update orcamentos set assinatura = null where id = $1`, [orcS]));
ok((await db.query('select assinatura from orcamentos where id = $1', [orcS])).rows[0].assinatura === PNG, 'Empresa não consegue apagar nem trocar a assinatura');
ok(await como(B, () => falha(() => db.query(`update empresas set chave_pix = 'x@y.com', tipo_pix = 'bitcoin' where id = $1`, [idB]))), 'Tipo de chave Pix inválido é recusado');
ok(await como(B, () => falha(() => db.query(`update empresas set chave_pix = '<script>', tipo_pix = 'aleatoria' where id = $1`, [idB]))), 'Chave Pix com caracteres perigosos é recusada');
ok(!(await erroDe(() => como(B, () => db.query(`update empresas set chave_pix = 'vendas@empresa.com', tipo_pix = 'email' where id = $1`, [idB])))), 'Empresa cadastra chave Pix');
ok((await como(null, () => db.query('select orcamento_publico($1) j', [tokS]))).rows[0].j.empresa.chave_pix === 'vendas@empresa.com', 'Link do cliente mostra a chave Pix da empresa');

// ===== 019: suporte =====
await db.exec(`create table if not exists privado.avisos_fila (id bigint generated always as identity primary key, tipo text, conta uuid, criado_em timestamptz default now()); create schema if not exists net; create or replace function net.http_post(url text, body jsonb, timeout_milliseconds integer) returns bigint language sql as 'select 1::bigint'`);
const svc = async (sql, p = []) => { await db.exec('reset role; set role service_role;'); try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role;'); } };
ok(await como(null, () => falha(() => db.query("select suporte_enviar('oi')"))), 'Visitante não escreve no suporte');
const env = (await como(A, () => db.query("select suporte_enviar('Onde coloco a instalação?') j"))).rows[0].j;
ok(env.status === 'ia' && env.historico.length === 1 && env.historico[0].autor === 'cliente', 'Cliente escreve e a assistente recebe o histórico');
ok(await como(A, () => falha(() => db.query('select * from privado.suporte_mensagens'))), 'Ninguém lê as mensagens direto no banco');
ok(await como(A, () => falha(() => db.query('select suporte_ia($1, $2, null, false)', [env.conversa, 'falso']))), 'Cliente não finge ser a assistente');
ok(await como(A, () => falha(() => db.query('select painel_suporte()'))) && await como(A, () => falha(() => db.query('select painel_suporte_responder($1, $2)', [env.conversa, 'falso']))), 'Cliente não abre nem responde pelo painel do dono');
await svc('select suporte_ia($1, $2, $3, false)', [env.conversa, 'Em Catálogo, Serviços.', 'servicos']);
ok((await como(B, () => db.query('select suporte_minha() j'))).rows[0].j.mensagens.length === 0, 'B não vê a conversa da A');
let minha = (await como(A, () => db.query('select suporte_minha() j'))).rows[0].j;
ok(minha.mensagens.length === 2 && minha.mensagens[1].tela === 'servicos' && minha.novas === 0, 'A vê a resposta da assistente');
await como(A, () => db.query('select suporte_chamar()')); await como(A, () => db.query('select suporte_chamar()'));
minha = (await como(A, () => db.query('select suporte_minha() j'))).rows[0].j;
ok(minha.status === 'pessoa' && minha.mensagens.filter((m) => m.autor === 'sistema').length === 1, 'Chamar uma pessoa muda a conversa uma vez só');
ok(!/Guilherme/.test(JSON.stringify(minha)), 'Mensagens automáticas não citam nome');
const env1b = (await como(A, () => db.query("select suporte_enviar('e para fazer orçamento?') j"))).rows[0].j;
ok(env1b.com_ia === true && env1b.conversa === env.conversa, 'Enquanto espera uma pessoa, a assistente continua ajudando');
ok(typeof env1b.conta.materiais === 'number' && !/nome|total|valor/.test(JSON.stringify(env1b.conta)), 'A assistente recebe só quantidades da conta');
await svc('select suporte_ia($1, $2, null, true)', [env.conversa, 'passo a passo']);
minha = (await como(A, () => db.query('select suporte_minha() j'))).rows[0].j;
ok(minha.mensagens.length === 5 && minha.mensagens.filter((m) => m.autor === 'sistema').length === 1, 'Chamar de novo não repete o aviso');
let painel = (await svc('select painel_suporte() j'))[0].j;
ok(painel.length === 1 && painel[0].nome === 'Marmoraria A' && painel[0].novas === 2, 'Dono vê a conversa e quantas mensagens são novas');
await svc('select painel_suporte_ver($1)', [env.conversa]);
ok((await svc('select painel_suporte() j'))[0].j[0].novas === 0, 'Abrir a conversa marca como lida');
await svc('select painel_suporte_responder($1, $2)', [env.conversa, 'Oi, aqui é o Guilherme!']);
ok((await como(A, () => db.query('select suporte_minha() j'))).rows[0].j.novas === 1, 'Cliente vê que tem resposta nova');
await svc('select suporte_ia($1, $2, null, false)', [env.conversa, 'atrasada']);
ok(!JSON.stringify((await como(A, () => db.query('select suporte_minha() j'))).rows[0].j).includes('atrasada'), 'Depois que a pessoa responde, a assistente não fala mais');
await como(A, () => db.query('select suporte_minha(true)'));
ok((await como(A, () => db.query('select suporte_minha() j'))).rows[0].j.novas === 0, 'Abrir a ajuda marca a resposta como lida');
ok((await db.query("select count(*)::int n from privado.avisos_fila where tipo = 'suporte'")).rows[0].n === 1, 'O dono é avisado no celular, sem repetir em seguida');
await svc('select painel_suporte_resolver($1)', [env.conversa]);
const env2 = (await como(A, () => db.query("select suporte_enviar('Outra dúvida') j"))).rows[0].j;
ok(env2.conversa !== env.conversa && env2.status === 'ia', 'Conversa encerrada: a próxima dúvida começa de novo com a assistente');
ok(await como(null, () => falha(() => db.query('select suporte_encerrar()'))), 'Visitante não encerra conversa');
await como(B, () => db.query('select suporte_encerrar()'));
ok((await como(A, () => db.query('select suporte_minha() j'))).rows[0].j.status === 'ia', 'B não encerra a conversa da A');
await como(A, () => db.query('select suporte_encerrar()'));
ok((await como(A, () => db.query('select suporte_minha() j'))).rows[0].j.mensagens.length === 0, 'Cliente encerra e a Ajuda volta limpa');
ok((await svc('select painel_suporte() j'))[0].j.some((x) => x.id === env2.conversa && x.status === 'resolvida'), 'No painel do dono o histórico continua');
await svc('select painel_suporte_responder($1, $2)', [env2.conversa, 'voltei']);
ok((await como(A, () => db.query('select suporte_minha() j'))).rows[0].j.novas === 1, 'Se a equipe responde depois, a conversa volta para o cliente');
await como(A, () => db.query('select suporte_encerrar()'));
ok(await como(A, () => falha(() => db.query('select suporte_enviar($1)', ['x'.repeat(1001)]))) && await como(A, () => falha(() => db.query("select suporte_enviar('   ')"))), 'Mensagem vazia ou grande demais é recusada');
for (let i = 0; i < 37; i++) await como(A, () => db.query("select suporte_enviar('repetida')"));
ok((await erroDe(() => como(A, () => db.query("select suporte_enviar('demais')")))).includes('LIMITE_SUPORTE'), 'Limite de 40 mensagens por dia por pessoa');

// ===== 023: link da empresa =====
{
  const emp = async (id) => (await db.query('select link from empresas where id = $1', [id])).rows[0].link;
  const la = await emp(idA), lb = await emp(idB);
  ok(la === 'marmoraria-a' && lb === 'marmoraria-b', `Empresa nasce com link do nome (${la})`);
  const o = (await db.query('select link_codigo c, token_publico t from orcamentos where id = $1', [orcId])).rows[0];
  ok(/^[a-km-np-z2-9]{8}$/.test(o.c), `Código sorteado no servidor (${o.c})`);
  const abrir = async (e, c) => (await como(null, () => db.query('select orcamento_por_link($1, $2) t', [e, c]))).rows[0].t;
  ok(await abrir(la, o.c) === o.t && await abrir(la.toUpperCase(), o.c.toUpperCase()) === o.t, 'Link abre com o código certo');
  ok(await abrir(lb, o.c) === null, 'Código não abre no endereço de outra empresa');
  ok(await abrir(la, 'aaaaaaaa') === null && await abrir(la, '%') === null && await abrir(la, '') === null && await abrir(null, null) === null, 'Código errado ou estranho não abre nada');
  await como(A, () => db.query(`update orcamentos set link_codigo = 'aaaaaaaa' where id = $1`, [orcId]));
  ok((await db.query('select link_codigo c from orcamentos where id = $1', [orcId])).rows[0].c === o.c, 'O código não pode ser trocado');
  const nome = (u, e, n) => como(u, () => db.query('update empresas set nome = $2 where id = $1', [e, n]));
  await nome(A, idA, 'Pão de Açúcar');
  ok(await emp(idA) === 'pao-de-acucar' && await abrir('marmoraria-a', o.c) === o.t && await abrir('pao-de-acucar', o.c) === o.t, 'Trocou o nome: link vira pao-de-acucar e o antigo continua abrindo');
  await nome(B, idB, 'Pao de Acucar!');
  ok(await emp(idB) === 'pao-de-acucar-2', 'Nome igual ao de outra empresa ganha um número');
  await nome(B, idB, 'Banco Itaú'); ok(await emp(idB) === 'pao-de-acucar-2', 'Nome de banco não vira link');
  await nome(B, idB, 'Marmoraria B'); ok(await emp(idB) === 'marmoraria-b', 'Voltar ao nome antigo volta ao link antigo');
  const mudar = (u, e, l) => como(u, () => db.query('select definir_link_empresa($1, $2) l', [e, l]));
  ok((await mudar(A, idA, 'Pedras do João')).rows[0].l === 'pedras-do-joao', 'Empresa escolhe o próprio link');
  await nome(A, idA, 'Marmoraria A'); ok(await emp(idA) === 'pedras-do-joao', 'Link escolhido não muda quando troca o nome');
  ok((await erroDe(() => mudar(B, idB, 'pao-de-acucar'))).includes('LINK_EM_USO') && (await erroDe(() => mudar(B, idB, 'pedras-do-joao'))).includes('LINK_EM_USO'), 'Nome usado, mesmo antigo, não vai para outra empresa');
  for (const x of ['banco-seguro', 'suporte-veio', 'Orçamentos', 'itau', 'inicio']) ok((await erroDe(() => mudar(B, idB, x))).includes('LINK_PROIBIDO'), `Nome proibido: ${x}`);
  ok((await erroDe(() => mudar(B, idB, 'a!'))).includes('LINK_CURTO'), 'Nome curto demais é recusado');
  ok(await falha(() => mudar(B, idA, 'roubado')) && await falha(() => mudar(null, idA, 'roubado')), 'Ninguém troca o link da empresa dos outros');
  ok(await como(A, () => falha(() => db.query(`update empresas set link = 'direto' where id = $1`, [idA]))) && await como(A, () => falha(() => db.query('select * from privado.empresa_links'))), 'O link não muda por fora da função');
  const antes = (await db.query('select visto_em from orcamentos where id = $1', [orcId])).rows[0].visto_em;
  const pv = (await como(null, () => db.query('select previa_link($1, $2) j', ['pedras-do-joao', o.c]))).rows[0].j;
  ok(pv.nome === 'Marmoraria A' && Object.keys(pv).sort().join() === 'logo_path,nome', 'Prévia do WhatsApp só mostra nome e logo');
  ok(String((await db.query('select visto_em from orcamentos where id = $1', [orcId])).rows[0].visto_em) === String(antes), 'Prévia não conta como cliente abriu');
  const pag = async (l) => (await como(null, () => db.query('select pagina_empresa($1) j', [l]))).rows[0].j;
  ok(await pag('pedras-do-joao') === null, 'Página da empresa nasce desligada');
  ok((await como(B, () => db.query('update empresas set pagina = true where id = $1 returning id', [idA]))).rows.length === 0, 'Ninguém liga a página dos outros');
  await como(A, () => db.query('update empresas set pagina = true where id = $1', [idA]));
  const pj = await pag('pao-de-acucar');
  ok(pj?.nome === 'Marmoraria A' && Object.keys(pj).sort().join() === 'cidade,logo_path,nome,telefone', 'Página ligada mostra só nome, cidade, WhatsApp e logo');
  for (let i = 0; i < 7; i++) await mudar(A, idA, `nome-${i}-x`);
  ok((await erroDe(() => mudar(A, idA, 'mais-um'))).includes('LINK_MUITAS_TROCAS') && (await mudar(A, idA, 'marmoraria-a')).rows[0].l === 'marmoraria-a', 'Limite de nomes por empresa, e dá para voltar a um antigo');
}

// ===== 024: reajuste =====
{
  const p2 = (await como(A, () => db.query(`insert into pedras (empresa_id, nome, preco_m2) values ($1, 'Reajuste', 100.10) returning id`, [idA]))).rows[0].id;
  const s2 = (await como(A, () => db.query(`insert into servicos (empresa_id, nome, unidade, preco) values ($1, 'Reajuste', 'un', 30) returning id`, [idA]))).rows[0].id;
  const re = (u, l) => como(u, () => db.query('select reajustar_precos($1::jsonb) n', [JSON.stringify(l)]));
  const ver = async () => (await db.query('select (select preco_m2::float from pedras where id = $1) p, (select preco::float from servicos where id = $2) s', [p2, s2])).rows[0];
  const certo = [{ t: 'p', id: p2, de: 100.1, para: 110 }, { t: 's', id: s2, de: 30, para: 33 }];
  const antigo = (await db.query('select total from orcamentos where id = $1', [orcId])).rows[0].total;
  ok(await falha(() => re(null, certo)), 'Visitante não reajusta preço');
  ok((await erroDe(() => re(B, certo))).includes('PRECO_MUDOU') && (await ver()).p === 100.1, 'B não reajusta os preços da A');
  ok((await re(A, certo)).rows[0].n === 2 && (await ver()).p === 110 && (await ver()).s === 33, 'A reajusta material e serviço de uma vez');
  ok((await erroDe(() => re(A, [{ t: 's', id: s2, de: 33, para: 40 }, { t: 'p', id: p2, de: 100.1, para: 120 }]))).includes('PRECO_MUDOU') && (await ver()).s === 33, 'Se um preço mudou no meio, nada é gravado');
  ok(await falha(() => re(A, [{ t: 's', id: s2, de: 33, para: 40 }, { t: 'p', id: p2, de: 110, para: -1 }])) && (await ver()).s === 33, 'Preço negativo desfaz tudo');
  for (const x of [[], {}, null, [{ t: 'p', id: p2, de: 110, para: null }], [{ t: 'p', id: p2, de: 110, para: 120 }, { t: 'p', id: p2, de: 110, para: 130 }]]) ok(await falha(() => re(A, x)), `Lista inválida é recusada: ${JSON.stringify(x)?.slice(0, 30)}`);
  ok((await ver()).p === 110 && String((await db.query('select total from orcamentos where id = $1', [orcId])).rows[0].total) === String(antigo), 'Orçamento já feito não muda com o reajuste');
}

// ===== 006: excluir conta =====
ok(await como(null, () => falha(() => db.query("select excluir_minha_conta('EXCLUIR')"))), 'Visitante não exclui conta de ninguém');
ok(await como(A, () => falha(() => db.query("select excluir_minha_conta('sim')"))), 'Exclusão exige digitar EXCLUIR');
await db.query(`update empresas set plano = 'mensal', plano_ate = now() + interval '10 days', stripe_subscription_id = 'sub_a' where id = $1`, [idA]);
ok((await erroDe(() => como(A, () => db.query("select excluir_minha_conta('EXCLUIR')")))).includes('ASSINATURA_ATIVA'), 'Com assinatura mensal ativa, pede para cancelar antes');
await db.query(`update empresas set plano = 'gratis', plano_ate = null, stripe_subscription_id = null where id = $1`, [idA]);
const antesB = (await db.query('select count(*)::int n from orcamentos where empresa_id = $1', [idB])).rows[0].n;
ok(!(await erroDe(() => como(A, () => db.query("select excluir_minha_conta('EXCLUIR')")))), 'A consegue excluir a própria conta');
const resto = (await db.query(`select (select count(*) from empresas where id = $1) + (select count(*) from orcamentos where empresa_id = $1) + (select count(*) from orcamento_itens where empresa_id = $1) + (select count(*) from pagamentos where empresa_id = $1) + (select count(*) from clientes where empresa_id = $1) + (select count(*) from pedras where empresa_id = $1) + (select count(*) from auth.users where id = $2) as n`, [idA, A])).rows[0].n;
ok(Number(resto) === 0, 'Exclusão apaga empresa, orçamentos, itens, pagamentos, clientes, pedras e login');
ok((await db.query('select count(*)::int n from orcamentos where empresa_id = $1', [idB])).rows[0].n === antesB, 'Excluir a conta da A não mexe em nada da B');

ok((await db.query('select count(*)::int n from privado.suporte_conversas where empresa_id = $1', [idA])).rows[0].n === 0, 'Excluir a conta apaga as conversas do suporte');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTodos os testes de segurança passaram');
process.exit(falhas ? 1 : 0);
