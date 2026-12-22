// VEIO · webhook da Stripe
// Recebe os avisos de pagamento, confere a assinatura e atualiza o plano da marmoraria.
// Segredos (Supabase → Edge Functions → Secrets): STRIPE_WEBHOOK_SECRET (real) e,
// opcional, STRIPE_WEBHOOK_SECRET_TEST (modo de teste: só vale para a empresa do admin).
// SUPABASE_URL e a chave de serviço já vêm no ambiente da função; nunca vão para o navegador.
import { assinaturaValida } from './assinatura.ts';
import { avisarCompraMeta } from './meta.ts';

const EVENTOS = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'invoice.paid',
  'customer.subscription.deleted',
  'charge.refunded',
]);

function chaveServico(): string {
  const antiga = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (antiga) return antiga;
  try {
    const novas = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return novas.default ?? Object.values(novas)[0] ?? '';
  } catch { return ''; }
}

const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resposta(405, { erro: 'método não permitido' });

  const segredo = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
  const segredoTeste = Deno.env.get('STRIPE_WEBHOOK_SECRET_TEST') ?? '';
  const corpo = await req.text();
  if (corpo.length > 512 * 1024) return resposta(413, { erro: 'grande demais' });
  const cabecalho = req.headers.get('stripe-signature') ?? '';
  let teste = false;
  if (segredo && (await assinaturaValida(corpo, cabecalho, segredo))) teste = false;
  else if (segredoTeste && (await assinaturaValida(corpo, cabecalho, segredoTeste))) teste = true;
  else return resposta(400, { erro: 'assinatura inválida' });

  let evento: { id?: string; type?: string; livemode?: boolean; data?: { object?: unknown } };
  try { evento = JSON.parse(corpo); } catch { return resposta(400, { erro: 'json inválido' }); }
  if (!evento.id || !evento.type) return resposta(400, { erro: 'evento inválido' });
  // O modo do evento tem que bater com o segredo que assinou.
  if (evento.livemode !== !teste) return resposta(400, { erro: 'modo do evento não confere' });
  if (!EVENTOS.has(evento.type)) return resposta(200, { ok: true, ignorado: evento.type });

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const chave = chaveServico();
  const cab: Record<string, string> = { apikey: chave, 'Content-Type': 'application/json' };
  if (!chave.startsWith('sb_')) cab.Authorization = `Bearer ${chave}`;

  const r = await fetch(`${url}/rest/v1/rpc/stripe_processar`, {
    method: 'POST',
    headers: cab,
    body: JSON.stringify({ p_id: evento.id, p_tipo: evento.type, p_obj: evento.data?.object ?? {}, p_teste: teste }),
  });
  if (!r.ok) {
    console.error('stripe_processar falhou', r.status, await r.text());
    return resposta(500, { erro: 'falha ao aplicar' }); // a Stripe tenta de novo sozinha
  }
  const resultado = await r.json();
  // Venda nova do VEIO (não renovação, não teste): conta como "Compra" na campanha
  if (!teste && evento.type.startsWith('checkout.session') && (resultado === 'mensal' || resultado === 'vitalicio'))
    await avisarCompraMeta((evento.data?.object ?? {}) as Parameters<typeof avisarCompraMeta>[0], resultado);
  return resposta(200, { ok: true, resultado });
});
