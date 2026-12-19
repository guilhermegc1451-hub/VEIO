import { useEffect, useState } from 'react';
import { supabase, mensagemErro } from '../lib/supabase';
import { avaliarSenha, data, formatarTelefone, soDigitos, telefoneValido } from '../lib/formato';
import { diasDeTeste, useDados } from '../lib/dados';
import { Botao, Campo, CampoSenha, Folha, useAviso } from '../components/UI';
import { IcCadeado, IcSair } from '../components/Icones';

const PLANOS: Record<string, string> = { teste: 'Teste grátis', basico: 'Básico', pro: 'Pro', bloqueado: 'Bloqueado' };

export function Ajustes() {
  const { empresa, recarregar } = useDados();
  const avisar = useAviso();
  const [nome, setNome] = useState(empresa?.nome ?? '');
  const [tel, setTel] = useState(formatarTelefone(empresa?.telefone));
  const [cidade, setCidade] = useState(empresa?.cidade ?? '');
  const [doc, setDoc] = useState(empresa?.documento ?? '');
  const [validade, setValidade] = useState(String(empresa?.validade_dias ?? 7));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [email, setEmail] = useState('');
  const [trocarSenha, setTrocarSenha] = useState(false);
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [erroSenha, setErroSenha] = useState<Record<string, string>>({});

  useEffect(() => { supabase.auth.getUser().then(({ data: d }) => setEmail(d.user?.email ?? '')); }, []);

  async function salvar() {
    const er: Record<string, string> = {};
    if (nome.trim().length < 2) er.nome = 'Digite o nome da marmoraria.';
    if (!telefoneValido(tel)) er.tel = 'Telefone com DDD.';
    const d = soDigitos(doc);
    if (d && !(d.length === 11 || d.length === 14)) er.doc = 'CPF (11) ou CNPJ (14 números).';
    const v = Number(validade);
    if (!(v >= 1 && v <= 90)) er.validade = 'De 1 a 90 dias.';
    setErros(er);
    if (Object.keys(er).length) return;
    setSalvando(true);
    const { error } = await supabase.from('empresas').update({
      nome: nome.trim().slice(0, 120), telefone: soDigitos(tel) || null, cidade: cidade.trim().slice(0, 80) || null,
      documento: d || null, validade_dias: v,
    }).eq('id', empresa!.id);
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    await recarregar();
    avisar('Dados salvos. Eles aparecem no PDF.');
  }

  async function salvarSenha() {
    const er: Record<string, string> = {};
    if (!avaliarSenha(senha).valida) er.senha = 'A senha precisa de 8 caracteres, com letra e número.';
    if (senha !== senha2) er.senha2 = 'As senhas não são iguais.';
    setErroSenha(er);
    if (Object.keys(er).length) return;
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    setTrocarSenha(false); setSenha(''); setSenha2('');
    avisar('Senha alterada.');
  }

  async function sair(todos: boolean) {
    await supabase.auth.signOut({ scope: todos ? 'global' : 'local' });
  }

  const dias = diasDeTeste(empresa);

  return (
    <>
      <header className="topo entrar"><h1>Ajustes</h1></header>

      <section className="cartao entrar" aria-labelledby="t-plano">
        <div className="secao-cab">
          <h2 className="rotulo" id="t-plano">Plano</h2>
          <span className="selo s-rascunho">{PLANOS[empresa?.plano ?? 'teste']}</span>
        </div>
        {dias !== null && (
          <p style={{ color: 'var(--ink-2)', fontSize: '0.9375rem', marginTop: 6 }}>
            {dias > 0 ? `Teste grátis até ${data(empresa!.teste_ate)} (${dias} ${dias === 1 ? 'dia' : 'dias'}).` : 'O teste grátis terminou.'}
          </p>
        )}
      </section>

      <section className="secao entrar-2" aria-labelledby="t-emp">
        <h2 className="rotulo" id="t-emp">Dados da marmoraria (vão no PDF)</h2>
        <form className="cartao pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
          <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} maxLength={120} autoComplete="organization" />
          <Campo rotulo="WhatsApp / telefone" type="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} erro={erros.tel} maxLength={20} placeholder="(11) 99999-9999" />
          <div className="grade-2">
            <Campo rotulo="Cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={80} autoComplete="address-level2" />
            <Campo rotulo="Validade padrão (dias)" inputMode="numeric" value={validade} onChange={(e) => setValidade(e.target.value.replace(/\D/g, ''))} erro={erros.validade} maxLength={2} />
          </div>
          <Campo rotulo="CNPJ ou CPF (opcional)" inputMode="numeric" value={doc} onChange={(e) => setDoc(e.target.value)} erro={erros.doc} maxLength={18} />
          <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco">Salvar dados</Botao>
        </form>
      </section>

      <section className="secao entrar-3" aria-labelledby="t-conta">
        <h2 className="rotulo" id="t-conta">Conta e segurança</h2>
        <div className="cartao pilha">
          <p style={{ color: 'var(--ink-2)', fontSize: '0.9375rem' }}>Entrou como <strong style={{ color: 'var(--ink)' }}>{email}</strong></p>
          <button className="btn btn-secundario btn-bloco" onClick={() => setTrocarSenha(true)}><IcCadeado />Trocar senha</button>
          <button className="btn btn-secundario btn-bloco" onClick={() => sair(false)}><IcSair />Sair deste aparelho</button>
          <button className="btn btn-fantasma btn-bloco" onClick={() => sair(true)}>Sair de todos os aparelhos</button>
        </div>
      </section>

      {trocarSenha && (
        <Folha titulo="Trocar senha" fechar={() => setTrocarSenha(false)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvarSenha(); }} noValidate>
            <CampoSenha rotulo="Nova senha" valor={senha} mudar={setSenha} erro={erroSenha.senha} mostrarForca autoComplete="new-password" />
            <CampoSenha rotulo="Repita a senha" valor={senha2} mudar={setSenha2} erro={erroSenha.senha2} autoComplete="new-password" />
            <Botao type="submit" carregando={salvando} className="btn btn-primario btn-bloco">Salvar nova senha</Botao>
          </form>
        </Folha>
      )}
    </>
  );
}
