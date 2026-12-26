import { useCallback, useEffect, useMemo, useState } from 'react';
import { buscarTudo, CAMPOS_ORC, mensagemErro, supabase, type Orcamento } from '../lib/supabase';
import { data, formatarTelefone, lerNumero, linkWhatsApp, moeda, UNIDADE_CURTA } from '../lib/formato';
import { unidadeCurta, vocab } from '../lib/ramos';
import { irPara } from '../lib/rota';
import { iniciais, useDados } from '../lib/dados';
import { erroPct, guardarUltimo, lerUltimo, mensagemReajuste, MIN_ARREDONDAR, novoPreco, vence, type Sentido, type Troca } from '../lib/reajuste';
import { Botao, Campo, Folha, Vazio, useAviso } from '../components/UI';
import { IcCheckCirc, IcCopiar, IcEnviar, IcPedras, IcVoltar } from '../components/Icones';
import '../reajuste.css';

interface Linha { t: 'p' | 's'; id: string; nome: string; un: string; de: number }
const precos = (n: number) => `${n} ${n === 1 ? 'preço' : 'preços'}`;

export function Reajuste() {
  const { empresa, pedras, servicos, recarregar } = useDados();
  const avisar = useAviso();
  const [sentido, setSentido] = useState<Sentido>('subir');
  const [pctTxt, setPctTxt] = useState('');
  const [arred, setArred] = useState(true);
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [ultimo, setUltimo] = useState(() => lerUltimo(empresa!.id));
  const [feito, setFeito] = useState(false);
  const [orcs, setOrcs] = useState<Orcamento[] | null>(null);
  const [avisados, setAvisados] = useState<Set<string>>(new Set());
  const [aberto, setAberto] = useState<Orcamento | null>(null);
  const [texto, setTexto] = useState('');

  // Só o que está ativo e tem preço entra no reajuste.
  const grupos = useMemo(() => [
    { nome: vocab(empresa?.ramo).materiais, itens: pedras.filter((p) => p.ativo && p.preco_m2 > 0).map((p): Linha => ({ t: 'p', id: p.id, nome: p.nome, un: unidadeCurta(p.unidade), de: p.preco_m2 })) },
    { nome: 'Serviços e acabamentos', itens: servicos.filter((s) => s.ativo && s.preco > 0).map((s): Linha => ({ t: 's', id: s.id, nome: s.nome, un: UNIDADE_CURTA[s.unidade], de: s.preco })) },
  ].filter((g) => g.itens.length), [empresa?.ramo, pedras, servicos]);

  const pct = lerNumero(pctTxt.replace('%', ''));
  const valido = !erroPct(pct, sentido);
  const para = (l: Linha) => (valido ? novoPreco(l.de, pct, sentido, arred) : l.de);
  const trocas: Troca[] = grupos.flatMap((g) => g.itens).filter((l) => !fora.has(l.id)).map((l) => ({ t: l.t, id: l.id, de: l.de, para: para(l) })).filter((x) => x.para !== x.de);

  const carregarOrcs = useCallback(async () => {
    const { data: d } = await buscarTudo<Orcamento>((de, ate) => supabase.from('orcamentos').select(CAMPOS_ORC).eq('status', 'enviado').order('criado_em', { ascending: false }).order('id').range(de, ate));
    setOrcs(d);
  }, []);
  useEffect(() => { carregarOrcs(); }, [carregarOrcs]);

  function alternar(ids: string[], ligar: boolean) {
    setFora((f) => { const n = new Set(f); ids.forEach((id) => (ligar ? n.delete(id) : n.add(id))); return n; });
  }

  async function gravar(lista: Troca[]) {
    setSalvando(true);
    const { error } = await supabase.rpc('reajustar_precos', { p_itens: lista });
    await recarregar();
    setSalvando(false);
    if (error) avisar(mensagemErro(error), true);
    return !error;
  }

  async function aplicar() {
    const e = erroPct(pct, sentido);
    setErro(e ?? '');
    if (e) { document.getElementById('pct')?.focus(); return; }
    if (!trocas.length) return;
    if (!(await gravar(trocas))) return;
    const u = { empresa: empresa!.id, em: Date.now(), rotulo: `${sentido === 'subir' ? '+' : '−'}${pctTxt.replace('%', '').trim()}% em ${precos(trocas.length)}`, trocas };
    guardarUltimo(u); setUltimo(u); setFeito(true); setPctTxt('');
    window.scrollTo({ top: 0 });
    avisar(`${precos(trocas.length)} ${trocas.length === 1 ? 'atualizado' : 'atualizados'}.`);
  }

  async function desfazer() {
    if (!ultimo) return;
    if (!(await gravar(ultimo.trocas.map((x) => ({ ...x, de: x.para, para: x.de }))))) return;
    guardarUltimo(null); setUltimo(null); setFeito(false);
    avisar('Pronto, os preços voltaram.');
  }

  function abrir(o: Orcamento) { setTexto(mensagemReajuste(o, empresa!, sentido, feito)); setAberto(o); }
  async function marcar(o: Orcamento) {
    setAvisados((a) => new Set(a).add(o.id));
    await supabase.rpc('marcar_acompanhamento', { p_orcamento: o.id, p_tipo: 'retomar' });
    window.dispatchEvent(new Event('veio:acompanhamento'));
  }
  function enviar() {
    if (!aberto) return;
    window.open(linkWhatsApp(aberto.cliente_telefone, texto.trim()), '_blank', 'noopener,noreferrer');
    marcar(aberto); setAberto(null);
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(texto.trim()); avisar('Mensagem copiada.'); } catch { avisar('Não deu para copiar. Selecione o texto e copie.', true); }
  }

  const mostraAvisos = !!orcs?.length && (feito || sentido === 'subir');

  return (
    <>
      <header className="topo entrar">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={() => irPara('/catalogo')} aria-label="Voltar para o catálogo"><IcVoltar /></button>
          <div>
            <h1>Reajustar preços</h1>
            <p className="sub">Mude todos de uma vez e confira antes</p>
          </div>
        </div>
      </header>

      {ultimo && (
        <div className="alerta alerta-ok reaj-ultimo" role="status">
          <IcCheckCirc /><span>{feito ? 'Preços atualizados' : 'Último reajuste'}: {ultimo.rotulo}.</span>
          <button onClick={desfazer} disabled={salvando}>Desfazer</button>
        </div>
      )}

      {!feito && (grupos.length === 0 ? (
        <Vazio icone={<IcPedras />} titulo="Nenhum preço no catálogo" texto="Cadastre o que você vende para reajustar tudo de uma vez."
          acao={<button className="btn btn-primario" onClick={() => irPara('/catalogo')}>Abrir catálogo</button>} />
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); aplicar(); }} noValidate>
          <section className="cartao pilha entrar">
            <div className="reaj-sentido" role="group" aria-label="Aumentar ou diminuir">
              {(['subir', 'baixar'] as const).map((s) => (
                <button key={s} type="button" className="chip" aria-pressed={sentido === s} onClick={() => { setSentido(s); setErro(''); }}>{s === 'subir' ? 'Aumentar' : 'Diminuir'}</button>
              ))}
            </div>
            <Campo id="pct" rotulo="Quantos por cento?" inputMode="decimal" value={pctTxt} onChange={(e) => { setPctTxt(e.target.value); setErro(''); }} erro={erro} maxLength={7} placeholder="Ex.: 10" autoComplete="off" />
            <label className="reaj-arred">
              <input type="checkbox" checked={arred} onChange={(e) => setArred(e.target.checked)} />
              <span>Arredondar, sem centavos<small>Só nos preços a partir de {moeda(MIN_ARREDONDAR)}</small></span>
            </label>
          </section>

          {grupos.map((g) => {
            const ids = g.itens.map((l) => l.id);
            const todos = ids.every((id) => !fora.has(id));
            return (
              <section key={g.nome} className="secao entrar-2" aria-label={g.nome}>
                <div className="secao-cab">
                  <h2 className="rotulo">{g.nome}</h2>
                  <button type="button" className="reaj-todos" onClick={() => alternar(ids, !todos)}>{todos ? 'Desmarcar todos' : 'Marcar todos'}</button>
                </div>
                <div className="reaj-lista">
                  {g.itens.map((l) => {
                    const sim = !fora.has(l.id), novo = para(l), muda = sim && novo !== l.de;
                    return (
                      <label key={l.id} className="reaj-linha" data-fora={!sim || undefined}>
                        <input type="checkbox" checked={sim} onChange={(e) => alternar([l.id], e.target.checked)} />
                        <span className="nome">{l.nome}<small>por {l.un}</small></span>
                        <span className="val num">{muda && <s>{moeda(l.de)}</s>}<b>{moeda(muda ? novo : l.de)}</b></span>
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <p className="sub reaj-nota">Os orçamentos que você já fez continuam com o valor de antes.</p>
          <div className="reaj-barra">
            <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco" disabled={valido && !trocas.length}>
              {valido ? trocas.length ? `${sentido === 'subir' ? 'Aumentar' : 'Diminuir'} ${precos(trocas.length)}` : 'Marque pelo menos um preço' : 'Digite a porcentagem'}
            </Botao>
          </div>
        </form>
      ))}

      {mostraAvisos && (
        <section className="secao entrar-2" aria-labelledby="t-avisar">
          <div>
            <h2 className="rotulo reaj-t" id="t-avisar">Orçamentos esperando resposta</h2>
            <p className="sub">{sentido === 'subir' ? 'O valor deles não muda. Avise até quando vale: é um bom motivo para o cliente decidir.' : 'Conte que o preço baixou e ofereça refazer a conta.'}</p>
          </div>
          <div className="lista">
            {orcs!.map((o) => {
              const v = vence(o), venceu = v.getTime() < Date.now(), ja = avisados.has(o.id);
              return (
                <article key={o.id} className="cartao reaj-orc">
                  <button className="acomp-topo" onClick={() => irPara(`/orcamentos/${o.id}`)}>
                    <span className="avatar" aria-hidden="true">{iniciais(o.cliente_nome)}</span>
                    <span className="acomp-info"><strong>{o.cliente_nome} <span className="sub">#{o.numero}</span></strong>
                      <span className={`acomp-ctx ${venceu ? 'cobrar' : ''}`}>{venceu ? 'Venceu em' : 'Vale até'} {data(v.toISOString())}</span></span>
                    <span className="acomp-valor num">{moeda(o.total)}</span>
                  </button>
                  <button className="btn btn-secundario btn-pequeno" onClick={() => abrir(o)} disabled={ja}>{ja ? <><IcCheckCirc />Avisado</> : <><IcEnviar />Avisar cliente</>}</button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {feito && (
        <div className="reaj-fim">
          <button className="btn btn-primario btn-bloco" onClick={() => irPara('/catalogo')}>Ver catálogo</button>
          <button className="btn btn-fantasma btn-bloco" onClick={() => setFeito(false)}>Fazer outro reajuste</button>
        </div>
      )}

      {aberto && (
        <Folha titulo="Avisar cliente" fechar={() => setAberto(null)}>
          <div className="pilha">
            <p className="sub">Para {aberto.cliente_nome}{aberto.cliente_telefone ? ` · ${formatarTelefone(aberto.cliente_telefone)}` : ''}. Você pode mudar o texto antes de enviar.</p>
            <div className="campo">
              <label htmlFor="msg-reaj">Mensagem</label>
              <textarea id="msg-reaj" className="entrada" style={{ minHeight: 190 }} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1500} />
            </div>
            {aberto.cliente_telefone
              ? <button className="btn btn-primario btn-bloco" onClick={enviar} disabled={!texto.trim()}><IcEnviar />Abrir no WhatsApp</button>
              : <p className="sub">Este cliente está sem WhatsApp cadastrado. Copie a mensagem e envie por onde preferir.</p>}
            <button className="btn btn-secundario btn-bloco" onClick={copiar}><IcCopiar />Copiar mensagem</button>
            {!aberto.cliente_telefone && <button className="btn btn-fantasma btn-bloco" onClick={() => { marcar(aberto); setAberto(null); }}>Já enviei</button>}
          </div>
        </Folha>
      )}
    </>
  );
}
