import { useEffect, useRef, useState, type ComponentType, type MouseEvent, type ReactNode, type SVGProps } from 'react';
import { mensagemErro, supabase, urlLogo } from '../lib/supabase';
import { avaliarSenha, data, formatarTelefone, soDigitos, telefoneValido } from '../lib/formato';
import { useDados } from '../lib/dados';
import { LIMITE_GRATIS, STRIPE, mesAtual, situacao } from '../lib/planos';
import { irPara, type SecaoAjustes } from '../lib/rota';
import { apelido, DOMINIO, linkEmpresa } from '../lib/link';
import { RAMOS, type Ramo } from '../lib/ramos';
import { TIPOS_PIX, normalizarChave, validarChave, type TipoPix } from '../lib/pix';
import { useTema, type Tema } from '../lib/tema';
import { prepararLogo } from '../lib/imagem';
import { Botao, Campo, CampoSenha, Folha, useAviso } from '../components/UI';
import { useComputador } from '../components/Lateral';
import { IcAlerta, IcCadeado, IcCartao, IcDinheiro, IcEmail, IcEmpresa, IcImagem, IcOrcamentos, IcPdf, IcSair, IcSeta, IcSol, IcVoltar } from '../components/Icones';
import { InstalarApp } from '../components/InstalarApp';
import { ondeEstou } from '../lib/instalar';
import { LinksLegais } from './Legal';

const PLANOS: Record<string, string> = { teste: 'Teste grátis', gratis: 'Grátis', mensal: 'Mensal', vitalicio: 'Vitalício', bloqueado: 'Bloqueado' };

const TEMAS: Record<Tema, string> = { claro: 'Claro', escuro: 'Escuro', sistema: 'Automático' };
const SECOES: Record<SecaoAjustes, { titulo: string; texto: string; Icone: ComponentType<SVGProps<SVGSVGElement>> }> = {
  empresa: { titulo: 'Sua empresa', texto: 'Aparece no PDF e na página que o cliente abre.', Icone: IcEmpresa },
  orcamentos: { titulo: 'Padrões do orçamento', texto: 'Já vêm preenchidos em cada orçamento novo. Dá para mudar em cada um.', Icone: IcOrcamentos },
  cobranca: { titulo: 'Pix e avaliação', texto: 'Usados nas mensagens de cobrança e de pós-venda.', Icone: IcDinheiro },
  plano: { titulo: 'Plano', texto: 'Sua assinatura do VEIO.', Icone: IcCartao },
  aparencia: { titulo: 'Aparência', texto: 'Vale só para este aparelho.', Icone: IcSol },
  aplicativo: { titulo: 'Instalar o app', texto: 'O VEIO vira um aplicativo: abre pelo ícone, em tela cheia, sem digitar o endereço.', Icone: IcPdf },
  conta: { titulo: 'Conta e segurança', texto: 'Seu login, sua senha e seus aparelhos.', Icone: IcCadeado },
};
const GRUPOS: SecaoAjustes[][] = [['empresa', 'orcamentos', 'cobranca'], ['plano', 'aparencia', 'aplicativo', 'conta']];
/** Se a pessoa chegou na seção pela lista, o voltar desfaz esse passo em vez de empilhar outro. */
let veioDaLista = false;

