/** Links públicos: veioapp.com.br/<empresa> (página da empresa) e veioapp.com.br/<empresa>/<código> (orçamento). */
export const DOMINIO = 'veioapp.com.br';
const base = () => (location.host === `www.${DOMINIO}` ? `https://${DOMINIO}` : location.origin);
export const linkCurto = (empresa: { link: string }, o: { link_codigo: string }) => `${DOMINIO}/${empresa.link}/${o.link_codigo}`;
export const linkCliente = (empresa: { link: string }, o: { link_codigo: string }) => `${base()}/${empresa.link}/${o.link_codigo}`;
export const linkEmpresa = (link: string) => `${base()}/${link}`;
/** Enquanto digita: tira acento, espaço e símbolo. O servidor confere de novo. */
export const apelido = (t: string, digitando = false) => {
  const s = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40);
  return digitando ? s : s.replace(/-+$/, '');
};
/** Endereços do próprio VEIO. A mesma lista está no banco (nenhuma empresa pode usar) e no vercel.json. */
export const TELAS = new Set(['inicio', 'orcamentos', 'orcamento', 'clientes', 'cliente', 'catalogo', 'pedras', 'materiais', 'servicos', 'ajustes', 'planos', 'sugestoes', 'acompanhamento', 'obras', 'obra', 'comecar', 'criar', 'entrar', 'instalar', 'termos', 'privacidade', 'reembolso', 'assets', 'telas', 'api', 'empresa', 'link']);
export type LinkPublico = { empresa: string; codigo?: string };
export function lerLinkPublico(caminho: string): LinkPublico | null {
  const m = /^\/([a-z0-9-]{3,40})(?:\/([a-km-np-z2-9]{8}))?\/?$/i.exec(caminho);
  if (!m || TELAS.has(m[1].toLowerCase())) return null;
  return { empresa: m[1].toLowerCase(), codigo: m[2]?.toLowerCase() };
}
