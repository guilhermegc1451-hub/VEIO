// VEIO · avisa a Meta (API de Conversões) quando alguém assina o VEIO.
// Só roda se o segredo META_CAPI_TOKEN existir (Supabase → Edge Functions → Secrets).
// Só manda vendas do VEIO: quem decide é o stripe_processar, que só reconhece os links do VEIO.
// O e-mail vai codificado (SHA-256), nunca em texto.
const PIXEL_ID = '1431992222101407';
const SITE = 'https://www.veioapp.com.br';

async function sha256(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

type Sessao = {
  id?: string; amount_total?: number; currency?: string; created?: number;
  customer_details?: { email?: string | null } | null; customer_email?: string | null;
};

const NOME: Record<string, string> = { mensal: 'VEIO Mensal', vitalicio: 'VEIO Vitalício' };

export async function avisarCompraMeta(s: Sessao, plano: string): Promise<void> {
  const token = Deno.env.get('META_CAPI_TOKEN') ?? '';
  if (!token || !s.id) return;
  const email = (s.customer_details?.email ?? s.customer_email ?? '').trim().toLowerCase();
  const base = {
    event_time: s.created ?? Math.floor(Date.now() / 1000),
    action_source: 'website',
    event_source_url: `${SITE}/`,
    user_data: email ? { em: [await sha256(email)] } : {},
    custom_data: {
      currency: (s.currency ?? 'brl').toUpperCase(),
      value: (s.amount_total ?? 0) / 100,
      content_name: NOME[plano] ?? plano,
    },
  };
  // Toda venda vai como Purchase. O Mensal vai também como Subscribe (assinatura).
  const data = [{ ...base, event_name: 'Purchase', event_id: s.id }]; // event_id evita contar a mesma venda duas vezes
  if (plano === 'mensal') data.push({ ...base, event_name: 'Subscribe', event_id: `${s.id}-assinatura` });
  const corpo = { data };
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) console.error('meta capi falhou', r.status, (await r.text()).slice(0, 300));
  } catch (e) {
    console.error('meta capi erro', String(e)); // nunca derruba o webhook
  }
}
