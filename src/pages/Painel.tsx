import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { supabase, urlLogo } from '../lib/supabase';
import { irPara, lerTela, useRota } from '../lib/rota';
import { DadosProvider, iniciais, planoAtivo, useDados } from '../lib/dados';
import { LANCAMENTO, LIMITE_GRATIS, PRECO, cartaoMostrado, emLancamento, reais, cartaoNaVez, mesAtual, situacao } from '../lib/planos';
import { useTema } from '../lib/tema';
import { IcAjuda, IcAjustes, IcCheckCirc, IcClientes, IcInicio, IcLua, IcMais, IcOrcamentos, IcPedras, IcSol } from '../components/Icones';
import { Inicio } from './Inicio';
import { Orcamentos } from './Orcamentos';
import { Editor } from './Editor';
import { Ver } from './Ver';
import { Clientes, ClienteDetalhe } from './Clientes';
import { Catalogo } from './Catalogo';
import { Ajustes } from './Ajustes';
import { Planos } from './Planos';
import { cookiesRespondido } from '../components/AvisoCookies';
import { Lateral, useComputador, type ItemMenu } from '../components/Lateral';
import { CartaoAssinar } from '../components/CartaoAssinar';
import { FolhaSugestao } from '../components/Sugestao';
import { FolhaSuporte } from '../components/Suporte';
import { apagarRascunho, guardarRascunho, importarRascunho, lerRascunho, limpar, totalRascunho } from '../lib/rascunho';
import { useAviso } from '../components/UI';
import { useSuporteNovas } from '../lib/suporte';
import { Sugestoes } from './Sugestoes';
import { Acompanhamento } from './Acompanhamento';

const WHATSAPP_VENDAS = '5512997079233';

// Tudo que só aparece depois do login fica neste pedaço, baixado separado da página de vendas.
export default function AreaLogada() {
  return <DadosProvider><Painel /></DadosProvider>;
}

const MENU: ItemMenu[] = [
  { href: '/inicio', rotulo: 'Início', Icone: IcInicio, telas: ['inicio'] },
  { href: '/orcamentos', rotulo: 'Orçamentos', Icone: IcOrcamentos, telas: ['orcamentos', 'novo', 'ver', 'editar'] },
  { href: '/acompanhamento', rotulo: 'Acompanhamento', Icone: IcCheckCirc, telas: ['acompanhamento'], soLateral: true },
  { href: '/clientes', rotulo: 'Clientes', Icone: IcClientes, telas: ['clientes', 'cliente'] },
  { href: '/catalogo', rotulo: 'Catálogo', Icone: IcPedras, telas: ['catalogo'] },
  { href: '/ajustes', rotulo: 'Ajustes', Icone: IcAjustes, telas: ['ajustes'] },
];

