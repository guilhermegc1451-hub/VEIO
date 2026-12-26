import { useCallback, useEffect, useMemo, useState } from 'react';
import { buscarTudo, CAMPOS_ORC, mensagemErro, supabase, type Orcamento } from '../lib/supabase';
import { formatarTelefone, linkWhatsApp, moeda } from '../lib/formato';
import { irPara } from '../lib/rota';
import { iniciais, useDados } from '../lib/dados';
import { listarAcompanhamento, mensagemAcomp, type ItemAcomp, type TipoAcomp } from '../lib/acompanhamento';
import { Folha, Vazio, useAviso } from '../components/UI';
import { IcCheckCirc, IcCopiar, IcEnviar, IcVoltar } from '../components/Icones';
import '../reajuste.css';

const ABAS: { id: TipoAcomp; rotulo: string; vazio: string }[] = [
  { id: 'retomar', rotulo: 'Retomar', vazio: 'Nenhum orçamento parado. Quando um cliente ficar 2 dias sem responder, ele aparece aqui.' },
  { id: 'cobrar', rotulo: 'Cobrar', vazio: 'Nenhum saldo para cobrar agora.' },
  { id: 'avaliar', rotulo: 'Avaliar', vazio: 'Quando um orçamento for marcado como “Instalado”, peça a avaliação e a indicação por aqui.' },
];
const ACAO: Record<TipoAcomp, string> = { retomar: 'Retomar conversa', cobrar: 'Cobrar com educação', avaliar: 'Pedir avaliação' };

