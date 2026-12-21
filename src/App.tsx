import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import type { EmailOtpType, Session } from '@supabase/supabase-js';
import { configurado, supabase, urlLogo } from './lib/supabase';
import { irPara, lerTela, tokenPublico, useRota } from './lib/rota';
import { DadosProvider, iniciais, planoAtivo, useDados } from './lib/dados';
import { LIMITE_GRATIS, cartaoMostrado, cartaoNaVez, mesAtual, situacao } from './lib/planos';
import { useTema } from './lib/tema';
import { Splash } from './components/Splash';
import { IcAjustes, IcCheckCirc, IcClientes, IcInicio, IcLua, IcMais, IcOrcamentos, IcPedras, IcSol } from './components/Icones';
import { Auth } from './pages/Auth';
import { Landing } from './pages/Landing';
import { pixelPagina } from './lib/pixel';
import { Inicio } from './pages/Inicio';
import { Orcamentos } from './pages/Orcamentos';
import { Editor } from './pages/Editor';
import { Ver } from './pages/Ver';
import { Clientes, ClienteDetalhe } from './pages/Clientes';
import { Catalogo } from './pages/Catalogo';
import { Ajustes } from './pages/Ajustes';
import { Publico } from './pages/Publico';
import { Planos } from './pages/Planos';
import { Privacidade } from './pages/Privacidade';
import { Reembolso, Termos } from './pages/Legal';
import { AvisoCookies, cookiesRespondido } from './components/AvisoCookies';
import { CartaoAssinar } from './components/CartaoAssinar';
import { FolhaSugestao } from './components/Sugestao';
import { Sugestoes } from './pages/Sugestoes';
import { Acompanhamento } from './pages/Acompanhamento';

export const WHATSAPP_VENDAS = '5512997079233';

export function App() {
  const caminho = useRota();
  const token = tokenPublico(caminho);
  const [sessao, setSessao] = useState<Session | null>(null);
  const [pronto, setPronto] = useState(false);
  const [splashSaindo, setSplashSaindo] = useState(false);
  const [splashFora, setSplashFora] = useState(false);
  const [recuperacao, setRecuperacao] = useState(false);
  const [avisoLink, setAvisoLink] = useState('');
  useTema();

  useEffect(() => {
    const inicio = Date.now();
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
    return () => data.subscription.unsubscribe();
  }, []);

  // Meta Pixel: só nas páginas de divulgação, sem login e com consentimento.
  useEffect(() => {
    if (!pronto || sessao || token) return;
    const marcar = () => pixelPagina(caminho);
    marcar();
    window.addEventListener('veio:cookies', marcar);
    return () => window.removeEventListener('veio:cookies', marcar);
  }, [pronto, sessao, token, caminho]);

  if (!configurado) {
    return (
      <main className="auth-form" style={{ minHeight: '100dvh' }}>
        <div className="auth-caixa"><h1>Falta configurar</h1><p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na Vercel.</p></div>
      </main>
    );
  }

  // Páginas abertas: link do cliente e política de privacidade (sem login).
  if (caminho === '/privacidade') return <Privacidade />;
  if (caminho === '/termos') return <Termos />;
  if (caminho === '/reembolso') return <Reembolso />;
  if (token) return <><Publico token={token} /><AvisoCookies /></>;

  return (
    <>
      {pronto && <AvisoCookies />}
      {!splashFora && <Splash saindo={splashSaindo} />}
      {pronto && (!sessao && !recuperacao && !avisoLink && caminho === '/' ? (
        <Landing />
      ) : !sessao || recuperacao ? (
        <Auth key={caminho === '/criar' ? 'criar' : 'entrar'} inicial={caminho === '/criar' ? 'criar' : 'entrar'} recuperacao={recuperacao} aviso={avisoLink} aoTrocarSenha={() => setTimeout(() => setRecuperacao(false), 1200)} />
      ) : (
        <DadosProvider key={sessao.user.id}><Painel /></DadosProvider>
      ))}
    </>
  );
}

