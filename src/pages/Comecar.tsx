import { useEffect, useState, type MouseEvent } from 'react';
import { irPara } from '../lib/rota';
import { moeda, numero } from '../lib/formato';
import { RAMOS, UNIDADES, g, guardarRamo, ramoEscolhido, unidadeCurta, vocab, type Ramo, type UnidadeMaterial } from '../lib/ramos';
import { useDados } from '../lib/dados';
import { supabase, mensagemErro } from '../lib/supabase';
import { cartaoMostrado } from '../lib/planos';
import { MAX_EXTRAS, MAX_PECAS, apagarRascunho, chaveDentro, guardarRascunho, importarRascunho, lerRascunho, linhaPeca, novoId, totalRascunho, valorExtra, type ExtraR, type PecaR, type Rascunho } from '../lib/rascunho';
import { Botao, Campo, useAviso } from '../components/UI';
import { IcCheckCirc, IcLixo, IcMais } from '../components/Icones';
import '../comecar.css';

const ir = (c: string) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); irPara(c); };
const novaPeca = (ramo: Ramo): PecaR => ({ peca: vocab(ramo).pecas[0], mat: '', un: vocab(ramo).unidade ?? 'm2', comp: '', larg: '', qtd: '1', preco: '' });
const vazio = (r?: Ramo): Rascunho => { const ramo = r || ramoEscolhido() || 'marmoraria'; return { id: novoId(), em: Date.now(), ramo, cliente: '', pecas: [novaPeca(ramo)], extras: [] }; };

/** Primeiro orçamento sem conta. A conta só é pedida na hora de baixar o PDF e mandar. */
export function Comecar() {
  return <Formulario />;
}

/** O mesmo formulário dentro da conta, para quem ainda não cadastrou materiais: o preço digitado já fica salvo no catálogo. */
export function ComecarDentro({ clienteId }: { clienteId?: string }) {
  const { empresa, pedras, servicos, recarregar, jaFez } = useDados();
  const avisar = useAviso();
  const [cliente, setCliente] = useState<{ id: string; nome: string; telefone: string | null } | null>(null);
  const [esperando, setEsperando] = useState(Boolean(clienteId));
  useEffect(() => {
    if (!clienteId) return;
    supabase.from('clientes').select('id, nome, telefone').eq('id', clienteId).maybeSingle().then(({ data }) => { setCliente(data); setEsperando(false); });
  }, [clienteId]);
  const chave = chaveDentro(empresa!.id);
  async function salvar(r: Rascunho) {
    try {
      const mesmo = cliente && r.cliente.trim() === cliente.nome ? cliente : undefined;
      const id = await importarRascunho(r, empresa!, pedras, servicos, mesmo);
      apagarRascunho(chave);
      cartaoMostrado(); // o convite para assinar espera: a pessoa ainda vai mandar o orçamento
      irPara(`/orcamentos/${id}`, true);
      avisar('Orçamento salvo. Agora é só mandar.');
    } catch (e) { avisar(mensagemErro(e), true); }
    await recarregar();
  }
  if (esperando) return <div className="lista"><div className="esqueleto" /></div>;
  return <Formulario dentro={{ chave, ramo: empresa!.ramo as Ramo, empresa: empresa!.nome, primeiro: !jaFez, cliente: cliente?.nome, salvar }} />;
}

