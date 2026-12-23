import { useEffect, useState } from 'react';
import { useDados } from '../lib/dados';
import { supabase } from '../lib/supabase';
import { data } from '../lib/formato';
import { LANCAMENTO, LIMITE_GRATIS, PRECO, STRIPE, emLancamento, linkPagamento, mesAtual, mesVitalicio, precoAgora, reais, situacao, type TipoPago } from '../lib/planos';
import { Veios } from '../components/Veios';
import { LinksLegais } from './Legal';
import { IcCadeado, IcCheckCirc, IcOk } from '../components/Icones';

interface Plano {
  id: 'gratis' | TipoPago; nome: string; preco: string; sufixo: string; resumo: string; itens: string[]; destaque?: boolean;
}
const planos = (): Plano[] => [
  { id: 'gratis', nome: 'Grátis', preco: 'R$ 0', sufixo: '', resumo: 'Para começar e testar no dia a dia.',
    itens: [`${LIMITE_GRATIS} orçamentos por mês`, 'Todas as ferramentas', 'Seus dados sempre salvos'] },
  { id: 'mensal', nome: 'Mensal', preco: reais(precoAgora('mensal')), sufixo: '/mês', resumo: emLancamento() ? `Nos ${LANCAMENTO.meses} primeiros meses. Depois, ${reais(PRECO.mensal)}/mês.` : 'Sem limite, pagando mês a mês.', destaque: true,
    itens: ['Orçamentos ilimitados', 'Link de aprovação e PDF com sua logo', 'Clientes, fotos e pagamentos', 'Cartão ou boleto', 'Cancele quando quiser'] },
  { id: 'vitalicio', nome: 'Vitalício', preco: reais(precoAgora('vitalicio')), sufixo: ' uma vez', resumo: emLancamento() ? `Pague uma vez e use para sempre. Depois de ${LANCAMENTO.ate}, passa para ${reais(PRECO.vitalicio)}.` : `Pague uma vez e use para sempre. Sai mais barato que o Mensal a partir do ${mesVitalicio()}º mês.`,
    itens: ['Tudo do Mensal', 'Sem mensalidade', 'Cartão, Pix ou boleto', 'Orçamentos ilimitados para sempre'] },
];

