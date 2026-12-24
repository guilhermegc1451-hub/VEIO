import { useState } from 'react';
import { mensagemErro, supabase, type Empresa, type Orcamento } from '../lib/supabase';
import { apelido, DOMINIO } from '../lib/link';
import { irPara } from '../lib/rota';
import { Botao, Folha, useAviso } from './UI';

export function EditarLink({ empresa, orc, fechar, salvo }: { empresa: Empresa; orc: Orcamento; fechar: () => void; salvo: (nome: string) => void }) {
  const avisar = useAviso();
  const [nome, setNome] = useState(orc.link_nome);
  const [indo, setIndo] = useState(false);
  async function salvar() {
    const n = apelido(nome) || 'orcamento';
    setIndo(true);
    const { error } = await supabase.from('orcamentos').update({ link_nome: n }).eq('id', orc.id);
    setIndo(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    avisar('Link salvo.'); salvo(n);
  }
  return (
    <Folha titulo="Editar o link" fechar={fechar}>
      <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
        <p className="link-previa">{DOMINIO}/{empresa.link}/<strong>{apelido(nome) || 'orcamento'}</strong>-{orc.link_codigo}</p>
        <div className="campo">
          <label htmlFor="link-nome">Nome deste orçamento</label>
          <input id="link-nome" className="entrada" value={nome} onChange={(e) => setNome(apelido(e.target.value, true))} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="cozinha-da-ana" />
          <span className="ajuda">O código no fim não muda: é ele que impede outra pessoa de adivinhar o link. Se você já mandou este orçamento, o link antigo continua abrindo.</span>
        </div>
        <Botao type="submit" carregando={indo} className="btn btn-primario btn-bloco">Salvar link</Botao>
        <button type="button" className="btn btn-fantasma" onClick={() => { fechar(); irPara('/ajustes/empresa'); }}>Mudar “{empresa.link}”</button>
      </form>
    </Folha>
  );
}
