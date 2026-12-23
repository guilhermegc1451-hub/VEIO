import type { ReactNode } from 'react';
import { IcVoltar } from '../components/Icones';
import { irPara } from '../lib/rota';
import { LANCAMENTO, LIMITE_GRATIS, PRECO, reais } from '../lib/planos';

export const WHATS_VEIO = 'https://wa.me/5512997079233';
export const ATUALIZADO = '23/12/2026';

/** Links legais (rodapé). */
export function LinksLegais({ className = 'links-legais' }: { className?: string }) {
  const ir = (href: string) => (e: React.MouseEvent) => { e.preventDefault(); irPara(href); };
  return (
    <nav className={className} aria-label="Informações legais">
      <a href="/termos" onClick={ir('/termos')}>Termos de uso</a>
      <a href="/privacidade" onClick={ir('/privacidade')}>Privacidade e cookies</a>
      <a href="/reembolso" onClick={ir('/reembolso')}>Reembolso</a>
      <span>VEIO · contato pelo <a href={WHATS_VEIO} target="_blank" rel="noopener noreferrer">WhatsApp</a></span>
    </nav>
  );
}

export function PaginaLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  const voltar = () => (history.length > 1 ? history.back() : irPara('/', true));
  return (
    <main className="privacidade">
      <header className="topo">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={voltar} aria-label="Voltar"><IcVoltar /></button>
          <h1>{titulo}</h1>
        </div>
      </header>
      <p className="sub">Atualizado em {ATUALIZADO}</p>
      {children}
      <LinksLegais />
    </main>
  );
}

export function Termos() {
  return (
    <PaginaLegal titulo="Termos de uso">
      <section>
        <h2>1. O que é o VEIO</h2>
        <p>O VEIO é um sistema online para empresas que vendem sob medida (marmorarias, vidraçarias, marcenarias, serralherias e outras) criarem orçamentos, enviarem ao cliente, acompanharem aprovações, pagamentos e fotos da obra. Ao criar uma conta, você concorda com estes termos, com a <a href="/privacidade">Política de privacidade</a> e com a <a href="/reembolso">Política de reembolso</a>.</p>
      </section>
      <section>
        <h2>2. Sua conta</h2>
        <ul>
          <li>Você é responsável por manter sua senha em segredo e por tudo que for feito com o seu login.</li>
          <li>Os dados informados no cadastro precisam ser verdadeiros.</li>
          <li>A conta é para uso da sua empresa. Não é permitido revender o acesso.</li>
        </ul>
      </section>
      <section>
        <h2>3. Planos</h2>
        <ul>
          <li><strong>Teste:</strong> contas novas têm 14 dias sem limite de orçamentos.</li>
          <li><strong>Grátis:</strong> depois do teste, até {LIMITE_GRATIS} orçamentos por mês, sem custo.</li>
          <li><strong>Mensal:</strong> {reais(PRECO.mensal)} por mês, orçamentos ilimitados, renovado automaticamente todo mês até você cancelar.</li>
          <li><strong>Vitalício:</strong> {reais(PRECO.vitalicio)} em pagamento único, orçamentos ilimitados enquanto o VEIO estiver em funcionamento.</li>
          <li><strong>Preço de lançamento:</strong> quem contratar até {LANCAMENTO.ate} de 2027, às 23h59 (horário de Brasília), paga {reais(LANCAMENTO.mensal)} por mês nas {LANCAMENTO.meses} primeiras mensalidades do Mensal, que depois passa automaticamente para {reais(PRECO.mensal)} por mês, ou {reais(LANCAMENTO.vitalicio)} em pagamento único no Vitalício.</li>
        </ul>
        <p>Preços e condições podem mudar para novas contratações. Quem já assinou é avisado com antecedência antes de qualquer mudança no próprio plano.</p>
      </section>
      <section>
        <h2>4. Pagamento e cancelamento</h2>
        <ul>
          <li>Os pagamentos são processados pela Stripe. O VEIO não recebe nem guarda os dados do seu cartão. Na fatura do cartão, a cobrança aparece com o nome JAZZBIT.</li>
          <li>O plano Mensal pode ser cancelado a qualquer momento em Ajustes → Plano → “Gerenciar assinatura”. O acesso sem limite continua até o fim do período já pago, e depois a conta volta para o plano Grátis, com todos os dados mantidos.</li>
          <li>Reembolsos seguem a <a href="/reembolso">Política de reembolso</a>, incluindo o direito de arrependimento de 7 dias.</li>
        </ul>
      </section>
      <section>
        <h2>5. Seus dados e os dos seus clientes</h2>
        <p>Os orçamentos, preços, clientes e fotos que você cadastra são seus. Você é responsável por ter autorização para registrar os dados dos seus clientes e por usar esses dados de acordo com a LGPD. O VEIO guarda e processa essas informações apenas para prestar o serviço, como descrito na <a href="/privacidade">Política de privacidade</a>.</p>
        <p>Os valores e condições de cada orçamento são definidos por você. O VEIO faz os cálculos a partir dos preços que você cadastra, e cabe a você conferir o orçamento antes de enviar.</p>
      </section>
      <section>
        <h2>6. Uso proibido</h2>
        <ul>
          <li>Tentar acessar dados de outras contas ou burlar limites e cobranças.</li>
          <li>Enviar conteúdo ilegal, ofensivo ou que viole direitos de terceiros.</li>
          <li>Usar o sistema para enviar mensagens em massa não solicitadas.</li>
        </ul>
        <p>Contas que violarem estas regras podem ser suspensas.</p>
      </section>
      <section>
        <h2>7. Disponibilidade</h2>
        <p>Trabalhamos para manter o VEIO sempre no ar, mas podem ocorrer interrupções para manutenção ou por falhas de fornecedores. Quando possível, avisaremos com antecedência.</p>
      </section>
      <section>
        <h2>8. Exclusão da conta</h2>
        <p>Você pode excluir sua conta quando quiser em Ajustes → Conta e segurança → “Excluir minha conta”. Todos os dados da empresa são apagados de forma definitiva.</p>
      </section>
      <section>
        <h2>9. Mudanças nestes termos</h2>
        <p>Se estes termos mudarem, a data no topo será atualizada e mudanças importantes serão avisadas dentro do sistema.</p>
      </section>
      <section>
        <h2>10. Lei aplicável</h2>
        <p>Estes termos seguem as leis brasileiras, incluindo o Código de Defesa do Consumidor e a LGPD. Dúvidas e reclamações: pelo <a href={WHATS_VEIO} target="_blank" rel="noopener noreferrer">WhatsApp do VEIO</a>.</p>
      </section>
    </PaginaLegal>
  );
}

