import { useEffect, useRef, useState } from 'react';
import { mensagemErro, supabase, urlLogo } from '../lib/supabase';
import { avaliarSenha, data, formatarTelefone, soDigitos, telefoneValido } from '../lib/formato';
import { useDados } from '../lib/dados';
import { LIMITE_GRATIS, STRIPE, mesAtual, situacao } from '../lib/planos';
import { irPara } from '../lib/rota';
import { RAMOS, type Ramo } from '../lib/ramos';
import { TIPOS_PIX, normalizarChave, validarChave, type TipoPix } from '../lib/pix';
import { useTema, type Tema } from '../lib/tema';
import { prepararLogo } from '../lib/imagem';
import { Botao, Campo, CampoSenha, Folha, useAviso } from '../components/UI';
import { IcAlerta, IcCadeado, IcEmail, IcImagem, IcLixo, IcSair } from '../components/Icones';
import { LinksLegais } from './Legal';

const PLANOS: Record<string, string> = { teste: 'Teste grátis', gratis: 'Grátis', mensal: 'Mensal', vitalicio: 'Vitalício', bloqueado: 'Bloqueado' };

export function Ajustes() {
  const { empresa, recarregar, usoMes, admin, sugestoesNovas } = useDados();
  const avisar = useAviso();
  const { tema, setTema } = useTema();
  const [nome, setNome] = useState(empresa?.nome ?? '');
  const [tel, setTel] = useState(formatarTelefone(empresa?.telefone));
  const [cidade, setCidade] = useState(empresa?.cidade ?? '');
  const [doc, setDoc] = useState(empresa?.documento ?? '');
  const [validade, setValidade] = useState(String(empresa?.validade_dias ?? 7));
  const [ramo, setRamo] = useState<Ramo>((empresa?.ramo as Ramo) ?? 'outro');
  const [cond, setCond] = useState(empresa?.cond_pagamento ?? '');
  const [prazo, setPrazo] = useState(empresa?.prazo_entrega ?? '');
  const [garantia, setGarantia] = useState(empresa?.garantia ?? '');
  const [linkAval, setLinkAval] = useState(empresa?.link_avaliacao ?? '');
  const [tipoPix, setTipoPix] = useState<TipoPix | ''>(empresa?.tipo_pix ?? '');
  const [chavePix, setChavePix] = useState(empresa?.chave_pix ?? '');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState<'' | 'dados' | 'cond' | 'logo' | 'senha'>('');
  const [email, setEmail] = useState('');
  const [trocarSenha, setTrocarSenha] = useState(false);
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [erroSenha, setErroSenha] = useState<Record<string, string>>({});
  const [excluir, setExcluir] = useState(false);
  const [confirmacao, setConfirmacao] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const inputLogo = useRef<HTMLInputElement>(null);
  const logo = urlLogo(empresa?.logo_path);

  useEffect(() => { supabase.auth.getUser().then(({ data: d }) => setEmail(d.user?.email ?? '')); }, []);

  async function atualizar(campos: Record<string, unknown>, tipo: 'dados' | 'cond' | 'logo', msg: string) {
    setSalvando(tipo);
    const { error } = await supabase.from('empresas').update(campos).eq('id', empresa!.id);
    setSalvando('');
    if (error) { avisar(mensagemErro(error), true); return false; }
    await recarregar();
    avisar(msg);
    return true;
  }

  async function salvarDados() {
    const er: Record<string, string> = {};
    if (nome.trim().length < 2) er.nome = 'Digite o nome da empresa.';
    if (!telefoneValido(tel)) er.tel = 'Telefone com DDD.';
    const d = soDigitos(doc);
    if (d && !(d.length === 11 || d.length === 14)) er.doc = 'CPF (11) ou CNPJ (14 números).';
    const v = Number(validade);
    if (!(v >= 1 && v <= 90)) er.validade = 'De 1 a 90 dias.';
    const cp = chavePix.trim();
    if (cp && !tipoPix) er.tipoPix = 'Escolha o tipo da chave.';
    else if (cp && tipoPix) { const e = validarChave(tipoPix, cp); if (e) er.chavePix = e; }
    const la = linkAval.trim();
    if (la && !/^https:\/\/[^\s<>"]+$/.test(la)) er.linkAval = 'Cole o link completo, começando com https://';
    setErros(er);
    if (Object.keys(er).length) return;
    await atualizar({ chave_pix: cp && tipoPix ? normalizarChave(tipoPix, cp) : null, tipo_pix: cp && tipoPix ? tipoPix : null, link_avaliacao: la || null, nome: nome.trim().slice(0, 120), telefone: soDigitos(tel) || null, cidade: cidade.trim().slice(0, 80) || null, documento: d || null, validade_dias: v, ramo }, 'dados', 'Dados salvos. Eles aparecem no PDF.');
  }

  async function enviarLogo(arquivo: File | undefined) {
    if (!arquivo || !empresa) return;
    if (arquivo.size > 8 * 1024 * 1024) { avisar('Imagem grande demais (máx. 8 MB).', true); return; }
    setSalvando('logo');
    try {
      const blob = await prepararLogo(arquivo);
      const caminho = `${empresa.id}/logo-${Date.now()}.png`;
      const { error } = await supabase.storage.from('logos').upload(caminho, blob, { contentType: 'image/png', upsert: false });
      if (error) throw error;
      const antigo = empresa.logo_path;
      const ok = await atualizar({ logo_path: caminho }, 'logo', 'Logo salva. Ela vai no PDF e no link do cliente.');
      if (ok && antigo) await supabase.storage.from('logos').remove([antigo]);
    } catch (e) {
      avisar((e as Error).message === 'FORMATO' ? 'Use uma imagem JPG ou PNG.' : mensagemErro(e), true);
    } finally {
      setSalvando('');
      if (inputLogo.current) inputLogo.current.value = '';
    }
  }

  async function removerLogo() {
    if (!empresa?.logo_path) return;
    const antigo = empresa.logo_path;
    if (await atualizar({ logo_path: null }, 'logo', 'Logo removida.')) await supabase.storage.from('logos').remove([antigo]);
  }

  async function salvarSenha() {
    const er: Record<string, string> = {};
    if (!avaliarSenha(senha).valida) er.senha = 'A senha precisa de 8 caracteres, com letra e número.';
    if (senha !== senha2) er.senha2 = 'As senhas não são iguais.';
    setErroSenha(er);
    if (Object.keys(er).length) return;
    setSalvando('senha');
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando('');
    if (error) { avisar(mensagemErro(error), true); return; }
    setTrocarSenha(false); setSenha(''); setSenha2('');
    avisar('Senha alterada.');
  }

  const sit = situacao(empresa);
  const assinaturaAtiva = sit.tipo === 'mensal';

  async function excluirConta() {
    if (!empresa || confirmacao.trim().toUpperCase() !== 'EXCLUIR') return;
    setExcluindo(true);
    try {
      // 1) Arquivos: fotos de cada orçamento e a logo.
      const { data: pastas } = await supabase.storage.from('fotos').list(empresa.id, { limit: 1000 });
      for (const p of pastas ?? []) {
        const { data: arqs } = await supabase.storage.from('fotos').list(`${empresa.id}/${p.name}`, { limit: 1000 });
        if (arqs?.length) await supabase.storage.from('fotos').remove(arqs.map((a) => `${empresa.id}/${p.name}/${a.name}`));
      }
      const { data: logos } = await supabase.storage.from('logos').list(empresa.id, { limit: 100 });
      if (logos?.length) await supabase.storage.from('logos').remove(logos.map((a) => `${empresa.id}/${a.name}`));
      // 2) Banco e login.
      const { error } = await supabase.rpc('excluir_minha_conta', { p_confirmacao: 'EXCLUIR' });
      if (error) { avisar(mensagemErro(error), true); setExcluindo(false); return; }
      try { localStorage.removeItem('veio:cartao-plano'); } catch { /* ignora */ }
      await supabase.auth.signOut({ scope: 'local' });
      location.replace('/');
    } catch (e) {
      avisar(mensagemErro(e), true);
      setExcluindo(false);
    }
  }

  return (
    <>
      <header className="topo entrar"><h1>Ajustes</h1></header>

      <section className="cartao entrar pilha" aria-labelledby="t-plano">
        <div className="secao-cab">
          <h2 className="rotulo" id="t-plano">Plano</h2>
          <span className={`selo ${sit.pago ? 's-aprovado' : 's-rascunho'}`}>{PLANOS[sit.tipo]}</span>
        </div>
        <p className="sub">
          {sit.tipo === 'vitalicio' && 'Orçamentos ilimitados para sempre.'}
          {sit.tipo === 'mensal' && (sit.ate ? `Orçamentos ilimitados. Pago até ${data(sit.ate)}.` : 'Orçamentos ilimitados.')}
          {sit.tipo === 'teste' && `Teste sem limite até ${data(sit.ate!)} (${sit.diasTeste} ${sit.diasTeste === 1 ? 'dia' : 'dias'}). Depois: ${LIMITE_GRATIS} orçamentos por mês no grátis.`}
          {sit.tipo === 'gratis' && `${Math.min(usoMes, LIMITE_GRATIS)} de ${LIMITE_GRATIS} orçamentos grátis usados em ${mesAtual()}.`}
          {sit.tipo === 'bloqueado' && 'Conta bloqueada. Fale com o suporte do VEIO.'}
        </p>
        {sit.tipo === 'mensal' && STRIPE.portal
          ? <a className="btn btn-secundario btn-bloco" href={STRIPE.portal} target="_blank" rel="noopener noreferrer">Gerenciar assinatura</a>
          : sit.tipo !== 'vitalicio' && <button className="btn btn-primario btn-bloco" onClick={() => irPara('/planos')}>Ver planos</button>}
      </section>

      <section className="secao entrar-2" aria-labelledby="t-marca">
        <h2 className="rotulo" id="t-marca">Sua marca</h2>
        <div className="cartao pilha">
          <div className="logo-linha">
            <div className="logo-prev">{logo ? <img src={logo} alt="Logo da empresa" /> : <IcImagem width={28} height={28} />}</div>
            <div className="pilha-p" style={{ flex: 1 }}>
              <p style={{ fontWeight: 600 }}>Logo da empresa</p>
              <p className="sub">Aparece no PDF e na página que o cliente abre. JPG ou PNG.</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Botao className="btn btn-secundario btn-pequeno" carregando={salvando === 'logo'} onClick={() => inputLogo.current?.click()}>{logo ? 'Trocar logo' : 'Enviar logo'}</Botao>
                {logo && <button className="btn btn-fantasma btn-pequeno" onClick={removerLogo} disabled={salvando === 'logo'}><IcLixo />Remover</button>}
              </div>
            </div>
          </div>
          <input ref={inputLogo} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => enviarLogo(e.target.files?.[0])} />
        </div>
      </section>

      <section className="secao entrar-2" aria-labelledby="t-emp">
        <h2 className="rotulo" id="t-emp">Dados da empresa</h2>
        <form className="cartao pilha" onSubmit={(e) => { e.preventDefault(); salvarDados(); }} noValidate>
          <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} maxLength={120} autoComplete="organization" />
          <div className="campo">
            <label htmlFor="ramo-emp">Ramo</label>
            <select id="ramo-emp" className="entrada" value={ramo} onChange={(e) => setRamo(e.target.value as Ramo)}>
              {RAMOS.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          </div>
          <Campo rotulo="WhatsApp / telefone" type="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} erro={erros.tel} maxLength={20} placeholder="(11) 99999-9999" />
          <div className="grade-2">
            <Campo rotulo="Cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={80} autoComplete="address-level2" />
            <Campo rotulo="Validade padrão (dias)" inputMode="numeric" value={validade} onChange={(e) => setValidade(e.target.value.replace(/\D/g, ''))} erro={erros.validade} maxLength={2} />
          </div>
          <div className="grade-2">
            <div className="campo">
              <label htmlFor="tipo-pix">Tipo da chave Pix</label>
              <select id="tipo-pix" className="entrada" value={tipoPix} onChange={(e) => setTipoPix(e.target.value as TipoPix)} aria-invalid={erros.tipoPix ? true : undefined}>
                <option value="">Sem Pix</option>
                {(Object.keys(TIPOS_PIX) as TipoPix[]).map((t) => <option key={t} value={t}>{TIPOS_PIX[t]}</option>)}
              </select>
              {erros.tipoPix && <span className="erro" role="alert">{erros.tipoPix}</span>}
            </div>
            <Campo rotulo="Chave Pix" value={chavePix} onChange={(e) => setChavePix(e.target.value)} erro={erros.chavePix} maxLength={77} autoComplete="off" disabled={!tipoPix} />
          </div>
          <p className="sub" style={{ marginTop: -6, fontSize: '0.8125rem' }}>A chave vai na cobrança (Pix copia e cola com o valor que falta), no link do cliente depois da aprovação e no PDF.</p>
          <Campo rotulo="Link de avaliação do Google (opcional)" type="url" inputMode="url" value={linkAval} onChange={(e) => setLinkAval(e.target.value)} erro={erros.linkAval} maxLength={300} placeholder="https://g.page/r/…/review" ajuda="Vai junto na mensagem de pós-venda. No Perfil da Empresa no Google: “Pedir avaliações” → copiar link." />
          <Campo rotulo="CNPJ ou CPF (opcional)" inputMode="numeric" value={doc} onChange={(e) => setDoc(e.target.value)} erro={erros.doc} maxLength={18} />
          <Botao type="submit" carregando={salvando === 'dados'} className="btn btn-primario btn-bloco">Salvar dados</Botao>
        </form>
      </section>

      <section className="secao entrar-3" aria-labelledby="t-cond">
        <h2 className="rotulo" id="t-cond">Condições padrão do orçamento</h2>
        <form className="cartao pilha" onSubmit={(e) => { e.preventDefault(); atualizar({ cond_pagamento: cond.trim().slice(0, 300) || null, prazo_entrega: prazo.trim().slice(0, 120) || null, garantia: garantia.trim().slice(0, 120) || null }, 'cond', 'Condições salvas. Elas já vêm preenchidas nos próximos orçamentos.'); }} noValidate>
          <div className="campo">
            <label htmlFor="cond-pad">Forma de pagamento</label>
            <textarea id="cond-pad" className="entrada" style={{ minHeight: 72 }} value={cond} onChange={(e) => setCond(e.target.value)} maxLength={300} placeholder="Ex.: 50% de entrada e 50% na instalação" />
          </div>
          <div className="grade-2">
            <Campo rotulo="Prazo de entrega" value={prazo} onChange={(e) => setPrazo(e.target.value)} maxLength={120} placeholder="Ex.: 15 dias úteis" />
            <Campo rotulo="Garantia" value={garantia} onChange={(e) => setGarantia(e.target.value)} maxLength={120} placeholder="Ex.: 1 ano" />
          </div>
          <Botao type="submit" carregando={salvando === 'cond'} className="btn btn-primario btn-bloco">Salvar condições</Botao>
        </form>
      </section>

      <section className="secao entrar-3" aria-labelledby="t-tema">
        <h2 className="rotulo" id="t-tema">Aparência</h2>
        <div className="abas" role="radiogroup" aria-labelledby="t-tema" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
          {(['claro', 'escuro', 'sistema'] as Tema[]).map((t) => (
            <button key={t} role="radio" aria-checked={tema === t} aria-selected={tema === t} onClick={() => setTema(t)}>
              {t === 'claro' ? 'Claro' : t === 'escuro' ? 'Escuro' : 'Automático'}
            </button>
          ))}
        </div>
      </section>

      <section className="secao entrar-4" aria-labelledby="t-sug">
        <h2 className="rotulo" id="t-sug">Ajude a melhorar o VEIO</h2>
        <div className="cartao pilha">
          <p className="sub" style={{ fontSize: '0.9375rem' }}>Tem uma ideia, achou um problema ou quer elogiar? Mande para a equipe do VEIO.</p>
          <button className="btn btn-secundario btn-bloco" onClick={() => window.dispatchEvent(new Event('veio:sugestao'))}><IcEmail />Enviar sugestão</button>
          {admin && <button className="btn btn-primario btn-bloco" onClick={() => irPara('/sugestoes')}>Sugestões recebidas{sugestoesNovas ? ` (${sugestoesNovas} novas)` : ''}</button>}
        </div>
      </section>

      <section className="secao entrar-4" aria-labelledby="t-conta">
        <h2 className="rotulo" id="t-conta">Conta e segurança</h2>
        <div className="cartao pilha">
          <p className="sub" style={{ fontSize: '0.9375rem' }}>Entrou como <strong style={{ color: 'var(--ink)' }}>{email}</strong></p>
          <button className="btn btn-secundario btn-bloco" onClick={() => setTrocarSenha(true)}><IcCadeado />Trocar senha</button>
          <button className="btn btn-secundario btn-bloco" onClick={() => supabase.auth.signOut({ scope: 'local' })}><IcSair />Sair deste aparelho</button>
          <button className="btn btn-fantasma btn-bloco" onClick={() => supabase.auth.signOut({ scope: 'global' })}>Sair de todos os aparelhos</button>
          <button className="btn btn-perigo btn-bloco" onClick={() => { setConfirmacao(''); setExcluir(true); }}><IcLixo />Excluir minha conta</button>
        </div>
      </section>
      <LinksLegais />

      {excluir && (
        <Folha titulo="Excluir minha conta" fechar={() => !excluindo && setExcluir(false)}>
          {assinaturaAtiva ? (
            <div className="pilha">
              <p className="sub" style={{ fontSize: '0.9375rem' }}>Você tem uma assinatura Mensal ativa. Cancele a assinatura primeiro para não ser cobrado de novo, depois volte aqui para excluir a conta.</p>
              {STRIPE.portal && <a className="btn btn-primario btn-bloco" href={STRIPE.portal} target="_blank" rel="noopener noreferrer">Cancelar assinatura</a>}
            </div>
          ) : (
            <form className="pilha" onSubmit={(e) => { e.preventDefault(); excluirConta(); }} noValidate>
              <div className="alerta alerta-erro" role="alert"><IcAlerta /><span>Isso apaga para sempre a empresa, orçamentos, clientes, pagamentos, fotos, logo e o seu login. Não dá para desfazer.</span></div>
              {sit.tipo === 'vitalicio' && <p className="sub">O plano Vitalício também será perdido.</p>}
              <Campo rotulo="Digite EXCLUIR para confirmar" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="off" autoCapitalize="characters" />
              <Botao type="submit" carregando={excluindo} disabled={confirmacao.trim().toUpperCase() !== 'EXCLUIR'} className="btn btn-perigo btn-bloco">Excluir tudo definitivamente</Botao>
            </form>
          )}
        </Folha>
      )}

      {trocarSenha && (
        <Folha titulo="Trocar senha" fechar={() => setTrocarSenha(false)}>
          <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvarSenha(); }} noValidate>
            <CampoSenha rotulo="Nova senha" valor={senha} mudar={setSenha} erro={erroSenha.senha} mostrarForca autoComplete="new-password" />
            <CampoSenha rotulo="Repita a senha" valor={senha2} mudar={setSenha2} erro={erroSenha.senha2} autoComplete="new-password" />
            <Botao type="submit" carregando={salvando === 'senha'} className="btn btn-primario btn-bloco">Salvar nova senha</Botao>
          </form>
        </Folha>
      )}
    </>
  );
}
