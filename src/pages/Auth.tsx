import { LinksLegais } from './Legal';
import { useEffect, useState, type FormEvent, useRef } from 'react';
import { supabase, mensagemErro } from '../lib/supabase';
import { irPara } from '../lib/rota';
import { pixelCadastro } from '../lib/pixel';
import { RAMOS, ramoEscolhido, type Ramo } from '../lib/ramos';
import { TURNSTILE_SITEKEY, Turnstile, type TurnstileRef } from '../components/Turnstile';
import { apagarRascunho, lerRascunho, totalRascunho } from '../lib/rascunho';
import { ondeEstou } from '../lib/instalar';
import { avaliarSenha, moeda, emailValido, soDigitos, telefoneValido } from '../lib/formato';
import { Botao, Campo, CampoSenha } from '../components/UI';
import { IcAlerta, IcEmail, IcOk } from '../components/Icones';
import { Veios } from '../components/Veios';

type Modo = 'entrar' | 'criar' | 'esqueci' | 'nova-senha' | 'confira-email';

export function Auth({ recuperacao, aoTrocarSenha, aviso = '', inicial = 'entrar' }: { recuperacao?: boolean; aoTrocarSenha?: () => void; aviso?: string; inicial?: 'entrar' | 'criar' }) {
  const [modo, setModo] = useState<Modo>(recuperacao ? 'nova-senha' : inicial);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [zap, setZap] = useState('');
  const [ramo, setRamo] = useState<Ramo | ''>(ramoEscolhido);
  // Orçamento montado antes do cadastro: vai junto com a conta, para não se perder se o e-mail abrir em outro navegador.
  const [guardado] = useState(() => { const r = lerRascunho(); return r && totalRascunho(r) > 0 ? r : null; });
  // O Google recusa entrada pelo navegador de dentro do Instagram e do Facebook, de onde vêm os anúncios.
  const [naRede] = useState(() => ondeEstou().startsWith('rede-'));
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [carregandoGoogle, setCarregandoGoogle] = useState(false);
  async function entrarGoogle() {
    setErroGeral(''); setCarregandoGoogle(true);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
    if (error) { setErroGeral(mensagemErro(error)); setCarregandoGoogle(false); }
  }
  const [erroRobo, setErroRobo] = useState(false);
  const robo = useRef<TurnstileRef>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState(aviso);
  useEffect(() => { if (aviso) setErroGeral(aviso); }, [aviso]);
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
      if (modo === 'nova-senha' && senha !== senha2) er.senha2 = 'As senhas não são iguais.';
    }
    if (modo === 'criar' && empresa.trim().length < 2) er.empresa = 'Digite o nome da empresa.';
    if (modo === 'criar' && !ramo) er.ramo = 'Escolha o ramo da empresa.';
    if (modo === 'criar' && !telefoneValido(zap)) er.zap = 'Confira o número, com DDD.';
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
        const levar = guardado && JSON.stringify(guardado).length <= 1800 ? { orcamento: guardado } : {};
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: { data: { empresa: empresa.trim().slice(0, 120), ramo, ...(soDigitos(zap) ? { telefone: soDigitos(zap) } : {}), ...levar }, emailRedirectTo: location.origin, captchaToken },
        });
        if (error) throw error;
        pixelCadastro();
        if (!data.session) { if ('orcamento' in levar) apagarRascunho(); trocar('confira-email'); }
      } else if (modo === 'esqueci') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin, captchaToken });
        if (error) throw error;
        // Mesma mensagem exista ou não a conta (não revela quais e-mails estão cadastrados).
        setOkMsg('Se este e-mail tiver conta, enviamos um link para criar uma nova senha.');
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
            <a href="/" onClick={(e) => { e.preventDefault(); irPara('/'); }} aria-label="Conhecer o VEIO"><img src="/logo-veio.png" alt="VEIO" width={112} height={36} className="logo-escura" /></a>
            <h1>{titulos[modo][0]}</h1>
            {titulos[modo][1] && <p>{titulos[modo][1]}</p>}
          </div>

          {modo === 'confira-email' ? (
            <div className="pilha">
              <div className="alerta alerta-ok"><IcEmail /><span>Enviamos um link de confirmação para <strong>{email}</strong>. Abra o e-mail e toque no link para ativar sua conta.{guardado ? ' Seu orçamento vai estar lá, pronto para mandar.' : ''}</span></div>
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

              {modo === 'criar' && guardado && (
                <div className="auth-guardado" role="status"><IcOk /><span><strong>Orçamento de {moeda(totalRascunho(guardado))} guardado</strong>Crie a conta grátis para baixar o PDF e mandar ao cliente.</span></div>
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
                {modo === 'criar' && (
                  <Campo rotulo="WhatsApp (opcional)" type="tel" inputMode="tel" value={zap} onChange={(e) => setZap(e.target.value)} erro={erros.zap} autoComplete="tel-national" maxLength={20} placeholder="(11) 99999-9999" ajuda="Sai no seu orçamento, e a gente pode te chamar para ajudar no começo." />
                )}
                {modo !== 'esqueci' && (
                  <CampoSenha
                    rotulo={modo === 'nova-senha' ? 'Nova senha' : 'Senha'}
                    valor={senha} mudar={setSenha} erro={erros.senha}
                    mostrarForca={modo === 'criar' || modo === 'nova-senha'}
                    autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
                  />
                )}
                {modo === 'nova-senha' && (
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

              {(modo === 'entrar' || modo === 'criar') && (
                <>
                  <div className="ou" aria-hidden="true"><span>ou</span></div>
                  {naRede ? <p className="rodape-auth">Para entrar com o Google, toque nos três pontinhos e abra esta página no navegador do celular. Pelo e-mail funciona aqui mesmo.</p> : <button type="button" className="btn btn-google btn-bloco" disabled={carregandoGoogle} onClick={entrarGoogle}>
                    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                    <span>{carregandoGoogle ? 'Abrindo o Google…' : 'Continuar com Google'}</span>
                  </button>}
                </>
              )}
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
