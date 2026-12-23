import { useCallback, useEffect, useMemo, useState } from 'react';
import { buscarTudo, CAMPOS_ORC, mensagemErro, supabase, type Cliente, type Orcamento } from '../lib/supabase';
import { formatarTelefone, linkWhatsApp, moeda, semAcento, soDigitos, telefoneValido } from '../lib/formato';
import { irPara } from '../lib/rota';
import { iniciais, planoAtivo, useDados } from '../lib/dados';
import { Botao, Campo, Folha, Vazio, useAviso } from '../components/UI';
import { LinhaOrcamento } from '../components/LinhaOrcamento';
import { IcBusca, IcClientes, IcEditar, IcEnviar, IcMais, IcVoltar } from '../components/Icones';

const APROVADOS = ['aprovado', 'producao', 'instalado'];
type ResumoOrc = Pick<Orcamento, 'cliente_id' | 'total' | 'status' | 'criado_em'>;
const POR_VEZ = 100;

export function Clientes() {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [orcs, setOrcs] = useState<ResumoOrc[]>([]);
  const [busca, setBusca] = useState('');
  const [mostrar, setMostrar] = useState(POR_VEZ);
  useEffect(() => { setMostrar(POR_VEZ); }, [busca]);

  useEffect(() => {
    Promise.all([
      buscarTudo<Cliente>((de, ate) => supabase.from('clientes').select('id, empresa_id, nome, telefone, criado_em').order('nome').order('id').range(de, ate)),
      buscarTudo<ResumoOrc>((de, ate) => supabase.from('orcamentos').select('cliente_id, total, status, criado_em').order('id').range(de, ate)),
    ]).then(([c, o]) => { setClientes(c.data); setOrcs(o.data); });
  }, []);

  const resumo = useMemo(() => {
    const m = new Map<string, { qtd: number; aprovado: number; ultimo: string }>();
    orcs.forEach((o) => {
      if (!o.cliente_id) return;
      const r = m.get(o.cliente_id) ?? { qtd: 0, aprovado: 0, ultimo: '' };
      r.qtd++; if (APROVADOS.includes(o.status)) r.aprovado += Number(o.total);
      if (o.criado_em > r.ultimo) r.ultimo = o.criado_em;
      m.set(o.cliente_id, r);
    });
    return m;
  }, [orcs]);

  const lista = useMemo(() => {
    const b = semAcento(busca.trim());
    const d = soDigitos(b);
    return (clientes ?? []).filter((c) => !b || semAcento(c.nome).includes(b) || (d && (c.telefone ?? '').includes(d)));
  }, [clientes, busca]);

  return (
    <>
      <header className="topo entrar">
        <div><h1>Clientes</h1>{clientes && clientes.length > 0 && <p className="sub">{clientes.length} cadastrados</p>}</div>
      </header>
      {clientes === null ? <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>
        : clientes.length === 0 ? (
          <Vazio icone={<IcClientes />} titulo="Seus clientes aparecem aqui" texto="Cada orçamento cadastra o cliente sozinho, com o WhatsApp e o histórico dele." />
        ) : (
          <>
            <div className="busca entrar-2" style={{ marginBottom: 16 }}>
              <IcBusca />
              <label className="sr-only" htmlFor="busca-cli">Buscar cliente</label>
              <input id="busca-cli" className="entrada" type="search" placeholder="Buscar por nome ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={80} />
            </div>
            <div className="lista entrar-3">
              {lista.slice(0, mostrar).map((c) => {
                const r = resumo.get(c.id);
                return (
                  <button key={c.id} className="linha" onClick={() => irPara(`/clientes/${c.id}`)}>
                    <span className="avatar" aria-hidden="true">{iniciais(c.nome)}</span>
                    <span className="titulo">{c.nome}</span>
                    <span className="valor">{r?.aprovado ? moeda(r.aprovado) : ''}</span>
                    <span className="meta">{formatarTelefone(c.telefone) || 'sem telefone'}{r ? ` · ${r.qtd} ${r.qtd === 1 ? 'orçamento' : 'orçamentos'}` : ''}</span>
                    <span />
                  </button>
                );
              })}
              {lista.length === 0 && <p className="sub" style={{ textAlign: 'center', padding: 24 }}>Nenhum cliente encontrado.</p>}
            </div>
            {lista.length > mostrar && (
              <button className="btn btn-secundario btn-bloco" style={{ marginTop: 12 }} onClick={() => setMostrar((n) => n + POR_VEZ)}>Carregar mais ({lista.length - mostrar})</button>
            )}
          </>
        )}
    </>
  );
}

