// Confere a assinatura "Stripe-Signature" (HMAC-SHA256) sem bibliotecas externas.
// Recusa eventos com mais de 5 minutos (evita reenvio de evento antigo).
const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function assinaturaValida(corpo: string, cabecalho: string, segredo: string, agoraSeg = Date.now() / 1000, tolerancia = 300): Promise<boolean> {
  if (!corpo || !cabecalho || !segredo) return false;
  let t = '';
  const v1: string[] = [];
  for (const parte of cabecalho.split(',')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const k = parte.slice(0, i).trim(), v = parte.slice(i + 1).trim();
    if (k === 't') t = v;
    else if (k === 'v1') v1.push(v);
  }
  if (!/^\d+$/.test(t) || v1.length === 0) return false;
  if (Math.abs(agoraSeg - Number(t)) > tolerancia) return false;
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperado = hex(await crypto.subtle.sign('HMAC', chave, enc.encode(`${t}.${corpo}`)));
  return v1.some((s) => iguais(s, esperado));
}
