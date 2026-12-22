import { useEffect, useState } from 'react';

export type Tema = 'claro' | 'escuro' | 'sistema';
const CHAVE = 'veio:tema';

function ler(): Tema {
  try { return (localStorage.getItem(CHAVE) as Tema) || 'sistema'; } catch { return 'sistema'; }
}
function resolver(t: Tema): 'claro' | 'escuro' {
  if (t !== 'sistema') return t;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}
export function aplicarTema(t: Tema = ler()) {
  const r = resolver(t);
  document.documentElement.dataset.tema = r;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', document.querySelector('.lp') ? '#1c1d21' : r === 'escuro' ? '#121316' : '#f3f2ee');
}
function salvar(t: Tema) {
  try { localStorage.setItem(CHAVE, t); } catch { /* navegação privada */ }
  aplicarTema(t);
  window.dispatchEvent(new Event('veio:tema'));
}

/** Todos os botões de tema ficam sincronizados. */
export function useTema() {
  const [tema, setTemaLocal] = useState<Tema>(ler);
  useEffect(() => {
    aplicarTema(tema);
    const sync = () => setTemaLocal(ler());
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sistema = () => { if (ler() === 'sistema') { aplicarTema('sistema'); sync(); } };
    window.addEventListener('veio:tema', sync);
    mq.addEventListener('change', sistema);
    return () => { window.removeEventListener('veio:tema', sync); mq.removeEventListener('change', sistema); };
  }, [tema]);
  const efetivo = resolver(tema);
  const setTema = (t: Tema) => { setTemaLocal(t); salvar(t); };
  return { tema, setTema, efetivo, alternar: () => setTema(efetivo === 'escuro' ? 'claro' : 'escuro') };
}
