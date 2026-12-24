/** Link do cliente: veioapp.com.br/<empresa>/<nome>-<código>. O código é sorteado no servidor e não muda. */
export const DOMINIO = 'veioapp.com.br';
const base = () => (location.host === `www.${DOMINIO}` ? `https://${DOMINIO}` : location.origin);
export const linkCurto = (empresa: { link: string }, o: { link_nome: string; link_codigo: string }) => `${DOMINIO}/${empresa.link}/${o.link_nome}-${o.link_codigo}`;
export const linkCliente = (empresa: { link: string }, o: { link_nome: string; link_codigo: string }) => `${base()}/${empresa.link}/${o.link_nome}-${o.link_codigo}`;
/** Enquanto digita: tira acento, espaço e símbolo. O servidor confere de novo. */
export const apelido = (t: string, digitando = false) => {
  const s = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40);
  return digitando ? s : s.replace(/-+$/, '');
};
/** Reconhece o endereço de um orçamento. As telas do app nunca terminam em "-" mais 8 letras. */
export function lerLinkCliente(caminho: string): { empresa: string; final: string } | null {
  const m = /^\/([a-z0-9-]{3,40})\/([a-z0-9-]{1,60}-[a-z0-9]{8})\/?$/i.exec(caminho);
  return m && !['orcamentos', 'clientes', 'ajustes', 'catalogo', 'obras'].includes(m[1].toLowerCase()) ? { empresa: m[1].toLowerCase(), final: m[2].toLowerCase() } : null;
}
