import { useState } from 'react';
import { mensagemErro, supabase } from '../lib/supabase';
import { useDados } from '../lib/dados';
import { Botao, Folha, useAviso } from './UI';

export const TIPOS_SUGESTAO: Record<string, string> = { sugestao: 'Sugestão', problema: 'Problema', elogio: 'Elogio', outro: 'Outro' };

/** Folha para o cliente mandar sugestão, problema ou elogio ao dono do VEIO. */
export function FolhaSugestao({ fechar }: { fechar: () => void }) {
  const { empresa } = useDados();
  const avisar = useAviso();
  const [tipo, setTipo] = useState('sugestao');
  const [nota, setNota] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    if (msg.trim().length < 5) { setErro('Escreva pelo menos uma frase.'); return; }
    setErro('');
    setEnviando(true);
    const { error } = await supabase.from('sugestoes').insert({
      empresa_id: empresa!.id, tipo, nota, mensagem: msg.trim().slice(0, 2000), pagina: location.pathname.slice(0, 120),
    });
    setEnviando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    avisar('Obrigado! Sua mensagem chegou para a equipe do VEIO.');
    fechar();
  }

  return (
    <Folha titulo="Ajude a melhorar o VEIO" fechar={fechar}>
      <form className="pilha" onSubmit={(e) => { e.preventDefault(); enviar(); }} noValidate>
        <p className="sub">O que podemos melhorar? Conte o que faltou, o que deu errado ou o que você gostou. A gente lê tudo.</p>
        <div className="abas-linha" role="radiogroup" aria-label="Tipo de mensagem">
          {Object.entries(TIPOS_SUGESTAO).map(([v, r]) => (
            <button key={v} type="button" role="radio" aria-checked={tipo === v} className="chip" aria-selected={tipo === v} onClick={() => setTipo(v)}>{r}</button>
          ))}
        </div>
        <div className="campo">
          <span className="rotulo-campo" id="nota-rot">Sua nota para o VEIO (opcional)</span>
          <div className="estrelas" role="radiogroup" aria-labelledby="nota-rot">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={nota === n} aria-label={`${n} de 5`}
                className={nota !== null && n <= nota ? 'on' : ''} onClick={() => setNota(nota === n ? null : n)}>★</button>
            ))}
          </div>
        </div>
        <div className="campo">
          <label htmlFor="sug-msg">Sua mensagem</label>
          <textarea id="sug-msg" className="entrada" style={{ minHeight: 120 }} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={2000}
            aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'sug-erro' : undefined}
            placeholder={tipo === 'problema' ? 'Ex.: o PDF não abriu no meu celular depois que…' : tipo === 'elogio' ? 'Ex.: o link de aprovação ajudou a fechar…' : 'Ex.: seria bom poder…'} />
          {erro && <span id="sug-erro" className="erro" role="alert">{erro}</span>}
        </div>
        <Botao type="submit" carregando={enviando} className="btn btn-primario btn-bloco">Enviar</Botao>
      </form>
    </Folha>
  );
}
