import { useEffect, useMemo, useState } from 'react';
import { CAMPOS_ORC, supabase, type Orcamento } from '../lib/supabase';
import { moeda } from '../lib/formato';
import { irPara } from '../lib/rota';
import { planoAtivo, useDados } from '../lib/dados';
import { LIMITE_GRATIS, mesAtual, situacao } from '../lib/planos';
import { g, vocab } from '../lib/ramos';
import { listarAcompanhamento } from '../lib/acompanhamento';
import { Vazio } from '../components/UI';
import { Veios } from '../components/Veios';
import { LinhaOrcamento } from '../components/LinhaOrcamento';
import { IcMais, IcPedras, IcServicos } from '../components/Icones';

const APROVADOS = ['aprovado', 'producao', 'instalado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export function Inicio() {
  const { empresa, pedras, servicos, usoMes, admin, sugestoesNovas } = useDados();
  const sit = situacao(empresa);
  const [orcs, setOrcs] = useState<Orcamento[] | null>(null);
  const [pagos, setPagos] = useState<{ orcamento_id: string; valor: number; pago_em: string }[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from('orcamentos').select(CAMPOS_ORC).order('criado_em', { ascending: false }).limit(500),
      supabase.from('pagamentos').select('orcamento_id, valor, pago_em').limit(2000),
    ]).then(([o, p]) => {
      setOrcs((o.data ?? []) as Orcamento[]);
      setPagos(((p.data ?? []) as { orcamento_id: string; valor: number; pago_em: string }[]).map((x) => ({ ...x, valor: Number(x.valor) })));
    });
  }, []);

  const r = useMemo(() => {
    const agora = new Date();
    const doMes = (iso: string) => { const d = new Date(iso); return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear(); };
    const lista = orcs ?? [];
    const mes = lista.filter((o) => doMes(o.criado_em));
    const enviadosMes = mes.filter((o) => o.status !== 'rascunho');
    const aprovMes = mes.filter((o) => APROVADOS.includes(o.status));
    const pagoPor = new Map<string, number>();
    pagos.forEach((p) => pagoPor.set(p.orcamento_id, (pagoPor.get(p.orcamento_id) ?? 0) + p.valor));
    const aReceber = lista.filter((o) => APROVADOS.includes(o.status))
      .reduce((s, o) => s + Math.max(Number(o.total) - (pagoPor.get(o.id) ?? 0), 0), 0);
    const atencao = lista.filter((o) =>
      (o.negociar_em && (o.status === 'enviado' || o.status === 'rascunho')) ||
      (o.aprovado_em && o.status === 'aprovado') ||
      (o.visto_em && o.status === 'enviado') ||
      (APROVADOS.includes(o.status) && Number(o.total) - (pagoPor.get(o.id) ?? 0) > 0.009 && o.status === 'instalado'),
    ).slice(0, 5);
    return {
      orcadoMes: mes.reduce((s, o) => s + Number(o.total), 0),
      aprovadoMes: aprovMes.reduce((s, o) => s + Number(o.total), 0),
      qtdMes: mes.length,
      taxa: enviadosMes.length ? Math.round((aprovMes.length / enviadosMes.length) * 100) : 0,
      recebidoMes: pagos.filter((p) => doMes(p.pago_em + 'T12:00:00')).reduce((s, p) => s + p.valor, 0),
      ticket: aprovMes.length ? aprovMes.reduce((s, o) => s + Number(o.total), 0) / aprovMes.length : 0,
      aReceber,
      abertos: lista.filter((o) => o.visto_em && o.status === 'enviado').length,
      rascunhos: lista.filter((o) => o.status === 'rascunho').length,
      recentes: lista.slice(0, 5),
      atencao, pagoPor,
      acomp: listarAcompanhamento(lista, pagoPor),
    };
  }, [orcs, pagos]);

  const semCatalogo = pedras.length === 0;

  return (
    <>
      <header className="topo entrar">
        <div>
          <p className="sobrancelha">{saudacao()}</p>
          <h1>{empresa?.nome}</h1>
        </div>
      </header>

      {semCatalogo ? (
        <div className="cartao entrar-2">
          <Vazio icone={<IcPedras />} titulo="Vamos começar pelo catálogo"
            texto={`Cadastre ${g(vocab(empresa?.ramo), 'seus', 'suas')} ${vocab(empresa?.ramo).materiais.toLowerCase()} com o preço (por m², metro ou unidade) e os serviços (${vocab(empresa?.ramo).exServicos}…). Depois o VEIO calcula tudo sozinho.`}
            acao={<div className="acoes-2" style={{ width: '100%', maxWidth: 380 }}>
              <button className="btn btn-primario" onClick={() => irPara('/catalogo')}><IcPedras />{vocab(empresa?.ramo).materiais}</button>
              <button className="btn btn-secundario" onClick={() => irPara('/servicos')}><IcServicos />Serviços{servicos.length ? ` (${servicos.length})` : ''}</button>
            </div>} />
        </div>
      ) : (
        <>
          <section className="heroi entrar-2" aria-label="Resumo do mês">
            <Veios />
            <p className="sobrancelha">Aprovado em {MESES[new Date().getMonth()]}</p>
            <p className="grande">{orcs ? moeda(r.aprovadoMes) : '—'}</p>
            <p className="sub-heroi">de {moeda(r.orcadoMes)} orçados no mês</p>
            <div className="linha-heroi">
              <div><strong>{r.qtdMes}</strong><span>orçamentos</span></div>
              <div><strong>{r.taxa}%</strong><span>fechamento</span></div>
              <div><strong>{moeda(r.recebidoMes).replace(',00', '')}</strong><span>recebido</span></div>
            </div>
          </section>

          <div className="stats entrar-3" style={{ marginTop: 12 }}>
            <div className="stat"><span className="v">{moeda(r.aReceber)}</span><span className="r">a receber</span></div>
            <div className="stat"><span className="v">{moeda(r.ticket)}</span><span className="r">ticket médio</span></div>
            <div className="stat"><span className="v">{r.abertos}</span><span className="r">clientes abriram e não responderam</span></div>
            <div className="stat"><span className="v">{r.rascunhos}</span><span className="r">rascunhos para enviar</span></div>
          </div>

          {sit.tipo === 'gratis' && (
            <button className="uso-gratis entrar-3" onClick={() => irPara('/planos')}>
              <div><strong>Plano grátis</strong><span>{Math.min(usoMes, LIMITE_GRATIS)} de {LIMITE_GRATIS} orçamentos usados em {mesAtual()}</span></div>
              <div className="ca-uso-barra" aria-hidden="true">{Array.from({ length: LIMITE_GRATIS }, (_, i) => <span key={i} className={i < usoMes ? 'on' : ''} />)}</div>
              <span className="uso-link">Ver planos</span>
            </button>
          )}

          {r.acomp.retomar.length + r.acomp.cobrar.length + r.acomp.avaliar.length > 0 && (
            <section className="acomp-resumo entrar-3" aria-labelledby="t-acomp">
              <div className="secao-cab"><h2 className="rotulo" id="t-acomp">Para fazer hoje</h2></div>
              <div className="acomp-grade">
                {([['retomar', 'para retomar', r.acomp.retomar.length], ['cobrar', 'para cobrar', r.acomp.cobrar.length], ['avaliar', 'pedir avaliação', r.acomp.avaliar.length]] as const).map(([id, rot, qtd]) => (
                  <button key={id} className={`stat acomp-stat${qtd ? ' tem' : ''}`} onClick={() => irPara(`/acompanhamento?aba=${id}`)}>
                    <span className="v">{qtd}</span><span className="r">{rot}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {r.atencao.length > 0 && (
            <section className="secao entrar-4" aria-labelledby="t-atencao">
              <div className="secao-cab"><h2 className="rotulo" id="t-atencao">Precisa de atenção</h2></div>
              <div className="lista">{r.atencao.map((o) => <LinhaOrcamento key={o.id} o={o} saldo={APROVADOS.includes(o.status) ? Number(o.total) - (r.pagoPor.get(o.id) ?? 0) : undefined} />)}</div>
            </section>
          )}

          <section className="secao entrar-4" aria-labelledby="t-recentes">
            <div className="secao-cab">
              <h2 className="rotulo" id="t-recentes">Últimos orçamentos</h2>
              {r.recentes.length > 0 && <button className="link" onClick={() => irPara('/orcamentos')}>Ver todos</button>}
            </div>
            {orcs === null ? <div className="lista">{[0, 1].map((i) => <div key={i} className="esqueleto" />)}</div>
              : r.recentes.length === 0 ? (
                <div className="cartao" style={{ textAlign: 'center', padding: 28, display: 'grid', gap: 12, justifyItems: 'center' }}>
                  <p style={{ color: 'var(--ink-2)' }}>Nenhum orçamento ainda. O primeiro leva menos de um minuto.</p>
                  {planoAtivo(empresa) && <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')}><IcMais />Fazer orçamento</button>}
                </div>
              ) : <div className="lista">{r.recentes.map((o) => <LinhaOrcamento key={o.id} o={o} />)}</div>}
          </section>
        </>
      )}

      {admin && sugestoesNovas > 0 && (
        <button className="uso-gratis entrar-4" onClick={() => irPara('/sugestoes')}>
          <div><strong>{sugestoesNovas} {sugestoesNovas === 1 ? 'sugestão nova' : 'sugestões novas'}</strong><span>Clientes mandaram ideias para o VEIO</span></div>
          <span className="uso-link">Ver</span>
        </button>
      )}
      <button className="sug-convite entrar-4" onClick={() => window.dispatchEvent(new Event('veio:sugestao'))}>
        <span>Tem uma ideia para o VEIO? <strong>Conte para a gente</strong></span>
      </button>
    </>
  );
}