interface Dentro { chave: string; ramo: Ramo; empresa: string; primeiro: boolean; cliente?: string; salvar: (r: Rascunho) => Promise<void> }
function Formulario({ dentro }: { dentro?: Dentro }) {
  const avisar = useAviso();
  const [r, setR] = useState<Rascunho>(() => {
    if (!dentro) return lerRascunho() ?? vazio();
    const x = lerRascunho(dentro.chave) ?? vazio(RAMOS.some((k) => k.id === dentro.ramo) ? dentro.ramo : 'outro');
    return dentro.cliente ? { ...x, cliente: dentro.cliente } : x;
  });
  const [salvando, setSalvando] = useState(false);
  const [cobrar, setCobrar] = useState(false); // mostra o que falta só depois de tocar em continuar
  useEffect(() => { if (dentro) return; document.title = 'Faça um orçamento agora · VEIO'; return () => { document.title = 'VEIO'; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const chave = dentro?.chave;
  useEffect(() => { guardarRascunho(r, chave); }, [r, chave]);

  const vc = vocab(r.ramo);
  const total = totalRascunho(r);
  const peca = (i: number, m: Partial<PecaR>) => setR((x) => ({ ...x, pecas: x.pecas.map((p, k) => (k === i ? { ...p, ...m } : p)) }));
  const extra = (i: number, m: Partial<ExtraR>) => setR((x) => ({ ...x, extras: x.extras.map((e, k) => (k === i ? { ...e, ...m } : e)) }));

  function trocarRamo(ramo: Ramo) {
    guardarRamo(ramo);
    // Só troca o nome e a unidade das peças que a pessoa ainda não preencheu.
    setR((x) => ({ ...x, ramo, pecas: x.pecas.map((p) => (!p.preco && !p.comp && !p.larg && !p.mat ? novaPeca(ramo) : p)) }));
  }
  async function continuar() {
    if (salvando) return;
    const i = r.pecas.findIndex((p) => !linhaPeca(p).ok);
    if (i >= 0 || total <= 0) {
      setCobrar(true); avisar('Falta preencher a medida ou o preço.', true);
      setTimeout(() => document.querySelector<HTMLElement>('.cm-pecas [aria-invalid="true"]')?.focus(), 40);
      return;
    }
    if (dentro) { setSalvando(true); await dentro.salvar(r); setSalvando(false); return; }
    guardarRascunho(r); guardarRamo(r.ramo); irPara('/criar');
  }

  const Corpo = dentro ? 'div' : 'main';
  return (
    <div className={dentro ? 'cm cm-dentro' : 'cm'}>
      {!dentro && <header className="cm-topo">
        <a href="/" onClick={ir('/')} aria-label="VEIO, início"><img src="/logo-veio.png" alt="VEIO" width={96} height={31} className="logo-escura" /></a>
        <a href="/entrar" onClick={ir('/entrar')} className="lp-entrar">Já tenho conta</a>
      </header>}
      <Corpo className="cm-corpo">
        <div className="cm-form">
          <h1>{!dentro ? 'Faça seu orçamento agora' : dentro.primeiro ? 'Faça seu primeiro orçamento' : 'Novo orçamento'}</h1>
          <p className="cm-sub">{dentro
            ? <>Coloque a medida e o seu preço. {g(vc, 'O', 'A')} {vc.material.toLowerCase()} e o preço já ficam salvos para os próximos.</>
            : 'Não precisa de cadastro para montar. A conta grátis só entra no fim, para baixar o PDF e mandar ao cliente.'}</p>

          {!dentro && <div className="cm-ramos" role="group" aria-label="Seu ramo">
            {RAMOS.map((k) => <button key={k.id} type="button" className="chip" aria-pressed={k.id === r.ramo} onClick={() => trocarRamo(k.id)}>{k.id === 'marcenaria' ? 'Marcenaria' : k.id === 'cortinas' ? 'Cortinas e toldos' : k.id === 'pisos' ? 'Pisos' : k.id === 'gesso' ? 'Gesso' : k.nome}</button>)}
          </div>}

          <div className="cm-pecas">
            {r.pecas.map((p, i) => {
              const l = linhaPeca(p);
              const nomes = [...new Set([...vc.pecas, p.peca].filter(Boolean))];
              return (
                <section key={i} className="cartao cm-peca" aria-label={`Peça ${i + 1}`}>
                  {r.pecas.length > 1 && <div className="item-cab"><span className="num-item">Peça {i + 1}</span><button type="button" className="btn-icone" onClick={() => setR((x) => ({ ...x, pecas: x.pecas.filter((_, k) => k !== i) }))} aria-label={`Remover peça ${i + 1}`}><IcLixo /></button></div>}
                  <Campo rotulo="O que você vai fazer?" value={p.peca} onChange={(e) => peca(i, { peca: e.target.value })} maxLength={60} list={`cm-l${i}`} autoComplete="off" />
                  <datalist id={`cm-l${i}`}>{nomes.map((n) => <option key={n} value={n} />)}</datalist>
                  <Campo rotulo={`${vc.material} (opcional)`} value={p.mat} onChange={(e) => peca(i, { mat: e.target.value })} maxLength={60} placeholder={`Ex.: ${vc.exMaterial}`} autoComplete="off" />
                  <div className="campo">
                    <span className="rotulo" id={`cm-u${i}`}>Você cobra por</span>
                    <div className="cm-un" role="radiogroup" aria-labelledby={`cm-u${i}`}>
                      {(['m2', 'ml', 'un'] as UnidadeMaterial[]).map((u) => <button key={u} type="button" role="radio" aria-checked={p.un === u} onClick={() => peca(i, { un: u })}>{u === 'm2' ? 'm²' : u === 'ml' ? 'Metro' : 'Unidade'}</button>)}
                    </div>
                  </div>
                  <div className="grade-2">
                    {p.un !== 'un' && <Campo rotulo={`${vc.altura && p.un === 'm2' ? 'Largura' : 'Comprimento'} (cm)`} inputMode="decimal" value={p.comp} onChange={(e) => peca(i, { comp: e.target.value })} maxLength={9} placeholder="Ex.: 240" erro={cobrar && !l.medidaOk && !p.comp ? 'Falta a medida.' : undefined} />}
                    {p.un === 'm2' && <Campo rotulo={`${vc.altura ? 'Altura' : 'Largura'} (cm)`} inputMode="decimal" value={p.larg} onChange={(e) => peca(i, { larg: e.target.value })} maxLength={9} placeholder="Ex.: 60" erro={cobrar && !l.medidaOk ? (p.larg ? 'Confira a medida.' : 'Falta a medida.') : undefined} />}
                    <Campo rotulo="Quantidade" inputMode="decimal" value={p.qtd} onChange={(e) => peca(i, { qtd: e.target.value })} maxLength={6} erro={cobrar && !l.qtdOk ? 'Confira.' : undefined} />
                    <Campo rotulo={`${UNIDADES[p.un].preco} (R$)`} inputMode="decimal" value={p.preco} onChange={(e) => peca(i, { preco: e.target.value })} maxLength={12} placeholder="0,00" erro={cobrar && !l.precoOk ? 'Falta o preço.' : undefined} />
                  </div>
                  <div className="item-calc" aria-live="polite"><span>{l.ok ? `${numero(l.qtd)} ${unidadeCurta(p.un)} × ${moeda(l.preco)}` : 'O valor aparece aqui'}</span><strong>{moeda(l.valor)}</strong></div>
                </section>
              );
            })}
          </div>

          {r.extras.map((e, i) => (
            <div className="cm-extra" key={i}>
              <input className="entrada" value={e.nome} onChange={(x) => extra(i, { nome: x.target.value })} maxLength={60} placeholder="Instalação, frete…" aria-label={`Valor extra ${i + 1}: nome`} />
              <input className="entrada" inputMode="decimal" value={e.valor} onChange={(x) => extra(i, { valor: x.target.value })} maxLength={12} placeholder="R$ 0,00" aria-label={`Valor extra ${i + 1}: valor`} />
              <button type="button" className="btn-icone" onClick={() => setR((x) => ({ ...x, extras: x.extras.filter((_, k) => k !== i) }))} aria-label={`Remover valor extra ${i + 1}`}><IcLixo /></button>
            </div>
          ))}
          <div className="cm-mais">
            {r.pecas.length < MAX_PECAS && <button type="button" className="btn btn-secundario" onClick={() => setR((x) => ({ ...x, pecas: [...x.pecas, novaPeca(x.ramo)] }))}><IcMais />Outra peça</button>}
            {r.extras.length < MAX_EXTRAS && <button type="button" className="btn btn-secundario" onClick={() => setR((x) => ({ ...x, extras: [...x.extras, { nome: '', valor: '' }] }))}><IcMais />Instalação, frete</button>}
          </div>
          <Campo rotulo="Nome do cliente (opcional)" value={r.cliente} onChange={(e) => setR((x) => ({ ...x, cliente: e.target.value }))} maxLength={80} autoComplete="off" />
          {dentro && <button type="button" className="link cm-catalogo" onClick={() => irPara('/catalogo')}>Prefiro cadastrar {g(vc, 'meus', 'minhas')} {vc.materiais.toLowerCase()} antes</button>}
        </div>

        <aside className="cm-previa" aria-label="Como o cliente vai receber">
          <p className="cm-previa-t">Seu cliente recebe assim</p>
          <div className="cm-folha">
            <div className="cm-f-topo"><div><strong>{dentro?.empresa ?? 'Sua empresa'}</strong><span>com a sua logo</span></div><span>Orçamento nº 1</span></div>
            <p className="cm-f-para">Para <strong>{r.cliente.trim() || 'seu cliente'}</strong></p>
            <ul>
              {r.pecas.map((p, i) => { const l = linhaPeca(p); return (
                <li key={i}><div><b>{p.peca.trim() || 'Peça'}</b><span>{[p.mat.trim(), l.ok && `${numero(l.qtd)} ${unidadeCurta(p.un)}`].filter(Boolean).join(', ') || 'medida e preço'}</span></div><b>{moeda(l.valor)}</b></li>
              ); })}
              {r.extras.filter((e) => valorExtra(e) > 0).map((e, i) => <li key={`e${i}`}><div><b>{e.nome.trim() || 'Serviço'}</b></div><b>{moeda(valorExtra(e))}</b></li>)}
            </ul>
            <div className="cm-f-total"><span>Total</span><strong>{moeda(total)}</strong></div>
            <div className="cm-f-botao"><IcCheckCirc width={18} height={18} />O cliente aprova aqui, pelo celular</div>
          </div>
        </aside>
      </Corpo>
      <div className={dentro ? 'barra-total' : 'cm-barra'}>
        <div><div className="rot">Total</div><div className="val" aria-live="polite">{moeda(total)}</div></div>
        <Botao type="button" carregando={salvando} className="btn btn-primario" onClick={continuar}>{dentro ? 'Salvar orçamento' : 'Salvar e mandar'}</Botao>
      </div>
    </div>
  );
}
