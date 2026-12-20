// Compara a verificação do VEIO com a SDK oficial da Stripe (mesmas entradas, mesmo resultado).
import Stripe from 'stripe';
import { assinaturaValida } from '../supabase/functions/stripe-webhook/assinatura.ts';
const stripe = new Stripe('sk_test_somente_para_teste_local');
const seg = 'whsec_teste_local_' + Math.random().toString(36).slice(2);
let f = 0; const ok = (c: boolean, m: string) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) f++; };
const sdk = async (corpo: string, cab: string, s = seg) => { try { await stripe.webhooks.constructEventAsync(corpo, cab, s, 300, Stripe.createSubtleCryptoProvider()); return true; } catch { return false; } };
const corpo = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } });
const agora = Math.floor(Date.now() / 1000);
const gerar = (payload: string, secret: string, timestamp: number) => stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp });
const casos: [string, string, string][] = [
  ['Assinatura oficial válida', corpo, gerar(corpo, seg, agora)],
  ['Corpo alterado (1 caractere)', corpo.replace('cs_1', 'cs_2'), gerar(corpo, seg, agora)],
  ['Segredo diferente', corpo, gerar(corpo, 'whsec_outro', agora)],
  ['Evento antigo (10 min)', corpo, gerar(corpo, seg, agora - 600)],
  ['Sem cabeçalho', corpo, ''],
  ['Cabeçalho lixo', corpo, 't=abc,v1=zzz'],
  ['Só v0 (esquema antigo)', corpo, `t=${agora},v0=${'a'.repeat(64)}`],
  ['Várias v1, uma correta', corpo, `${gerar(corpo, seg, agora)},v1=${'0'.repeat(64)}`],
];
for (const [nome, c, cab] of casos) {
  const veio = await assinaturaValida(c, cab, seg);
  const oficial = await sdk(c, cab);
  ok(veio === oficial, `${nome}: VEIO=${veio ? 'aceita' : 'recusa'} · SDK oficial=${oficial ? 'aceita' : 'recusa'}`);
}
process.exit(f ? 1 : 0);