/** Carrega orçamentos e pagamentos e devolve as três listas de acompanhamento. */
export function useAcompanhamento() {
  const [orcs, setOrcs] = useState<Orcamento[] | null>(null);
  const [pagoPor, setPagoPor] = useState(new Map<string, number>());
  const carregar = useCallback(async () => {
    const [o, p] = await Promise.all([
      buscarTudo<Orcamento>((de, ate) => supabase.from('orcamentos').select(CAMPOS_ORC).order('criado_em', { ascending: false }).order('id').range(de, ate)),
      buscarTudo<{ orcamento_id: string; valor: number }>((de, ate) => supabase.from('pagamentos').select('orcamento_id, valor').order('id').range(de, ate)),
    ]);
    const m = new Map<string, number>();
    p.data.forEach((x) => m.set(x.orcamento_id, (m.get(x.orcamento_id) ?? 0) + Number(x.valor)));
    setPagoPor(m);
    setOrcs(o.data);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const listas = useMemo(() => (orcs ? listarAcompanhamento(orcs, pagoPor) : null), [orcs, pagoPor]);
  return { listas, carregar };
}

export function Acompanhamento() {
  const { empresa } = useDados();
  const avisar = useAviso();
  const { listas, carregar } = useAcompanhamento();
  const [aba, setAba] = useState<TipoAcomp>(() => (new URLSearchParams(location.search).get('aba') as TipoAcomp) || 'retomar');
  const [aberto, setAberto] = useState<ItemAcomp | null>(null);
  const [texto, setTexto] = useState('');
  const [feitos, setFeitos] = useState<Set<string>>(new Set());

  const itens = (listas?.[aba] ?? []).filter((i) => !feitos.has(`${i.tipo}:${i.orc.id}`));

  async function marcar(it: ItemAcomp, aviso?: string) {
    setFeitos((f) => new Set(f).add(`${it.tipo}:${it.orc.id}`));
    const { error } = await supabase.rpc('marcar_acompanhamento', { p_orcamento: it.orc.id, p_tipo: it.tipo });
    if (error) { avisar(mensagemErro(error), true); carregar(); return; }
    window.dispatchEvent(new Event('veio:acompanhamento'));
    if (aviso) avisar(aviso);
  }

  function abrir(it: ItemAcomp) { setTexto(mensagemAcomp(it, empresa!)); setAberto(it); }

  function enviarWhats() {
    if (!aberto) return;
    window.open(linkWhatsApp(aberto.orc.cliente_telefone, texto.trim()), '_blank', 'noopener,noreferrer');
    marcar(aberto, aberto.tipo === 'avaliar' ? 'Pedido de avaliação enviado.' : 'Marcado. Ele volta para a lista em 3 dias se não resolver.');
    setAberto(null);
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(texto.trim()); avisar('Mensagem copiada.'); } catch { avisar('Não deu para copiar. Selecione o texto e copie.', true); }
  }

  const n = (t: TipoAcomp) => (listas?.[t] ?? []).filter((i) => !feitos.has(`${i.tipo}:${i.orc.id}`)).length;

  return (
    <>
      <header className="topo entrar">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={() => history.back()} aria-label="Voltar"><IcVoltar /></button>
          <div>
            <h1>Acompanhamento</h1>
            <p className="sub">Quem precisa de uma mensagem sua hoje</p>
          </div>
        </div>
      </header>
      <div className="abas-linha entrar" role="tablist" aria-label="Tipo de acompanhamento">
        {ABAS.map((a) => (
          <button key={a.id} role="tab" className="chip" aria-selected={aba === a.id} onClick={() => setAba(a.id)}>{a.rotulo} ({n(a.id)})</button>
        ))}
      </div>

      {aba === 'avaliar' && !empresa?.link_avaliacao && (
        <div className="faixa-plano" role="status"><span>Cadastre o link de avaliação do Google para ele ir junto na mensagem.</span><button onClick={() => irPara('/ajustes/cobranca')}>Cadastrar</button></div>
      )}

      {aba === 'retomar' && itens.length > 0 && (
        <button className="btn btn-secundario btn-pequeno reaj-atalho" onClick={() => irPara('/catalogo/reajuste')}>Seus preços vão mudar? Avise os clientes</button>
      )}

      {listas === null ? <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>
        : itens.length === 0 ? <Vazio icone={<IcCheckCirc />} titulo="Tudo em dia" texto={ABAS.find((a) => a.id === aba)!.vazio} />
        : (
          <div className="lista entrar-2">
            {itens.map((it) => (
              <article key={it.orc.id} className="cartao acomp-cartao">
                <button className="acomp-topo" onClick={() => irPara(`/orcamentos/${it.orc.id}`)}>
                  <span className="avatar" aria-hidden="true">{iniciais(it.orc.cliente_nome)}</span>
                  <span className="acomp-info">
                    <strong>{it.orc.cliente_nome} <span className="sub">#{it.orc.numero}</span></strong>
                    <span className={`acomp-ctx ${it.tipo}`}>{it.contexto}</span>
                  </span>
                  <span className="acomp-valor num">{moeda(it.tipo === 'cobrar' ? it.saldo : it.orc.total)}</span>
                </button>
                <div className="acomp-acoes">
                  <button className="btn btn-primario btn-pequeno" onClick={() => abrir(it)}><IcEnviar />{ACAO[it.tipo]}</button>
                  <button className="btn btn-fantasma btn-pequeno" onClick={() => marcar(it, 'Resolvido.')}>Já resolvi</button>
                </div>
              </article>
            ))}
          </div>
        )}

      {aberto && (
        <Folha titulo={ACAO[aberto.tipo]} fechar={() => setAberto(null)}>
          <div className="pilha">
            <p className="sub">Para {aberto.orc.cliente_nome}{aberto.orc.cliente_telefone ? ` · ${formatarTelefone(aberto.orc.cliente_telefone)}` : ''}. Você pode mudar o texto antes de enviar.</p>
            <div className="campo">
              <label htmlFor="msg-acomp">Mensagem</label>
              <textarea id="msg-acomp" className="entrada" style={{ minHeight: 180 }} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1500} />
            </div>
            {aberto.orc.cliente_telefone
              ? <button className="btn btn-primario btn-bloco" onClick={enviarWhats} disabled={!texto.trim()}><IcEnviar />Abrir no WhatsApp</button>
              : <p className="sub">Este cliente está sem WhatsApp cadastrado. Copie a mensagem e envie por onde preferir.</p>}
            <button className="btn btn-secundario btn-bloco" onClick={copiar}><IcCopiar />Copiar mensagem</button>
            {!aberto.orc.cliente_telefone && <button className="btn btn-fantasma btn-bloco" onClick={() => { marcar(aberto, 'Marcado como enviado.'); setAberto(null); }}>Já enviei</button>}
          </div>
        </Folha>
      )}
    </>
  );
}
