import { useState } from 'react';
import { supabase, mensagemErro, type Pedra } from '../lib/supabase';
import { lerDinheiro, moeda, TIPOS_PEDRA } from '../lib/formato';
import { UNIDADES, g, unidadeCurta, vocab, type UnidadeMaterial } from '../lib/ramos';
import { irPara } from '../lib/rota';
import { useDados } from '../lib/dados';
import { AbasCatalogo } from './Catalogo';
import { Botao, Campo, Folha, Vazio, useAviso } from '../components/UI';
import { IcMais, IcPedras } from '../components/Icones';

export function Pedras() {
  const { empresa, pedras, servicos, recarregar } = useDados();
  const avisar = useAviso();
  const [editando, setEditando] = useState<Partial<Pedra> | null>(null);
  const [nome, setNome] = useState('');
  const vc = vocab(empresa?.ramo);
  const mat = vc.material.toLowerCase();
  // Exemplos do que se cobra à parte no ramo, sempre lembrando a instalação.
  const ex = vc.exServicos.split(', ');
  const cobra = (ex.some((x) => /instala|montagem|assentamento/.test(x)) ? ex : ['instalação', ...ex]).slice(0, 3);
  const [tipo, setTipo] = useState('');
  const [unidade, setUnidade] = useState<UnidadeMaterial>('m2');
  const [preco, setPreco] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  function abrir(p?: Pedra) {
    setEditando(p ?? {});
    setNome(p?.nome ?? ''); setTipo(p ? (TIPOS_PEDRA[p.tipo] ?? p.tipo) : ''); setUnidade(p?.unidade ?? vc.unidade ?? 'm2'); setPreco(p ? String(p.preco_m2).replace('.', ',') : ''); setErros({});
  }

  async function salvar() {
    const v = lerDinheiro(preco);
    const er: Record<string, string> = {};
    if (!nome.trim()) er.nome = `Digite o nome ${g(vc, 'do', 'da')} ${mat}.`;
    if (isNaN(v) || v < 0 || v > 1000000) er.preco = `Digite o ${UNIDADES[unidade].preco.toLowerCase()}. Ex.: 450,00`;
    setErros(er);
    if (Object.keys(er).length) return;
    setSalvando(true);
    const linha = { nome: nome.trim().slice(0, 80), tipo: tipo.trim().slice(0, 40), unidade, preco_m2: v };
    const { error } = editando?.id
      ? await supabase.from('pedras').update(linha).eq('id', editando.id)
      : await supabase.from('pedras').insert({ ...linha, empresa_id: empresa!.id });
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    await recarregar();
    setEditando(null);
    avisar(`${vc.material} ${g(vc, 'salvo', 'salva')}.`);
  }

  async function alternarAtivo() {
    if (!editando?.id) return;
    setSalvando(true);
    const { error } = await supabase.from('pedras').update({ ativo: !editando.ativo }).eq('id', editando.id);
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    await recarregar();
    setEditando(null);
    avisar(editando.ativo ? `${vc.material} ${g(vc, 'desativado', 'desativada')}. Não aparece mais em orçamentos novos.` : `${vc.material} ${g(vc, 'ativado', 'ativada')}.`);
  }

  return (
    <>
      <header className="topo entrar">
        <div>
          <h1>Catálogo</h1>
          <p className="sub">Preço de cada {mat} por m², metro ou unidade</p>
        </div>
        {pedras.length > 0 && <button className="btn btn-primario" onClick={() => abrir()}><IcMais />Adicionar</button>}
      </header>
      <AbasCatalogo atual="pedras" />

      {pedras.length === 0 ? (
        <Vazio icone={<IcPedras />} titulo={`${g(vc, 'Nenhum', 'Nenhuma')} ${mat} ${g(vc, 'cadastrado', 'cadastrada')}`} texto={`Cadastre o que você vende com o preço por m², metro linear ou unidade. Ex.: ${vc.exMaterial}.`}
          acao={<button className="btn btn-primario" onClick={() => abrir()}><IcMais />Cadastrar {mat}</button>} />
      ) : (
        <div className="lista entrar-2">
          {pedras.map((p) => (
            <button key={p.id} className="linha" onClick={() => abrir(p)} style={p.ativo ? undefined : { opacity: 0.6 }}>
              <span className="titulo">{p.nome}</span>
              <span className="valor">{moeda(p.preco_m2)}<span style={{ fontWeight: 500, color: 'var(--ink-3)', fontSize: '0.8125rem' }}> /{unidadeCurta(p.unidade)}</span></span>
              <span className="meta">{TIPOS_PEDRA[p.tipo] ?? p.tipo}{p.ativo ? '' : ` · ${g(vc, 'desativado', 'desativada')}`}</span>
            </button>
          ))}
        </div>
      )}

      {pedras.length > 0 && servicos.length === 0 && (
        <section className="dica-serv entrar-3" aria-labelledby="t-dica-serv">
          <div>
            <h2 id="t-dica-serv">Cobra {cobra.slice(0, -1).join(', ')} ou {cobra[cobra.length - 1]}?</h2>
            <p>Cadastre em Serviços e acabamentos. Depois é só escolher no orçamento, e o valor já soma no total.</p>
          </div>
          <button className="btn btn-secundario" onClick={() => irPara('/servicos')}><IcMais />Cadastrar serviços</button>
        </section>
      )}

      {editando && (
        <Folha titulo={editando.id ? `Editar ${mat}` : `${g(vc, 'Novo', 'Nova')} ${mat}`} fechar={() => setEditando(null)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
            <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} maxLength={80} placeholder={`Ex.: ${vc.exMaterial}`} />
            <div className="grade-2">
              <div className="campo">
                <label htmlFor="tipo-mat">Tipo (opcional)</label>
                <input id="tipo-mat" className="entrada" list="tipos-mat" value={tipo} onChange={(e) => setTipo(e.target.value)} maxLength={40} placeholder={vc.tipos[0] ? `Ex.: ${vc.tipos[0]}` : ''} />
                <datalist id="tipos-mat">{vc.tipos.map((t) => <option key={t} value={t} />)}</datalist>
              </div>
              <div className="campo">
                <label htmlFor="un-mat">Vende por</label>
                <select id="un-mat" className="entrada" value={unidade} onChange={(e) => setUnidade(e.target.value as UnidadeMaterial)}>
                  {(Object.keys(UNIDADES) as UnidadeMaterial[]).map((u) => <option key={u} value={u}>{UNIDADES[u].nome}</option>)}
                </select>
              </div>
            </div>
            <Campo rotulo={`${UNIDADES[unidade].preco} (R$)`} inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} erro={erros.preco} maxLength={12} placeholder="0,00" />
            <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco">Salvar</Botao>
            {editando.id && (
              <button type="button" className="btn btn-fantasma btn-bloco" onClick={alternarAtivo} disabled={salvando}>
                {editando.ativo ? `Desativar ${mat}` : `Ativar ${mat}`}
              </button>
            )}
          </form>
        </Folha>
      )}
    </>
  );
}
