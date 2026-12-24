// VEIO · prévia dos links no WhatsApp e no Instagram: mostra o nome e a logo da empresa.
// Com código é um orçamento; sem código é a página da empresa. Usa só a chave pública e nunca mostra valor nem cliente.
const EMPRESA = /^[a-z0-9-]{3,40}$/, CODIGO = /^[a-km-np-z2-9]{8}$/;
const LOGO = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const meta = (html, prop, valor) => {
  const tag = `<meta ${prop.startsWith('og:') ? 'property' : 'name'}="${prop}" content="${esc(valor)}" />`;
  const re = new RegExp(`<meta (property|name)="${prop}" content="[^"]*"\\s*/?>`);
  return re.test(html) ? html.replace(re, () => tag) : html.replace('</head>', () => `    ${tag}\n  </head>`);
};

export default async function handler(req, res) {
  const empresa = String(req.query?.empresa || '').toLowerCase(), codigo = String(req.query?.codigo || '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').replace(/[^A-Za-z0-9.:-]/g, '');
  let html;
  try {
    const r = await fetch(`https://${host}/orcamento.html`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error('html');
    html = await r.text();
    if (!html.includes('id="root"')) throw new Error('html'); // só serve a página do próprio VEIO
  } catch { res.statusCode = 503; res.setHeader('Retry-After', '2'); res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end('Não foi possível abrir agora. Atualize a página.'); return; }

  const url = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/(rest|auth)\/v1\/?.*$/i, '').replace(/\/+$/, ''), chave = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!codigo) { // sem página no ar, não fala em orçamento pronto
    html = html.replace(/<title>[^<]*<\/title>/, '<title>VEIO</title>');
    html = meta(html, 'og:title', 'VEIO'); html = meta(html, 'og:description', 'Orçamento sob medida.');
  }
  if (EMPRESA.test(empresa) && (!codigo || CODIGO.test(codigo)) && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && chave) {
    try {
      const r = await fetch(`${url}/rest/v1/rpc/${codigo ? 'previa_link' : 'pagina_empresa'}`, {
        method: 'POST', headers: { apikey: chave, 'Content-Type': 'application/json' },
        body: JSON.stringify(codigo ? { p_empresa: empresa, p_codigo: codigo } : { p_link: empresa }), signal: AbortSignal.timeout(3000),
      });
      const d = r.ok ? await r.json() : null;
      if (d?.nome) {
        const nome = String(d.nome).slice(0, 80), titulo = codigo ? `Orçamento · ${nome}` : nome;
        if (!codigo) { html = meta(html, 'og:description', 'Peça seu orçamento pelo WhatsApp.'); html = meta(html, 'description', 'Peça seu orçamento pelo WhatsApp.'); }
        html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(titulo)}</title>`);
        html = meta(html, 'og:title', titulo);
        html = meta(html, 'og:site_name', nome);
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
