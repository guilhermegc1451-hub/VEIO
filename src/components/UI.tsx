import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react';
import { IcAlerta, IcOk, IcOlho, IcOlhoFechado, IcX } from './Icones';
import { avaliarSenha } from '../lib/formato';

/* ---------- Campo com rótulo visível e erro perto do campo ---------- */
interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  rotulo: string;
  erro?: string;
  ajuda?: string;
}
export function Campo({ rotulo, erro, ajuda, id, ...rest }: CampoProps) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <div className="campo">
      <label htmlFor={cid}>{rotulo}</label>
      <input id={cid} className="entrada" aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${cid}-erro` : ajuda ? `${cid}-ajuda` : undefined} {...rest} />
      {erro ? (
        <span id={`${cid}-erro`} className="erro" role="alert"><IcAlerta width={14} height={14} />{erro}</span>
      ) : ajuda ? (
        <span id={`${cid}-ajuda`} className="ajuda">{ajuda}</span>
      ) : null}
    </div>
  );
}

/* ---------- Senha com mostrar/esconder e medidor de força ---------- */
export function CampoSenha({ rotulo, valor, mudar, erro, mostrarForca, autoComplete }: {
  rotulo: string; valor: string; mudar: (v: string) => void; erro?: string; mostrarForca?: boolean; autoComplete: string;
}) {
  const [ver, setVer] = useState(false);
  const id = useId();
  const f = avaliarSenha(valor);
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="senha-wrap">
        <input
          id={id} className="entrada" type={ver ? 'text' : 'password'} value={valor}
          onChange={(e) => mudar(e.target.value)} autoComplete={autoComplete} maxLength={72} required
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${id}-erro` : undefined}
        />
        <button type="button" className="btn-icone" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>
          {ver ? <IcOlhoFechado /> : <IcOlho />}
        </button>
      </div>
      {erro && <span id={`${id}-erro`} className="erro" role="alert"><IcAlerta width={14} height={14} />{erro}</span>}
      {mostrarForca && valor.length > 0 && (
        <>
          <div className="forca" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < f.pontos ? 'on' : ''} />)}
          </div>
          <ul className="regras">
            {f.regras.map((r) => (
              <li key={r.texto} className={r.ok ? 'ok' : ''}>
                {r.ok ? <IcOk /> : <IcX />}<span>{r.texto}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/* ---------- Botão com carregamento ---------- */
export function Botao({ carregando, children, className = 'btn btn-primario', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { carregando?: boolean }) {
  return (
    <button className={className} disabled={carregando || rest.disabled} aria-busy={carregando || undefined} {...rest}>
      {carregando ? <span className="girando" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/* ---------- Folha (modal) acessível ---------- */
export function Folha({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const tid = useId();
  // Guarda a função mais recente sem reiniciar o efeito: antes, cada letra digitada
  // recriava a função, o efeito rodava de novo e o foco pulava para fora do campo.
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const el = ref.current;
    // [data-foco]: a folha escolhe onde começar (no chat, a conversa, para o teclado do celular não abrir sozinho).
    (el?.querySelector<HTMLElement>('[data-foco]') ?? el?.querySelector<HTMLElement>('input, select, textarea, button:not([data-fechar])'))?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fecharRef.current();
      if (e.key === 'Tab' && el) {
        const f = el.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]');
        if (!f.length) return;
        const primeiro = f[0], ultimo = f[f.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      }
    };
    document.addEventListener('keydown', tecla);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = ''; anterior?.focus(); };
  }, []);
  return (
    <div className="fundo" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div className="folha" role="dialog" aria-modal="true" aria-labelledby={tid} ref={ref}>
        <div className="folha-cab">
          <h2 id={tid}>{titulo}</h2>
          <button className="btn-icone" data-fechar onClick={fechar} aria-label="Fechar"><IcX /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Avisos (toast) ---------- */
type Aviso = { id: number; texto: string; erro?: boolean };
const AvisoCtx = createContext<(texto: string, erro?: boolean) => void>(() => {});
export const useAviso = () => useContext(AvisoCtx);
export function Avisos({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Aviso[]>([]);
  const avisar = useCallback((texto: string, erro?: boolean) => {
    const id = Date.now() + Math.random();
    setLista((l) => [...l.slice(-2), { id, texto, erro }]);
    setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), erro ? 5000 : 3000);
  }, []);
  return (
    <AvisoCtx.Provider value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {lista.map((a) => (
          <div key={a.id} className={`aviso${a.erro ? ' erro' : ''}`}>
            {a.erro ? <IcAlerta /> : <IcOk />}{a.texto}
          </div>
        ))}
      </div>
    </AvisoCtx.Provider>
  );
}

/* ---------- Estado vazio ---------- */
export function Vazio({ icone, titulo, texto, acao }: { icone: ReactNode; titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="vazio entrar">
      <div className="icone-vazio">{icone}</div>
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {acao}
    </div>
  );
}