export function Ajustes({ secao }: { secao?: SecaoAjustes }) {
  const duasColunas = useComputador('(min-width: 1100px)');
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
  const [link, setLink] = useState(empresa?.link ?? '');
  const [linkAval, setLinkAval] = useState(empresa?.link_avaliacao ?? '');
  const [tipoPix, setTipoPix] = useState<TipoPix | ''>(empresa?.tipo_pix ?? '');
  const [chavePix, setChavePix] = useState(empresa?.chave_pix ?? '');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState<'' | 'dados' | 'cond' | 'cobranca' | 'logo' | 'senha'>('');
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

  useEffect(() => { setLink(empresa?.link ?? ''); }, [empresa?.link]);
  useEffect(() => { supabase.auth.getUser().then(({ data: d }) => setEmail(d.user?.email ?? '')); }, []);

  async function atualizar(campos: Record<string, unknown>, tipo: 'dados' | 'cond' | 'cobranca' | 'logo', msg: string) {
    setSalvando(tipo);
    const { error } = await supabase.from('empresas').update(campos).eq('id', empresa!.id);
    setSalvando('');
    if (error) { avisar(mensagemErro(error), true); return false; }
    await recarregar();
    avisar(msg);
    return true;
  }

  // O que mudou em cada seção e ainda não foi salvo.
  const igual = (a: string, b?: string | null) => a.trim() === (b ?? '').trim();
  const mudou: Partial<Record<SecaoAjustes, boolean>> = {
    empresa: apelido(link) !== (empresa?.link ?? '') || !igual(nome, empresa?.nome) || soDigitos(tel) !== soDigitos(empresa?.telefone ?? '') || !igual(cidade, empresa?.cidade) || soDigitos(doc) !== (empresa?.documento ?? '') || ramo !== ((empresa?.ramo as Ramo) ?? 'outro'),
    orcamentos: validade !== String(empresa?.validade_dias ?? 7) || !igual(cond, empresa?.cond_pagamento) || !igual(prazo, empresa?.prazo_entrega) || !igual(garantia, empresa?.garantia),
    cobranca: tipoPix !== (empresa?.tipo_pix ?? '') || !igual(chavePix, empresa?.chave_pix) || !igual(linkAval, empresa?.link_avaliacao),
  };

  async function salvarDados() {
    const er: Record<string, string> = {};
    if (nome.trim().length < 2) er.nome = 'Digite o nome da empresa.';
    if (!telefoneValido(tel)) er.tel = 'Telefone com DDD.';
    const d = soDigitos(doc);
    if (d && !(d.length === 11 || d.length === 14)) er.doc = 'CPF (11) ou CNPJ (14 números).';
    if (apelido(link).length < 3) er.link = 'Use pelo menos 3 letras ou números.';
    setErros(er);
    if (Object.keys(er).length) return;
    if (apelido(link) !== empresa!.link) {
      setSalvando('dados');
      const { data: novo, error } = await supabase.rpc('definir_link_empresa', { p_empresa: empresa!.id, p_link: link });
      setSalvando('');
      if (error) { setErros({ link: mensagemErro(error) }); return; }
      setLink(novo as string);
    }
    await atualizar({ nome: nome.trim().slice(0, 120), telefone: soDigitos(tel) || null, cidade: cidade.trim().slice(0, 80) || null, documento: d || null, ramo }, 'dados', 'Dados salvos. Eles aparecem no PDF.');
  }

  async function salvarPadroes() {
    const v = Number(validade);
    const er: Record<string, string> = {};
    if (!(v >= 1 && v <= 90)) er.validade = 'De 1 a 90 dias.';
    setErros(er);
    if (Object.keys(er).length) return;
    if (await atualizar({ validade_dias: v, cond_pagamento: cond.trim().slice(0, 300) || null, prazo_entrega: prazo.trim().slice(0, 120) || null, garantia: garantia.trim().slice(0, 120) || null }, 'cond', 'Padrões salvos. Eles já vêm preenchidos nos próximos orçamentos.')) setValidade(String(v));
  }

  async function salvarCobranca() {
    const er: Record<string, string> = {};
    const cp = tipoPix ? chavePix.trim() : '';
    if (tipoPix && !cp) er.chavePix = 'Digite a chave ou escolha “Sem Pix”.';
    else if (tipoPix) { const e = validarChave(tipoPix, cp); if (e) er.chavePix = e; }
    const la = linkAval.trim();
    if (la && !/^https:\/\/[^\s<>"]+$/.test(la)) er.linkAval = 'Cole o link completo, começando com https://';
    setErros(er);
    if (Object.keys(er).length) return;
    const chave = tipoPix ? normalizarChave(tipoPix, cp) : null;
    if (await atualizar({ chave_pix: chave, tipo_pix: tipoPix || null, link_avaliacao: la || null }, 'cobranca', 'Pix e avaliação salvos.')) setChavePix(chave ?? '');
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

  async function ligarPagina(pagina: boolean) {
    if (pagina && !empresa?.telefone) { avisar('Coloque e salve seu WhatsApp primeiro.', true); return; }
    await atualizar({ pagina }, 'dados', pagina ? 'Sua página está no ar.' : 'Sua página saiu do ar.');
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

  const resumo: Record<SecaoAjustes, string> = {
    empresa: empresa?.nome ?? '',
    orcamentos: `Validade de ${empresa?.validade_dias ?? 7} dias`,
    cobranca: empresa?.chave_pix ? 'Chave Pix cadastrada' : 'Sem chave Pix',
    plano: PLANOS[sit.tipo] + (sit.tipo === 'teste' && sit.ate ? ` até ${data(sit.ate)}` : ''),
    aparencia: TEMAS[tema],
    aplicativo: ondeEstou() === 'instalado' ? 'Já instalado neste aparelho' : 'Ícone na tela, sem digitar endereço',
    conta: email,
  };
  const atual = secao ?? (duasColunas ? 'empresa' : undefined);
  const abrir = (s: SecaoAjustes) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    setErros({});
    veioDaLista = !duasColunas;
    irPara(`/ajustes/${s}`, duasColunas);
  };
  const voltar = () => { if (veioDaLista) { veioDaLista = false; history.back(); } else irPara('/ajustes', true); };

  const lista = (
    <nav className="aj-lista" aria-label="Seções dos ajustes">
      {GRUPOS.map((g) => (
        <div key={g[0]} className="aj-grupo">
          {g.map((s) => {
            const { titulo, Icone } = SECOES[s];
            return (
              <a key={s} className="aj-item" href={`/ajustes/${s}`} onClick={abrir(s)} aria-current={atual === s ? 'page' : undefined}>
                <Icone className="aj-ic" />
                <span className="aj-txt">
                  <strong>{titulo}</strong>
                  {mudou[s] ? <span className="aj-pend">Alterações não salvas</span> : <span>{resumo[s]}</span>}
                </span>
                <IcSeta className="aj-seta" />
              </a>
            );
          })}
        </div>
      ))}
      {(admin || !duasColunas) && <div className="aj-grupo">
        {!duasColunas && <button className="aj-item" onClick={() => window.dispatchEvent(new Event('veio:sugestao'))}>
          <IcEmail className="aj-ic" /><span className="aj-txt"><strong>Enviar sugestão</strong><span>Ideia, problema ou elogio</span></span><IcSeta className="aj-seta" />
        </button>}
        {admin && (
          <button className="aj-item" onClick={() => irPara('/sugestoes')}>
            <IcEmail className="aj-ic" /><span className="aj-txt"><strong>Sugestões recebidas</strong><span>{sugestoesNovas ? `${sugestoesNovas} ${sugestoesNovas === 1 ? 'nova' : 'novas'}` : 'Nenhuma nova'}</span></span><IcSeta className="aj-seta" />
          </button>
        )}
      </div>}
    </nav>
  );

  const salvar = (tipo: 'dados' | 'cond' | 'cobranca', s: SecaoAjustes) => (
    <div className="aj-salvar">
      <Botao type="submit" carregando={salvando === tipo} disabled={salvando === tipo || !mudou[s]}>Salvar</Botao>
      {mudou[s] && <span className="sub">Alterações não salvas</span>}
    </div>
  );

  let corpo: ReactNode = null;
  if (atual === 'empresa') corpo = (
    <>
      <div className="logo-linha aj-bloco">
        <div className="logo-prev">{logo ? <img src={logo} alt="Logo da empresa" /> : <IcImagem width={28} height={28} />}</div>
        <div className="pilha-p">
          <p style={{ fontWeight: 600 }}>Logo</p>
          <p className="sub">JPG ou PNG, até 8 MB.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Botao className="btn btn-secundario btn-pequeno" carregando={salvando === 'logo'} onClick={() => inputLogo.current?.click()}>{logo ? 'Trocar' : 'Enviar logo'}</Botao>
            {logo && <button className="btn btn-fantasma btn-pequeno" onClick={removerLogo} disabled={salvando === 'logo'}>Remover</button>}
          </div>
        </div>
        <input ref={inputLogo} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => enviarLogo(e.target.files?.[0])} />
      </div>
      <div className="aj-bloco pagina-emp">
        <label className="pg-chave"><input type="checkbox" role="switch" checked={empresa?.pagina ?? false} disabled={!!salvando} onChange={(e) => ligarPagina(e.target.checked)} /><span><strong>Minha página no ar</strong>Mostra seu nome, logo, cidade e um botão para o seu WhatsApp. Boa para a bio do Instagram.</span></label>
        {empresa?.pagina && <div className="pg-link"><strong>{DOMINIO}/{empresa.link}</strong><div>
          <button className="btn btn-secundario btn-pequeno" onClick={async () => { try { await navigator.clipboard.writeText(linkEmpresa(empresa.link)); avisar('Link copiado.'); } catch { window.prompt('Copie o link:', linkEmpresa(empresa.link)); } }}>Copiar</button>
          <a className="btn btn-secundario btn-pequeno" href={linkEmpresa(empresa.link)} target="_blank" rel="noopener noreferrer">Ver página</a></div></div>}
      </div>
      <form className="aj-form" onSubmit={(e) => { e.preventDefault(); salvarDados(); }} noValidate>
        <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} maxLength={120} autoComplete="organization" />
        <div className="campo">
          <label htmlFor="link-emp">Seu link</label>
          <div className="link-campo"><span>{DOMINIO}/</span><input id="link-emp" className="entrada" value={link} onChange={(e) => setLink(apelido(e.target.value, true))} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={erros.link ? true : undefined} aria-describedby="link-emp-aj" /></div>
          {erros.link ? <span id="link-emp-aj" className="erro" role="alert"><IcAlerta width={14} height={14} />{erros.link}</span> : <span id="link-emp-aj" className="ajuda">Seu cliente vê esse nome ao abrir o orçamento. Se trocar, os links já enviados continuam abrindo.</span>}
        </div>
        <div className="campo">
          <label htmlFor="ramo-emp">Ramo</label>
          <select id="ramo-emp" className="entrada" value={ramo} onChange={(e) => setRamo(e.target.value as Ramo)}>
            {RAMOS.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </select>
        </div>
        <Campo rotulo="WhatsApp ou telefone" type="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} erro={erros.tel} maxLength={20} placeholder="(11) 99999-9999" />
        <Campo rotulo="Cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={80} autoComplete="address-level2" />
        <Campo rotulo="CNPJ ou CPF (opcional)" inputMode="numeric" value={doc} onChange={(e) => setDoc(e.target.value)} erro={erros.doc} maxLength={18} />
        {salvar('dados', 'empresa')}
      </form>
    </>
  );
  else if (atual === 'orcamentos') corpo = (
    <form className="aj-form" onSubmit={(e) => { e.preventDefault(); salvarPadroes(); }} noValidate>
      <Campo rotulo="Validade em dias" inputMode="numeric" value={validade} onChange={(e) => setValidade(e.target.value.replace(/\D/g, ''))} erro={erros.validade} maxLength={2} />
      <div className="campo">
        <label htmlFor="cond-pad">Forma de pagamento</label>
        <textarea id="cond-pad" className="entrada" style={{ minHeight: 96 }} value={cond} onChange={(e) => setCond(e.target.value)} maxLength={300} placeholder="Ex.: 50% de entrada e 50% na instalação" />
      </div>
      <Campo rotulo="Prazo de entrega" value={prazo} onChange={(e) => setPrazo(e.target.value)} maxLength={120} placeholder="Ex.: 15 dias úteis" />
      <Campo rotulo="Garantia" value={garantia} onChange={(e) => setGarantia(e.target.value)} maxLength={120} placeholder="Ex.: 1 ano" />
      {salvar('cond', 'orcamentos')}
    </form>
  );
  else if (atual === 'cobranca') corpo = (
    <form className="aj-form" onSubmit={(e) => { e.preventDefault(); salvarCobranca(); }} noValidate>
      <div className="campo">
        <label htmlFor="tipo-pix">Tipo da chave Pix</label>
        <select id="tipo-pix" className="entrada" value={tipoPix} onChange={(e) => { const v = e.target.value as TipoPix | ''; setTipoPix(v); if (!v) setChavePix(''); }}>
          <option value="">Sem Pix</option>
          {(Object.keys(TIPOS_PIX) as TipoPix[]).map((t) => <option key={t} value={t}>{TIPOS_PIX[t]}</option>)}
        </select>
      </div>
      {tipoPix && <Campo rotulo="Chave Pix" value={chavePix} onChange={(e) => setChavePix(e.target.value)} erro={erros.chavePix} maxLength={77} autoComplete="off" ajuda="Vai na cobrança com o valor que falta, no link depois da aprovação e no PDF." />}
      <div className="aj-divisa">
        <Campo rotulo="Link de avaliação do Google (opcional)" type="url" inputMode="url" value={linkAval} onChange={(e) => setLinkAval(e.target.value)} erro={erros.linkAval} maxLength={300} placeholder="https://g.page/r/…/review" ajuda="No Perfil da Empresa no Google, toque em “Pedir avaliações” e copie o link." />
      </div>
      {salvar('cobranca', 'cobranca')}
    </form>
  );
  else if (atual === 'plano') corpo = (
    <div className="aj-form">
      <div className="pilha-p">
        <div className="secao-cab"><strong className="aj-destaque">{PLANOS[sit.tipo]}</strong>{sit.pago && <span className="selo s-aprovado">Ativo</span>}</div>
        <p className="sub aj-corrido">
          {sit.tipo === 'vitalicio' && 'Orçamentos ilimitados para sempre.'}
          {sit.tipo === 'mensal' && (sit.ate ? `Orçamentos ilimitados. Pago até ${data(sit.ate)}.` : 'Orçamentos ilimitados.')}
          {sit.tipo === 'teste' && `Sem limite até ${data(sit.ate!)} (${sit.diasTeste} ${sit.diasTeste === 1 ? 'dia' : 'dias'}). Depois, ${LIMITE_GRATIS} orçamentos por mês no grátis.`}
          {sit.tipo === 'gratis' && `${Math.min(usoMes, LIMITE_GRATIS)} de ${LIMITE_GRATIS} orçamentos grátis usados em ${mesAtual()}.`}
          {sit.tipo === 'bloqueado' && 'Conta bloqueada. Fale com o suporte do VEIO.'}
        </p>
      </div>
      {sit.tipo !== 'vitalicio' && (
        <div className="aj-salvar">
          {sit.tipo === 'mensal' && STRIPE.portal
            ? <a className="btn btn-secundario" href={STRIPE.portal} target="_blank" rel="noopener noreferrer">Gerenciar assinatura</a>
            : <button className="btn btn-primario" onClick={() => irPara('/planos')}>Ver planos</button>}
        </div>
      )}
    </div>
  );
  else if (atual === 'aparencia') corpo = (
    <div className="abas" role="radiogroup" aria-label="Aparência" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
      {(['claro', 'escuro', 'sistema'] as Tema[]).map((t) => (
        <button key={t} role="radio" aria-checked={tema === t} aria-selected={tema === t} onClick={() => setTema(t)}>{TEMAS[t]}</button>
      ))}
    </div>
  );
  else if (atual === 'aplicativo') corpo = <InstalarApp />;
  else if (atual === 'conta') corpo = (
    <div className="aj-conta">
      <div className="aj-acao"><div><strong>E-mail</strong><span className="sub">{email}</span></div></div>
      <div className="aj-acao"><div><strong>Senha</strong><span className="sub">8 caracteres ou mais, com letra e número.</span></div><button className="btn btn-secundario btn-pequeno" onClick={() => setTrocarSenha(true)}>Trocar senha</button></div>
      <div className="aj-acao"><div><strong>Este aparelho</strong><span className="sub">Seus dados continuam salvos.</span></div><button className="btn btn-secundario btn-pequeno" onClick={() => supabase.auth.signOut({ scope: 'local' })}><IcSair />Sair</button></div>
      <div className="aj-acao"><div><strong>Todos os aparelhos</strong><span className="sub">Use se perdeu o celular ou dividiu a senha.</span></div><button className="btn btn-secundario btn-pequeno" onClick={() => supabase.auth.signOut({ scope: 'global' })}>Sair de todos</button></div>
      <div className="aj-acao aj-risco"><div><strong>Excluir minha conta</strong><span className="sub">Apaga tudo para sempre.</span></div><button className="btn btn-perigo btn-pequeno" onClick={() => { setConfirmacao(''); setExcluir(true); }}>Excluir</button></div>
    </div>
  );

  const detalhe = atual && (
    <section key={atual} className="aj-detalhe" aria-labelledby="t-aj">
      {duasColunas && <h2 id="t-aj">{SECOES[atual].titulo}</h2>}
      <p className="sub aj-corrido aj-intro">{SECOES[atual].texto}</p>
      {corpo}
    </section>
  );

  return (
    <>
      {duasColunas ? (
        <>
          <header className="topo entrar"><h1>Ajustes</h1></header>
          <div className="aj-grade entrar-2">{lista}<div>{detalhe}<LinksLegais className="links-legais aj-links" /></div></div>
        </>
      ) : atual ? (
        <div className="aj-estreito">
          <header className="topo"><div className="topo-titulo">
            <button className="btn-icone" onClick={voltar} aria-label="Voltar para Ajustes"><IcVoltar /></button>
            <h1 id="t-aj">{SECOES[atual].titulo}</h1>
          </div></header>
          {detalhe}
        </div>
      ) : (
        <div className="aj-estreito">
          <header className="topo entrar"><h1>Ajustes</h1></header>
          <div className="entrar-2">{lista}</div>
          <LinksLegais />
        </div>
      )}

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
