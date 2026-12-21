import { useState } from 'react';
import { irPara } from '../lib/rota';

const CHAVE = 'veio:cookies';
export const cookiesRespondido = () => { try { return !!localStorage.getItem(CHAVE); } catch { return true; } };

// Essenciais (login, tema, preferências) sempre. Marketing (Meta Pixel nas páginas de divulgação) só se a pessoa aceitar.
export function AvisoCookies() {
  const [aberto, setAberto] = useState(() => !cookiesRespondido());
  if (!aberto) return null;
  const escolher = (marketing: boolean) => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ essenciais: true, marketing, em: new Date().toISOString() })); } catch { /* ignora */ }
    setAberto(false);
    window.dispatchEvent(new Event('veio:cookies'));
  };
  return (
    <aside className="aviso-cookies" role="region" aria-label="Aviso de cookies">
      <div className="ac-texto">
        <strong>Cookies</strong>
        <p>Usamos cookies essenciais para manter você conectado e lembrar suas preferências. Com a sua permissão, também usamos o pixel da Meta nesta página para medir nossos anúncios.</p>
      </div>
      <div className="ac-acoes">
        <a className="btn btn-fantasma" href="/privacidade" onClick={(e) => { e.preventDefault(); irPara('/privacidade'); }}>Saiba mais</a>
        <button className="btn btn-secundario" onClick={() => escolher(false)}>Só essenciais</button>
        <button className="btn btn-primario" onClick={() => escolher(true)}>Aceitar</button>
      </div>
    </aside>
  );
}
