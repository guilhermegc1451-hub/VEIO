import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { configurado, supabase, urlLogo } from './lib/supabase';
import { irPara, lerTela, tokenPublico, useRota } from './lib/rota';
import { DadosProvider, diasDeTeste, iniciais, planoAtivo, useDados } from './lib/dados';
import { useTema } from './lib/tema';
import { Splash } from './components/Splash';
import { IcAjustes, IcClientes, IcInicio, IcLua, IcMais, IcOrcamentos, IcPedras, IcSol } from './components/Icones';
import { Auth } from './pages/Auth';
import { Inicio } from './pages/Inicio';
import { Orcamentos } from './pages/Orcamentos';
import { Editor } from './pages/Editor';
import { Ver } from './pages/Ver';
import { Clientes, ClienteDetalhe } from './pages/Clientes';
import { Catalogo } from './pages/Catalogo';
import { Ajustes } from './pages/Ajustes';
import { Publico } from './pages/Publico';

export const WHATSAPP_VENDAS = '5512997079233';

export function App() {
  const caminho = useRota();
  const token = tokenPublico(caminho);
  const [sessao, setSessao] = useState<Session | null>(null);
  const [pronto, setPronto] = useState(false);
  const [splashSaindo, setSplashSaindo] = useState(false);
  const [splashFora, setSplashFora] = useState(false);
  const [recuperacao, setRecuperacao] = useState(false);
  useTema();

  useEffect(() => {
    const inicio = Date.now();
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session);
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

  if (!configurado) {
    return (
      <main className="auth-form" style={{ minHeight: '100dvh' }}>
        <div className="auth-caixa"><h1>Falta configurar</h1><p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na Vercel.</p></div>
      </main>
    );
  }

  // Link do cliente: abre sem login e sem tela de carregamento do painel.
  if (token) return <Publico token={token} />;

  return (
    <>
      {!splashFora && <Splash saindo={splashSaindo} />}
      {pronto && (!sessao || recuperacao ? (
        <Auth recuperacao={recuperacao} aoTrocarSenha={() => setTimeout(() => setRecuperacao(false), 1200)} />
      ) : (
        <DadosProvider key={sessao.user.id}><Painel /></DadosProvider>
      ))}
    </>
  );
}

const MENU = [
  { href: '/inicio', rotulo: 'Início', Icone: IcInicio, telas: ['inicio'] },
  { href: '/orcamentos', rotulo: 'Orçamentos', Icone: IcOrcamentos, telas: ['orcamentos', 'novo', 'ver', 'editar'] },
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
  const { empresa, carregando, erro, recarregar } = useDados();
  const dias = diasDeTeste(empresa);
  const ativo = planoAtivo(empresa);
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
    default: pagina = <Inicio />;
  }
  const comFab = (tela.nome === 'inicio' || tela.nome === 'orcamentos') && ativo;
  const msgAssinar = `https://wa.me/${WHATSAPP_VENDAS}?text=${encodeURIComponent('Olá! Quero assinar o VEIO para a ' + (empresa?.nome ?? ''))}`;

  return (
    <div className="app">
      <nav className="lateral" aria-label="Menu principal">
        <img src="/logo-veio.png" alt="VEIO" width={104} height={33} className="logo-escura" />
        <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')} disabled={!ativo}><IcMais />Novo orçamento</button>
        {MENU.map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}><m.Icone />{m.rotulo}</Link>
        ))}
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
        <main className="conteudo" key={caminho}>
          {empresa && !ativo && (
            <div className="faixa-plano" role="status"><span>Seu período de teste acabou. Seus orçamentos continuam salvos.</span><a href={msgAssinar} target="_blank" rel="noopener noreferrer">Assinar agora</a></div>
          )}
          {empresa && ativo && dias !== null && dias <= 5 && (
            <div className="faixa-plano" role="status"><span>Faltam {dias} {dias === 1 ? 'dia' : 'dias'} do seu teste grátis.</span><a href={msgAssinar} target="_blank" rel="noopener noreferrer">Assinar</a></div>
          )}
          {pagina}
        </main>
      </div>

      {comFab && <button className="btn btn-primario fab" onClick={() => irPara('/orcamentos/novo')}><IcMais />Novo orçamento</button>}

      <nav className="nav-baixo" aria-label="Menu">
        {MENU.map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}><m.Icone />{m.rotulo}</Link>
        ))}
      </nav>
    </div>
  );
}
