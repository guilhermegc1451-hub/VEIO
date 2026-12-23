import { useCallback, useEffect, useRef, useState } from 'react';
import { irPara } from '../lib/rota';
import { TELAS_SUPORTE, chamarPessoa, encerrarSuporte, enviarSuporte, lerSuporte, type Conversa } from '../lib/suporte';
import { Folha } from './UI';
import { IcSubir } from './Icones';

const PERGUNTAS = ['Como faço um orçamento?', 'Onde coloco a instalação?', 'Como mando para o cliente?', 'Como coloco minha logo?'];
const hora = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Conversa de ajuda: a assistente responde primeiro e chama uma pessoa quando não sabe. */
export function FolhaSuporte({ fechar }: { fechar: () => void }) {
  const [conversa, setConversa] = useState<Conversa | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'chamar' | 'encerrar'>('');
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState('');
  const lista = useRef<HTMLDivElement>(null);

  const ler = useCallback(async () => {
    const c = await lerSuporte(true);
    if (c) setConversa(c);
    return !!c;
  }, []);
  useEffect(() => {
    ler().then((ok) => { if (!ok) { setConversa({ status: null, novas: 0, mensagens: [] }); setErro('Não consegui abrir a conversa. Confira sua internet.'); } });
    const relogio = setInterval(() => { if (document.visibilityState === 'visible') ler(); }, 5000);
    return () => clearInterval(relogio);
  }, [ler]);

  const msgs = conversa?.mensagens ?? [];
  const pessoa = conversa?.status === 'pessoa';
  // A assistente segue ajudando até alguém da equipe responder.
  const comIa = !msgs.some((m) => m.autor === 'dono');
  const ultimo = msgs[msgs.length - 1]?.id;
  // A mensagem que acabou de sair aparece na hora; quando o banco devolve a lista, ela já está lá.
  const saindo = enviando && !msgs.slice(-3).some((m) => m.autor === 'cliente' && m.texto === enviando) ? enviando : '';
  useEffect(() => { const l = lista.current; if (l) l.scrollTop = l.scrollHeight; }, [ultimo, enviando]);

  async function mandar(t: string) {
    const v = t.trim();
    if (!v || enviando) return;
    setErro(''); setTexto(''); setEnviando(v);
    const falha = await enviarSuporte(v);
    await ler();
    setEnviando('');
    if (falha) { setErro(falha); setTexto(v); }
  }
  function abrirTela(tela: string) {
    fechar();
    if (tela === 'sugestao') window.dispatchEvent(new Event('veio:sugestao'));
    else irPara(TELAS_SUPORTE[tela][0]);
  }
  async function pedirPessoa() {
    if (ocupado) return;
    setErro(''); setOcupado('chamar');
    const falha = await chamarPessoa();
    await ler();
    setOcupado('');
    if (falha) setErro(falha);
  }
  async function encerrar() {
    if (ocupado) return;
    setErro(''); setOcupado('encerrar');
    const falha = await encerrarSuporte();
    await ler();
    setOcupado(''); setConfirmar(false);
    if (falha) setErro(falha);
  }

  return (
    <Folha titulo="Ajuda" fechar={fechar}>
      <div className="sup">
        <div className={`sup-lista${conversa && msgs.length === 0 && !enviando ? ' curta' : ''}`} data-foco ref={lista} role="log" aria-label="Conversa" tabIndex={0}>
          <div className="sup-msg ia"><p>Oi! Sou a assistente virtual do VEIO. Me conta o que você quer fazer.</p></div>
          {msgs.map((m) => m.autor === 'sistema' ? <p key={m.id} className="sup-nota">{m.texto}</p> : (
            <div key={m.id} className={`sup-msg ${m.autor}`}>
              {m.autor === 'dono' && <strong>Equipe do VEIO</strong>}
              <p>{m.texto}</p>
              {m.tela && TELAS_SUPORTE[m.tela] && <button className="btn btn-pequeno sup-ir" onClick={() => abrirTela(m.tela!)}>{TELAS_SUPORTE[m.tela][1]}</button>}
              <small>{hora(m.criado_em)}</small>
            </div>
          ))}
          {saindo && <div className="sup-msg cliente"><p>{saindo}</p></div>}
          {enviando && comIa && <div className="sup-msg ia sup-digitando" role="status" aria-label="Escrevendo a resposta"><i /><i /><i /></div>}
        </div>

        {conversa && msgs.length === 0 && !enviando && (
          <div className="sup-perguntas">{PERGUNTAS.map((p) => <button key={p} className="chip" onClick={() => mandar(p)}>{p}</button>)}</div>
        )}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {conversa && msgs.length > 0 && !enviando && (confirmar ? (
          <div className="sup-confirma" role="group" aria-label="Encerrar a conversa">
            <span>Encerrar a conversa?</span>
            <button className="btn btn-primario btn-pequeno" onClick={encerrar} disabled={!!ocupado}>{ocupado === 'encerrar' ? 'Encerrando…' : 'Encerrar'}</button>
            <button className="btn btn-fantasma btn-pequeno" onClick={() => setConfirmar(false)}>Voltar</button>
          </div>
        ) : (
          <div className="sup-acoes">
            {!pessoa && <button className="sup-pessoa" onClick={pedirPessoa} disabled={!!ocupado}>{ocupado === 'chamar' ? 'Chamando…' : 'Falar com uma pessoa'}</button>}
            <button className="sup-pessoa sup-encerrar" onClick={() => setConfirmar(true)} disabled={!!ocupado}>Encerrar conversa</button>
          </div>
        ))}
        <form className="sup-form" onSubmit={(e) => { e.preventDefault(); mandar(texto); }}>
          <textarea className="entrada" rows={1} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} aria-label="Sua mensagem" enterKeyHint="send"
            placeholder={pessoa ? 'Sua mensagem' : 'Escreva sua dúvida'}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); mandar(texto); } }} />
          <button type="submit" className="btn btn-primario" aria-label="Enviar" disabled={!texto.trim() || !!enviando}><IcSubir /></button>
        </form>
        <p className="sup-pe">{pessoa ? 'Pode fechar: a resposta fica guardada aqui em Ajuda. ' : 'A assistente é uma IA e pode errar. '}Não mande senha nem dados de cartão.</p>
      </div>
    </Folha>
  );
}
