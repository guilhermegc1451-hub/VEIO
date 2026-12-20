// Testa a migração num Postgres real (PGlite) simulando o Supabase:
// usuários anon/authenticated, auth.uid() e RLS.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
let falhas = 0;
const ok = (c, msg) => { console.log((c ? '✔ ' : '✘ ') + msg); if (!c) falhas++; };

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
for (const f of ['001_veio_schema.sql', '002_funcoes_privadas.sql', '003_ferramentas.sql'])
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

// Plano vencido bloqueia orçamento novo
await db.query(`update empresas set teste_ate = now() - interval '1 day' where id = $1`, [idA]);
ok(await como(A, () => falha(() => db.query('select salvar_orcamento($1::jsonb)', [JSON.stringify(dados)]))), 'Teste vencido bloqueia orçamento novo');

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

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTodos os testes de segurança passaram');
process.exit(falhas ? 1 : 0);
