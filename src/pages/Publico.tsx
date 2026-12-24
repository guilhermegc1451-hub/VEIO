import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QuadroAssinatura } from '../components/Assinatura';
import { pixCopiaECola, type TipoPix } from '../lib/pix';
import { MOTIVOS_NEGOCIAR, mensagemErro, supabase, urlLogo } from '../lib/supabase';
import { data, formatarTelefone, linkWhatsApp, moeda, numero, UNIDADE_CURTA } from '../lib/formato';
import { iniciais } from '../lib/dados';
import { Botao, Campo, Folha } from '../components/UI';
import { Veios } from '../components/Veios';
import { descreverMedida } from '../lib/ramos';
import { IcAlerta, IcCheckCirc, IcCopiar, IcEnviar } from '../components/Icones';

interface Publico {
  numero: number; cliente_nome: string; status: string; criado_em: string; validade_dias: number;
  subtotal: number; desconto: number; total: number; observacoes: string | null;
  cond_pagamento: string | null; prazo_entrega: string | null; garantia: string | null;
  aprovado_em: string | null; aprovado_por: string | null; vencido: boolean;
  negociar_em: string | null; negociar_motivo: string | null;
  assinado: boolean;
  empresa: { nome: string; telefone: string | null; cidade: string | null; logo_path: string | null; chave_pix: string | null; tipo_pix: TipoPix | null };
  itens: { tipo: string; descricao: string; material: string | null; comprimento_cm: number | null; largura_cm: number | null; quantidade: number; area_m2: number; unidade: string | null; subtotal: number }[];
}

