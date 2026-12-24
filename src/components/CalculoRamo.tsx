import { useId, useRef, useState } from 'react';
import { lerDinheiro, lerNumero } from '../lib/formato';
import { guardarRascunho, novoId } from '../lib/rascunho';
import { RAMOS, guardarRamo, medidaPeca, vocab, type Ramo } from '../lib/ramos';

const n2 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NOMES_CURTOS: Partial<Record<Ramo, string>> = { marcenaria: 'Marcenaria', pisos: 'Pisos', cortinas: 'Cortinas e toldos', gesso: 'Gesso' };
// Primeira medida de exemplo por ramo, em centímetros. O preço é sempre R$ 100 redondos, só para mostrar a conta.
const MEDIDAS: Record<Ramo, [string, string]> = {
  marmoraria: ['240', '60'], vidracaria: ['120', '190'], marcenaria: ['180', '220'], serralheria: ['300', '220'],
  gesso: ['400', '350'], pisos: ['500', '400'], cortinas: ['160', '140'], outro: ['200', '100'],
};
const PRECO_EXEMPLO = '100,00';

/** Conta de verdade, igual à do editor de orçamentos: a pessoa troca os números e vê o total. */
export function CalculoRamo({ aoCriar }: { aoCriar: () => void }) {
  const id = useId();
  const [ramo, setRamo] = useState<Ramo>('marmoraria');
  const [comp, setComp] = useState(MEDIDAS.marmoraria[0]);
  const [larg, setLarg] = useState(MEDIDAS.marmoraria[1]);
  const [preco, setPreco] = useState(PRECO_EXEMPLO);
  const mexeuMedida = useRef(false);
  const vc = vocab(ramo);

  function escolher(r: Ramo) {
    setRamo(r); guardarRamo(r);
    if (!mexeuMedida.current) { setComp(MEDIDAS[r][0]); setLarg(MEDIDAS[r][1]); }
  }
  const medida = (set: (v: string) => void) => (v: string) => { mexeuMedida.current = true; set(v); };

  const c = lerNumero(comp), l = lerNumero(larg), p = lerDinheiro(preco);
  const ok = c > 0 && l > 0 && p > 0 && c <= 10000 && l <= 10000 && p <= 1_000_000;
  const area = ok ? medidaPeca('m2', c, l, 1) : 0;
  const total = ok ? Math.round(area * p * 100) / 100 : 0;

  const deitada = ramo === 'marmoraria' || ramo === 'pisos' || ramo === 'gesso' || ramo === 'outro';
  const campos = [
    { k: 'c', rotulo: deitada ? 'Comprimento' : 'Largura', un: 'cm', v: comp, set: medida(setComp) },
    { k: 'l', rotulo: deitada ? 'Largura' : 'Altura', un: 'cm', v: larg, set: medida(setLarg) },
    { k: 'p', rotulo: 'Seu preço', un: 'R$/m²', v: preco, set: setPreco },
  ];

  return (
    <div className="lp-conta" id="conta">
      <div className="lp-conta-texto">
        <h2>Faça uma conta do seu ramo</h2>
        <p>Toque no que você faz e troque os números. É a mesma conta que o VEIO faz no orçamento.</p>
      </div>

      <div className="lp-conta-ramos" role="group" aria-label="Seu ramo">
        {RAMOS.map((r) => (
          <button key={r.id} type="button" className="chip" aria-pressed={r.id === ramo} onClick={() => escolher(r.id)}>{NOMES_CURTOS[r.id] ?? r.nome}</button>
        ))}
      </div>

      <div className="lp-conta-caixa">
        <div className="lp-conta-campos">
          <p className="lp-conta-peca">{ramo === 'outro' ? 'Uma peça sob medida' : <>{vc.pecas[0]} <span>{vc.exMaterial}</span></>}</p>
          {campos.map((f) => (
            <div className="lp-conta-campo" key={f.k} data-campo={f.k}>
              <label htmlFor={id + f.k}>{f.rotulo}</label>
              <div>
                <input id={id + f.k} className="entrada" inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={9} value={f.v} onChange={(e) => f.set(e.target.value)} onFocus={(e) => e.target.select()} />
                <span aria-hidden="true">{f.un}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="lp-conta-res">
          <output className="lp-conta-saida" htmlFor={campos.map((f) => id + f.k).join(' ')}>
            {ok ? (
              <>
                <span className="lp-conta-eq">{n2(c / 100)} × {n2(l / 100)} m = <b>{n2(area)} m²</b></span>
                <span className="lp-conta-eq">{n2(area)} m² × R$ {n2(p)}</span>
                <strong data-longo={total >= 100_000 || undefined}>R$ {n2(total)}</strong>
              </>
            ) : <span className="lp-conta-falta">Preencha as medidas e o preço para ver o total.</span>}
          </output>
          <a href="/comecar" className="btn lp-btn-claro lp-btn-g" onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); guardarRamo(ramo); if (ok && (mexeuMedida.current || preco !== PRECO_EXEMPLO)) guardarRascunho({ id: novoId(), em: Date.now(), ramo, cliente: '', extras: [], pecas: [{ peca: vc.pecas[0], mat: '', un: 'm2', comp, larg, qtd: '1', preco }] }); aoCriar(); }}>Continuar este orçamento</a>
        </div>
      </div>
      <p className="lp-ramos-nota">Os números são só um exemplo. No VEIO, seu preço fica salvo e dá para cobrar também por metro ou por unidade.</p>
    </div>
  );
}