const MENU = [
  { href: '/inicio', rotulo: 'Início', Icone: IcInicio, telas: ['inicio'] },
  { href: '/orcamentos', rotulo: 'Orçamentos', Icone: IcOrcamentos, telas: ['orcamentos', 'novo', 'ver', 'editar'] },
  { href: '/acompanhamento', rotulo: 'Acompanhamento', Icone: IcCheckCirc, telas: ['acompanhamento'], soLateral: true },
  { href: '/clientes', rotulo: 'Clientes', Icone: IcClientes, telas: ['clientes', 'cliente'] },
  { href: '/catalogo', rotulo: 'Catálogo', Icone: IcPedras, telas: ['catalogo'] },
  { href: '/ajustes', rotulo: 'Ajustes', Icone: IcAjustes, telas: ['ajustes'] },
];

export function Link({ href, children, ...rest }: { href: string; children: ReactNode; 'aria-current'?: 'page' | undefined; className?: string }) {
  const clicar = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); irPara(href); };
  return <a href={href} onClick={clicar} {...rest}>{children}</a>;
}

function BotaoTema() {
  const { efetivo, alternar } = useTema();
  return (
    <button className="btn-icone" onClick={alternar} aria-label={efetivo === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}>
      {efetivo === 'escuro' ? <IcSol /> : <IcLua />}
    </button>
  );
}

