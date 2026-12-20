import type { Orcamento } from '../lib/supabase';
import { data, moeda, STATUS } from '../lib/formato';
import { irPara } from '../lib/rota';
import { iniciais } from '../lib/dados';
import { IcCheckCirc, IcEnviar, IcOlho } from './Icones';

export function LinhaOrcamento({ o, saldo }: { o: Orcamento; saldo?: number }) {
  return (
    <button className="linha" onClick={() => irPara(`/orcamentos/${o.id}`)}>
      <span className="avatar" aria-hidden="true">{iniciais(o.cliente_nome)}</span>
      <span className="titulo">{o.cliente_nome} <span style={{ color: 'var(--ink-3)', fontWeight: 500 }}>#{o.numero}</span></span>
      <span className="valor">{moeda(o.total)}</span>
      <span className="meta">
        {data(o.criado_em)}
        {o.aprovado_em ? <span className="tag-aprovou"><IcCheckCirc /> cliente aprovou</span>
          : o.negociar_em && (o.status === 'enviado' || o.status === 'rascunho') ? <span className="tag-negociar"><IcEnviar /> quer negociar</span>
          : o.visto_em && (o.status === 'enviado' || o.status === 'rascunho') ? <span className="tag-viu"><IcOlho /> cliente abriu</span> : null}
        {saldo !== undefined && saldo > 0.009 && <span>· falta {moeda(saldo)}</span>}
      </span>
      <span className={`selo ${STATUS[o.status].classe}`}>{STATUS[o.status].rotulo}</span>
    </button>
  );
}
