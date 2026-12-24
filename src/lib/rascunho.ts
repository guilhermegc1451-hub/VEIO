import { supabase, type Empresa, type Pedra, type Servico } from './supabase';
import { RAMOS, medidaPeca, type Ramo, type UnidadeMaterial } from './ramos';
import { lerDinheiro, lerNumero } from './formato';

/** Orçamento montado antes de criar a conta. Fica só neste aparelho até a pessoa se cadastrar. */
export interface PecaR { peca: string; mat: string; un: UnidadeMaterial; comp: string; larg: string; qtd: string; preco: string }
export interface ExtraR { nome: string; valor: string }
export interface Rascunho { id: string; em: number; ramo: Ramo; cliente: string; pecas: PecaR[]; extras: ExtraR[] }

const CHAVE = 'veio:comecar';
/** Dentro da conta o rascunho fica separado: só vira orçamento quando a pessoa toca em salvar. */
export const chaveDentro = (empresa: string) => `${CHAVE}:${empresa}`;
const DIAS = 7;
export const MAX_PECAS = 10, MAX_EXTRAS = 6;
const corta = (v: unknown, n: number) => String(v ?? '').slice(0, n);

/** Confere tudo antes de usar: o texto vem do aparelho ou dos dados da conta. */
export function limpar(x: unknown): Rascunho | null {
  const r = x as Partial<Rascunho> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.pecas) || !Array.isArray(r.extras) || !RAMOS.some((k) => k.id === r.ramo)) return null;
  const em = Number(r.em);
  if (!(em > 0) || Date.now() - em > DIAS * 86_400_000) return null;
  return {
    id: corta(r.id, 40), em, ramo: r.ramo as Ramo, cliente: corta(r.cliente, 80),
    pecas: r.pecas.slice(0, MAX_PECAS).map((p) => ({ peca: corta(p?.peca, 60), mat: corta(p?.mat, 60), un: p?.un === 'ml' || p?.un === 'un' ? p.un : 'm2', comp: corta(p?.comp, 9), larg: corta(p?.larg, 9), qtd: corta(p?.qtd, 6), preco: corta(p?.preco, 12) })),
    extras: r.extras.slice(0, MAX_EXTRAS).map((e) => ({ nome: corta(e?.nome, 60), valor: corta(e?.valor, 12) })),
  };
}
export function lerRascunho(chave = CHAVE): Rascunho | null {
  try { return limpar(JSON.parse(localStorage.getItem(chave) ?? 'null')); } catch { return null; }
}
export function guardarRascunho(r: Rascunho, chave = CHAVE) { try { localStorage.setItem(chave, JSON.stringify({ ...r, em: Date.now() })); } catch { /* sem armazenamento */ } }
export function apagarRascunho(chave = CHAVE) { try { localStorage.removeItem(chave); } catch { /* ignora */ } }
export const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const r2 = (v: number) => Math.round(v * 100) / 100;
export function linhaPeca(p: PecaR) {
  const c = lerNumero(p.comp), l = lerNumero(p.larg), q = lerNumero(p.qtd), v = lerDinheiro(p.preco);
  const medidaOk = p.un === 'un' || (c > 0 && c <= 2000 && (p.un === 'ml' || (l > 0 && l <= 2000)));
  const ok = medidaOk && q > 0 && q <= 10000 && v > 0 && v <= 1_000_000;
  const qtd = ok ? medidaPeca(p.un, c, l, q) : 0;
  return { ok, medidaOk, qtdOk: q > 0 && q <= 10000, precoOk: v > 0 && v <= 1_000_000, qtd, preco: v, valor: ok ? r2(qtd * v) : 0 };
}
export const valorExtra = (e: ExtraR) => { const v = lerDinheiro(e.valor); return v > 0 && v <= 1_000_000 ? r2(v) : 0; };
export const totalRascunho = (r: Rascunho) => r2(r.pecas.reduce((s, p) => s + linhaPeca(p).valor, 0) + r.extras.reduce((s, e) => s + valorExtra(e), 0));

/** Depois do cadastro: cria os materiais e serviços com o preço digitado e salva o orçamento. O total é recalculado no servidor. */
export async function importarRascunho(r: Rascunho, empresa: Empresa, pedras: Pedra[], servicos: Servico[], cliente?: { id: string; telefone: string | null }): Promise<string> {
  const pecas = r.pecas.filter((p) => linhaPeca(p).ok), extras = r.extras.filter((e) => valorExtra(e) > 0);
  if (!pecas.length && !extras.length) throw new Error('vazio');
  if (!pedras.length && empresa.ramo !== r.ramo) await supabase.from('empresas').update({ ramo: r.ramo }).eq('id', empresa.id);

  const nomeMat = (p: PecaR) => (p.mat.trim() || p.peca.trim() || 'Material').slice(0, 80);
  const usados = [...pedras.map((p) => ({ id: p.id, nome: p.nome, unidade: p.unidade as string, preco: Number(p.preco_m2) }))];
  const idPedra: string[] = [];
  for (const p of pecas) {
    const preco = lerDinheiro(p.preco);
    let m = usados.find((x) => x.nome.toLowerCase() === nomeMat(p).toLowerCase() && x.unidade === p.un && x.preco === preco);
    if (!m) {
      const { data, error } = await supabase.from('pedras').insert({ empresa_id: empresa.id, nome: nomeMat(p), tipo: '', unidade: p.un, preco_m2: preco }).select('id').single();
      if (error) throw error;
      m = { id: data.id as string, nome: nomeMat(p), unidade: p.un, preco };
      usados.push(m);
    }
    idPedra.push(m.id);
  }
  const servs = servicos.map((s) => ({ id: s.id, nome: s.nome, unidade: s.unidade as string, preco: Number(s.preco) }));
  const idServ: string[] = [];
  for (const e of extras) {
    const nome = (e.nome.trim() || 'Serviço').slice(0, 80), preco = valorExtra(e);
    let s = servs.find((x) => x.nome.toLowerCase() === nome.toLowerCase() && x.unidade === 'un' && x.preco === preco);
    if (!s) {
      const { data, error } = await supabase.from('servicos').insert({ empresa_id: empresa.id, nome, unidade: 'un', preco }).select('id').single();
      if (error) throw error;
      s = { id: data.id as string, nome, unidade: 'un', preco };
      servs.push(s);
    }
    idServ.push(s.id);
  }
  const { data: id, error } = await supabase.rpc('salvar_orcamento', { dados: {
    id: '', empresa_id: empresa.id, cliente_id: cliente?.id ?? '', cliente_nome: r.cliente.trim() || 'Cliente', cliente_telefone: cliente?.telefone ?? '',
    cond_pagamento: empresa.cond_pagamento ?? '', prazo_entrega: empresa.prazo_entrega ?? '', garantia: empresa.garantia ?? '',
    observacoes: '', desconto: 0, validade_dias: empresa.validade_dias,
    itens: [
      ...pecas.map((p, i) => ({ tipo: 'peca', descricao: p.peca.trim() || 'Peça', pedra_id: idPedra[i], comprimento_cm: p.un === 'un' ? '' : lerNumero(p.comp), largura_cm: p.un === 'm2' ? lerNumero(p.larg) : '', quantidade: lerNumero(p.qtd) })),
      ...extras.map((e, i) => ({ tipo: 'servico', descricao: e.nome.trim() || 'Serviço', servico_id: idServ[i], quantidade: 1 })),
    ],
  } });
  if (error) throw error;
  return id as string;
}
