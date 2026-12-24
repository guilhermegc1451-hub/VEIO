import { useCallback, useEffect, useRef, useState } from 'react';
import { CAMPOS_ORC, MOTIVOS_NEGOCIAR, mensagemErro, supabase, urlLogo, type Item, type Orcamento, type Pagamento, type Status } from '../lib/supabase';
import { data, formatarTelefone, lerDinheiro, linkWhatsApp, moeda, numero, STATUS, UNIDADE_CURTA } from '../lib/formato';
import { irPara } from '../lib/rota';
import { linkCliente, linkCurto } from '../lib/link';
import { EditarLink } from '../components/EditarLink';
import { planoAtivo, useDados } from '../lib/dados';
import { compartilharOuBaixar, gerarPdf } from '../lib/pdf';
import { comprimir } from '../lib/imagem';
import { Botao, Campo, Folha, useAviso } from '../components/UI';
import { descreverMedida } from '../lib/ramos';
import { IcCamera, IcCheckCirc, IcCopiar, IcDinheiro, IcEditar, IcEnviar, IcLink, IcLixo, IcMais, IcOlho, IcPdf, IcVoltar } from '../components/Icones';

const ORDEM: Status[] = ['rascunho', 'enviado', 'aprovado', 'producao', 'instalado', 'recusado'];
const FORMAS: Record<string, string> = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', boleto: 'Boleto', transferencia: 'Transferência', outro: 'Outro' };
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Ver({ id }: { id: string }) {
  const { empresa, pedras, servicos, atualizarUso } = useDados();
  const avisar = useAviso();
  const [orc, setOrc] = useState<Orcamento | null>(null);
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [ocupado, setOcupado] = useState<'' | 'pdf' | 'zap' | 'dup' | 'apagar' | 'pag' | 'foto'>('');
  const [confirmar, setConfirmar] = useState(false);
  const [novoPag, setNovoPag] = useState(false);

  const carregar = useCallback(async () => {
    const [o, i, p] = await Promise.all([
      supabase.from('orcamentos').select(CAMPOS_ORC).eq('id', id).maybeSingle(),
      supabase.from('orcamento_itens').select('*').eq('orcamento_id', id).order('ordem'),
      supabase.from('pagamentos').select('id, orcamento_id, valor, forma, pago_em, observacao').eq('orcamento_id', id).order('pago_em'),
    ]);
    if (o.error || !o.data) { avisar('Orçamento não encontrado.', true); irPara('/orcamentos', true); return; }
    setOrc(o.data as Orcamento);
    if ((o.data as Orcamento).aprovado_em) supabase.from('orcamentos').select('assinatura').eq('id', id).maybeSingle().then(({ data: a }) => setAssinatura((a as { assinatura: string | null } | null)?.assinatura ?? null));
    setItens((i.data ?? []) as Item[]);
    setPagamentos(((p.data ?? []) as Pagamento[]).map((x) => ({ ...x, valor: Number(x.valor) })));
  }, [id, avisar]);
  useEffect(() => { carregar(); }, [carregar]);

  async function mudarStatus(s: Status) {
    if (!orc || s === orc.status) return;
    const anterior = orc.status;
    setOrc({ ...orc, status: s });
    const { error } = await supabase.from('orcamentos').update({ status: s }).eq('id', orc.id);
    if (error) { setOrc({ ...orc, status: anterior }); avisar(mensagemErro(error), true); return; }
    atualizarUso();
  }
  async function resolverNegociacao() {
    if (!orc) return;
    const { error } = await supabase.from('orcamentos').update({ negociar_em: null }).eq('id', orc.id);
    if (error) { avisar(mensagemErro(error), true); return; }
    setOrc({ ...orc, negociar_em: null, negociar_motivo: null, negociar_obs: null });
    setResponder(false);
    avisar('Negociação marcada como resolvida.');
  }

  // Responder ao pedido de negociação pelo WhatsApp do cliente, com a mensagem pronta para editar.
  const [responder, setResponder] = useState(false);
  const [resposta, setResposta] = useState('');
  const [comLink, setComLink] = useState(true);
  function abrirResposta() {
    if (!orc) return;
    const nome = orc.cliente_nome.trim().split(/\s+/)[0];
    const sobre = MOTIVOS_NEGOCIAR[orc.negociar_motivo ?? 'valor']?.texto;
    setResposta(`Oi, ${nome}! Aqui é da ${empresa?.nome}. Vi que você quer conversar sobre ${sobre} do orçamento nº ${orc.numero}. `);
    setComLink(true);
    setResponder(true);
  }
  async function enviarResposta() {
    if (!orc?.cliente_telefone) return;
    const texto = resposta.trim() + (comLink ? `\n\n${link}` : '');
    window.open(linkWhatsApp(orc.cliente_telefone, texto), '_blank', 'noopener,noreferrer');
    setResponder(false);
    const { data: quando } = await supabase.rpc('marcar_acompanhamento', { p_orcamento: orc.id, p_tipo: 'retomar' });
    setOrc({ ...orc, lembrete_em: typeof quando === 'string' ? quando : new Date().toISOString() });
  }
  async function copiarResposta() {
    try { await navigator.clipboard.writeText(resposta.trim() + (comLink ? `\n\n${link}` : '')); avisar('Mensagem copiada.'); } catch { avisar('Não foi possível copiar.', true); }
  }


  const link = orc && empresa ? linkCliente(empresa, orc) : '';
  const [editarLink, setEditarLink] = useState(false);
  const textoZap = (o: Orcamento) =>
    `Olá, ${o.cliente_nome}! Segue o orçamento nº ${o.numero} da ${empresa?.nome}.\n\nTotal: ${moeda(o.total)}\nVálido por ${o.validade_dias} dias.\n\nVeja os detalhes e aprove pelo link:\n${link}`;

  async function montarPdf() {
    return gerarPdf({ empresa: empresa!, orcamento: orc!, itens, pedras, servicos, logoUrl: urlLogo(empresa!.logo_path), link, assinatura });
  }

  async function enviarZap() {
    if (!orc || !empresa) return;
    setOcupado('zap');
    try {
      const arquivo = await montarPdf();
      const r = await compartilharOuBaixar(arquivo, textoZap(orc));
      if (r === 'baixado') window.open(linkWhatsApp(orc.cliente_telefone, textoZap(orc)), '_blank', 'noopener,noreferrer');
      if (orc.status === 'rascunho') await mudarStatus('enviado');
    } catch { avisar('Não foi possível gerar o PDF.', true); }
    finally { setOcupado(''); }
  }

  async function baixarPdf() {
    if (!orc || !empresa) return;
    setOcupado('pdf');
    try {
      const arquivo = await montarPdf();
      const url = URL.createObjectURL(arquivo);
      const a = document.createElement('a'); a.href = url; a.download = arquivo.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { avisar('Não foi possível gerar o PDF.', true); }
    finally { setOcupado(''); }
  }

  async function copiarLink() {
    try { await navigator.clipboard.writeText(link); avisar('Link copiado. Cole no WhatsApp do cliente.'); }
    catch { window.prompt('Copie o link:', link); }
  }

  async function duplicar() {
    if (!orc || !empresa) return;
    setOcupado('dup');
    const { data: novo, error } = await supabase.rpc('salvar_orcamento', {
      dados: {
        id: '', empresa_id: empresa.id, cliente_id: orc.cliente_id ?? '', cliente_nome: orc.cliente_nome, cliente_telefone: orc.cliente_telefone ?? '',
        observacoes: orc.observacoes ?? '', desconto: Number(orc.desconto), validade_dias: orc.validade_dias,
        cond_pagamento: orc.cond_pagamento ?? '', prazo_entrega: orc.prazo_entrega ?? '', garantia: orc.garantia ?? '',
        itens: itens.map((i) => ({ tipo: i.tipo, descricao: i.descricao, pedra_id: i.pedra_id ?? '', servico_id: i.servico_id ?? '', comprimento_cm: i.comprimento_cm ?? '', largura_cm: i.largura_cm ?? '', quantidade: i.quantidade })),
      },
    });
    setOcupado('');
    if (error) { avisar(mensagemErro(error), true); return; }
    atualizarUso();
    avisar('Cópia criada.');
    irPara(`/orcamentos/${novo}`);
  }

  async function apagar() {
    if (!orc) return;
    setOcupado('apagar');
    const { data: arquivos } = await supabase.storage.from('fotos').list(`${orc.empresa_id}/${orc.id}`, { limit: 100 });
    if (arquivos?.length) await supabase.storage.from('fotos').remove(arquivos.map((a) => `${orc.empresa_id}/${orc.id}/${a.name}`));
    const { error } = await supabase.from('orcamentos').delete().eq('id', orc.id);
    setOcupado('');
    if (error) { avisar(mensagemErro(error), true); return; }
    setConfirmar(false);
    avisar('Orçamento apagado.');
    irPara('/orcamentos', true);
  }

  if (!orc) return <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>;

  const pago = pagamentos.reduce((s, p) => s + p.valor, 0);
  const falta = Math.max(Number(orc.total) - pago, 0);
  const pct = Number(orc.total) > 0 ? Math.min(100, (pago / Number(orc.total)) * 100) : 0;
  const aprovado = ['aprovado', 'producao', 'instalado'].includes(orc.status);

  return (
    <>
      <header className="topo entrar">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={() => irPara('/orcamentos')} aria-label="Voltar para orçamentos"><IcVoltar /></button>
          <div>
            <h1>Orçamento #{orc.numero}</h1>
            <p className="sub">{data(orc.criado_em)} · válido por {orc.validade_dias} dias</p>
          </div>
        </div>
        <span className={`selo ${STATUS[orc.status].classe}`}>{STATUS[orc.status].rotulo}</span>
      </header>

      {orc.negociar_em && !orc.aprovado_em && (orc.status === 'enviado' || orc.status === 'rascunho') && (
        <section className="negociacao entrar" aria-label="Pedido de negociação">
          <div className="neg-cab">
            <IcEnviar />
            <div>
              <strong>O cliente quer negociar {MOTIVOS_NEGOCIAR[orc.negociar_motivo ?? 'valor']?.texto}</strong>
              <span>Pedido {quando(orc.negociar_em)}{orc.lembrete_em && new Date(orc.lembrete_em) > new Date(orc.negociar_em) ? ` · você respondeu ${quando(orc.lembrete_em)}` : ''}</span>
            </div>
          </div>
          {orc.negociar_obs && <blockquote className="neg-obs">“{orc.negociar_obs}”</blockquote>}
          <div className="neg-acoes">
            <button className="btn btn-primario" onClick={abrirResposta}><IcEnviar />Responder</button>
            {planoAtivo(empresa) && <button className="btn btn-secundario" onClick={() => irPara(`/orcamentos/${orc.id}/editar`)}><IcEditar />Ajustar orçamento</button>}
            <button className="btn btn-fantasma" onClick={resolverNegociacao}><IcCheckCirc />Resolvido</button>
          </div>
        </section>
      )}
      {orc.aprovado_em ? (
        <div className="alerta alerta-ok entrar" role="status" style={{ marginBottom: 12, flexWrap: 'wrap' }}><IcCheckCirc /><span><strong>{orc.aprovado_por}</strong> aprovou{assinatura ? ' e assinou' : ''} pelo link em {quando(orc.aprovado_em)}.</span>
          {assinatura && <img className="assinatura-img" src={assinatura} alt={`Assinatura de ${orc.aprovado_por}`} />}
        </div>
      ) : orc.visto_em ? (
        <div className="alerta alerta-info entrar" role="status" style={{ marginBottom: 12 }}><IcOlho /><span>O cliente abriu o orçamento em {quando(orc.visto_em)}. Bom momento para chamar no WhatsApp.</span></div>
      ) : null}

      <section className="cartao entrar">
        <button className="link" style={{ fontSize: '1rem', textDecoration: 'none' }} onClick={() => orc.cliente_id && irPara(`/clientes/${orc.cliente_id}`)}>{orc.cliente_nome}</button>
        {orc.cliente_telefone && <p className="sub">{formatarTelefone(orc.cliente_telefone)}</p>}
        <div className="tabela-itens" style={{ marginTop: 8 }}>
          {itens.map((i) => {
            const nome = i.tipo === 'peca' ? pedras.find((p) => p.id === i.pedra_id)?.nome : servicos.find((s) => s.id === i.servico_id)?.nome;
            const un = servicos.find((s) => s.id === i.servico_id)?.unidade ?? 'un';
            return (
              <div key={i.id}>
                <span className="d">{i.descricao}{i.tipo === 'peca' && nome ? ` · ${nome}` : ''}</span>
                <span className="v">{moeda(i.subtotal)}</span>
                <span className="m">{i.tipo === 'peca'
                  ? descreverMedida(i, true)
                  : `${numero(i.quantidade)} ${UNIDADE_CURTA[un]} a ${moeda(i.preco_unit)}`}</span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="linha-kv"><span>Subtotal</span><span>{moeda(orc.subtotal)}</span></div>
          {Number(orc.desconto) > 0 && <div className="linha-kv"><span>Desconto</span><span>− {moeda(orc.desconto)}</span></div>}
          <div className="resumo-total"><span className="rotulo">Total</span><span className="val">{moeda(orc.total)}</span></div>
        </div>
        {(orc.cond_pagamento || orc.prazo_entrega || orc.garantia) && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
            {orc.cond_pagamento && <div className="linha-kv"><span>Pagamento</span><strong>{orc.cond_pagamento}</strong></div>}
            {orc.prazo_entrega && <div className="linha-kv"><span>Prazo</span><strong>{orc.prazo_entrega}</strong></div>}
            {orc.garantia && <div className="linha-kv"><span>Garantia</span><strong>{orc.garantia}</strong></div>}
          </div>
        )}
        {orc.observacoes && <p style={{ marginTop: 14, color: 'var(--ink-2)', fontSize: '0.9375rem', whiteSpace: 'pre-wrap' }}>{orc.observacoes}</p>}
      </section>

      {empresa && <div className="link-linha entrar-2"><div><span>Link do cliente</span><strong>{linkCurto(empresa, orc)}</strong></div><button className="link" onClick={() => setEditarLink(true)}>Editar</button></div>}
      {editarLink && empresa && <EditarLink empresa={empresa} orc={orc} fechar={() => setEditarLink(false)} salvo={(link_nome) => { setOrc({ ...orc, link_nome }); setEditarLink(false); }} />}
      <div className="acoes entrar-2">
        <Botao className="btn btn-primario btn-bloco" carregando={ocupado === 'zap'} onClick={enviarZap}><IcEnviar />Enviar pelo WhatsApp</Botao>
        <div className="acoes-2">
          <Botao className="btn btn-secundario" carregando={ocupado === 'pdf'} onClick={baixarPdf}><IcPdf />Baixar PDF</Botao>
          <button className="btn btn-secundario" onClick={copiarLink}><IcLink />Copiar link</button>
        </div>
        <button className="btn btn-fantasma" onClick={() => irPara(`/orcamentos/${orc.id}/editar`)}><IcEditar />Editar orçamento</button>
      </div>


      <section className="secao entrar-3" aria-labelledby="t-status">
        <h2 className="rotulo" id="t-status">Situação</h2>
        <div className="status-grade" role="group" aria-labelledby="t-status">
          {ORDEM.map((s) => <button key={s} className="chip" aria-pressed={orc.status === s} onClick={() => mudarStatus(s)}>{STATUS[s].rotulo}</button>)}
        </div>
      </section>

      <section className="secao entrar-3" aria-labelledby="t-pag">
        <div className="secao-cab">
          <h2 className="rotulo" id="t-pag">Pagamentos</h2>
          <button className="btn btn-secundario btn-pequeno" onClick={() => setNovoPag(true)}><IcMais />Lançar</button>
        </div>
        <div className="cartao pilha-p">
          <div className="linha-kv" style={{ padding: 0 }}><span>Recebido</span><strong className="num">{moeda(pago)} de {moeda(orc.total)}</strong></div>
          <div className="progresso" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
          <p className="sub">{falta > 0.009 ? `Falta receber ${moeda(falta)}` : pago > 0 ? 'Totalmente pago' : aprovado ? 'Nenhum pagamento lançado ainda' : 'Lance o sinal quando o cliente pagar'}</p>
          {pagamentos.map((p) => (
            <div key={p.id} className="linha-kv" style={{ borderTop: '1px solid var(--line)', paddingTop: 10, alignItems: 'center' }}>
              <span>{new Date(p.pago_em + 'T12:00:00').toLocaleDateString('pt-BR')} · {FORMAS[p.forma] ?? p.forma}{p.observacao ? ` · ${p.observacao}` : ''}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <strong className="num">{moeda(p.valor)}</strong>
                <button className="btn-icone" aria-label={`Apagar pagamento de ${moeda(p.valor)}`} onClick={async () => {
                  const { error } = await supabase.from('pagamentos').delete().eq('id', p.id);
                  if (error) avisar(mensagemErro(error), true); else carregar();
                }}><IcLixo /></button>
              </span>
            </div>
          ))}
        </div>
      </section>

      <Fotos empresaId={orc.empresa_id} orcamentoId={orc.id} />

      <div className="acoes-2" style={{ marginTop: 28 }}>
        <Botao className="btn btn-fantasma" carregando={ocupado === 'dup'} onClick={duplicar} disabled={!planoAtivo(empresa)}><IcCopiar />Duplicar</Botao>
        <button className="btn btn-perigo" onClick={() => setConfirmar(true)}><IcLixo />Apagar</button>
      </div>

      {novoPag && <FolhaPagamento orc={orc} falta={falta} fechar={() => setNovoPag(false)} salvo={() => { setNovoPag(false); carregar(); }} />}

      {responder && (
        <Folha titulo="Responder ao cliente" fechar={() => setResponder(false)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); enviarResposta(); }} noValidate>
            {orc.negociar_obs && <blockquote className="neg-obs">“{orc.negociar_obs}”</blockquote>}
            <div className="campo">
              <label htmlFor="resp-neg">Sua resposta</label>
              <textarea id="resp-neg" className="entrada" style={{ minHeight: 120 }} value={resposta} onChange={(e) => setResposta(e.target.value)} onFocus={(e) => { const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); }} maxLength={1500} />
            </div>
            <label className="neg-check"><input type="checkbox" checked={comLink} onChange={(e) => setComLink(e.target.checked)} />Mandar o link do orçamento junto</label>
            <p className="sub">Se mudou valor, prazo ou pagamento, ajuste o orçamento antes: o link já mostra a versão nova.</p>
            {orc.cliente_telefone
              ? <Botao type="submit" className="btn btn-primario btn-bloco" disabled={!resposta.trim()}><IcEnviar />Enviar pelo WhatsApp</Botao>
              : <>
                  <p className="sub">Este orçamento não tem o WhatsApp do cliente. Copie a mensagem ou adicione o número em Editar.</p>
                  <button type="button" className="btn btn-secundario btn-bloco" onClick={copiarResposta}><IcCopiar />Copiar mensagem</button>
                </>}
          </form>
        </Folha>
      )}

      {confirmar && (
        <Folha titulo="Apagar orçamento?" fechar={() => setConfirmar(false)}>
          <p style={{ color: 'var(--ink-2)' }}>O orçamento #{orc.numero} de {orc.cliente_nome}, com pagamentos e fotos, será apagado. Isso não pode ser desfeito.</p>
          <div className="acoes">
            <Botao className="btn btn-perigo-cheio btn-bloco" carregando={ocupado === 'apagar'} onClick={apagar}>Apagar definitivamente</Botao>
            <button className="btn btn-secundario btn-bloco" onClick={() => setConfirmar(false)}>Cancelar</button>
          </div>
        </Folha>
      )}
    </>
  );
}

function FolhaPagamento({ orc, falta, fechar, salvo }: { orc: Orcamento; falta: number; fechar: () => void; salvo: () => void }) {
  const avisar = useAviso();
  const [valor, setValor] = useState(falta > 0 ? String(falta.toFixed(2)).replace('.', ',') : '');
  const [forma, setForma] = useState('pix');
  const [dia, setDia] = useState(new Date().toLocaleDateString('sv-SE'));
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    const v = lerDinheiro(valor);
    if (!(v > 0 && v <= 10000000)) { setErro('Digite o valor recebido.'); return; }
    setSalvando(true);
    const { error } = await supabase.from('pagamentos').insert({ empresa_id: orc.empresa_id, orcamento_id: orc.id, valor: v, forma, pago_em: dia, observacao: obs.trim().slice(0, 200) || null });
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    avisar('Pagamento lançado.');
    salvo();
  }
  return (
    <Folha titulo="Lançar pagamento" fechar={fechar}>
      <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
        <Campo rotulo="Valor recebido (R$)" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} erro={erro} maxLength={14} ajuda={falta > 0 ? `Falta ${moeda(falta)}` : undefined} />
        <div className="grade-2">
          <div className="campo">
            <label htmlFor="forma">Forma</label>
            <select id="forma" className="entrada" value={forma} onChange={(e) => setForma(e.target.value)}>
              {Object.entries(FORMAS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </div>
          <Campo rotulo="Data" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
        <Campo rotulo="Observação (opcional)" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={200} placeholder="Ex.: sinal" />
        <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco"><IcDinheiro />Lançar</Botao>
      </form>
    </Folha>
  );
}

function Fotos({ empresaId, orcamentoId }: { empresaId: string; orcamentoId: string }) {
  const avisar = useAviso();
  const pasta = `${empresaId}/${orcamentoId}`;
  const [fotos, setFotos] = useState<{ nome: string; url: string }[] | null>(null);
  const [enviando, setEnviando] = useState(0);
  const [aberta, setAberta] = useState<{ nome: string; url: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    const { data: lista } = await supabase.storage.from('fotos').list(pasta, { limit: 60, sortBy: { column: 'name', order: 'asc' } });
    const nomes = (lista ?? []).filter((f) => f.name && !f.name.startsWith('.')).map((f) => f.name);
    if (!nomes.length) { setFotos([]); return; }
    const { data: urls } = await supabase.storage.from('fotos').createSignedUrls(nomes.map((n) => `${pasta}/${n}`), 3600);
    setFotos(nomes.map((n, i) => ({ nome: n, url: urls?.[i]?.signedUrl ?? '' })).filter((f) => f.url));
  }, [pasta]);
  useEffect(() => { carregar(); }, [carregar]);

  async function enviar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const lista = Array.from(arquivos).slice(0, 10);
    if ((fotos?.length ?? 0) + lista.length > 40) { avisar('Limite de 40 fotos por orçamento.', true); return; }
    setEnviando(lista.length);
    for (const a of lista) {
      try {
        const blob = await comprimir(a);
        const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error } = await supabase.storage.from('fotos').upload(`${pasta}/${nome}`, blob, { contentType: 'image/jpeg', upsert: false });
        if (error) throw error;
      } catch (e) {
        avisar((e as Error).message === 'FORMATO' ? 'Formato de imagem não aceito.' : mensagemErro(e), true);
      }
      setEnviando((n) => n - 1);
    }
    if (input.current) input.current.value = '';
    carregar();
  }

  async function apagar(nome: string) {
    const { error } = await supabase.storage.from('fotos').remove([`${pasta}/${nome}`]);
    if (error) { avisar(mensagemErro(error), true); return; }
    setAberta(null);
    carregar();
  }

  return (
    <section className="secao entrar-4" aria-labelledby="t-fotos">
      <div className="secao-cab">
        <h2 className="rotulo" id="t-fotos">Fotos da obra</h2>
        {fotos && fotos.length > 0 && <span className="sub">{fotos.length}</span>}
      </div>
      <div className="fotos">
        <button className="foto foto-add" onClick={() => input.current?.click()} disabled={enviando > 0}>
          {enviando > 0 ? <span className="girando" aria-hidden="true" /> : <IcCamera />}
          {enviando > 0 ? `Enviando ${enviando}…` : 'Adicionar'}
        </button>
        {fotos === null && [0, 1].map((i) => <div key={i} className="foto esqueleto" style={{ height: 'auto' }} />)}
        {fotos?.map((f) => (
          <button key={f.nome} className="foto" onClick={() => setAberta(f)} aria-label="Ver foto"><img src={f.url} alt="" loading="lazy" /></button>
        ))}
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => enviar(e.target.files)} />
      <p className="sub">Medição, peça pronta, instalação. Só a sua empresa vê estas fotos.</p>
      {aberta && (
        <Folha titulo="Foto da obra" fechar={() => setAberta(null)}>
          <img className="foto-grande" src={aberta.url} alt="Foto da obra" />
          <div className="acoes"><button className="btn btn-perigo btn-bloco" onClick={() => apagar(aberta.nome)}><IcLixo />Apagar foto</button></div>
        </Folha>
      )}
    </section>
  );
}
