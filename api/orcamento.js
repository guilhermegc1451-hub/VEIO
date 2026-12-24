// VEIO · prévia do link do orçamento no WhatsApp: mostra o nome e a logo da empresa que mandou.
// Usa só a chave pública. A função previa_link não devolve valor nem nome do cliente.
const EMPRESA = /^[a-z0-9-]{3,40}$/, FINAL = /^[a-z0-9-]{1,60}-[a-z0-9]{8}$/;
const LOGO = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const meta = (html, prop, valor) => {
  const tag = `<meta ${prop.startsWith('og:') ? 'property' : 'name'}="${prop}" content="${esc(valor)}" />`;
  const re = new RegExp(`<meta (property|name)="${prop}" content="[^"]*"\\s*/?>`);
  return re.test(html) ? html.replace(re, () => tag) : html.replace('</head>', () => `    ${tag}\n  </head>`);
};

export default async function handler(req, res) {
  const empresa = String(req.query?.empresa || '').toLowerCase(), final = String(req.query?.final || '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').replace(/[^A-Za-z0-9.:-]/g, '');
  let html;
  try {
    const r = await fetch(`https://${host}/orcamento.html`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error('html');
    html = await r.text();
  } catch { res.statusCode = 503; res.setHeader('Retry-After', '2'); res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end('Não foi possível abrir agora. Atualize a página.'); return; }

  const url = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/(rest|auth)\/v1\/?.*$/i, '').replace(/\/+$/, ''), chave = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (EMPRESA.test(empresa) && FINAL.test(final) && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && chave) {
    try {
      const r = await fetch(`${url}/rest/v1/rpc/previa_link`, {
        method: 'POST', headers: { apikey: chave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_empresa: empresa, p_final: final }), signal: AbortSignal.timeout(3000),
      });
      const d = r.ok ? await r.json() : null;
      if (d?.nome) {
        const titulo = `Orçamento · ${String(d.nome).slice(0, 80)}`;
        html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(titulo)}</title>`);
        html = meta(html, 'og:title', titulo);
        html = meta(html, 'og:site_name', String(d.nome).slice(0, 80));
        if (d.logo_path && LOGO.test(d.logo_path)) html = meta(html, 'og:image', `${url}/storage/v1/object/public/logos/${d.logo_path}`);
      }
    } catch { /* sem prévia personalizada: abre do mesmo jeito */ }
  }
  html = meta(html, 'twitter:card', 'summary');
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(html);
}
