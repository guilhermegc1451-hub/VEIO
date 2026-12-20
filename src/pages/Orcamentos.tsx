import { useEffect, useMemo, useState } from 'react';
import { CAMPOS_ORC, supabase, type Orcamento, type Status } from '../lib/supabase';
import { moeda, STATUS } from '../lib/formato';
import { irPara } from '../lib/rota';
import { planoAtivo, useDados } from '../lib/dados';
import { Vazio } from '../components/UI';
import { LinhaOrcamento } from '../components/LinhaOrcamento';
import { IcBusca, IcMais, IcOrcamentos } from '../components/Icones';

const FILTROS: (Status | 'todos')[] = ['todos', 'rascunho', 'enviado', 'aprovado', 'producao', 'instalado', 'recusado'];

export function Orcamentos() {
  const { empresa } = useDados();
  const [lista, setLista] = useState<Orcamento[] | null>(null);
  const [erro, setErro] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Status | 'todos'>('todos');

  useEffect(() => {
    supabase.from('orcamentos').select(CAMPOS_ORC).order('criado_em', { ascending: false }).limit(500)
      .then(({ data: d, error }) => { if (error) setErro(true); setLista((d ?? []) as Orcamento[]); });
  }, []);

  const filtrada = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return (lista ?? []).filter((o) =>
      (filtro === 'todos' || o.status === filtro) &&
      (!b || o.cliente_nome.toLowerCase().includes(b) || String(o.numero) === b.replace('#', '')));
  }, [lista, busca, filtro]);

  const contagem = (f: Status | 'todos') => (lista ?? []).filter((o) => f === 'todos' || o.status === f).length;

  return (
    <>
      <header className="topo entrar">
        <div>
          <h1>Orçamentos</h1>
          {lista && lista.length > 0 && <p className="sub">{lista.length} no total · {moeda(filtrada.reduce((s, o) => s + Number(o.total), 0))} nesta lista</p>}
        </div>
      </header>
      {lista === null ? <div className="lista">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto" />)}</div>
        : erro ? <Vazio icone={<IcOrcamentos />} titulo="Não foi possível carregar" texto="Verifique a internet e abra de novo." />
        : lista.length === 0 ? (
          <Vazio icone={<IcOrcamentos />} titulo="Nenhum orçamento ainda" texto="Faça o primeiro agora. Leva menos de um minuto."
            acao={planoAtivo(empresa) ? <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')}><IcMais />Novo orçamento</button> : undefined} />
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
                  {f === 'todos' ? 'Todos' : STATUS[f].rotulo} <span style={{ opacity: 0.6 }}>{contagem(f)}</span>
                </button>
              ))}
            </div>
            <div className="lista entrar-3">
              {filtrada.map((o) => <LinhaOrcamento key={o.id} o={o} />)}
              {filtrada.length === 0 && <p className="sub" style={{ textAlign: 'center', padding: 24 }}>Nenhum orçamento encontrado.</p>}
            </div>
          </>
        )}
    </>
  );
}
