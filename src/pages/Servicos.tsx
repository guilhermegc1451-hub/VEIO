import { useState } from 'react';
import { supabase, mensagemErro, type Servico, type Unidade } from '../lib/supabase';
import { lerNumero, moeda, UNIDADE, UNIDADE_CURTA } from '../lib/formato';
import { useDados } from '../lib/dados';
import { AbasCatalogo } from './Catalogo';
import { Botao, Campo, Folha, Vazio, useAviso } from '../components/UI';
import { IcMais, IcServicos } from '../components/Icones';

// Só nomes e unidades comuns — o preço é sempre o da marmoraria.
const SUGESTOES: { nome: string; unidade: Unidade }[] = [
  { nome: 'Saia', unidade: 'm' },
  { nome: 'Rodobanca', unidade: 'm' },
  { nome: 'Acabamento de borda', unidade: 'm' },
  { nome: 'Furo de cuba', unidade: 'un' },
  { nome: 'Recorte de cooktop', unidade: 'un' },
  { nome: 'Furo de torneira', unidade: 'un' },
  { nome: 'Instalação', unidade: 'un' },
  { nome: 'Frete', unidade: 'un' },
];

export function Servicos() {
  const { empresa, servicos, recarregar } = useDados();
  const avisar = useAviso();
  const [editando, setEditando] = useState<Partial<Servico> | null>(null);
  const [nome, setNome] = useState('');
  const [unidade, setUnidade] = useState<Unidade>('un');
  const [preco, setPreco] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  function abrir(s?: Partial<Servico>) {
    setEditando(s ?? {});
    setNome(s?.nome ?? ''); setUnidade(s?.unidade ?? 'un'); setPreco(s?.preco !== undefined ? String(s.preco).replace('.', ',') : ''); setErros({});
  }

  async function salvar() {
    const v = lerNumero(preco);
    const er: Record<string, string> = {};
    if (!nome.trim()) er.nome = 'Digite o nome do serviço.';
    if (isNaN(v) || v < 0 || v > 1000000) er.preco = 'Digite o preço. Ex.: 80,00';
    setErros(er);
    if (Object.keys(er).length) return;
    setSalvando(true);
    const linha = { nome: nome.trim().slice(0, 80), unidade, preco: v };
    const { error } = editando?.id
      ? await supabase.from('servicos').update(linha).eq('id', editando.id)
      : await supabase.from('servicos').insert({ ...linha, empresa_id: empresa!.id });
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    await recarregar();
    setEditando(null);
    avisar('Serviço salvo.');
  }

  async function alternarAtivo() {
    if (!editando?.id) return;
    setSalvando(true);
    const { error } = await supabase.from('servicos').update({ ativo: !editando.ativo }).eq('id', editando.id);
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    await recarregar();
    setEditando(null);
  }

  const faltando = SUGESTOES.filter((s) => !servicos.some((x) => x.nome.toLowerCase() === s.nome.toLowerCase()));

  return (
    <>
      <header className="topo entrar">
        <div>
          <h1>Catálogo</h1>
          <p className="sub">Acabamentos, recortes e instalação</p>
        </div>
        {servicos.length > 0 && <button className="btn btn-primario" onClick={() => abrir()}><IcMais />Novo</button>}
      </header>
      <AbasCatalogo atual="servicos" />

      {servicos.length === 0 ? (
        <Vazio icone={<IcServicos />} titulo="Nenhum serviço cadastrado" texto="Toque numa sugestão abaixo e coloque o seu preço, ou crie um do zero."
          acao={<button className="btn btn-primario" onClick={() => abrir()}><IcMais />Criar serviço</button>} />
      ) : (
        <div className="lista entrar-2">
          {servicos.map((s) => (
            <button key={s.id} className="linha" onClick={() => abrir(s)} style={s.ativo ? undefined : { opacity: 0.6 }}>
              <span className="titulo">{s.nome}</span>
              <span className="valor">{moeda(s.preco)}<span style={{ fontWeight: 500, color: 'var(--ink-3)', fontSize: '0.8125rem' }}> /{UNIDADE_CURTA[s.unidade]}</span></span>
              <span className="meta">Cobrado por {UNIDADE[s.unidade]}{s.ativo ? '' : ' · desativado'}</span>
            </button>
          ))}
        </div>
      )}

      {faltando.length > 0 && (
        <section className="secao entrar-3" aria-labelledby="t-sug">
          <h2 className="rotulo" id="t-sug">Sugestões rápidas</h2>
          <div className="sugestoes">
            {faltando.map((s) => (
              <button key={s.nome} className="chip" onClick={() => abrir({ nome: s.nome, unidade: s.unidade })}><IcMais width={14} height={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />{s.nome}</button>
            ))}
          </div>
        </section>
      )}

      {editando && (
        <Folha titulo={editando.id ? 'Editar serviço' : 'Novo serviço'} fechar={() => setEditando(null)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
            <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} maxLength={80} placeholder="Ex.: Furo de cuba" />
            <div className="campo">
              <label htmlFor="un-serv">Cobrado por</label>
              <select id="un-serv" className="entrada" value={unidade} onChange={(e) => setUnidade(e.target.value as Unidade)}>
                {Object.entries(UNIDADE).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            </div>
            <Campo rotulo={`Preço por ${UNIDADE[unidade]} (R$)`} inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} erro={erros.preco} maxLength={12} placeholder="0,00" />
            <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco">Salvar</Botao>
            {editando.id && (
              <button type="button" className="btn btn-fantasma btn-bloco" onClick={alternarAtivo} disabled={salvando}>
                {editando.ativo ? 'Desativar serviço' : 'Ativar serviço'}
              </button>
            )}
          </form>
        </Folha>
      )}
    </>
  );
}
