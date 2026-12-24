import { MOTIVOS_NEGOCIAR, type Empresa, type Orcamento } from './supabase';
import { linkCliente } from './link';
import { moeda } from './formato';
import { pixCopiaECola } from './pix';

export type TipoAcomp = 'retomar' | 'cobrar' | 'avaliar';
export interface ItemAcomp { tipo: TipoAcomp; orc: Orcamento; saldo: number; contexto: string; ordem: number }

const DIA = 86400000;
const dias = (iso?: string | null) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DIA) : Infinity);
const ha = (n: number) => (n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`);
const APROVADOS = ['aprovado', 'producao', 'instalado'];
// Regras: retomar orçamento enviado há 2+ dias; repetir lembrete/cobrança no máximo a cada 3 dias.
export const ESPERA_RETOMAR = 2;
export const INTERVALO = 3;

export function listarAcompanhamento(orcs: Orcamento[], pagoPor: Map<string, number>) {
  const retomar: ItemAcomp[] = [], cobrar: ItemAcomp[] = [], avaliar: ItemAcomp[] = [];
  for (const o of orcs) {
    const saldo = Math.max(Number(o.total) - (pagoPor.get(o.id) ?? 0), 0);
    const negociando = !!o.negociar_em && (o.status === 'enviado' || o.status === 'rascunho')
      && (!o.lembrete_em || new Date(o.lembrete_em) < new Date(o.negociar_em));
    if (negociando) {
      retomar.push({ tipo: 'retomar', orc: o, saldo, contexto: `Quer negociar ${MOTIVOS_NEGOCIAR[o.negociar_motivo ?? 'valor']?.texto} · ${ha(dias(o.negociar_em))}${o.negociar_obs ? ` · “${o.negociar_obs.slice(0, 80)}${o.negociar_obs.length > 80 ? '…' : ''}”` : ''}`, ordem: -1 });
    } else if (o.status === 'enviado' && dias(o.criado_em) >= ESPERA_RETOMAR && dias(o.lembrete_em) >= INTERVALO) {
      const contexto = o.visto_em ? `Abriu ${ha(dias(o.visto_em))} e não respondeu` : `Enviado ${ha(dias(o.criado_em))} · ainda não abriu`;
      retomar.push({ tipo: 'retomar', orc: o, saldo, contexto, ordem: o.visto_em ? 0 : 1 });
    }
    if (APROVADOS.includes(o.status) && saldo > 0.009 && dias(o.cobranca_em) >= INTERVALO) {
      const pago = (pagoPor.get(o.id) ?? 0) > 0.009;
      const contexto = o.status === 'instalado' ? `Instalado · falta ${moeda(saldo)}` : pago ? `Falta ${moeda(saldo)}` : `Aprovado · sem sinal ainda (${moeda(saldo)})`;
      cobrar.push({ tipo: 'cobrar', orc: o, saldo, contexto, ordem: o.status === 'instalado' ? 0 : 1 });
    }
    if (o.status === 'instalado' && !o.avaliacao_em) {
      avaliar.push({ tipo: 'avaliar', orc: o, saldo, contexto: 'Serviço instalado', ordem: 0 });
    }
  }
  const ord = (a: ItemAcomp, b: ItemAcomp) => a.ordem - b.ordem || new Date(a.orc.criado_em).getTime() - new Date(b.orc.criado_em).getTime();
  return { retomar: retomar.sort(ord), cobrar: cobrar.sort(ord), avaliar: avaliar.sort(ord) };
}

const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? n;

/** Mensagem pronta (o dono pode editar antes de enviar). */
export function mensagemAcomp(it: ItemAcomp, empresa: Empresa) {
  const o = it.orc;
  const oi = `Oi, ${primeiroNome(o.cliente_nome)}! Tudo bem? Aqui é da ${empresa.nome}.`;
  if (it.tipo === 'retomar' && o.negociar_em && (!o.lembrete_em || new Date(o.lembrete_em) < new Date(o.negociar_em))) {
    return `${oi} Vi que você quer conversar sobre ${MOTIVOS_NEGOCIAR[o.negociar_motivo ?? 'valor']?.texto} do orçamento nº ${o.numero}. Vamos ver o que dá para ajustar?`;
  }
  if (it.tipo === 'retomar') {
    const vencido = new Date(o.criado_em).getTime() + o.validade_dias * DIA < Date.now();
    const corpo = o.visto_em
      ? `Vi que você abriu o orçamento nº ${o.numero}. Ficou alguma dúvida? Se quiser, ajusto alguma coisa.`
      : `Te mandei o orçamento nº ${o.numero}, conseguiu dar uma olhada?`;
    return `${oi} ${corpo}${vencido ? ' Se precisar, atualizo os valores.' : ''}\n\n${linkCliente(empresa, o)}`;
  }
  if (it.tipo === 'cobrar') {
    const cond = o.cond_pagamento ? `\nCombinado: ${o.cond_pagamento}` : '';
    const pix = empresa.chave_pix && empresa.tipo_pix
      ? `\n\nPix: ${empresa.chave_pix}\nPix copia e cola (já com o valor):\n${pixCopiaECola({ chave: empresa.chave_pix, tipo: empresa.tipo_pix, nome: empresa.nome, cidade: empresa.cidade, valor: it.saldo })}`
      : '';
    return `${oi} Passando para lembrar do valor de ${moeda(it.saldo)} do orçamento nº ${o.numero}.${cond}${pix}\n\nQualquer dúvida, é só chamar. Obrigado!`;
  }
  const aval = empresa.link_avaliacao ? ` Sua opinião ajuda muito a gente: se puder, deixa uma avaliação aqui:\n${empresa.link_avaliacao}\n\n` : ' ';
  return `${oi} Ficou tudo certo com o serviço?${aval}E se conhecer alguém precisando, pode indicar a gente. Obrigado pela confiança!`;
}
