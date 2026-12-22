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
        <p><strong>Cookies.</strong> Usamos os essenciais para o site funcionar e, se você aceitar, o pixel da Meta para medir nossos anúncios. <a href="/privacidade" onClick={(e) => { e.preventDefault(); irPara('/privacidade'); }}>Saiba mais</a></p>
      </div>
      <div className="ac-acoes">
        <button className="btn btn-secundario" onClick={() => escolher(false)}>Só essenciais</button>
        <button className="btn btn-primario" onClick={() => escolher(true)}>Aceitar</button>
      </div>
    </aside>
  );
}
