import { useCallback, useEffect, useState } from 'react';
import { supabase, mensagemErro, type Item, type Orcamento, type Status } from '../lib/supabase';
import { data, formatarTelefone, linkWhatsApp, moeda, numero, STATUS, UNIDADE_CURTA } from '../lib/formato';
import { irPara } from '../lib/rota';
import { planoAtivo, useDados } from '../lib/dados';
import { compartilharOuBaixar, gerarPdf } from '../lib/pdf';
import { Botao, Folha, useAviso } from '../components/UI';
import { IcCopiar, IcEditar, IcEnviar, IcLixo, IcPdf, IcVoltar } from '../components/Icones';

const ORDEM: Status[] = ['rascunho', 'enviado', 'aprovado', 'producao', 'instalado', 'recusado'];

export function Ver({ id }: { id: string }) {
  const { empresa, pedras, servicos } = useDados();
  const avisar = useAviso();
  const [orc, setOrc] = useState<Orcamento | null>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [ocupado, setOcupado] = useState<'' | 'pdf' | 'zap' | 'dup' | 'apagar'>('');
  const [confirmar, setConfirmar] = useState(false);

  const carregar = useCallback(async () => {
    const [o, i] = await Promise.all([
      supabase.from('orcamentos').select('*').eq('id', id).maybeSingle(),
      supabase.from('orcamento_itens').select('*').eq('orcamento_id', id).order('ordem'),
    ]);
    if (o.error || !o.data) { avisar('Orçamento não encontrado.', true); irPara('/orcamentos', true); return; }
    setOrc(o.data as Orcamento);
    setItens((i.data ?? []) as Item[]);
  }, [id, avisar]);
  useEffect(() => { carregar(); }, [carregar]);

  async function mudarStatus(s: Status) {
    if (!orc || s === orc.status) return;
    const anterior = orc.status;
    setOrc({ ...orc, status: s });
    const { error } = await supabase.from('orcamentos').update({ status: s }).eq('id', orc.id);
    if (error) { setOrc({ ...orc, status: anterior }); avisar(mensagemErro(error), true); }
  }

  const textoZap = (o: Orcamento) =>
    `Olá, ${o.cliente_nome}! Segue o orçamento nº ${o.numero} da ${empresa?.nome}.\nTotal: ${moeda(o.total)}\nVálido por ${o.validade_dias} dias.`;

  async function pdf(enviar: boolean) {
    if (!orc || !empresa) return;
    setOcupado(enviar ? 'zap' : 'pdf');
    try {
      const arquivo = await gerarPdf({ empresa, orcamento: orc, itens, pedras, servicos });
      if (enviar) {
        const r = await compartilharOuBaixar(arquivo, textoZap(orc));
        // Sem compartilhar arquivo no aparelho: abre o WhatsApp com a mensagem (o PDF já foi baixado).
        if (r === 'baixado') window.open(linkWhatsApp(orc.cliente_telefone, textoZap(orc) + '\n(PDF em anexo)'), '_blank', 'noopener,noreferrer');
        if (orc.status === 'rascunho') await mudarStatus('enviado');
      } else {
        const url = URL.createObjectURL(arquivo);
        const a = document.createElement('a');
        a.href = url; a.download = arquivo.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch {
      avisar('Não foi possível gerar o PDF.', true);
    } finally {
      setOcupado('');
    }
  }

  async function duplicar() {
    if (!orc || !empresa) return;
    setOcupado('dup');
    const { data: novo, error } = await supabase.rpc('salvar_orcamento', {
      dados: {
        id: '', empresa_id: empresa.id, cliente_nome: orc.cliente_nome, cliente_telefone: orc.cliente_telefone ?? '',
        observacoes: orc.observacoes ?? '', desconto: Number(orc.desconto), validade_dias: orc.validade_dias,
        itens: itens.map((i) => ({ tipo: i.tipo, descricao: i.descricao, pedra_id: i.pedra_id ?? '', servico_id: i.servico_id ?? '', comprimento_cm: i.comprimento_cm ?? '', largura_cm: i.largura_cm ?? '', quantidade: i.quantidade })),
      },
    });
    setOcupado('');
    if (error) { avisar(mensagemErro(error), true); return; }
    avisar('Cópia criada.');
    irPara(`/orcamentos/${novo}`);
  }

  async function apagar() {
    if (!orc) return;
    setOcupado('apagar');
    const { error } = await supabase.from('orcamentos').delete().eq('id', orc.id);
    setOcupado('');
    if (error) { avisar(mensagemErro(error), true); return; }
    setConfirmar(false);
    avisar('Orçamento apagado.');
    irPara('/orcamentos', true);
  }

  if (!orc) return <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>;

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

      <section className="cartao entrar">
        <p className="rotulo">{orc.cliente_nome}</p>
        {orc.cliente_telefone && <p className="sub" style={{ color: 'var(--ink-3)' }}>{formatarTelefone(orc.cliente_telefone)}</p>}
        <div className="tabela-itens" style={{ marginTop: 8 }}>
          {itens.map((i) => {
            const nome = i.tipo === 'peca' ? pedras.find((p) => p.id === i.pedra_id)?.nome : servicos.find((s) => s.id === i.servico_id)?.nome;
            const un = servicos.find((s) => s.id === i.servico_id)?.unidade ?? 'un';
            return (
              <div key={i.id}>
                <span className="d">{i.descricao}{i.tipo === 'peca' && nome ? ` · ${nome}` : ''}</span>
                <span className="v">{moeda(i.subtotal)}</span>
                <span className="m">
                  {i.tipo === 'peca'
                    ? `${numero(i.comprimento_cm)} × ${numero(i.largura_cm)} cm × ${numero(i.quantidade)} = ${numero(i.area_m2)} m² a ${moeda(i.preco_unit)}/m²`
                    : `${numero(i.quantidade)} ${UNIDADE_CURTA[un]} a ${moeda(i.preco_unit)}`}
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="linha-kv"><span>Subtotal</span><span>{moeda(orc.subtotal)}</span></div>
          {Number(orc.desconto) > 0 && <div className="linha-kv"><span>Desconto</span><span>− {moeda(orc.desconto)}</span></div>}
          <div className="resumo-total"><span className="rotulo">Total</span><span className="val">{moeda(orc.total)}</span></div>
        </div>
        {orc.observacoes && <p style={{ marginTop: 14, color: 'var(--ink-2)', fontSize: '0.9375rem', whiteSpace: 'pre-wrap' }}>{orc.observacoes}</p>}
      </section>

      <div className="acoes entrar-2">
        <Botao className="btn btn-primario btn-bloco" carregando={ocupado === 'zap'} onClick={() => pdf(true)}><IcEnviar />Enviar pelo WhatsApp</Botao>
        <div className="acoes-2">
          <Botao className="btn btn-secundario" carregando={ocupado === 'pdf'} onClick={() => pdf(false)}><IcPdf />Baixar PDF</Botao>
          <button className="btn btn-secundario" onClick={() => irPara(`/orcamentos/${orc.id}/editar`)}><IcEditar />Editar</button>
        </div>
      </div>

      <section className="secao entrar-3" aria-labelledby="t-status">
        <h2 className="rotulo" id="t-status">Situação</h2>
        <div className="status-grade" role="group" aria-labelledby="t-status">
          {ORDEM.map((s) => (
            <button key={s} className="chip" aria-pressed={orc.status === s} onClick={() => mudarStatus(s)}>{STATUS[s].rotulo}</button>
          ))}
        </div>
      </section>

      <div className="acoes-2" style={{ marginTop: 24 }}>
        <Botao className="btn btn-fantasma" carregando={ocupado === 'dup'} onClick={duplicar} disabled={!planoAtivo(empresa)}><IcCopiar />Duplicar</Botao>
        <button className="btn btn-perigo" onClick={() => setConfirmar(true)}><IcLixo />Apagar</button>
      </div>

      {confirmar && (
        <Folha titulo="Apagar orçamento?" fechar={() => setConfirmar(false)}>
          <p style={{ color: 'var(--ink-2)' }}>O orçamento #{orc.numero} de {orc.cliente_nome} será apagado. Isso não pode ser desfeito.</p>
          <div className="acoes">
            <Botao className="btn btn-primario btn-bloco" style={{ background: 'var(--danger)' }} carregando={ocupado === 'apagar'} onClick={apagar}>Apagar definitivamente</Botao>
            <button className="btn btn-secundario btn-bloco" onClick={() => setConfirmar(false)}>Cancelar</button>
          </div>
        </Folha>
      )}
    </>
  );
}
