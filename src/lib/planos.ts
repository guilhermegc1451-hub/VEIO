import type { Empresa } from './supabase';

export const PRECO = { mensal: 59.9, vitalicio: 559 } as const;
/** Preço de lançamento: vale para quem assina até 05/01/2027, 23h59 de Brasília. A Stripe usa a mesma data nos cupons. */
export const LANCAMENTO = { mensal: 49, vitalicio: 397, meses: 3, fim: new Date('2027-01-05T23:59:59-03:00'), ate: '5 de janeiro', cupom: { mensal: 'VEIO49', vitalicio: 'VEIO397' } } as const;
export const emLancamento = (agora = Date.now()) => agora <= LANCAMENTO.fim.getTime();
export const reais = (v: number) => `R$\u00a0${v.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
/** Quanto a pessoa paga se assinar agora. */
export const precoAgora = (tipo: TipoPago) => (emLancamento() ? LANCAMENTO[tipo] : PRECO[tipo]);
/** Em qual mês o Vitalício já saiu mais barato que o Mensal (com o preço de hoje). */
export function mesVitalicio() {
  let pago = 0, mes = 0;
  while (pago <= precoAgora('vitalicio')) { mes++; pago += emLancamento() && mes <= LANCAMENTO.meses ? LANCAMENTO.mensal : PRECO.mensal; }
  return mes;
}
export const LIMITE_GRATIS = 5;
export type TipoPago = 'mensal' | 'vitalicio';

// Links de pagamento da Stripe (são públicos, podem ficar no código).
// O plano só é liberado pelo webhook da Stripe no servidor, nunca por este link.
const env = import.meta.env as Record<string, string | undefined>;
export const STRIPE = {
  mensal: env.VITE_STRIPE_LINK_MENSAL || 'https://buy.stripe.com/dRm4gzaAIdJWcyS3bh3VC07',
  vitalicio: env.VITE_STRIPE_LINK_VITALICIO || 'https://buy.stripe.com/14A3cv4ck6hu9mGbHN3VC08',
  portal: env.VITE_STRIPE_PORTAL || 'https://billing.stripe.com/p/login/bJe3cv5go9tGbuOcLR3VC00',
};

const WHATSAPP_VENDAS = '5512997079233';

export interface Situacao {
  tipo: 'vitalicio' | 'mensal' | 'teste' | 'gratis' | 'bloqueado';
  semLimite: boolean;
  pago: boolean;
  diasTeste: number | null;
  ate: string | null;
}

export function situacao(e: Empresa | null): Situacao {
  const vazio: Situacao = { tipo: 'gratis', semLimite: false, pago: false, diasTeste: null, ate: null };
  if (!e) return vazio;
  if (e.plano === 'bloqueado') return { ...vazio, tipo: 'bloqueado' };
  if (e.plano === 'vitalicio') return { ...vazio, tipo: 'vitalicio', semLimite: true, pago: true };
  if (e.plano === 'mensal' || e.plano === 'basico' || e.plano === 'pro') {
    if (!e.plano_ate || new Date(e.plano_ate) > new Date()) return { ...vazio, tipo: 'mensal', semLimite: true, pago: true, ate: e.plano_ate };
    return vazio;
  }
  if (e.plano === 'teste' && new Date(e.teste_ate) > new Date()) {
    return { ...vazio, tipo: 'teste', semLimite: true, diasTeste: Math.ceil((new Date(e.teste_ate).getTime() - Date.now()) / 86400000), ate: e.teste_ate };
  }
  return vazio;
}

export function podeCriar(e: Empresa | null, usoMes: number) {
  const s = situacao(e);
  return s.tipo !== 'bloqueado' && (s.semLimite || usoMes < LIMITE_GRATIS);
}

/** Link de pagamento com a empresa marcada, para o webhook saber quem pagou. */
export function linkPagamento(tipo: TipoPago, empresa: Empresa | null, email?: string) {
  const base = STRIPE[tipo];
  if (!base || !empresa) {
    const texto = `Olá! Quero assinar o VEIO ${tipo === 'mensal' ? 'Mensal' : 'Vitalício'} para a ${empresa?.nome ?? 'minha empresa'}.`;
    return `https://wa.me/${WHATSAPP_VENDAS}?text=${encodeURIComponent(texto)}`;
  }
  const q = new URLSearchParams({ client_reference_id: empresa.id });
  if (email) q.set('prefilled_email', email);
  if (emLancamento()) q.set('prefilled_promo_code', LANCAMENTO.cupom[tipo]);
  return `${base}${base.includes('?') ? '&' : '?'}${q}`;
}

/** Início do mês no horário de Brasília (mesma regra do servidor). */
export function inicioDoMes(agora = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).formatToParts(agora);
  const ano = p.find((x) => x.type === 'year')?.value, mes = p.find((x) => x.type === 'month')?.value;
  return new Date(`${ano}-${mes}-01T00:00:00-03:00`).toISOString();
}

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesAtual = () => MESES[Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', month: 'numeric' }).format(new Date())) - 1];

// ---------- Frequência do card de assinatura ----------
// Pelo menos 5 vezes por dia para quem não paga: intervalo de 10 min até a 5ª vez, depois a cada 90 min.
const CHAVE = 'veio:cartao-plano';
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function ler(): { dia: string; vezes: number; ultimo: number } {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? '');
    if (v && v.dia === hoje()) return { dia: v.dia, vezes: Number(v.vezes) || 0, ultimo: Number(v.ultimo) || 0 };
  } catch { /* sem armazenamento */ }
  return { dia: hoje(), vezes: 0, ultimo: 0 };
}

export function cartaoNaVez(agora = Date.now()) {
  const e = ler();
  const intervalo = e.vezes < 5 ? 10 * 60_000 : 90 * 60_000;
  return agora - e.ultimo >= intervalo;
}

export function cartaoMostrado() {
  const e = ler();
  try { localStorage.setItem(CHAVE, JSON.stringify({ dia: e.dia, vezes: e.vezes + 1, ultimo: Date.now() })); } catch { /* ignora */ }
}