export function Reembolso() {
  return (
    <PaginaLegal titulo="Política de reembolso">
      <section>
        <h2>Direito de arrependimento: 7 dias</h2>
        <p>Como a contratação é feita pela internet, você pode desistir em até 7 dias corridos após o pagamento e receber 100% do valor de volta, sem precisar explicar o motivo (art. 49 do Código de Defesa do Consumidor). Vale para o Mensal e para o Vitalício.</p>
      </section>
      <section>
        <h2>Depois dos 7 dias</h2>
        <ul>
          <li><strong>Mensal:</strong> você pode cancelar a qualquer momento. Não há multa. O mês já pago não é devolvido, e o acesso sem limite continua até o fim dele.</li>
          <li><strong>Vitalício:</strong> por ser um pagamento único, não há reembolso depois dos 7 dias, exceto em caso de falha do serviço que não seja corrigida ou quando a lei garantir.</li>
          <li>Cobrança em duplicidade ou indevida é sempre devolvida integralmente.</li>
        </ul>
      </section>
      <section>
        <h2>Como pedir</h2>
        <ol>
          <li>Chame no <a href={WHATS_VEIO} target="_blank" rel="noopener noreferrer">WhatsApp do VEIO</a> informando o e-mail da conta.</li>
          <li>O estorno é feito pela Stripe, no mesmo meio de pagamento usado (cartão, Pix ou boleto).</li>
          <li>No cartão, o valor pode aparecer na fatura atual ou na seguinte, conforme o banco.</li>
        </ol>
        <p>Depois do reembolso, a conta volta para o plano Grátis. Seus orçamentos e dados continuam salvos.</p>
      </section>
    </PaginaLegal>
  );
}
