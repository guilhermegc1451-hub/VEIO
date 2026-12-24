// Contador próprio de visitas às páginas de divulgação. Soma 1 no total do dia e mais nada:
// sem cookies, sem guardar nada no aparelho e sem identificar a pessoa. Separado do pixel da Meta.
import { supabase } from './supabase';

const PAGINAS = new Set(['/', '/criar', '/comecar']);
const ENDERECOS = new Set(['veioapp.com.br', 'www.veioapp.com.br', 'veiomc.vercel.app']); // só o site de verdade conta, nunca as versões de teste
// Lido ao abrir, antes de o endereço mudar. Só importa se veio do Instagram/Facebook; o código do link não é enviado.
const daMeta = /[?&]fbclid=|[?&]utm_source=(ig|fb|instagram|facebook|meta)\b/i.test(location.search)
  || /^https?:\/\/([a-z0-9-]+\.)*(instagram|facebook)\.com(\/|$)/i.test(document.referrer);

let encerrado = false;
/** Quem já entrou na conta não é visita: não conta nem depois de sair. */
export function naoContarVisita() { encerrado = true; }

/** Conta no máximo uma vez a cada abertura do site. Recarregar a página não conta de novo. */
export function contarVisita(caminho: string) {
  if (encerrado || !PAGINAS.has(caminho)) return;
  encerrado = true;
  if (!ENDERECOS.has(location.hostname) || navigator.webdriver || /bot|crawl|spider|facebookexternalhit|preview|lighthouse/i.test(navigator.userAgent)) return;
  if ((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload') return;
  // Se falhar, o site segue normal.
  supabase.rpc('contar_visita', { p_meta: daMeta }).then(() => {}, () => {});
}
