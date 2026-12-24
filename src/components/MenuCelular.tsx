import { useEffect, useRef, type MouseEvent } from 'react';
import { irPara } from '../lib/rota';
import { useTema } from '../lib/tema';
import type { ItemMenu } from './Lateral';
import { Veios } from './Veios';
import { IcMais, IcX } from './Icones';

/** Menu do celular: abre pela barra de cima e ocupa a tela. Não há barra fixa embaixo. */
export function MenuCelular({ menu, telaAtual, empresa, plano, podeCriar, respostas, fechar, ajuda, sugerir }: {
  menu: ItemMenu[]; telaAtual: string; empresa: string; plano: string; podeCriar: boolean; respostas: number; fechar: () => void; ajuda: () => void; sugerir: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { efetivo, alternar } = useTema();
  const fecharRef = useRef(fechar); fecharRef.current = fechar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null, el = ref.current;
    el?.querySelector<HTMLElement>('button')?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fecharRef.current();
      if (e.key !== 'Tab' || !el) return;
      const f = el.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)'), p = f[0], u = f[f.length - 1];
      if (e.shiftKey && document.activeElement === p) { e.preventDefault(); u.focus(); } else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); p.focus(); }
    };
    const voltar = () => fecharRef.current();
    document.addEventListener('keydown', tecla); window.addEventListener('popstate', voltar); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla); window.removeEventListener('popstate', voltar); document.body.style.overflow = ''; antes?.focus(); };
  }, []);
  const ir = (href: string) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); fechar(); irPara(href); };
  return (
    <div className="menu-cel" role="dialog" aria-modal="true" aria-label="Menu" ref={ref}>
      <Veios variante={2} />
      <div className="mc-topo"><div><strong>{empresa}</strong><a href="/planos" onClick={ir('/planos')}>{plano}</a></div><button onClick={fechar} aria-label="Fechar menu"><IcX /></button></div>
      <nav aria-label="Telas">
        {menu.map((m) => <a key={m.href} href={m.href} onClick={ir(m.href)} aria-current={m.telas.includes(telaAtual) ? 'page' : undefined}>{m.rotulo}</a>)}
      </nav>
      <div className="mc-pe">
        {podeCriar && <a className="btn mc-novo" href="/orcamentos/novo" onClick={ir('/orcamentos/novo')}><IcMais />Novo orçamento</a>}
        <div>
          <button onClick={() => { fechar(); ajuda(); }}>Ajuda{respostas > 0 ? ` (${respostas})` : ''}</button>
          <button onClick={() => { fechar(); sugerir(); }}>Dar uma ideia</button>
          <button onClick={alternar}>{efetivo === 'escuro' ? 'Tema claro' : 'Tema escuro'}</button>
        </div>
      </div>
    </div>
  );
}
