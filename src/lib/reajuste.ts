import type { Empresa, Orcamento } from './supabase';
import { linkCliente } from './link';
import { data, moeda } from './formato';

export type Sentido = 'subir' | 'baixar';
export interface Troca { t: 'p' | 's'; id: string; de: number; para: number }
export interface UltimoReajuste { empresa: string; em: number; rotulo: string; trocas: Troca[] }

/** Abaixo disso, arredondar para real inteiro mudaria demais o preço. */
export const MIN_ARREDONDAR = 50;
export const MAX_PRECO = 1000000;
const LIMITE = { subir: 300, baixar: 90 } as const;

export function erroPct(pct: number, sentido: Sentido): string | null {
  if (isNaN(pct) || pct <= 0) return 'Digite a porcentagem. Ex.: 10 ou 7,5';
  if (pct > LIMITE[sentido]) return sentido === 'subir' ? 'O máximo é 300%.' : 'O máximo é 90%.';
  return null;
}

export function novoPreco(de: number, pct: number, sentido: Sentido, arredondar: boolean): number {
  // Conta em centavos inteiros, para 0,1 + 0,2 não virar problema.
  const cent = Math.round(de * 100) * (1 + (sentido === 'subir' ? pct : -pct) / 100);
  const v = Math.round(cent + 1e-6) / 100;
  return Math.min(arredondar && v >= MIN_ARREDONDAR ? Math.round(v) : v, MAX_PRECO);
}

export const vence = (o: Pick<Orcamento, 'criado_em' | 'validade_dias'>) => new Date(new Date(o.criado_em).getTime() + o.validade_dias * 86400000);

/** Mensagem para quem está com orçamento aberto. Só promete o que o sistema cumpre: a validade do próprio orçamento. */
export function mensagemReajuste(o: Orcamento, empresa: Empresa, sentido: Sentido, feito: boolean, agora = Date.now()): string {
  const oi = `Oi, ${o.cliente_nome.trim().split(/\s+/)[0]}! Tudo bem? Aqui é da ${empresa.nome}.`;
  const v = vence(o);
  if (sentido === 'baixar') return `${oi} Alguns preços meus baixaram. Quer que eu refaça as contas do seu orçamento nº ${o.numero}?`;
  if (v.getTime() < agora) return `${oi} O seu orçamento nº ${o.numero} venceu em ${data(v.toISOString())} e os meus preços ${feito ? 'mudaram' : 'vão mudar'}. Ainda quer fazer o serviço? Se quiser, eu te mando o valor atualizado.`;
  return `${oi} Os meus preços ${feito ? 'mudaram' : 'vão mudar'}, mas o seu orçamento nº ${o.numero}, de ${moeda(o.total)}, continua valendo até ${data(v.toISOString())}. Se quiser fechar com esse valor, é só aprovar pelo link ou me responder aqui.\n\n${linkCliente(empresa, o)}`;
}

const CHAVE = 'veio:reajuste';
const DIA = 86400000;
export function guardarUltimo(u: UltimoReajuste | null) {
  try { if (u) localStorage.setItem(CHAVE, JSON.stringify(u)); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: só não dá para desfazer depois */ }
}
/** O último reajuste deste aparelho, por 24 horas. */
export function lerUltimo(empresa: string, agora = Date.now()): UltimoReajuste | null {
  try {
    const u = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as UltimoReajuste | null;
    return u && u.empresa === empresa && agora - u.em < DIA && Array.isArray(u.trocas) && u.trocas.length ? u : null;
  } catch { return null; }
}