export function Planos() {
  const { empresa, usoMes, recarregar } = useDados();
  const [email, setEmail] = useState<string>();
  const [confirmando, setConfirmando] = useState(() => new URLSearchParams(location.search).get('pago') === '1');
  const sit = situacao(empresa);

  useEffect(() => { supabase.auth.getUser().then(({ data: d }) => setEmail(d.user?.email ?? undefined)); }, []);

  // Voltou da Stripe: espera o webhook liberar o plano (normalmente leva poucos segundos).
  useEffect(() => {
    if (!confirmando) return;
    if (sit.pago) { setConfirmando(false); history.replaceState(null, '', '/planos'); return; }
    let n = 0;
    const t = setInterval(() => { n++; recarregar(); if (n >= 15) { clearInterval(t); setConfirmando(false); } }, 2500);
    return () => clearInterval(t);
  }, [confirmando, sit.pago, recarregar]);

  const atual = sit.tipo === 'vitalicio' ? 'vitalicio' : sit.tipo === 'mensal' ? 'mensal' : sit.tipo === 'teste' ? null : 'gratis';

  return (
    <>
      <header className="topo entrar"><h1>Planos</h1></header>

      {confirmando && (
        <div className="cartao entrar alerta-plano" role="status"><span className="girando" aria-hidden="true" />Pagamento recebido. Liberando seu plano…</div>
      )}

      <section className="heroi entrar planos-heroi">
        <Veios />
        <span className="sobrancelha">Seu plano</span>
        <p className="grande">{sit.tipo === 'vitalicio' ? 'Vitalício' : sit.tipo === 'mensal' ? 'Mensal' : sit.tipo === 'teste' ? 'Teste grátis' : 'Grátis'}</p>
        <p className="sub-heroi">
          {sit.tipo === 'vitalicio' && 'Orçamentos ilimitados para sempre. Obrigado por confiar no VEIO.'}
          {sit.tipo === 'mensal' && (sit.ate ? `Orçamentos ilimitados. Renova até ${data(sit.ate)}.` : 'Orçamentos ilimitados.')}
          {sit.tipo === 'teste' && `Tudo liberado por mais ${sit.diasTeste} ${sit.diasTeste === 1 ? 'dia' : 'dias'}. Depois vira o Grátis (${LIMITE_GRATIS} por mês).`}
          {sit.tipo === 'gratis' && `${Math.min(usoMes, LIMITE_GRATIS)} de ${LIMITE_GRATIS} orçamentos usados em ${mesAtual()}.`}
          {sit.tipo === 'bloqueado' && 'Conta bloqueada. Fale com o suporte do VEIO.'}
        </p>
        {sit.tipo === 'mensal' && STRIPE.portal && (
          <a className="btn btn-secundario" style={{ marginTop: 14 }} href={STRIPE.portal} target="_blank" rel="noopener noreferrer">Gerenciar assinatura</a>
        )}
      </section>

      {!sit.pago && emLancamento() && <p className="lanc-nota entrar-2"><strong>Preço de lançamento até {LANCAMENTO.ate}.</strong> Quem assina até lá garante os valores abaixo.</p>}
      <div className="planos-grade">
        {planos().map((p, i) => {
          const eAtual = p.id === atual;
          const podeComprar = p.id !== 'gratis' && !sit.pago || (p.id === 'vitalicio' && sit.tipo === 'mensal');
          return (
            <article key={p.id} className={`plano-cartao entrar-${Math.min(i + 2, 4)}${p.destaque ? ' destaque' : ''}`} aria-label={`Plano ${p.nome}`}>
              <div className="plano-cab">
                <h2>{p.nome}</h2>
                {eAtual && <span className="selo s-aprovado"><IcCheckCirc width={14} height={14} />Seu plano</span>}
              </div>
              <p className="plano-preco num">{p.preco}<small>{p.sufixo}</small></p>
              <p className="sub">{p.resumo}</p>
              <ul className="ca-beneficios">{p.itens.map((x) => <li key={x}><IcOk />{x}</li>)}</ul>
              {podeComprar && (
                <a className={`btn btn-bloco ${p.destaque ? 'btn-primario' : 'btn-secundario'}`} href={linkPagamento(p.id as TipoPago, empresa, email)} rel="noopener">
                  {p.id === 'mensal' ? 'Assinar Mensal' : sit.tipo === 'mensal' ? 'Trocar para Vitalício' : 'Comprar Vitalício'}
                </a>
              )}
            </article>
          );
        })}
      </div>

      {sit.tipo === 'mensal' && (
        <p className="sub" style={{ marginTop: 16 }}>Ao trocar para o Vitalício, cancele a assinatura mensal em “Gerenciar assinatura” para não ser cobrado de novo.</p>
      )}
      {(STRIPE.mensal || STRIPE.vitalicio) && (
        <p className="ca-seguro" style={{ marginTop: 18 }}><IcCadeado width={14} height={14} />Pagamento seguro pela Stripe. No cartão e no Pix, o plano libera em instantes. No boleto, libera quando o banco confirma, em até 1 dia útil depois de pagar.</p>
      )}
      {(STRIPE.mensal || STRIPE.vitalicio) && (
        <p style={{ marginTop: 10, textAlign: 'center', fontSize: '0.875rem' }}>Na fatura do cartão, a cobrança aparece com o nome <strong>JAZZBIT</strong>.</p>
      )}
      <p className="sub" style={{ marginTop: 10, textAlign: 'center', fontSize: '0.8125rem' }}>Ao assinar, você concorda com os Termos de uso e tem 7 dias para desistir com reembolso total.</p>
      <LinksLegais />
    </>
  );
}