export function ClienteDetalhe({ id }: { id: string }) {
  const { empresa } = useDados();
  const avisar = useAviso();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [orcs, setOrcs] = useState<Orcamento[]>([]);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const [c, o] = await Promise.all([
      supabase.from('clientes').select('id, empresa_id, nome, telefone, criado_em').eq('id', id).maybeSingle(),
      supabase.from('orcamentos').select(CAMPOS_ORC).eq('cliente_id', id).order('criado_em', { ascending: false }),
    ]);
    if (!c.data) { avisar('Cliente não encontrado.', true); irPara('/clientes', true); return; }
    setCliente(c.data as Cliente);
    setOrcs((o.data ?? []) as Orcamento[]);
  }, [id, avisar]);
  useEffect(() => { carregar(); }, [carregar]);

  async function salvar() {
    const er: Record<string, string> = {};
    if (!nome.trim()) er.nome = 'Digite o nome.';
    if (!telefoneValido(tel)) er.tel = 'Telefone com DDD.';
    setErros(er);
    if (Object.keys(er).length) return;
    setSalvando(true);
    const { error } = await supabase.from('clientes').update({ nome: nome.trim().slice(0, 120), telefone: soDigitos(tel) || null }).eq('id', id);
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    setEditando(false);
    avisar('Cliente atualizado.');
    carregar();
  }

  if (!cliente) return <div className="lista">{[0, 1].map((i) => <div key={i} className="esqueleto" />)}</div>;
  const aprovado = orcs.filter((o) => APROVADOS.includes(o.status)).reduce((s, o) => s + Number(o.total), 0);
  const fechados = orcs.filter((o) => APROVADOS.includes(o.status)).length;

  return (
    <>
      <header className="topo entrar">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={() => irPara('/clientes')} aria-label="Voltar para clientes"><IcVoltar /></button>
          <h1>{cliente.nome}</h1>
        </div>
        <button className="btn-icone" onClick={() => { setNome(cliente.nome); setTel(formatarTelefone(cliente.telefone)); setErros({}); setEditando(true); }} aria-label="Editar cliente"><IcEditar /></button>
      </header>

      <div className="stats entrar-2">
        <div className="stat"><span className="v">{orcs.length}</span><span className="r">orçamentos</span></div>
        <div className="stat"><span className="v">{fechados}</span><span className="r">fechados</span></div>
        <div className="stat" style={{ gridColumn: 'span 2' }}><span className="v">{moeda(aprovado)}</span><span className="r">já comprou com você</span></div>
      </div>

      <div className="acoes entrar-3">
        {cliente.telefone && (
          <a className="btn btn-secundario btn-bloco" href={linkWhatsApp(cliente.telefone, `Olá, ${cliente.nome}! Aqui é da ${empresa?.nome}.`)} target="_blank" rel="noopener noreferrer"><IcEnviar />Chamar no WhatsApp</a>
        )}
        {planoAtivo(empresa) && <button className="btn btn-primario btn-bloco" onClick={() => irPara(`/orcamentos/novo?cliente=${cliente.id}`)}><IcMais />Novo orçamento para {cliente.nome.split(' ')[0]}</button>}
      </div>

      <section className="secao entrar-4" aria-labelledby="t-hist">
        <h2 className="rotulo" id="t-hist">Histórico</h2>
        {orcs.length === 0 ? <p className="sub">Nenhum orçamento ainda.</p> : <div className="lista">{orcs.map((o) => <LinhaOrcamento key={o.id} o={o} />)}</div>}
      </section>

      {editando && (
        <Folha titulo="Editar cliente" fechar={() => setEditando(false)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
            <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} maxLength={120} />
            <Campo rotulo="WhatsApp" type="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} erro={erros.tel} maxLength={20} />
            <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco">Salvar</Botao>
          </form>
        </Folha>
      )}
    </>
  );
}
