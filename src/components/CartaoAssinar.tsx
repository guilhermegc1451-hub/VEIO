import { useEffect, useId, useRef, useState } from 'react';
import { LANCAMENTO, LIMITE_GRATIS, PRECO, STRIPE, emLancamento, linkPagamento, mesAtual, mesVitalicio, precoAgora, reais, situacao, type TipoPago } from '../lib/planos';
import { useDados } from '../lib/dados';
import { supabase } from '../lib/supabase';
import { irPara } from '../lib/rota';
import { Veios } from './Veios';
import { IcCadeado, IcOk, IcX } from './Icones';

const BENEFICIOS = [
  'Orçamentos ilimitados, todo mês',
  'Link de aprovação, PDF com sua logo, fotos e pagamentos',
  'Sem avisos de assinatura no caminho',
];

export function CartaoAssinar({ motivo, fechar }: { motivo: 'lembrete' | 'limite'; fechar: () => void }) {
  const { empresa, usoMes } = useDados();
  const [tipo, setTipo] = useState<TipoPago>('mensal');
  const [email, setEmail] = useState<string>();
  const ref = useRef<HTMLDivElement>(null);
  const tid = useId();
  const sit = situacao(empresa);
  const usado = Math.min(usoMes, LIMITE_GRATIS);
  const noLimite = sit.tipo === 'gratis' && usoMes >= LIMITE_GRATIS;

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? undefined)); }, []);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.querySelector<HTMLElement>('[data-principal]')?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
      if (e.key === 'Tab' && el) {
        const f = el.querySelectorAll<HTMLElement>('button, a[href], input');
        const primeiro = f[0], ultimo = f[f.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      }
    };
    document.addEventListener('keydown', tecla);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = ''; anterior?.focus(); };
  }, [fechar]);

  const titulo = motivo === 'limite' || noLimite
    ? 'Você usou seus orçamentos grátis'
    : sit.tipo === 'teste' ? 'Garanta o VEIO depois do teste' : 'Mande orçamento sem limite';
  const texto = motivo === 'limite' || noLimite
    ? `O plano grátis faz ${LIMITE_GRATIS} orçamentos por mês. Assine e continue fechando obras hoje mesmo.`
    : sit.tipo === 'teste'
      ? `Seu teste termina em ${sit.diasTeste} ${sit.diasTeste === 1 ? 'dia' : 'dias'}. Depois disso, o grátis fica limitado a ${LIMITE_GRATIS} orçamentos por mês.`
      : 'Cada orçamento que fica parado é uma obra que pode ir para o concorrente.';
  const preco = tipo === 'mensal' ? `${reais(precoAgora('mensal'))}/mês` : `${reais(precoAgora('vitalicio'))} uma vez`;
  const lanc = emLancamento();

  return (
    <div className="fundo fundo-assinar" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div className="cartao-assinar" role="dialog" aria-modal="true" aria-labelledby={tid} ref={ref}>
        <div className="ca-topo">
          <Veios variante={2} />
          <button className="btn-icone ca-fechar" onClick={fechar} aria-label="Fechar"><IcX /></button>
          <span className="sobrancelha">VEIO completo</span>
          <h2 id={tid}>{titulo}</h2>
          <p>{texto}</p>
          {sit.tipo === 'gratis' && (
            <div className="ca-uso" aria-label={`${usado} de ${LIMITE_GRATIS} orçamentos grátis usados em ${mesAtual()}`}>
              <div className="ca-uso-barra">
                {Array.from({ length: LIMITE_GRATIS }, (_, i) => <span key={i} className={i < usado ? 'on' : ''} />)}
              </div>
              <span>{usado} de {LIMITE_GRATIS} grátis usados em {mesAtual()}</span>
            </div>
          )}
        </div>

        <div className="ca-corpo">
          <div className="ca-opcoes" role="radiogroup" aria-label="Escolha o plano">
            <button role="radio" aria-checked={tipo === 'mensal'} className="ca-opcao" onClick={() => setTipo('mensal')}>
              <span className="ca-nome">Mensal</span>
              <span className="ca-preco num">{reais(precoAgora('mensal'))}<small>/mês</small></span>
              <span className="ca-nota">{lanc ? `Por ${LANCAMENTO.meses} meses. Depois, ${reais(PRECO.mensal)}` : 'Cancele quando quiser'}</span>
            </button>
            <button role="radio" aria-checked={tipo === 'vitalicio'} className="ca-opcao" onClick={() => setTipo('vitalicio')}>
              <span className="ca-nome">Vitalício</span>
              <span className="ca-preco num">{reais(precoAgora('vitalicio'))}</span>
              <span className="ca-nota">{lanc ? `Uma vez. Depois do dia 5, ${reais(PRECO.vitalicio)}` : `Uma vez. Compensa a partir do ${mesVitalicio()}º mês`}</span>
            </button>
          </div>

          {lanc && <p className="lanc-nota"><strong>Preço de lançamento até {LANCAMENTO.ate}.</strong></p>}

          <ul className="ca-beneficios">
            {BENEFICIOS.map((b) => <li key={b}><IcOk />{b}</li>)}
          </ul>

          <a data-principal className="btn btn-primario btn-bloco ca-cta" href={linkPagamento(tipo, empresa, email)} rel="noopener">
            Assinar por {preco}
          </a>
          {STRIPE[tipo] && <p className="ca-seguro"><IcCadeado width={14} height={14} />Pagamento seguro pela Stripe. 7 dias para desistir com reembolso total.</p>}
          <div className="ca-acoes">
            <button className="btn btn-fantasma" onClick={fechar}>Agora não</button>
            <button className="btn btn-fantasma" onClick={() => { fechar(); irPara('/planos'); }}>Comparar planos</button>
          </div>
        </div>
      </div>
    </div>
  );
}
