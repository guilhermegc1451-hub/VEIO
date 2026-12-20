import { useState } from 'react';
import { irPara } from '../lib/rota';

const CHAVE = 'veio:cookies';
export const cookiesRespondido = () => { try { return !!localStorage.getItem(CHAVE); } catch { return true; } };

// O VEIO usa só cookies/armazenamento essenciais (login, tema, preferências). Sem propaganda nem rastreamento.
export function AvisoCookies() {
  const [aberto, setAberto] = useState(() => !cookiesRespondido());
  if (!aberto) return null;
  const ok = () => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ essenciais: true, em: new Date().toISOString() })); } catch { /* ignora */ }
    setAberto(false);
    window.dispatchEvent(new Event('veio:cookies'));
  };
  return (
    <aside className="aviso-cookies" role="region" aria-label="Aviso de cookies">
      <div className="ac-texto">
        <strong>Cookies</strong>
        <p>Usamos só cookies e armazenamento essenciais: manter você conectado e lembrar suas preferências. Nada de propaganda ou rastreamento.</p>
      </div>
      <div className="ac-acoes">
        <a className="btn btn-fantasma" href="/privacidade" onClick={(e) => { e.preventDefault(); irPara('/privacidade'); }}>Saiba mais</a>
        <button className="btn btn-primario" onClick={ok}>Entendi</button>
      </div>
    </aside>
  );
}
