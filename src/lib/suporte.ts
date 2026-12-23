import { useCallback, useEffect, useRef, useState } from 'react';
import { mensagemErro, supabase } from './supabase';

export interface MsgSuporte { id: number; autor: 'cliente' | 'ia' | 'dono' | 'sistema'; texto: string; tela: string | null; criado_em: string }
export interface Conversa { status: 'ia' | 'pessoa' | 'resolvida' | null; novas: number; mensagens: MsgSuporte[] }

/** Telas que a assistente pode indicar. O código vem do servidor; o que não estiver aqui não vira botão. */
export const TELAS_SUPORTE: Record<string, [caminho: string, rotulo: string]> = {
  novo: ['/orcamentos/novo', 'Fazer um orçamento'],
  orcamentos: ['/orcamentos', 'Abrir Orçamentos'],
  clientes: ['/clientes', 'Abrir Clientes'],
  catalogo: ['/catalogo', 'Abrir o Catálogo'],
  servicos: ['/servicos', 'Abrir Serviços'],
  acompanhamento: ['/acompanhamento', 'Abrir Acompanhamento'],
  sugestao: ['', 'Mandar minha sugestão'],
  planos: ['/planos', 'Ver os planos'],
  instalar: ['/ajustes/aplicativo', 'Instalar o app'],
  'ajustes/empresa': ['/ajustes/empresa', 'Abrir Sua empresa'],
  'ajustes/orcamentos': ['/ajustes/orcamentos', 'Abrir Padrões do orçamento'],
  'ajustes/cobranca': ['/ajustes/cobranca', 'Abrir Pix e avaliação'],
  'ajustes/aparencia': ['/ajustes/aparencia', 'Abrir Aparência'],
  'ajustes/conta': ['/ajustes/conta', 'Abrir Conta e segurança'],
};

export async function lerSuporte(marcarLida: boolean): Promise<Conversa | null> {
  const { data, error } = await supabase.rpc('suporte_minha', { p_ler: marcarLida });
  const c = data as Conversa | null;
  return error || !c || !Array.isArray(c.mensagens) ? null : c;
}

/** Manda a mensagem e espera a resposta. Devolve o texto do erro, ou null se deu certo. */
export async function enviarSuporte(texto: string): Promise<string | null> {
  const { error } = await supabase.functions.invoke('suporte', { body: { texto, pagina: location.pathname.slice(0, 80) } });
  if (!error) return null;
  let codigo = '';
  try { codigo = (await (error as { context?: Response }).context?.json())?.erro ?? ''; } catch { /* sem detalhes */ }
  if (codigo === 'LIMITE_SUPORTE') return 'Você mandou muitas mensagens hoje. Toque em “Falar com uma pessoa” e nossa equipe responde por aqui.';
  if (codigo === 'SESSAO') return 'Sua sessão expirou. Saia e entre de novo.';
  if (codigo === 'MENSAGEM_INVALIDA') return 'A mensagem ficou grande demais. Tente em partes menores.';
  return 'Não consegui enviar. Confira sua internet e tente de novo.';
}

export async function chamarPessoa(): Promise<string | null> {
  const { error } = await supabase.rpc('suporte_chamar');
  return error ? mensagemErro(error) : null;
}

export async function encerrarSuporte(): Promise<string | null> {
  const { error } = await supabase.rpc('suporte_encerrar');
  return error ? mensagemErro(error) : null;
}

/** Quantas respostas ainda não foram lidas. Só fica perguntando ao banco enquanto uma pessoa está atendendo. */
export function useSuporteNovas(aberto: boolean) {
  const [novas, setNovas] = useState(0);
  const atendendo = useRef(false);
  const ultima = useRef(0);
  const olhar = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    ultima.current = Date.now();
    const c = await lerSuporte(false);
    if (!c) return;
    atendendo.current = c.status === 'pessoa';
    setNovas(c.novas);
  }, []);
  useEffect(() => {
    if (aberto) { setNovas(0); return; }
    olhar();
    const relogio = setInterval(() => { if (atendendo.current) olhar(); }, 60_000);
    const voltou = () => { if (Date.now() - ultima.current > 30_000) olhar(); };
    document.addEventListener('visibilitychange', voltou);
    return () => { clearInterval(relogio); document.removeEventListener('visibilitychange', voltou); };
  }, [aberto, olhar]);
  return novas;
}
