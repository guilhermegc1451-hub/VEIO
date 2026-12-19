import { useEffect, useMemo, useState } from 'react';
import { supabase, type Orcamento, type Status } from '../lib/supabase';
import { data, moeda, STATUS } from '../lib/formato';
import { irPara } from '../lib/rota';
import { planoAtivo, useDados } from '../lib/dados';
import { Vazio } from '../components/UI';
import { IcBusca, IcMais, IcOrcamentos, IcPedras } from '../components/Icones';

const FILTROS: (Status | 'todos')[] = ['todos', 'rascunho', 'enviado', 'aprovado', 'producao', 'instalado', 'recusado'];

export function Orcamentos() {
  const { empresa, pedras } = useDados();
  const [lista, setLista] = useState<Orcamento[] | null>(null);
  const [erro, setErro] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Status | 'todos'>('todos');

  useEffect(() => {
    supabase
      .from('orcamentos')
      .select('id, empresa_id, numero, cliente_nome, cliente_telefone, status, observacoes, desconto, subtotal, total, validade_dias, criado_em, atualizado_em')
      .order('criado_em', { ascending: false })
      .limit(300)
      .then(({ data: d, error }) => {
        if (error) setErro(true);
        setLista((d ?? []) as Orcamento[]);
      });
  }, []);

  const filtrada = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return (lista ?? []).filter((o) =>
      (filtro === 'todos' || o.status === filtro) &&
      (!b || o.cliente_nome.toLowerCase().includes(b) || String(o.numero) === b.replace('#', '')),
    );
  }, [lista, busca, filtro]);

  const totalAprovado = (lista ?? []).filter((o) => ['aprovado', 'producao', 'instalado'].includes(o.status)).reduce((s, o) => s + Number(o.total), 0);

  return (
    <>
      <header className="topo entrar">
        <div>
          <h1>Orçamentos</h1>
          {lista && lista.length > 0 && <p className="sub">{lista.length} no total · {moeda(totalAprovado)} aprovados</p>}
        </div>
      </header>

      {lista === null ? (
        <div className="lista">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto" />)}</div>
      ) : erro ? (
        <Vazio icone={<IcOrcamentos />} titulo="Não foi possível carregar" texto="Verifique a internet e abra de novo." />
      ) : lista.length === 0 ? (
        pedras.length === 0 ? (
          <Vazio
            icone={<IcPedras />}
            titulo="Comece cadastrando suas pedras"
            texto="Coloque o preço do m² de cada pedra que você trabalha. Depois o VEIO calcula os orçamentos sozinho."
            acao={<button className="btn btn-primario" onClick={() => irPara('/pedras')}><IcMais />Cadastrar pedras</button>}
          />
        ) : (
          <Vazio
            icone={<IcOrcamentos />}
            titulo="Nenhum orçamento ainda"
            texto="Faça o primeiro agora. Leva menos de um minuto."
            acao={planoAtivo(empresa) ? <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')}><IcMais />Novo orçamento</button> : undefined}
          />
        )
      ) : (
        <>
          <div className="busca entrar-2">
            <IcBusca />
            <label className="sr-only" htmlFor="busca">Buscar orçamento</label>
            <input id="busca" className="entrada" type="search" placeholder="Buscar por cliente ou número" value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={80} />
          </div>
          <div className="chips entrar-2" role="group" aria-label="Filtrar por situação">
            {FILTROS.map((f) => (
              <button key={f} className="chip" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
                {f === 'todos' ? 'Todos' : STATUS[f].rotulo}
              </button>
            ))}
          </div>
          <div className="lista entrar-3">
            {filtrada.map((o) => (
              <button key={o.id} className="linha" onClick={() => irPara(`/orcamentos/${o.id}`)}>
                <span className="titulo">#{o.numero} · {o.cliente_nome}</span>
                <span className="valor">{moeda(o.total)}</span>
                <span className="meta">{data(o.criado_em)}</span>
                <span className={`selo ${STATUS[o.status].classe}`}>{STATUS[o.status].rotulo}</span>
              </button>
            ))}
            {filtrada.length === 0 && <p className="sub" style={{ textAlign: 'center', padding: 24, color: 'var(--ink-3)' }}>Nenhum orçamento encontrado.</p>}
          </div>
        </>
      )}
    </>
  );
}
