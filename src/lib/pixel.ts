// Meta Pixel (anúncios do Facebook/Instagram). Só carrega com o consentimento do visitante
// e só nas páginas abertas de divulgação: nunca dentro do sistema nem nos links de orçamento dos clientes.
const PIXEL_ID = '1431992222101407';
const CHAVE = 'veio:cookies';
const PAGINAS = new Set(['/', '/entrar', '/criar']);

type Fbq = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; push: Fbq; loaded: boolean; version: string };
declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }

export function marketingAceito(): boolean {
  try { return JSON.parse(localStorage.getItem(CHAVE) ?? '{}').marketing === true; } catch { return false; }
}

function carregar() {
  if (window.fbq) return;
  const n = function (...a: unknown[]) { if (n.callMethod) n.callMethod(...a); else n.queue.push(a); } as Fbq;
  n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
  window.fbq = n; window._fbq = n;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  n('init', PIXEL_ID);
}

let ultima = '';
/** Registra a visita (PageView) numa página de divulgação, se o visitante aceitou. */
export function pixelPagina(caminho: string) {
  if (!PAGINAS.has(caminho) || !marketingAceito() || ultima === caminho) return;
  carregar();
  ultima = caminho;
  window.fbq?.('track', 'PageView');
}

/** Conversão: conta criada pelo formulário. */
export function pixelCadastro() {
  if (!marketingAceito()) return;
  carregar();
  window.fbq?.('track', 'CompleteRegistration');
}

/** Permite mudar a escolha depois (página de privacidade). */
export function reabrirEscolhaCookies() {
  try { localStorage.removeItem(CHAVE); } catch { /* ignora */ }
  location.reload();
}
