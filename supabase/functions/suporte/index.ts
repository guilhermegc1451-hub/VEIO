// VEIO · suporte. Recebe a mensagem de quem está logado, responde com a assistente ou chama uma pessoa.
// Segredo (Supabase → Edge Functions → Secrets): GROQ_API_KEY. Sem ele, toda conversa vai direto para uma pessoa.
import { perguntar, querPessoa, type Fala } from './ia.ts';
import { telaDe, type Conta } from './guia.ts';

const ORIGENS = new Set(['https://www.veioapp.com.br', 'https://veioapp.com.br']);
const NAO_DEU = 'Não consegui responder agora, então passei sua pergunta para a nossa equipe.';

function chaveServico(): string {
  const antiga = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (antiga) return antiga;
  try { const n = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return n.default ?? Object.values(n)[0] ?? ''; } catch { return ''; }
}

Deno.serve(async (req) => {
  const origem = req.headers.get('origin') ?? '';
  const cab: Record<string, string> = {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin',
    ...(ORIGENS.has(origem) ? { 'Access-Control-Allow-Origin': origem, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST' } : {}),
  };
  const responder = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: cab });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cab });
  if (req.method !== 'POST') return responder(405, { erro: 'METODO' });

  const token = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.get('authorization') ?? '')?.[1];
  const publica = req.headers.get('apikey') ?? '';
  if (!token || !publica) return responder(401, { erro: 'SESSAO' });
  const corpo = await req.text();
  if (corpo.length > 8000) return responder(413, { erro: 'MENSAGEM_INVALIDA' });
  let texto: unknown, pagina: unknown;
  try { ({ texto, pagina } = JSON.parse(corpo) ?? {}); } catch { return responder(400, { erro: 'MENSAGEM_INVALIDA' }); }
  if (typeof texto !== 'string') return responder(400, { erro: 'MENSAGEM_INVALIDA' });

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  // Grava com o login da própria pessoa: é o banco que confere quem ela é e o limite por dia.
  const r = await fetch(`${url}/rest/v1/rpc/suporte_enviar`, {
    method: 'POST', headers: { apikey: publica, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_texto: texto }),
  });
  if (!r.ok) {
    const m = await r.text();
    const erro = /LIMITE_SUPORTE|MENSAGEM_INVALIDA/.exec(m)?.[0] ?? (r.status === 401 || r.status === 403 ? 'SESSAO' : 'FALHA');
    return responder(erro === 'FALHA' ? 502 : r.status === 401 ? 401 : 400, { erro });
  }
  const c = await r.json() as { conversa: string; status: string; com_ia: boolean; ramo: string | null; conta: Conta | null; historico: Fala[] };
  if (!c.com_ia) return responder(200, { ok: true }); // uma pessoa já respondeu e está atendendo

  const s = querPessoa(texto)
    ? { resposta: '', chamar: true, tela: null }
    : (await perguntar(c.historico, c.ramo, Deno.env.get('GROQ_API_KEY')?.trim() ?? '', fetch, c.conta, telaDe(pagina))) ?? { resposta: NAO_DEU, chamar: true, tela: null };

  const chave = chaveServico();
  const g = await fetch(`${url}/rest/v1/rpc/suporte_ia`, {
    method: 'POST',
    headers: { apikey: chave, 'Content-Type': 'application/json', ...(chave.startsWith('sb_') ? {} : { Authorization: `Bearer ${chave}` }) },
    body: JSON.stringify({ p_conversa: c.conversa, p_texto: s.resposta, p_tela: s.tela, p_chamar: s.chamar }),
  });
  if (!g.ok) { console.error('suporte_ia falhou', g.status); return responder(502, { erro: 'FALHA' }); }
  return responder(200, { ok: true });
});
