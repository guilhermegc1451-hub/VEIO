import { useEffect, useState } from 'react';

// Roteador simples com URLs limpas. A Vercel devolve o index.html para qualquer rota.
export function irPara(caminho: string, substituir = false) {
  if (caminho === location.pathname) return;
  if (substituir) history.replaceState(null, '', caminho);
  else history.pushState(null, '', caminho);
  window.dispatchEvent(new Event('veio:rota'));
  window.scrollTo({ top: 0 });
}

export function useRota() {
  const [caminho, setCaminho] = useState(location.pathname);
  useEffect(() => {
    const atualizar = () => setCaminho(location.pathname);
    window.addEventListener('popstate', atualizar);
    window.addEventListener('veio:rota', atualizar);
    return () => { window.removeEventListener('popstate', atualizar); window.removeEventListener('veio:rota', atualizar); };
  }, []);
  return caminho;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SECOES_AJUSTES = ['empresa', 'orcamentos', 'cobranca', 'plano', 'aparencia', 'aplicativo', 'conta'] as const;
export type SecaoAjustes = (typeof SECOES_AJUSTES)[number];

export type Tela =
  | { nome: 'inicio' } | { nome: 'orcamentos' } | { nome: 'novo'; cliente?: string }
  | { nome: 'ver'; id: string } | { nome: 'editar'; id: string }
  | { nome: 'clientes' } | { nome: 'cliente'; id: string }
  | { nome: 'catalogo'; aba: 'pedras' | 'servicos' } | { nome: 'ajustes'; secao?: SecaoAjustes } | { nome: 'planos' } | { nome: 'sugestoes' } | { nome: 'acompanhamento' } | { nome: 'reajuste' };

export function lerTela(caminho: string): Tela {
  const p = caminho.split('/').filter(Boolean);
  if (p[0] === 'orcamentos' && p[1] === 'novo') {
    const c = new URLSearchParams(location.search).get('cliente');
    return { nome: 'novo', cliente: c && UUID.test(c) ? c : undefined };
  }
  if (p[0] === 'orcamentos' && p[1] && UUID.test(p[1])) return p[2] === 'editar' ? { nome: 'editar', id: p[1] } : { nome: 'ver', id: p[1] };
  if (p[0] === 'orcamentos') return { nome: 'orcamentos' };
  if (p[0] === 'clientes' && p[1] && UUID.test(p[1])) return { nome: 'cliente', id: p[1] };
  if (p[0] === 'clientes') return { nome: 'clientes' };
  if (p[0] === 'catalogo' && p[1] === 'reajuste') return { nome: 'reajuste' };
  if (p[0] === 'catalogo' || p[0] === 'pedras' || p[0] === 'materiais') return { nome: 'catalogo', aba: 'pedras' };
  if (p[0] === 'servicos') return { nome: 'catalogo', aba: 'servicos' };
  if (p[0] === 'ajustes') return { nome: 'ajustes', secao: SECOES_AJUSTES.find((s) => s === p[1]) };
  if (p[0] === 'planos') return { nome: 'planos' };
  if (p[0] === 'sugestoes') return { nome: 'sugestoes' };
  if (p[0] === 'acompanhamento') return { nome: 'acompanhamento' };
  return { nome: 'inicio' };
}

/** Link público do cliente: /o/<código> */
export function tokenPublico(caminho: string): string | null {
  const p = caminho.split('/').filter(Boolean);
  return p[0] === 'o' && p[1] && UUID.test(p[1]) ? p[1] : null;
}
