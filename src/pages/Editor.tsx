import { useEffect, useMemo, useRef, useState } from 'react';
import { buscarTudo, supabase, mensagemErro, type Cliente, type Item, type Orcamento } from '../lib/supabase';
import { formatarTelefone, lerDinheiro, lerNumero, moeda, numero, soDigitos, telefoneValido, UNIDADE_CURTA } from '../lib/formato';
import { irPara } from '../lib/rota';
import { planoAtivo, useDados } from '../lib/dados';
import { LIMITE_GRATIS, podeCriar } from '../lib/planos';
import { OUTRA_PECA, g, medidaPeca, unidadeCurta, vocab } from '../lib/ramos';
import { corrigir, deCm, estranha, guardarUnMedida, legivel, lerUnMedida, paraCm, trocarUn, type UnMedida } from '../lib/medida';
import { Botao, Campo, Vazio, useAviso } from '../components/UI';
import { IcAlerta, IcLixo, IcMais, IcPedras, IcVoltar } from '../components/Icones';


interface PecaForm { k: number; peca: string; livre: string; pedra_id: string; comp: string; larg: string; qtd: string }
interface ServForm { k: number; servico_id: string; qtd: string }

let seq = 1;
const novaPeca = (pedra = '', peca = OUTRA_PECA): PecaForm => ({ k: seq++, peca, livre: '', pedra_id: pedra, comp: '', larg: '', qtd: '1' });
const novoServ = (id = ''): ServForm => ({ k: seq++, servico_id: id, qtd: '1' });
const txt = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

