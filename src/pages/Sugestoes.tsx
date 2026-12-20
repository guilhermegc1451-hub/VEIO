import { useCallback, useEffect, useMemo, useState } from 'react';
import { mensagemErro, supabase } from '../lib/supabase';
import { data, linkWhatsApp } from '../lib/formato';
import { nomeRamo } from '../lib/ramos';
import { TIPOS_SUGESTAO } from '../components/Sugestao';
import { Vazio, useAviso } from '../components/UI';
import { IcAlerta, IcEmail, IcEnviar, IcVoltar } from '../components/Icones';

interface Sug {
  id: string; tipo: string; nota: number | null; mensagem: string; pagina: string | null; status: 'nova' | 'lida' | 'feita';
  criado_em: string; empresa: string; ramo: string; telefone: string | null; email: string | null;
}
const FILTROS = [['nova', 'Novas'], ['lida', 'Lidas'], ['feita', 'Feitas'], ['todas', 'Todas']] as const;

/** Painel do dono do VEIO com as sugestões de todos os clientes. */
export function Sugestoes() {
  const avisar = useAviso();
  const [lista, setLista] = useState<Sug[] | null>(null);
  const [erro, setErro] = useState(false);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number][0]>('nova');

  const carregar = useCallback(async () => {
    const { data: d, error } = await supabase.rpc('admin_sugestoes');
    if (error) { setErro(true); setLista([]); return; }
    setLista((d ?? []) as Sug[]);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  async function marcar(id: string, status: Sug['status']) {
    const { error } = await supabase.from('sugestoes').update({ status }).eq('id', id);
    if (error) { avisar(mensagemErro(error), true); return; }
    setLista((l) => l?.map((s) => (s.id === id ? { ...s, status } : s)) ?? null);
  }

  const contagem = useMemo(() => {
    const c: Record<string, number> = { nova: 0, lida: 0, feita: 0, todas: lista?.length ?? 0 };
    lista?.forEach((s) => { c[s.status]++; });
    return c;
  }, [lista]);
  const notas = (lista ?? []).filter((s) => s.nota);
  const media = notas.length ? notas.reduce((t, s) => t + (s.nota ?? 0), 0) / notas.length : null;
  const vis = (lista ?? []).filter((s) => filtro === 'todas' || s.status === filtro);

  if (erro) return <Vazio icone={<IcAlerta />} titulo="Sem acesso" texto="Esta área é só do dono do VEIO." />;

  return (
    <>
      <header className="topo entrar">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={() => history.back()} aria-label="Voltar"><IcVoltar /></button>
          <div>
            <h1>Sugestões recebidas</h1>
            <p className="sub">{lista ? `${lista.length} no total${media ? ` · nota média ${media.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de 5 (${notas.length})` : ''}` : 'Carregando…'}</p>
          </div>
        </div>
      </header>
      <div className="abas-linha entrar" role="tablist" aria-label="Filtro">
        {FILTROS.map(([v, r]) => (
          <button key={v} role="tab" className="chip" aria-selected={filtro === v} onClick={() => setFiltro(v)}>{r} ({contagem[v]})</button>
        ))}
      </div>
      {lista === null ? <div className="lista">{[0, 1].map((i) => <div key={i} className="esqueleto" />)}</div>
        : vis.length === 0 ? <Vazio icone={<IcEmail />} titulo="Nada por aqui" texto="Quando os clientes mandarem sugestões, elas aparecem aqui." />
        : (
          <div className="lista entrar-2">
            {vis.map((s) => (
              <article key={s.id} className="cartao sug-cartao">
                <div className="sug-cab">
                  <span className={`selo ${s.tipo === 'problema' ? 's-recusado' : s.tipo === 'elogio' ? 's-aprovado' : 's-enviado'}`}>{TIPOS_SUGESTAO[s.tipo] ?? s.tipo}</span>
                  {s.nota && <span className="sug-nota" aria-label={`Nota ${s.nota} de 5`}>{'★'.repeat(s.nota)}<span>{'★'.repeat(5 - s.nota)}</span></span>}
                  <span className="sub">{data(s.criado_em)}</span>
                </div>
                <p className="sug-msg">{s.mensagem}</p>
                <p className="sub">{s.empresa} · {nomeRamo(s.ramo)}{s.pagina ? ` · tela ${s.pagina}` : ''}</p>
                <div className="sug-acoes">
                  {s.telefone && <a className="btn btn-secundario btn-pequeno" href={linkWhatsApp(s.telefone, `Olá! Aqui é do VEIO. Recebi sua mensagem: "${s.mensagem.slice(0, 80)}"`)} target="_blank" rel="noopener noreferrer"><IcEnviar />WhatsApp</a>}
                  {s.email && <a className="btn btn-secundario btn-pequeno" href={`mailto:${s.email}?subject=${encodeURIComponent('Sua sugestão para o VEIO')}`}><IcEmail />E-mail</a>}
                  {s.status !== 'lida' && <button className="btn btn-fantasma btn-pequeno" onClick={() => marcar(s.id, 'lida')}>Marcar lida</button>}
                  {s.status !== 'feita' && <button className="btn btn-fantasma btn-pequeno" onClick={() => marcar(s.id, 'feita')}>Feita ✓</button>}
                </div>
              </article>
            ))}
          </div>
        )}
    </>
  );
}
