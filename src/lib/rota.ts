import { useEffect, useState } from 'react';

// Roteador simples com URLs limpas (/orcamentos/123). A Vercel devolve o index.html para qualquer rota.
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
    return () => {
      window.removeEventListener('popstate', atualizar);
      window.removeEventListener('veio:rota', atualizar);
    };
  }, []);
  return caminho;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Tela =
  | { nome: 'orcamentos' }
  | { nome: 'novo' }
  | { nome: 'ver'; id: string }
  | { nome: 'editar'; id: string }
  | { nome: 'pedras' }
  | { nome: 'servicos' }
  | { nome: 'ajustes' };

export function lerTela(caminho: string): Tela {
  const p = caminho.split('/').filter(Boolean);
  if (p[0] === 'orcamentos' && p[1] === 'novo') return { nome: 'novo' };
  if (p[0] === 'orcamentos' && p[1] && UUID.test(p[1])) {
    return p[2] === 'editar' ? { nome: 'editar', id: p[1] } : { nome: 'ver', id: p[1] };
  }
  if (p[0] === 'pedras') return { nome: 'pedras' };
  if (p[0] === 'servicos') return { nome: 'servicos' };
  if (p[0] === 'ajustes') return { nome: 'ajustes' };
  return { nome: 'orcamentos' };
}