/** Link personalizado: acha o orçamento pelo código e mostra a mesma página de sempre. */
export function PublicoPorLink({ empresa, codigo }: { empresa: string; codigo: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const buscar = useCallback(() => {
    setFalhou(false);
    supabase.rpc('orcamento_por_link', { p_empresa: empresa, p_codigo: codigo }).then(({ data: t, error }) => { if (error) setFalhou(true); else setToken((t as string | null) ?? 'nenhum'); });
  }, [empresa, codigo]);
  useEffect(buscar, [buscar]);
  if (falhou) return <main className="auth-form" style={{ minHeight: '100dvh' }}><div className="auth-caixa" style={{ textAlign: 'center' }}><h1>Não abriu</h1><p className="sub">Verifique sua internet e tente de novo.</p><button className="btn btn-primario" onClick={buscar}>Tentar de novo</button></div></main>;
  if (!token) return <div className="publico"><div className="publico-topo" style={{ minHeight: 180 }} /><div className="publico-corpo"><div className="esqueleto" style={{ height: 260 }} /></div></div>;
  return <Publico token={token} />;
}

export function Publico({ token }: { token: string }) {
  const [o, setO] = useState<Publico | null | undefined>(undefined);
  const [aprovar, setAprovar] = useState(false);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [negociar, setNegociar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [extra, setExtra] = useState('');
  const [erroNeg, setErroNeg] = useState('');
  const [avisado, setAvisado] = useState(false);
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const aoAssinar = useCallback((png: string | null) => setAssinatura(png), []);
  const [qrPix, setQrPix] = useState<string | null>(null);
  const [copiado, setCopiado] = useState('');

  async function carregar() {
    const { data: d, error } = await supabase.rpc('orcamento_publico', { p_token: token });
    setO(error ? null : (d as Publico | null));
  }
  useEffect(() => { carregar(); document.title = 'Orçamento'; }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const pix = o && o.aprovado_em && o.empresa.chave_pix && o.empresa.tipo_pix
    ? pixCopiaECola({ chave: o.empresa.chave_pix, tipo: o.empresa.tipo_pix, nome: o.empresa.nome, cidade: o.empresa.cidade })
    : null;
  useEffect(() => {
    if (!pix) { setQrPix(null); return; }
    QRCode.toDataURL(pix, { margin: 1, width: 360, color: { dark: '#232428', light: '#ffffff' } }).then(setQrPix).catch(() => setQrPix(null));
  }, [pix]);
  async function copiar(texto: string, qual: string) {
    try { await navigator.clipboard.writeText(texto); setCopiado(qual); setTimeout(() => setCopiado(''), 2500); } catch { setCopiado(''); }
  }
  useEffect(() => { if (o) { document.title = `Orçamento nº ${o.numero} · ${o.empresa.nome}`; setNome((n) => n || o.cliente_nome); } }, [o]);

  async function confirmar() {
    if (nome.trim().length < 2) { setErro('Digite seu nome.'); return; }
    setEnviando(true);
    const { error } = await supabase.rpc('aprovar_orcamento', { p_token: token, p_nome: nome.trim().slice(0, 120), p_assinatura: assinatura });
    setEnviando(false);
    if (error) { setErro(mensagemErro(error)); return; }
    setAprovar(false);
    carregar();
  }

  async function enviarNegociacao() {
    if (!o) return;
    if (!motivo) { setErroNeg('Escolha o que você quer negociar.'); return; }
    setErroNeg('');
    setEnviando(true);
    const { error } = await supabase.rpc('pedir_negociacao', { p_token: token, p_motivo: motivo, p_obs: extra.trim().slice(0, 500) || null });
    setEnviando(false);
    if (error) { setErroNeg(mensagemErro(error)); return; }
    setNegociar(false);
    carregar();
    if (o.empresa.telefone) {
      const msg = `Olá! Sou ${o.cliente_nome}. Sobre o orçamento nº ${o.numero} (${moeda(o.total)}), gostaria de negociar ${MOTIVOS_NEGOCIAR[motivo].texto}.${extra.trim() ? `\n\n${extra.trim().slice(0, 500)}` : ''}`;
      location.href = linkWhatsApp(o.empresa.telefone, msg);
    } else {
      setAvisado(true);
    }
  }

  if (o === undefined) return <div className="publico"><div className="publico-topo" style={{ minHeight: 180 }} /><div className="publico-corpo"><div className="esqueleto" style={{ height: 260 }} /></div></div>;
  if (o === null) {
    return (
      <main className="auth-form" style={{ minHeight: '100dvh' }}>
        <div className="auth-caixa" style={{ textAlign: 'center', justifyItems: 'center' }}>
          <IcAlerta width={40} height={40} />
          <h1>Orçamento não encontrado</h1>
          <p className="sub">O link pode estar incompleto. Peça para a empresa enviar de novo.</p>
        </div>
      </main>
    );
  }

  const logo = urlLogo(o.empresa.logo_path);
  const zap = o.empresa.telefone ? linkWhatsApp(o.empresa.telefone, `Olá! Vi o orçamento nº ${o.numero} e gostaria de conversar.`) : null;
  const vence = new Date(new Date(o.criado_em).getTime() + o.validade_dias * 86400000);
  const podeAprovar = !o.aprovado_em && !o.vencido && (o.status === 'rascunho' || o.status === 'enviado');

  return (
    <div className="publico">
      <header className="publico-topo">
        <Veios variante={2} />
        <div className="marca entrar">
          {logo ? <img src={logo} alt="" /> : <span className="ini" aria-hidden="true">{iniciais(o.empresa.nome)}</span>}
          <div>
            <h1>{o.empresa.nome}</h1>
            <p>{[formatarTelefone(o.empresa.telefone), o.empresa.cidade].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
      </header>

      <main className="publico-corpo">
        <section className="cartao entrar-2" aria-labelledby="t-orc">
          <p className="sobrancelha">Orçamento nº {o.numero}</p>
          <h2 id="t-orc" style={{ marginTop: 4 }}>Olá, {o.cliente_nome.split(' ')[0]}!</h2>
          <p className="sub" style={{ marginTop: 4 }}>Emitido em {data(o.criado_em)} · válido até {vence.toLocaleDateString('pt-BR')}</p>

          <div className="tabela-itens" style={{ marginTop: 12 }}>
            {o.itens.map((i, k) => (
              <div key={k}>
                <span className="d">{i.descricao}{i.tipo === 'peca' && i.material ? ` · ${i.material}` : ''}</span>
                <span className="v">{moeda(i.subtotal)}</span>
                <span className="m">{i.tipo === 'peca'
                  ? descreverMedida(i)
                  : `${numero(i.quantidade)} ${UNIDADE_CURTA[i.unidade ?? 'un'] ?? ''}`}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            {Number(o.desconto) > 0 && <>
              <div className="linha-kv"><span>Subtotal</span><span>{moeda(o.subtotal)}</span></div>
              <div className="linha-kv"><span>Desconto</span><span>− {moeda(o.desconto)}</span></div>
            </>}
            <div className="resumo-total"><span className="rotulo">Total</span><span className="val">{moeda(o.total)}</span></div>
          </div>
        </section>

        {(o.cond_pagamento || o.prazo_entrega || o.garantia || o.observacoes) && (
          <section className="cartao entrar-3" aria-label="Condições">
            {o.cond_pagamento && <div className="linha-kv"><span>Pagamento</span><strong>{o.cond_pagamento}</strong></div>}
            {o.prazo_entrega && <div className="linha-kv"><span>Prazo</span><strong>{o.prazo_entrega}</strong></div>}
            {o.garantia && <div className="linha-kv"><span>Garantia</span><strong>{o.garantia}</strong></div>}
            {o.observacoes && <p style={{ marginTop: 10, color: 'var(--ink-2)', whiteSpace: 'pre-wrap' }}>{o.observacoes}</p>}
          </section>
        )}

        <section className="entrar-4 pilha-p" aria-live="polite">
          {o.aprovado_em ? (
            <div className="alerta alerta-ok"><IcCheckCirc /><span>Orçamento aprovado{o.assinado ? ' e assinado' : ''} por <strong>{o.aprovado_por}</strong> em {data(o.aprovado_em)}. A {o.empresa.nome} já foi avisada.</span></div>
          ) : o.vencido ? (
            <div className="alerta alerta-aviso"><IcAlerta /><span>Este orçamento passou da validade. Fale com a empresa para atualizar os valores.</span></div>
          ) : !podeAprovar ? (
            <div className="alerta alerta-info"><IcAlerta /><span>Este orçamento já foi respondido.</span></div>
          ) : (
            <button className="btn btn-ok btn-bloco" style={{ minHeight: 56, fontSize: '1rem' }} onClick={() => { setErro(''); setAprovar(true); }}><IcCheckCirc />Aprovar orçamento</button>
          )}
          {podeAprovar && o.negociar_em && (
            <div className="alerta alerta-info"><IcEnviar /><span>Você pediu para negociar {MOTIVOS_NEGOCIAR[o.negociar_motivo ?? 'valor']?.texto} em {data(o.negociar_em)}. {avisado || !o.empresa.telefone ? `A ${o.empresa.nome} foi avisada e vai falar com você.` : 'Se a conversa não abriu, toque em “Quero negociar” de novo.'}</span></div>
          )}
          {podeAprovar
            ? <button className="btn btn-secundario btn-bloco" style={{ minHeight: 52 }} onClick={() => { setErroNeg(''); setNegociar(true); }}><IcEnviar />Quero negociar</button>
            : zap && <a className="btn btn-secundario btn-bloco" href={zap} target="_blank" rel="noopener noreferrer"><IcEnviar />Falar com a empresa</a>}
        </section>

        {pix && (
          <section className="cartao entrar-4 pix-cartao" aria-labelledby="t-pix">
            <h2 className="rotulo" id="t-pix">Pagar com Pix</h2>
            <p className="sub">Use o valor combinado com a {o.empresa.nome} (sinal ou total).</p>
            {qrPix && <img className="pix-qr" src={qrPix} alt="QR Code Pix" width={180} height={180} />}
            <div className="linha-kv"><span>Chave</span><strong className="pix-chave">{o.empresa.chave_pix}</strong></div>
            <button className="btn btn-primario btn-bloco" onClick={() => copiar(pix, 'cc')}><IcCopiar />{copiado === 'cc' ? 'Copiado!' : 'Copiar Pix copia e cola'}</button>
            <button className="btn btn-fantasma btn-bloco" onClick={() => copiar(o.empresa.chave_pix!, 'ch')}>{copiado === 'ch' ? 'Chave copiada!' : 'Copiar só a chave'}</button>
          </section>
        )}

        <p className="publico-rodape">Orçamento feito com <strong>VEIO</strong></p>
      </main>

      {negociar && (
        <Folha titulo="Quero negociar" fechar={() => setNegociar(false)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); enviarNegociacao(); }} noValidate>
            <p style={{ color: 'var(--ink-2)' }}>O que você quer conversar com a {o.empresa.nome} sobre o orçamento nº {o.numero}?</p>
            <div className="opcoes-neg" role="radiogroup" aria-label="O que negociar" aria-describedby={erroNeg ? 'neg-erro' : undefined}>
              {Object.entries(MOTIVOS_NEGOCIAR).map(([v, m]) => (
                <button key={v} type="button" role="radio" aria-checked={motivo === v} className="opcao-neg" onClick={() => setMotivo(v)}>{m.rotulo}</button>
              ))}
            </div>
            {erroNeg && <span id="neg-erro" className="erro" role="alert"><IcAlerta width={14} height={14} />{erroNeg}</span>}
            <div className="campo">
              <label htmlFor="neg-extra">Quer explicar melhor? (opcional)</label>
              <textarea id="neg-extra" className="entrada" style={{ minHeight: 80 }} value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={500} placeholder="Ex.: consigo fechar se parcelar em 3x" />
            </div>
            <Botao type="submit" carregando={enviando} className="btn btn-primario btn-bloco">{o.empresa.telefone ? <><IcEnviar />Enviar pelo WhatsApp</> : 'Avisar a empresa'}</Botao>
          </form>
        </Folha>
      )}

      {aprovar && (
        <Folha titulo="Aprovar orçamento" fechar={() => setAprovar(false)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); confirmar(); }} noValidate>
            <p style={{ color: 'var(--ink-2)' }}>Ao confirmar, você aprova o orçamento nº {o.numero} de <strong>{moeda(o.total)}</strong>. A {o.empresa.nome} entra em contato para combinar a medição e o pagamento.</p>
            <Campo rotulo="Seu nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erro} maxLength={120} autoComplete="name" />
            <div className="campo">
              <span className="rotulo-campo">Sua assinatura (opcional)</span>
              <QuadroAssinatura onChange={aoAssinar} />
            </div>
            <Botao type="submit" carregando={enviando} className="btn btn-ok btn-bloco">Confirmar aprovação</Botao>
          </form>
        </Folha>
      )}
    </div>
  );
}
