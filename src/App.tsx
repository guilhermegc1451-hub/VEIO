import { Suspense, lazy, useEffect, useState } from 'react';
import type { EmailOtpType, Session } from '@supabase/supabase-js';
import { configurado, supabase } from './lib/supabase';
import { irPara, tokenPublico, useRota } from './lib/rota';
import { lerLinkPublico } from './lib/link';
import { useTema } from './lib/tema';
import { Splash } from './components/Splash';
import { Landing } from './pages/Landing';
import { Reembolso, Termos } from './pages/Legal';
import { Instalar } from './pages/Instalar';
import { ondeEstou } from './lib/instalar';
import { pixelPagina } from './lib/pixel';
import { contarVisita, naoContarVisita } from './lib/visitas';
import { AvisoCookies } from './components/AvisoCookies';

// A página de vendas vem no primeiro pacote; o resto só é baixado quando precisa.
const baixarAuth = () => import('./pages/Auth');
const baixarPainel = () => import('./pages/Painel');
const Auth = lazy(() => baixarAuth().then((m) => ({ default: m.Auth })));
const Comecar = lazy(() => import('./pages/Comecar').then((m) => ({ default: m.Comecar })));
const AreaLogada = lazy(baixarPainel);
const Publico = lazy(() => import('./pages/Publico').then((m) => ({ default: m.Publico })));
const PaginaEmpresa = lazy(() => import('./pages/PaginaEmpresa').then((m) => ({ default: m.PaginaEmpresa })));
const PublicoPorLink = lazy(() => import('./pages/Publico').then((m) => ({ default: m.PublicoPorLink })));
const Privacidade = lazy(() => import('./pages/Privacidade').then((m) => ({ default: m.Privacidade })));

// Quem nunca entrou neste aparelho não precisa esperar a abertura: vê a página na hora.
function visitanteNovo() {
  const p = new URLSearchParams(location.search);
  if (p.has('code') || p.has('token_hash') || p.has('error') || location.hash.includes('access_token')) return false;
  try { return !Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token')); } catch { return false; }
}

export function App() {
  const caminho = useRota();
  const publico = lerLinkPublico(caminho);
  const token = tokenPublico(caminho) ?? publico?.codigo ?? publico?.empresa ?? null;
  const [sessao, setSessao] = useState<Session | null>(null);
  const [novo] = useState(visitanteNovo);
  const [pronto, setPronto] = useState(novo);
  const [splashSaindo, setSplashSaindo] = useState(novo);
  const [splashFora, setSplashFora] = useState(novo);
  const [recuperacao, setRecuperacao] = useState(false);
  const [avisoLink, setAvisoLink] = useState('');
  useTema();

  useEffect(() => {
    const inicio = Date.now();
    if (!novo) baixarPainel().catch(() => {});
    const adiantar = setTimeout(() => { if (novo) baixarAuth().catch(() => {}); }, 2500);
    // Links dos e-mails (confirmar cadastro / trocar senha) chegam com token_hash.
    // Funciona mesmo abrindo o link em outro navegador ou no app do Gmail.
    const params = new URLSearchParams(location.search);
    const tokenHash = params.get('token_hash');
    const tipo = params.get('type');
    const tinhaCodigo = params.has('code');
    const tiposOk = ['recovery', 'email', 'signup', 'email_change', 'invite', 'magiclink'];
    const verificar: Promise<void> = tokenHash && tipo && tiposOk.includes(tipo)
      ? supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo as EmailOtpType }).then(({ error }) => {
          history.replaceState(null, '', tipo === 'recovery' ? '/entrar' : '/');
          if (error) setAvisoLink('Esse link expirou ou já foi usado. Peça um novo.');
          else if (tipo === 'recovery') setRecuperacao(true);
        })
      : Promise.resolve();
    verificar.then(() => supabase.auth.getSession()).then(({ data }) => {
      setSessao(data.session);
      if (tinhaCodigo && !data.session) setAvisoLink('Esse link expirou ou foi aberto em outro navegador. Peça um novo.');
      const resto = Math.max(0, 1200 - (Date.now() - inicio));
      setTimeout(() => { setPronto(true); setSplashSaindo(true); setTimeout(() => setSplashFora(true), 450); }, resto);
    });
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      setSessao(s);
      if (evento === 'PASSWORD_RECOVERY') setRecuperacao(true);
      if (evento === 'SIGNED_OUT') irPara('/', true);
    });
    if (location.search.includes('code=')) setTimeout(() => history.replaceState(null, '', location.pathname), 1500);
    return () => { clearTimeout(adiantar); data.subscription.unsubscribe(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Meta Pixel: só nas páginas de divulgação, sem login e com consentimento.
  useEffect(() => {
    if (!pronto || sessao || token) return;
    const marcar = () => pixelPagina(caminho);
    marcar();
    window.addEventListener('veio:cookies', marcar);
    return () => window.removeEventListener('veio:cookies', marcar);
  }, [pronto, sessao, token, caminho]);

  // Contador próprio de visitas: só o total do dia, sem identificar ninguém.
  useEffect(() => {
    if (sessao) naoContarVisita();
    else if (pronto && !token && !recuperacao && !avisoLink && ondeEstou() !== 'instalado') contarVisita(caminho);
  }, [pronto, sessao, token, recuperacao, avisoLink, caminho]);

  if (!configurado) {
    return (
      <main className="auth-form" style={{ minHeight: '100dvh' }}>
        <div className="auth-caixa"><h1>Falta configurar</h1><p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na Vercel.</p></div>
      </main>
    );
  }

  // Páginas abertas: link do cliente e política de privacidade (sem login).
  if (caminho === '/privacidade') return <Suspense fallback={null}><Privacidade /></Suspense>;
  if (caminho === '/termos') return <Termos />;
  if (caminho === '/reembolso') return <Reembolso />;
  if (caminho === '/instalar') return <Instalar />;
  if (token) return <Suspense fallback={null}>{publico?.codigo ? <PublicoPorLink empresa={publico.empresa} codigo={publico.codigo} /> : publico ? <PaginaEmpresa link={publico.empresa} /> : <Publico token={token} />}<AvisoCookies /></Suspense>;

  return (
    <>
      {pronto && <AvisoCookies />}
      {!splashFora && <Splash saindo={splashSaindo} />}
      <Suspense fallback={splashFora ? <div className="carregando-tela" role="status" aria-label="Carregando" /> : null}>
      {pronto && (!sessao && !recuperacao && !avisoLink && caminho === '/' && ondeEstou() !== 'instalado' ? (
        <Landing />
      ) : !sessao && !recuperacao && !avisoLink && caminho === '/comecar' ? (
        <Comecar />
      ) : !sessao || recuperacao ? (
        <Auth key={caminho === '/criar' ? 'criar' : 'entrar'} inicial={caminho === '/criar' ? 'criar' : 'entrar'} recuperacao={recuperacao} aviso={avisoLink} aoTrocarSenha={() => setTimeout(() => setRecuperacao(false), 1200)} />
      ) : (
        <AreaLogada key={sessao.user.id} />
      ))}
      </Suspense>
    </>
  );
}