function Link({ href, children, ...rest }: { href: string; children: ReactNode; 'aria-current'?: 'page' | undefined; className?: string }) {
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
  const { empresa, pedras, servicos, carregando, erro, recarregar, usoMes, jaFez, jaMandou } = useDados();
  const avisar = useAviso();
  // Traz o orçamento que a pessoa montou antes de criar a conta (deste aparelho ou guardado no cadastro).
  const [trazendo, setTrazendo] = useState(false);
  const conferido = useRef(false);
  useEffect(() => {
    if (carregando || erro || !empresa || conferido.current) return;
    conferido.current = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const meta = data.session?.user.user_metadata ?? {};
      const local = lerRascunho();
      const r = local && totalRascunho(local) > 0 ? local : limpar(meta.orcamento);
      const feito = !!r && meta.orcamento_ok === r.id;
      if (r && !feito && totalRascunho(r) > 0 && planoAtivo(empresa)) {
        setTrazendo(true);
        apagarRascunho(); // antes de salvar, para duas abas não criarem dois
        try {
          const id = await importarRascunho(r, empresa, pedras, servicos);
          await supabase.auth.updateUser({ data: { orcamento: null, orcamento_ok: r.id } });
          await recarregar();
          cartaoMostrado(); // o convite para assinar espera: a pessoa ainda vai mandar o primeiro orçamento
          irPara(`/orcamentos/${id}`, true);
          avisar('Seu orçamento está pronto. Agora é só mandar.');
        } catch {
          guardarRascunho(r);
          avisar('Não deu para trazer seu orçamento agora. Atualize a página para tentar de novo.', true);
        }
        setTrazendo(false);
      } else {
        if (local) apagarRascunho();
        // Conta nova e vazia: em vez de uma tela parada, já abre o primeiro orçamento.
        if (!jaFez && !pedras.length && planoAtivo(empresa) && lerTela(location.pathname).nome === 'inicio') irPara('/orcamentos/novo', true);
        if (meta.orcamento) await supabase.auth.updateUser({ data: { orcamento: null } });
      }
    })();
  }, [carregando, erro, empresa, pedras, servicos, recarregar, avisar, jaFez]);
  const sit = situacao(empresa);
  const ativo = planoAtivo(empresa);
  const [cartao, setCartao] = useState<null | 'lembrete' | 'limite'>(null);
  const fecharCartao = useCallback(() => setCartao(null), []);
  // Aviso do fim do preço de lançamento: volta 2 dias depois de fechado.
  const [lancFechado, setLancFechado] = useState(() => { try { return Date.now() < Number(localStorage.getItem('veio:lancamento') || 0); } catch { return false; } });
  const fecharLanc = () => { try { localStorage.setItem('veio:lancamento', String(Date.now() + 2 * 86_400_000)); } catch { /* ignora */ } setLancFechado(true); };
  const [sugestao, setSugestao] = useState(false);
  const fecharSugestao = useCallback(() => setSugestao(false), []);
  useEffect(() => {
    const abrir = () => setSugestao(true);
    window.addEventListener('veio:sugestao', abrir);
    return () => window.removeEventListener('veio:sugestao', abrir);
  }, []);
  const [ajuda, setAjuda] = useState(false);
  const fecharAjuda = useCallback(() => setAjuda(false), []);
  const respostas = useSuporteNovas(ajuda);
  const computador = useComputador();
  const naoPaga = !!empresa && !sit.pago && sit.tipo !== 'bloqueado';
  // No teste, preço e convite para assinar esperam a pessoa mandar o primeiro orçamento (ou faltarem 5 dias).
  const oferecer = naoPaga && (jaMandou || sit.tipo !== 'teste' || (sit.diasTeste ?? 0) <= 5);

  // Card de assinatura: pelo menos 5 vezes por dia para quem não paga.
  // Não aparece no meio de um orçamento sendo digitado, na tela de planos nem antes do aviso de cookies.
  useEffect(() => {
    if (!oferecer) return;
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
  }, [oferecer, caminho]);

  // Bateu no limite do grátis em qualquer tela: abre o card na hora.
  useEffect(() => {
    const abrir = () => setCartao('limite');
    window.addEventListener('veio:assinar', abrir);
    return () => window.removeEventListener('veio:assinar', abrir);
  }, []);
  const logo = urlLogo(empresa?.logo_path);

  useEffect(() => { if (caminho === '/') irPara('/inicio', true); }, [caminho]);

  let pagina: ReactNode;
  if (carregando || trazendo) pagina = <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>;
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
    case 'ajustes': pagina = <Ajustes secao={tela.secao} />; break;
    case 'planos': pagina = <Planos />; break;
    case 'sugestoes': pagina = <Sugestoes />; break;
    case 'acompanhamento': pagina = <Acompanhamento />; break;
    default: pagina = <Inicio />;
  }
  const comFab = ((tela.nome === 'inicio' && jaFez) || tela.nome === 'orcamentos') && ativo;

  return (
    <div className="app">
      {computador && <Lateral menu={MENU} telaAtual={tela.nome} aoSugerir={() => setSugestao(true)} aoPedirAjuda={() => setAjuda(true)} respostas={respostas} />}

      <div>
        <header className="barra-topo">
          <div className="marca">
            {logo ? <img src={logo} alt="" /> : <span className="avatar" style={{ width: 32, height: 32, borderRadius: 9, fontSize: '0.75rem' }}>{iniciais(empresa?.nome ?? 'V')}</span>}
            <span>{empresa?.nome ?? 'VEIO'}</span>
          </div>
          <div className="barra-acoes">
            <button className="btn-ajuda" onClick={() => setAjuda(true)} aria-label={respostas ? `Ajuda, ${respostas} ${respostas === 1 ? 'resposta nova' : 'respostas novas'}` : 'Ajuda'}>
              <IcAjuda />Ajuda{respostas > 0 && <b aria-hidden="true">{respostas}</b>}
            </button>
            <BotaoTema />
          </div>
        </header>
        <main className="conteudo" key={tela.nome === 'ajustes' ? 'ajustes' : caminho} data-tela={tela.nome}>
          {empresa && sit.tipo === 'gratis' && usoMes >= LIMITE_GRATIS && tela.nome !== 'planos' && (
            <div className="faixa-plano" role="status"><span>Você usou os {LIMITE_GRATIS} orçamentos grátis de {mesAtual()}.</span><button onClick={() => setCartao('limite')}>Assinar agora</button></div>
          )}
          {empresa && sit.tipo === 'teste' && sit.diasTeste !== null && sit.diasTeste <= 5 && tela.nome !== 'planos' && (
            <div className="faixa-plano" role="status"><span>Faltam {sit.diasTeste} {sit.diasTeste === 1 ? 'dia' : 'dias'} do seu teste sem limite.</span><button onClick={() => irPara('/planos')}>Ver planos</button></div>
          )}
          {oferecer && emLancamento() && !lancFechado && tela.nome === 'inicio' && (
            <div className="lanc-aviso" role="status">
              <p><strong>O preço de lançamento acaba em {LANCAMENTO.ate}.</strong> Assine até lá: {reais(LANCAMENTO.mensal)}/mês nos {LANCAMENTO.meses} primeiros meses (depois {reais(PRECO.mensal)}) ou {reais(LANCAMENTO.vitalicio)} uma vez só (depois {reais(PRECO.vitalicio)}).</p>
              <div><button className="btn btn-primario btn-pequeno" onClick={() => irPara('/planos')}>Ver planos</button><button className="btn btn-fantasma btn-pequeno" onClick={fecharLanc}>Agora não</button></div>
            </div>
          )}
          {empresa && sit.tipo === 'bloqueado' && (
            <div className="faixa-plano" role="status"><span>Conta bloqueada. Seus orçamentos continuam salvos.</span><a href={`https://wa.me/${WHATSAPP_VENDAS}`} target="_blank" rel="noopener noreferrer">Falar com o suporte</a></div>
          )}
          {pagina}
        </main>
      </div>

      {comFab && <button className="btn btn-primario fab" onClick={() => irPara('/orcamentos/novo')}><IcMais />Novo orçamento</button>}

      {cartao && naoPaga && <CartaoAssinar motivo={cartao} fechar={fecharCartao} />}
      {ajuda && empresa && <FolhaSuporte fechar={fecharAjuda} />}
      {sugestao && empresa && <FolhaSugestao fechar={fecharSugestao} />}

      <nav className="nav-baixo" aria-label="Menu">
        {MENU.filter((m) => !m.soLateral).map((m) => (
          <Link key={m.href} href={m.href} aria-current={m.telas.includes(tela.nome) ? 'page' : undefined}><m.Icone />{m.rotulo}</Link>
        ))}
      </nav>
    </div>
  );
}
