import { LinksLegais } from './Legal';
import { useEffect, useState, type FormEvent, useRef } from 'react';
import { supabase, mensagemErro } from '../lib/supabase';
import { RAMOS, type Ramo } from '../lib/ramos';
import { TURNSTILE_SITEKEY, Turnstile, type TurnstileRef } from '../components/Turnstile';
import { avaliarSenha, emailValido } from '../lib/formato';
import { Botao, Campo, CampoSenha } from '../components/UI';
import { IcAlerta, IcEmail, IcOk } from '../components/Icones';
import { Veios } from '../components/Veios';

type Modo = 'entrar' | 'criar' | 'esqueci' | 'nova-senha' | 'confira-email';

export function Auth({ recuperacao, aoTrocarSenha }: { recuperacao?: boolean; aoTrocarSenha?: () => void }) {
  const [modo, setModo] = useState<Modo>(recuperacao ? 'nova-senha' : 'entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [ramo, setRamo] = useState<Ramo | ''>('');
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [erroRobo, setErroRobo] = useState(false);
  const robo = useRef<TurnstileRef>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [falhas, setFalhas] = useState(0);
  const [espera, setEspera] = useState(0);

  useEffect(() => { if (recuperacao) setModo('nova-senha'); }, [recuperacao]);

  // Trava local após várias tentativas erradas (o Supabase também limita no servidor).
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  function trocar(m: Modo) {
    setModo(m); setErros({}); setErroGeral(''); setOkMsg(''); setSenha(''); setSenha2('');
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral(''); setOkMsg('');
    const er: Record<string, string> = {};
    if (modo !== 'nova-senha' && !emailValido(email)) er.email = 'Digite um e-mail válido.';
    if (modo === 'entrar' && !senha) er.senha = 'Digite sua senha.';
    if (modo === 'criar' || modo === 'nova-senha') {
      if (!avaliarSenha(senha).valida) er.senha = 'A senha precisa de 8 caracteres, com letra e número.';
      if (senha !== senha2) er.senha2 = 'As senhas não são iguais.';
    }
    if (modo === 'criar' && empresa.trim().length < 2) er.empresa = 'Digite o nome da empresa.';
    if (modo === 'criar' && !ramo) er.ramo = 'Escolha o ramo da empresa.';
    setErros(er);
    if (Object.keys(er).length) return;
    if (espera > 0) return;

    const comRobo = TURNSTILE_SITEKEY && modo !== 'nova-senha';
    if (comRobo && !captcha) { setErroGeral(erroRobo ? 'Não foi possível carregar a verificação. Atualize a página.' : 'Aguarde a verificação “não sou robô” terminar.'); return; }
    const captchaToken = comRobo ? captcha ?? undefined : undefined;
    setCarregando(true);
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha, options: { captchaToken } });
        if (error) {
          const n = falhas + 1;
          setFalhas(n);
          if (n >= 5) { setEspera(30); setFalhas(0); }
          throw error;
        }
      } else if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: { data: { empresa: empresa.trim().slice(0, 120), ramo }, emailRedirectTo: location.origin, captchaToken },
        });
        if (error) throw error;
        if (!data.session) trocar('confira-email');
      } else if (modo === 'esqueci') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin, captchaToken });
        if (error) throw error;
        // Mesma mensagem exista ou não a conta (não revela quais e-mails estão cadastrados).
        setOkMsg('Se este e-mail tiver conta, enviamos um link para criar uma nova senha. Abra o link neste mesmo celular.');
      } else if (modo === 'nova-senha') {
        const { error } = await supabase.auth.updateUser({ password: senha });
        if (error) throw error;
        setOkMsg('Senha alterada com sucesso.');
        aoTrocarSenha?.();
      }
    } catch (err) {
      setErroGeral(mensagemErro(err));
    } finally {
      setCarregando(false);
      if (comRobo) robo.current?.reset(); // cada verificação vale uma vez
    }
  }

  const titulos: Record<Modo, [string, string]> = {
    entrar: ['Entrar', 'Acesse os orçamentos da sua empresa.'],
    criar: ['Criar conta', '14 dias grátis. Sem cartão de crédito.'],
    esqueci: ['Esqueci a senha', 'Enviamos um link para você criar uma nova.'],
    'nova-senha': ['Nova senha', 'Escolha uma senha forte para sua conta.'],
    'confira-email': ['Confira seu e-mail', ''],
  };

  return (
    <main className="auth">
      <aside className="auth-lado">
        <img src="/logo-veio-branca.png" alt="VEIO" width={180} height={57} className="entrar" />
        <div className="entrar-2">
          <h2>Orçamento sob medida, do jeito profissional.</h2>
          <p>Para marmorarias, vidraçarias, marcenarias, serralherias e quem vende sob medida. Digite as medidas, o VEIO calcula e o cliente aprova pelo celular.</p>
        </div>
        <Veios />
        <p className="entrar-3" style={{ fontSize: '0.8125rem' }}>Seus dados ficam protegidos e separados de outras empresas.</p>
      </aside>

      <section className="auth-form">
        <div className="auth-caixa entrar">
          <div className="auth-topo">
            <img src="/logo-veio.png" alt="VEIO" width={112} height={36} className="logo-escura" />
            <h1>{titulos[modo][0]}</h1>
            {titulos[modo][1] && <p>{titulos[modo][1]}</p>}
          </div>

          {modo === 'confira-email' ? (
            <div className="pilha">
              <div className="alerta alerta-ok"><IcEmail /><span>Enviamos um link de confirmação para <strong>{email}</strong>. Abra o e-mail e toque no link para ativar sua conta.</span></div>
              <button className="btn btn-secundario btn-bloco" onClick={() => trocar('entrar')}>Voltar para entrar</button>
            </div>
          ) : (
            <>
              {(modo === 'entrar' || modo === 'criar') && (
                <div className="abas" role="tablist" aria-label="Entrar ou criar conta">
                  <button role="tab" aria-selected={modo === 'entrar'} onClick={() => trocar('entrar')}>Entrar</button>
                  <button role="tab" aria-selected={modo === 'criar'} onClick={() => trocar('criar')}>Criar conta</button>
                </div>
              )}

              <form className="pilha" onSubmit={enviar} noValidate>
                {modo === 'criar' && (
                  <>
                    <Campo rotulo="Nome da empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)} erro={erros.empresa} maxLength={120} autoComplete="organization" placeholder="Ex.: Vidraçaria Santa Rita" />
                    <div className="campo">
                      <label htmlFor="ramo">Ramo</label>
                      <select id="ramo" className="entrada" value={ramo} onChange={(e) => setRamo(e.target.value as Ramo)} aria-invalid={erros.ramo ? true : undefined}>
                        <option value="">Escolha…</option>
                        {RAMOS.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
                      </select>
                      {erros.ramo && <span className="erro" role="alert">{erros.ramo}</span>}
                    </div>
                  </>
                )}
                {modo !== 'nova-senha' && (
                  <Campo rotulo="E-mail" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} erro={erros.email} autoComplete="email" maxLength={254} placeholder="voce@email.com" />
                )}
                {modo !== 'esqueci' && (
                  <CampoSenha
                    rotulo={modo === 'nova-senha' ? 'Nova senha' : 'Senha'}
                    valor={senha} mudar={setSenha} erro={erros.senha}
                    mostrarForca={modo === 'criar' || modo === 'nova-senha'}
                    autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
                  />
                )}
                {(modo === 'criar' || modo === 'nova-senha') && (
                  <CampoSenha rotulo="Repita a senha" valor={senha2} mudar={setSenha2} erro={erros.senha2} autoComplete="new-password" />
                )}

                {erroGeral && <div className="alerta alerta-erro" role="alert"><IcAlerta /><span>{erroGeral}</span></div>}
                {okMsg && <div className="alerta alerta-ok" role="status"><IcOk /><span>{okMsg}</span></div>}
                {espera > 0 && <div className="alerta alerta-aviso" role="status"><IcAlerta /><span>Muitas tentativas. Tente de novo em {espera}s.</span></div>}

                {TURNSTILE_SITEKEY && modo !== 'nova-senha' && (
                  <Turnstile key={modo} ref={robo} acao={modo === 'criar' ? 'signup' : modo === 'esqueci' ? 'recuperar' : 'login'} onToken={setCaptcha} onErro={() => setErroRobo(true)} />
                )}

                <Botao type="submit" carregando={carregando} disabled={espera > 0} className="btn btn-primario btn-bloco">
                  {{ entrar: 'Entrar', criar: 'Criar conta grátis', esqueci: 'Enviar link', 'nova-senha': 'Salvar nova senha' }[modo]}
                </Botao>
              </form>

              {modo === 'entrar' && <button className="link" style={{ justifySelf: 'center' }} onClick={() => trocar('esqueci')}>Esqueci minha senha</button>}
              {modo === 'esqueci' && <button className="link" style={{ justifySelf: 'center' }} onClick={() => trocar('entrar')}>Voltar para entrar</button>}
              {modo === 'criar' && <p className="rodape-auth">Ao criar a conta, você concorda com os <a href="/termos">Termos de uso</a> e a <a href="/privacidade">Política de privacidade</a>.</p>}
              <LinksLegais className="links-legais rodape-auth" />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