function Painel() {
  const caminho = useRota();
  const tela = lerTela(caminho);
  const { empresa, carregando, erro, recarregar, usoMes } = useDados();
  const sit = situacao(empresa);
  const ativo = planoAtivo(empresa);
  const [cartao, setCartao] = useState<null | 'lembrete' | 'limite'>(null);
  const fecharCartao = useCallback(() => setCartao(null), []);
  const [sugestao, setSugestao] = useState(false);
  const fecharSugestao = useCallback(() => setSugestao(false), []);
  useEffect(() => {
    const abrir = () => setSugestao(true);
    window.addEventListener('veio:sugestao', abrir);
    return () => window.removeEventListener('veio:sugestao', abrir);
  }, []);
  const naoPaga = !!empresa && !sit.pago && sit.tipo !== 'bloqueado';

  // Card de assinatura: pelo menos 5 vezes por dia para quem não paga.
  // Não aparece no meio de um orçamento sendo digitado, na tela de planos nem antes do aviso de cookies.
  useEffect(() => {
    if (!naoPaga) return;
    const verificar = () => {
      if (document.visibilityState !== 'visible' || !cookiesRespondido()) return;
      const t = lerTela(location.pathname).nome;
      if (t === 'novo' || t === 'editar' || t === 'planos') return;
      if (cartaoNaVez()) { cartaoMostrado(); setCartao((c) => c ?? 'lembrete'); }
    };
    const primeira = setTimeout(verificar, 1800);
    const relogio = setInterval(verificar, 60_000);
    document.addEventListener('visibilitychange', verificar);
    window.addEventListener('veio:cookies', verificar);
    return () => { clearTimeout(primeira); clearInterval(relogio); document.removeEventListener('visibilitychange', verificar); window.removeEventListener('veio:cookies', verificar); };
  }, [naoPaga, caminho]);

  // Bateu no limite do grátis em qualquer tela: abre o card na hora.
  useEffect(() => {
    const abrir = () => setCartao('limite');
    window.addEventListener('veio:assinar', abrir);
    return () => window.removeEventListener('veio:assinar', abrir);
  }, []);
  const logo = urlLogo(empresa?.logo_path);

  useEffect(() => { if (caminho === '/') irPara('/inicio', true); }, [caminho]);

  let pagina: ReactNode;
  if (carregando) pagina = <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>;
  else if (erro || !empresa) pagina = (
    <div className="vazio">
      <h3>Não foi possível carregar</h3>
      <p>Verifique sua internet e tente de novo.</p>
      <button className="btn btn-primario" onClick={() => recarregar()}>Tentar de novo</button>
    </div>
  );
  else switch (tela.nome) {
    case 'orcamentos': pagina = <Orcamentos />; break;
    case 'novo': pagina = <Editor clienteId={tela.cliente} />; break;
    case 'editar': pagina = <Editor id={tela.id} />; break;
    case 'ver': pagina = <Ver id={tela.id} />; break;
    case 'clientes': pagina = <Clientes />; break;
    case 'cliente': pagina = <ClienteDetalhe id={tela.id} />; break;
    case 'catalogo': pagina = <Catalogo aba={tela.aba} />; break;
    case 'ajustes': pagina = <Ajustes />; break;
    case 'planos': pagina = <Planos />; break;
    case 'sugestoes': pagina = <Sugestoes />; break;
    case 'acompanhamento': pagina = <Acompanhamento />; break;
    default: pagina = <Inicio />;
  }
  const comFab = (tela.nome === 'inicio' || tela.nome === 'orcamentos') && ativo;

  return (
    <div className="app">
      <nav className="lateral" aria-label="Menu principal">
        <img src="/logo-veio.png" alt="VEIO" width={104} height={33} className="logo-escura" />
        <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')} disabled={!ativo}><IcMais />Novo orçamento</button>
        {MENU.map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}><m.Icone />{m.rotulo}</Link>
        ))}
        <button className="link link-sugestao" onClick={() => setSugestao(true)}>Enviar sugestão</button>
        <div className="rodape"><span>{empresa?.nome}</span><BotaoTema /></div>
      </nav>

      <div>
        <header className="barra-topo">
          <div className="marca">
            {logo ? <img src={logo} alt="" /> : <span className="avatar" style={{ width: 32, height: 32, borderRadius: 9, fontSize: '0.75rem' }}>{iniciais(empresa?.nome ?? 'V')}</span>}
            <span>{empresa?.nome ?? 'VEIO'}</span>
          </div>
          <BotaoTema />
        </header>
        <main className="conteudo" key={caminho} data-tela={tela.nome}>
          {empresa && sit.tipo === 'gratis' && usoMes >= LIMITE_GRATIS && tela.nome !== 'planos' && (
            <div className="faixa-plano" role="status"><span>Você usou os {LIMITE_GRATIS} orçamentos grátis de {mesAtual()}.</span><button onClick={() => setCartao('limite')}>Assinar agora</button></div>
          )}
          {empresa && sit.tipo === 'teste' && sit.diasTeste !== null && sit.diasTeste <= 5 && tela.nome !== 'planos' && (
            <div className="faixa-plano" role="status"><span>Faltam {sit.diasTeste} {sit.diasTeste === 1 ? 'dia' : 'dias'} do seu teste sem limite.</span><button onClick={() => irPara('/planos')}>Ver planos</button></div>
          )}
          {empresa && sit.tipo === 'bloqueado' && (
            <div className="faixa-plano" role="status"><span>Conta bloqueada. Seus orçamentos continuam salvos.</span><a href={`https://wa.me/${WHATSAPP_VENDAS}`} target="_blank" rel="noopener noreferrer">Falar com o suporte</a></div>
          )}
          {pagina}
        </main>
      </div>

      {comFab && <button className="btn btn-primario fab" onClick={() => irPara('/orcamentos/novo')}><IcMais />Novo orçamento</button>}

      {cartao && naoPaga && <CartaoAssinar motivo={cartao} fechar={fecharCartao} />}
      {sugestao && empresa && <FolhaSugestao fechar={fecharSugestao} />}

      <nav className="nav-baixo" aria-label="Menu">
        {MENU.filter((m) => !('soLateral' in m)).map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}><m.Icone />{m.rotulo}</Link>
        ))}
      </nav>
    </div>
  );
}
