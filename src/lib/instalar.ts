import { lerLinkPublico } from './link';
/** Onde o VEIO está aberto e como guardar ele na tela do celular. */
interface EventoInstalar extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let evento: EventoInstalar | null = null;

export function ouvirInstalacao() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evento = e as EventoInstalar; window.dispatchEvent(new Event('veio:instalar')); });
  // Página do cliente (/o/...) não instala nada.
  if ('serviceWorker' in navigator && !location.pathname.startsWith('/o/') && !lerLinkPublico(location.pathname)) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  window.addEventListener('appinstalled', () => { evento = null; window.dispatchEvent(new Event('veio:instalar')); });
}
export const podeInstalar = () => evento !== null;
export async function instalar() {
  if (!evento) return false;
  const e = evento; evento = null;
  await e.prompt();
  return (await e.userChoice).outcome === 'accepted';
}

export type Lugar = 'instalado' | 'computador' | 'rede-android' | 'rede-iphone' | 'android' | 'iphone';
export function ondeEstou(): Lugar {
  const ua = navigator.userAgent;
  if (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) return 'instalado';
  const iphone = /iPhone|iPod|iPad/i.test(ua), android = /Android/i.test(ua);
  if (!iphone && !android) return 'computador';
  const rede = /Instagram|FBAN|FBAV|FB_IAB/i.test(ua); // navegador de dentro do Instagram ou do Facebook
  return iphone ? (rede ? 'rede-iphone' : 'iphone') : rede ? 'rede-android' : 'android';
}