export function Editor({ id, clienteId }: { id?: string; clienteId?: string }) {
  const { empresa, pedras, servicos, usoMes, atualizarUso } = useDados();
  const avisar = useAviso();
  const pedrasAtivas = pedras.filter((p) => p.ativo);
  const servAtivos = servicos.filter((s) => s.ativo);
  const vc = vocab(empresa?.ramo);
  const PECAS = [...vc.pecas, OUTRA_PECA];
  const unDe = (pedraId: string) => pedras.find((x) => x.id === pedraId)?.unidade ?? 'm2';

  const [carregando, setCarregando] = useState(Boolean(id));
  const [cliente, setCliente] = useState('');
  const [tel, setTel] = useState('');
  const [desconto, setDesconto] = useState('');
  const [validade, setValidade] = useState(String(empresa?.validade_dias ?? 7));
  const [obs, setObs] = useState('');
  const [clienteSel, setClienteSel] = useState<string>('');
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cond, setCond] = useState(empresa?.cond_pagamento ?? '');
  const [prazo, setPrazo] = useState(empresa?.prazo_entrega ?? '');
  const [garantia, setGarantia] = useState(empresa?.garantia ?? '');
  const [pecas, setPecas] = useState<PecaForm[]>(() => [novaPeca(pedrasAtivas[0]?.id ?? '', vocab(empresa?.ramo).pecas[0])]);
  const [un, setUn] = useState<UnMedida>(lerUnMedida);
  // Só pergunta sobre a medida depois que a pessoa sai dos campos (com folga, para não mexer a tela no meio de um toque).
  const [medindo, setMedindo] = useState<number | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(relogio.current), []);
  const [medidaOk, setMedidaOk] = useState<Set<string>>(new Set());
  const [servs, setServs] = useState<ServForm[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [sujo, setSujo] = useState(false);

  // Clientes já cadastrados (para escolher rápido).
  useEffect(() => {
    buscarTudo<Cliente>((de, ate) => supabase.from('clientes').select('id, empresa_id, nome, telefone, criado_em').order('nome').order('id').range(de, ate))
      .then(({ data: d }) => {
        const lista = d;
        setClientes(lista);
        if (clienteId && !id) {
          const c = lista.find((x) => x.id === clienteId);
          if (c) { setClienteSel(c.id); setCliente(c.nome); setTel(formatarTelefone(c.telefone)); }
        }
      });
  }, [clienteId, id]);
  const sugestoes = useMemo(() => {
    const b = cliente.trim().toLowerCase();
    if (b.length < 2 || clienteSel) return [];
    return clientes.filter((c) => c.nome.toLowerCase().includes(b) || (c.telefone ?? '').includes(soDigitos(b) || '§')).slice(0, 4);
  }, [cliente, clientes, clienteSel]);

  // Editar: carrega o orçamento existente.
  useEffect(() => {
    if (!id) return;
    (async () => {
      const [o, i] = await Promise.all([
        supabase.from('orcamentos').select('*').eq('id', id).maybeSingle(),
        supabase.from('orcamento_itens').select('*').eq('orcamento_id', id).order('ordem'),
      ]);
      if (o.error || !o.data) { avisar('Orçamento não encontrado.', true); irPara('/orcamentos', true); return; }
      const orc = o.data as Orcamento;
      setCliente(orc.cliente_nome); setTel(formatarTelefone(orc.cliente_telefone)); setObs(orc.observacoes ?? '');
      setClienteSel(orc.cliente_id ?? ''); setCond(orc.cond_pagamento ?? ''); setPrazo(orc.prazo_entrega ?? ''); setGarantia(orc.garantia ?? '');
      setDesconto(Number(orc.desconto) ? txt(orc.desconto) : ''); setValidade(String(orc.validade_dias));
      const itens = (i.data ?? []) as Item[];
      setPecas(itens.filter((x) => x.tipo === 'peca').map((x) => ({
        k: seq++, peca: PECAS.includes(x.descricao) ? x.descricao : OUTRA_PECA, livre: PECAS.includes(x.descricao) ? '' : x.descricao,
        pedra_id: x.pedra_id ?? '', comp: deCm(x.comprimento_cm, un), larg: deCm(x.largura_cm, un), qtd: txt(x.quantidade),
      })));
      setServs(itens.filter((x) => x.tipo === 'servico').map((x) => ({ k: seq++, servico_id: x.servico_id ?? '', qtd: txt(x.quantidade) })));
      setCarregando(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só carrega uma vez; a unidade é convertida ao trocar
  }, [id, avisar]);

  // Aviso ao sair com alterações não salvas.
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sujo]);

  // Estimativa ao vivo (o valor oficial é recalculado no servidor ao salvar).
  const calc = useMemo(() => {
    const linhasP = pecas.map((p) => {
      const pedra = pedras.find((x) => x.id === p.pedra_id);
      const c = paraCm(p.comp, un), l = paraCm(p.larg, un), q = lerNumero(p.qtd);
      const area = medidaPeca(pedra?.unidade, c, l, q);
      return { area, un: unidadeCurta(pedra?.unidade), valor: pedra ? Math.round(area * pedra.preco_m2 * 100) / 100 : 0 };
    });
    const linhasS = servs.map((s) => {
      const sv = servicos.find((x) => x.id === s.servico_id);
      const q = lerNumero(s.qtd);
      return { valor: sv && q > 0 ? Math.round(q * sv.preco * 100) / 100 : 0 };
    });
    const sub = [...linhasP, ...linhasS].reduce((t, x) => t + x.valor, 0);
    const d = Math.min(Math.max(lerDinheiro(desconto) || 0, 0), sub);
    return { linhasP, linhasS, sub, total: sub - d };
  }, [pecas, servs, desconto, pedras, servicos, un]);

  function trocarUnidade(nova: UnMedida) {
    if (nova === un) return;
    setPecas((l) => l.map((p) => ({ ...p, comp: trocarUn(p.comp, un, nova, 'comp'), larg: trocarUn(p.larg, un, nova, 'larg') })));
    setMedidaOk(new Set()); setErros({}); setUn(nova); guardarUnMedida(nova);
  }
  /** Lados da peça com cara de unidade trocada (a confirmação vale só para o valor confirmado). */
  const duvidas = (p: PecaForm) => {
    const u = unDe(p.pedra_id);
    if (u === 'un' || medidaOk.has(`${p.k}:${p.comp}:${p.larg}`)) return [];
    return (u === 'm2' ? ['comp', 'larg'] as const : ['comp'] as const).filter((lado) => estranha(p[lado], un, lado));
  };
  const corrigirPeca = (k: number) => { setSujo(true); setPecas((l) => l.map((p) => { if (p.k !== k) return p; const n = { ...p }; duvidas(p).forEach((d) => { n[d] = corrigir(p[d], un); }); return n; })); };

  const mudarPeca = (k: number, campo: keyof PecaForm, v: string) => { setSujo(true); setPecas((l) => l.map((p) => (p.k === k ? { ...p, [campo]: v } : p))); };
  const mudarServ = (k: number, campo: keyof ServForm, v: string) => { setSujo(true); setServs((l) => l.map((s) => (s.k === k ? { ...s, [campo]: v } : s))); };

  async function salvar() {
    const er: Record<string, string> = {};
    if (!cliente.trim()) er.cliente = 'Digite o nome do cliente.';
    if (!telefoneValido(tel)) er.tel = 'Telefone com DDD, só números.';
    pecas.forEach((p) => {
      const c = paraCm(p.comp, un), l = paraCm(p.larg, un), q = lerNumero(p.qtd);
      const tipo = unDe(p.pedra_id);
      const max = un === 'm' ? 'Até 20 m.' : 'Até 2000 cm.';
      if (!p.pedra_id) er[`p${p.k}pedra`] = `Escolha ${g(vc, 'o', 'a')} ${vc.material.toLowerCase()}.`;
      if (tipo !== 'un' && !(c > 0 && c <= 2000)) er[`p${p.k}comp`] = p.comp.trim() ? max : 'Obrigatório.';
      if (tipo === 'm2' && !(l > 0 && l <= 2000)) er[`p${p.k}larg`] = p.larg.trim() ? max : 'Obrigatório.';
      if (!(q > 0 && q <= 10000)) er[`p${p.k}qtd`] = 'Qtd. inválida.';
      if (p.peca === 'Outra peça' && !p.livre.trim()) er[`p${p.k}livre`] = 'Diga qual é a peça.';
    });
    servs.forEach((s) => {
      if (!s.servico_id) er[`s${s.k}id`] = 'Escolha o serviço.';
      if (!(lerNumero(s.qtd) > 0)) er[`s${s.k}qtd`] = 'Qtd. inválida.';
    });
    if (pecas.length + servs.length === 0) er.geral = 'Adicione pelo menos uma peça ou serviço.';
    const d = desconto ? lerDinheiro(desconto) : 0;
    if (isNaN(d) || d < 0) er.desconto = 'Valor inválido.';
    const v = Number(validade);
    if (!(v >= 1 && v <= 90)) er.validade = 'De 1 a 90 dias.';
    setErros(er);
    if (Object.keys(er).length) { avisar('Confira os campos marcados.', true); return; }

    const duvida = pecas.find((p) => duvidas(p).length);
    if (duvida) {
      setMedindo(null);
      avisar('Confira a medida antes de salvar.', true);
      setTimeout(() => {
        const el = document.getElementById(`med-${duvida.k}`);
        el?.scrollIntoView({ block: 'center' });
        el?.querySelector('button')?.focus({ preventScroll: true });
      }, 60);
      return;
    }

    const dados = {
      id: id ?? '',
      empresa_id: empresa!.id,
      cliente_id: clienteSel,
      cond_pagamento: cond.trim().slice(0, 300),
      prazo_entrega: prazo.trim().slice(0, 120),
      garantia: garantia.trim().slice(0, 120),
      cliente_nome: cliente.trim().slice(0, 120),
      cliente_telefone: soDigitos(tel),
      observacoes: obs.trim().slice(0, 1000),
      desconto: d,
      validade_dias: v,
      itens: [
        ...pecas.map((p) => ({
          tipo: 'peca', descricao: (p.peca === OUTRA_PECA ? p.livre.trim() : p.peca).slice(0, 120),
          pedra_id: p.pedra_id,
          comprimento_cm: unDe(p.pedra_id) === 'un' ? '' : paraCm(p.comp, un),
          largura_cm: unDe(p.pedra_id) === 'm2' ? paraCm(p.larg, un) : '',
          quantidade: lerNumero(p.qtd),
        })),
        ...servs.map((s) => ({
          tipo: 'servico', descricao: (servicos.find((x) => x.id === s.servico_id)?.nome ?? 'Serviço').slice(0, 120),
          servico_id: s.servico_id, quantidade: lerNumero(s.qtd),
        })),
      ],
    };
    setSalvando(true);
    const { data: novoId, error } = await supabase.rpc('salvar_orcamento', { dados });
    setSalvando(false);
    if (error) { avisar(mensagemErro(error), true); return; }
    setSujo(false);
    if (!id) atualizarUso();
    avisar(id ? 'Orçamento atualizado.' : 'Orçamento salvo.');
    irPara(`/orcamentos/${novoId}`, true);
  }

  if (!id && !planoAtivo(empresa)) {
    return <Vazio icone={<IcAlerta />} titulo="Conta bloqueada" texto="Fale com o suporte do VEIO. Seus orçamentos continuam salvos." />;
  }
  if (!id && !podeCriar(empresa, usoMes)) {
    return (
      <Vazio icone={<IcAlerta />} titulo="Limite do grátis atingido" texto={`Você já fez ${LIMITE_GRATIS} orçamentos grátis este mês. Assine para continuar; os anteriores continuam salvos.`}
        acao={<button className="btn btn-primario" onClick={() => window.dispatchEvent(new CustomEvent('veio:assinar'))}>Ver como assinar</button>} />
    );
  }
  if (pedrasAtivas.length === 0 && !id) {
    return (
      <Vazio icone={<IcPedras />} titulo={`Cadastre ${g(vc, 'seus', 'suas')} ${vc.materiais.toLowerCase()} primeiro`} texto={`O orçamento usa o preço que você cadastra para cada ${vc.material.toLowerCase()} (por m², metro ou unidade).`}
        acao={<button className="btn btn-primario" onClick={() => irPara('/catalogo')}><IcMais />Cadastrar {vc.materiais.toLowerCase()}</button>} />
    );
  }
  if (carregando) return <div className="lista">{[0, 1, 2].map((i) => <div key={i} className="esqueleto" />)}</div>;

  return (
    <>
      <header className="topo entrar">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={() => history.back()} aria-label="Voltar"><IcVoltar /></button>
          <h1>{id ? 'Editar orçamento' : 'Novo orçamento'}</h1>
        </div>
      </header>

      <section className="cartao pilha entrar">
        <div className="pilha-p">
          <Campo rotulo="Cliente" value={cliente} onChange={(e) => { setSujo(true); setCliente(e.target.value); setClienteSel(''); }} erro={erros.cliente} maxLength={120} autoComplete="off" placeholder="Nome do cliente" ajuda={clienteSel ? 'Cliente já cadastrado' : clientes.length ? 'Digite para buscar seus clientes' : undefined} />
          {sugestoes.length > 0 && (
            <div className="cliente-sug" role="list" aria-label="Clientes encontrados">
              {sugestoes.map((c) => (
                <button key={c.id} type="button" role="listitem" onClick={() => { setClienteSel(c.id); setCliente(c.nome); setTel(formatarTelefone(c.telefone)); setSujo(true); }}>
                  {c.nome}<span>{formatarTelefone(c.telefone) || 'sem telefone'}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <Campo rotulo="WhatsApp do cliente (opcional)" type="tel" inputMode="tel" value={tel} onChange={(e) => { setSujo(true); setTel(e.target.value); }} erro={erros.tel} maxLength={20} placeholder="(11) 99999-9999" />
      </section>

      <section className="secao entrar-2" aria-labelledby="t-pecas">
        <div className="secao-cab">
          <h2 className="rotulo" id="t-pecas">Peças e {vc.materiais.toLowerCase()}</h2>
          <div className="un-medida" role="radiogroup" aria-label="Medidas em">
            <span aria-hidden="true">Medidas em</span>
            {(['cm', 'm'] as UnMedida[]).map((u) => <button key={u} type="button" role="radio" aria-checked={un === u} aria-label={u === 'm' ? 'metros' : 'centímetros'} onClick={() => trocarUnidade(u)}>{u}</button>)}
          </div>
        </div>
        {pecas.map((p, i) => (
          <div key={p.k} className="cartao item-cartao">
            <div className="item-cab">
              <span className="num-item">Peça {i + 1}</span>
              <button className="btn-icone" onClick={() => { setSujo(true); setPecas((l) => l.filter((x) => x.k !== p.k)); }} aria-label={`Remover peça ${i + 1}`}><IcLixo /></button>
            </div>
            <div className="grade-2">
              <div className="campo">
                <label htmlFor={`peca-${p.k}`}>Peça</label>
                <select id={`peca-${p.k}`} className="entrada" value={p.peca} onChange={(e) => mudarPeca(p.k, 'peca', e.target.value)}>
                  {PECAS.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <div className="campo">
                <label htmlFor={`pedra-${p.k}`}>{vc.material}</label>
                <select id={`pedra-${p.k}`} className="entrada" value={p.pedra_id} onChange={(e) => mudarPeca(p.k, 'pedra_id', e.target.value)} aria-invalid={erros[`p${p.k}pedra`] ? true : undefined}>
                  <option value="">Escolha…</option>
                  {pedras.filter((x) => x.ativo || x.id === p.pedra_id).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </select>
                {erros[`p${p.k}pedra`] && <span className="erro">{erros[`p${p.k}pedra`]}</span>}
              </div>
            </div>
            {p.peca === OUTRA_PECA && (
              <Campo rotulo="Qual peça?" value={p.livre} onChange={(e) => mudarPeca(p.k, 'livre', e.target.value)} erro={erros[`p${p.k}livre`]} maxLength={120} />
            )}
            {(() => {
              const tipo = unDe(p.pedra_id);
              const duv = duvidas(p);
              return (
                <>
                <div className={tipo === 'm2' ? 'grade-3' : tipo === 'ml' ? 'grade-2' : 'grade-1'} onFocus={() => { clearTimeout(relogio.current); setMedindo(p.k); }} onBlur={() => { clearTimeout(relogio.current); relogio.current = setTimeout(() => setMedindo(null), 250); }}>
                  {tipo !== 'un' && <Campo rotulo={`${vc.altura && tipo === 'm2' ? 'Larg.' : 'Compr.'} (${un})`} inputMode="decimal" value={p.comp} onChange={(e) => mudarPeca(p.k, 'comp', e.target.value)} erro={erros[`p${p.k}comp`]} placeholder={un === 'm' ? '2,00' : '200'} maxLength={8} />}
                  {tipo === 'm2' && <Campo rotulo={`${vc.altura ? 'Alt.' : 'Larg.'} (${un})`} inputMode="decimal" value={p.larg} onChange={(e) => mudarPeca(p.k, 'larg', e.target.value)} erro={erros[`p${p.k}larg`]} placeholder={vc.altura ? (un === 'm' ? '1,90' : '190') : un === 'm' ? '0,60' : '60'} maxLength={8} />}
                  <Campo rotulo={tipo === 'un' ? 'Quantidade' : 'Qtd.'} inputMode="decimal" value={p.qtd} onChange={(e) => mudarPeca(p.k, 'qtd', e.target.value)} erro={erros[`p${p.k}qtd`]} maxLength={6} />
                </div>
                {duv.length > 0 && medindo !== p.k && (() => {
                  const outra: UnMedida = un === 'm' ? 'cm' : 'm';
                  const lista = (u: UnMedida) => duv.map((d) => legivel(p[d], u)).join(' × ');
                  return (
                    <div className="medida-duvida" id={`med-${p.k}`} role="alert">
                      <p>Você colocou <strong>{lista(un)}</strong>. Quis dizer <strong>{lista(outra)}</strong>?</p>
                      <div>
                        <button type="button" className="btn btn-primario btn-pequeno" onClick={() => corrigirPeca(p.k)}>Sim, corrigir</button>
                        <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => setMedidaOk((s) => new Set(s).add(`${p.k}:${p.comp}:${p.larg}`))}>Não, é {un} mesmo</button>
                      </div>
                    </div>
                  );
                })()}
                </>
              );
            })()}
            <div className="item-calc" aria-live="polite">
              <span>{numero(calc.linhasP[i]?.area)} {calc.linhasP[i]?.un}</span>
              <strong>{moeda(calc.linhasP[i]?.valor)}</strong>
            </div>
          </div>
        ))}
        <button className="btn btn-secundario" onClick={() => { setSujo(true); setPecas((l) => [...l, novaPeca(l[l.length - 1]?.pedra_id ?? pedrasAtivas[0]?.id ?? '', vc.pecas[0])]); }}><IcMais />Adicionar peça</button>
      </section>

      <section className="secao entrar-3" aria-labelledby="t-serv">
        <div className="secao-cab"><h2 className="rotulo" id="t-serv">Acabamentos e serviços</h2></div>
        {servAtivos.length === 0 && servs.length === 0 ? (
          <div className="cartao" style={{ color: 'var(--ink-2)', fontSize: '0.875rem' }}>
            Cadastre {vc.exServicos} e outros em <button className="link" onClick={() => irPara('/servicos')}>Serviços</button>.
          </div>
        ) : (
          <>
            {servs.map((s, i) => {
              const sv = servicos.find((x) => x.id === s.servico_id);
              return (
                <div key={s.k} className="cartao item-cartao">
                  <div className="item-cab">
                    <span className="num-item">Serviço {i + 1}</span>
                    <button className="btn-icone" onClick={() => { setSujo(true); setServs((l) => l.filter((x) => x.k !== s.k)); }} aria-label={`Remover serviço ${i + 1}`}><IcLixo /></button>
                  </div>
                  <div className="grade-2">
                    <div className="campo">
                      <label htmlFor={`serv-${s.k}`}>Serviço</label>
                      <select id={`serv-${s.k}`} className="entrada" value={s.servico_id} onChange={(e) => mudarServ(s.k, 'servico_id', e.target.value)}>
                        <option value="">Escolha…</option>
                        {servicos.filter((x) => x.ativo || x.id === s.servico_id).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                      </select>
                      {erros[`s${s.k}id`] && <span className="erro">{erros[`s${s.k}id`]}</span>}
                    </div>
                    <Campo rotulo={`Quantidade${sv ? ` (${UNIDADE_CURTA[sv.unidade]})` : ''}`} inputMode="decimal" value={s.qtd} onChange={(e) => mudarServ(s.k, 'qtd', e.target.value)} erro={erros[`s${s.k}qtd`]} maxLength={8} />
                  </div>
                  <div className="item-calc"><span>{sv ? `${moeda(sv.preco)} / ${UNIDADE_CURTA[sv.unidade]}` : '—'}</span><strong>{moeda(calc.linhasS[i]?.valor)}</strong></div>
                </div>
              );
            })}
            <button className="btn btn-secundario" onClick={() => { setSujo(true); setServs((l) => [...l, novoServ(servAtivos[0]?.id ?? '')]); }}><IcMais />Adicionar serviço</button>
          </>
        )}
      </section>

      <section className="secao" aria-labelledby="t-fim">
        <h2 className="rotulo" id="t-fim">Fechamento</h2>
        <div className="cartao pilha">
          <div className="grade-2">
            <Campo rotulo="Desconto (R$)" inputMode="decimal" value={desconto} onChange={(e) => { setSujo(true); setDesconto(e.target.value); }} erro={erros.desconto} placeholder="0,00" maxLength={12} />
            <Campo rotulo="Validade (dias)" inputMode="numeric" value={validade} onChange={(e) => { setSujo(true); setValidade(e.target.value.replace(/\D/g, '')); }} erro={erros.validade} maxLength={2} />
          </div>
          <div className="campo">
            <label htmlFor="cond">Forma de pagamento</label>
            <textarea id="cond" className="entrada" style={{ minHeight: 72 }} value={cond} onChange={(e) => { setSujo(true); setCond(e.target.value); }} maxLength={300} placeholder="Ex.: 50% de entrada e 50% na instalação, Pix ou cartão" />
          </div>
          <div className="grade-2">
            <Campo rotulo="Prazo de entrega" value={prazo} onChange={(e) => { setSujo(true); setPrazo(e.target.value); }} maxLength={120} placeholder="Ex.: 15 dias úteis" />
            <Campo rotulo="Garantia" value={garantia} onChange={(e) => { setSujo(true); setGarantia(e.target.value); }} maxLength={120} placeholder="Ex.: 1 ano" />
          </div>
          <div className="campo">
            <label htmlFor="obs">Observações (vai no PDF)</label>
            <textarea id="obs" className="entrada" value={obs} onChange={(e) => { setSujo(true); setObs(e.target.value); }} maxLength={1000} placeholder="Ex.: prazo de entrega, forma de pagamento, o que não está incluso" />
          </div>
        </div>
        {erros.geral && <div className="alerta alerta-erro"><IcAlerta /><span>{erros.geral}</span></div>}
      </section>

      <div className="barra-total">
        <div>
          <div className="rot">Total</div>
          <div className="val" aria-live="polite">{moeda(calc.total)}</div>
        </div>
        <Botao carregando={salvando} onClick={salvar}>Salvar</Botao>
      </div>
    </>
  );
}
