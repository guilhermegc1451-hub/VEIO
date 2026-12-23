// Conversa com a IA. Trocar de provedor é mudar só este arquivo (qualquer serviço compatível com a API da OpenAI).
import { TELAS, instrucoes, type Conta } from './guia.ts';

const URL_IA = 'https://api.groq.com/openai/v1/chat/completions';
const MODELOS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']; // cada um tem o seu limite gratuito: se um acabar, tenta o próximo

export interface Fala { autor: string; texto: string }
export interface Saida { resposta: string; chamar: boolean; tela: string | null }

/** Pedidos claros de atendimento humano ou de dinheiro nem passam pela IA. */
const DIRETO = /(falar|conversar|atendimento|chama\w*|quero)\b.{0,25}\b(pessoa|humano|atendente|algu[eé]m|guilherme|suporte)|reembols|estorn|cobr(ou|ado|aram|ança)\w*.{0,20}(errad|duas|dupl|indevid)|paguei.{0,40}(n[aã]o|nada)/i;
export const querPessoa = (t: string) => DIRETO.test(t);

/** Confere a resposta da IA antes de mostrar. Qualquer coisa fora do combinado vira null e a conversa vai para uma pessoa. */
export function conferir(bruto: string): Saida | null {
  let j: { resposta?: unknown; chamar_pessoa?: unknown; tela?: unknown };
  try { j = JSON.parse(bruto); } catch { return null; }
  if (!j || typeof j.resposta !== 'string') return null;
  const resposta = j.resposta.replace(/\*\*|__|`/g, '').replace(/\s*\[(novo|orcamentos|clientes|catalogo|servicos|acompanhamento|planos|instalar|sugestao|ajustes\/[a-z]+)\]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1800);
  if (!resposta) return null;
  const tela = typeof j.tela === 'string' ? j.tela.replace(/[[\]\s]/g, '') : '';
  return { resposta, chamar: j.chamar_pessoa === true, tela: (TELAS as readonly string[]).includes(tela) ? tela : null };
}

export async function perguntar(historico: Fala[], ramo: string | null, chave: string, buscar: typeof fetch = fetch, conta: Conta | null = null, tela: string | null = null): Promise<Saida | null> {
  if (!chave) return null;
  const messages = [
    { role: 'system', content: instrucoes(ramo, Date.now(), conta, tela) },
    ...historico.map((f) => ({ role: f.autor === 'cliente' ? 'user' : 'assistant', content: f.texto.slice(0, 1000) })),
  ];
  for (const model of MODELOS) {
    try {
      const r = await buscar(URL_IA, {
        method: 'POST',
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, temperature: 0.2, max_completion_tokens: 1600, reasoning_effort: 'medium', response_format: { type: 'json_object' } }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!r.ok) { console.error('ia recusou', model, r.status); if (r.status === 401) return null; continue; }
      const s = conferir((await r.json())?.choices?.[0]?.message?.content ?? '');
      if (s) return s;
      console.error('ia fora do formato', model);
    } catch (e) { console.error('ia falhou', model, e instanceof Error ? e.name : 'erro'); }
  }
  return null;
}
