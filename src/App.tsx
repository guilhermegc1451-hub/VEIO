import { useEffect, useState, type MouseEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { configurado, supabase } from './lib/supabase';
import { irPara, lerTela, useRota } from './lib/rota';
import { DadosProvider, diasDeTeste, planoAtivo, useDados } from './lib/dados';
import { Splash } from './components/Splash';
import { IcAjustes, IcMais, IcOrcamentos, IcPedras, IcServicos } from './components/Icones';
import { Auth } from './pages/Auth';
import { Orcamentos } from './pages/Orcamentos';
import { Editor } from './pages/Editor';
import { Ver } from './pages/Ver';
import { Pedras } from './pages/Pedras';
import { Servicos } from './pages/Servicos';
import { Ajustes } from './pages/Ajustes';

export const WHATSAPP_VENDAS = '5512997079233';

export function App() {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [pronto, setPronto] = useState(false);
  const [splashSaindo, setSplashSaindo] = useState(false);
  const [splashFora, setSplashFora] = useState(false);
  const [recuperacao, setRecuperacao] = useState(false);

  useEffect(() => {
    const inicio = Date.now();
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session);
      // Splash fica pelo menos 1,2s para a animação ser vista, sem atrasar demais.
      const resto = Math.max(0, 1200 - (Date.now() - inicio));
      setTimeout(() => { setPronto(true); setSplashSaindo(true); setTimeout(() => setSplashFora(true), 450); }, resto);
    });
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      setSessao(s);
      if (evento === 'PASSWORD_RECOVERY') setRecuperacao(true);
      if (evento === 'SIGNED_OUT') irPara('/', true);
    });
    // Limpa ?code= da URL depois do login por link (não deixa token no histórico).
    if (location.search.includes('code=')) setTimeout(() => history.replaceState(null, '', location.pathname), 1500);
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configurado) {
    return (
      <main className="auth-form" style={{ minHeight: '100dvh' }}>
        <div className="auth-caixa">
          <h1>Falta configurar</h1>
          <p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente da Vercel.</p>
        </div>
      </main>
    );
  }

  return (
    <>
      {!splashFora && <Splash saindo={splashSaindo} />}
      {pronto && (!sessao || recuperacao ? (
        <Auth recuperacao={recuperacao} aoTrocarSenha={() => setTimeout(() => setRecuperacao(false), 1200)} />
      ) : (
        <DadosProvider key={sessao.user.id}>
          <Painel />
        </DadosProvider>
      ))}
    </>
  );
}

const MENU = [
  { href: '/orcamentos', rotulo: 'Orçamentos', Icone: IcOrcamentos, telas: ['orcamentos', 'novo', 'ver', 'editar'] },
  { href: '/pedras', rotulo: 'Pedras', Icone: IcPedras, telas: ['pedras'] },
  { href: '/servicos', rotulo: 'Serviços', Icone: IcServicos, telas: ['servicos'] },
  { href: '/ajustes', rotulo: 'Ajustes', Icone: IcAjustes, telas: ['ajustes'] },
];

function Link({ href, children, ...rest }: { href: string; children: React.ReactNode; 'aria-current'?: 'page' | undefined }) {
  const clicar = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); irPara(href); };
  return <a href={href} onClick={clicar} {...rest}>{children}</a>;
}

function Painel() {
  const caminho = useRota();
  const tela = lerTela(caminho);
  const { empresa, carregando, erro, recarregar } = useDados();
  const dias = diasDeTeste(empresa);
  const ativo = planoAtivo(empresa);

  useEffect(() => { if (caminho === '/') irPara('/orcamentos', true); }, [caminho]);

  let pagina: React.ReactNode;
  if (carregando) pagina = <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>;
  else if (erro || !empresa) pagina = (
    <div className="vazio">
      <h3>Não foi possível carregar</h3>
      <p>Verifique sua internet e tente de novo.</p>
      <button className="btn btn-primario" onClick={() => recarregar()}>Tentar de novo</button>
    </div>
  );
  else switch (tela.nome) {
    case 'novo': pagina = <Editor />; break;
    case 'editar': pagina = <Editor id={tela.id} />; break;
    case 'ver': pagina = <Ver id={tela.id} />; break;
    case 'pedras': pagina = <Pedras />; break;
    case 'servicos': pagina = <Servicos />; break;
    case 'ajustes': pagina = <Ajustes />; break;
    default: pagina = <Orcamentos />;
  }

  return (
    <div className="app">
      <nav className="lateral" aria-label="Menu principal">
        <img src="/logo-veio.png" alt="VEIO" width={104} height={33} />
        <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')} disabled={!ativo}><IcMais />Novo orçamento</button>
        {MENU.map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}>
            <m.Icone />{m.rotulo}
          </Link>
        ))}
        <p className="rodape">{empresa?.nome}</p>
      </nav>

      <main className="conteudo" key={tela.nome + ('id' in tela ? tela.id : '')}>
        {empresa && !ativo && (
          <div className="faixa-plano" role="status">
            <span>Seu período de teste acabou. Seus orçamentos continuam salvos.</span>
            <a href={`https://wa.me/${WHATSAPP_VENDAS}?text=${encodeURIComponent('Olá! Quero assinar o VEIO para a ' + empresa.nome)}`} target="_blank" rel="noopener noreferrer">Assinar agora</a>
          </div>
        )}
        {empresa && ativo && dias !== null && dias <= 5 && (
          <div className="faixa-plano" role="status">
            <span>Faltam {dias} {dias === 1 ? 'dia' : 'dias'} do seu teste grátis.</span>
            <a href={`https://wa.me/${WHATSAPP_VENDAS}?text=${encodeURIComponent('Olá! Quero assinar o VEIO para a ' + empresa.nome)}`} target="_blank" rel="noopener noreferrer">Assinar</a>
          </div>
        )}
        {pagina}
      </main>

      {tela.nome === 'orcamentos' && ativo && (
        <button className="btn btn-primario fab" onClick={() => irPara('/orcamentos/novo')}><IcMais />Novo orçamento</button>
      )}

      <nav className="nav-baixo" aria-label="Menu">
        {MENU.map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}>
            <m.Icone />{m.rotulo}
          </Link>
        ))}
      </nav>
    </div>
  );
}
