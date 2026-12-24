import { PaginaLegal } from './Legal';
import { reabrirEscolhaCookies } from '../lib/pixel';

const WHATS = 'https://wa.me/5512997079233';

export function Privacidade() {
  return (
    <PaginaLegal titulo="Privacidade e cookies">
      <section>
        <h2>O que é o VEIO</h2>
        <p>O VEIO é um sistema de orçamentos para empresas que vendem sob medida. Esta página explica quais dados usamos, por quê e como você controla isso, conforme a Lei Geral de Proteção de Dados (LGPD).</p>
        <p><strong>Responsável pelos dados da conta (controlador):</strong> VEIO. <strong>Encarregado de dados:</strong> atendimento VEIO, pelo <a href={WHATS} target="_blank" rel="noopener noreferrer">WhatsApp</a>.</p>
        <p>Nos dados dos clientes cadastrados pela empresa, a empresa é a controladora e o VEIO atua como operador, tratando esses dados só para prestar o serviço.</p>
      </section>

      <section>
        <h2>Dados que guardamos</h2>
        <ul>
          <li><strong>Sua conta:</strong> e-mail, senha (guardada criptografada, nunca em texto) nome e ramo da empresa e o WhatsApp, se você informar.</li>
          <li><strong>O que você cadastra:</strong> materiais, serviços, orçamentos, clientes, pagamentos, fotos da obra e a logo.</li>
          <li><strong>Orçamento montado antes da conta:</strong> fica só no seu aparelho por até 7 dias. Se você criar a conta, ele vai junto para entrar nela.</li>
          <li><strong>Assinatura:</strong> plano e identificação do cliente na Stripe. Os dados do cartão ficam só na Stripe; o VEIO não vê nem guarda.</li>
        </ul>
        <p>Os dados dos clientes da empresa pertencem à empresa. O VEIO só guarda e mostra essas informações para quem tem acesso à conta, e para o cliente final apenas o orçamento do link enviado a ele.</p>
      </section>

      <section>
        <h2>Para que usamos</h2>
        <ul>
          <li>Fazer o sistema funcionar: login, orçamentos, PDF e link de aprovação.</li>
          <li>Falar com você pelo e-mail ou WhatsApp da conta para ajudar a usar o VEIO. É só pedir para não receber mais.</li>
          <li>Liberar e cobrar o plano escolhido.</li>
          <li>Segurança: impedir acesso de outras contas aos seus dados.</li>
        </ul>
        <p>Base legal (LGPD, art. 7º): execução do contrato com você (conta, orçamentos e cobrança), cumprimento de obrigação legal (registros de acesso e dados fiscais) e legítimo interesse para segurança e prevenção de fraude.</p>
        <p>Não vendemos dados e não usamos para propaganda.</p>
      </section>

      <section>
        <h2>Cookies e armazenamento no aparelho</h2>
        <p>Itens essenciais, guardados no seu navegador:</p>
        <ul>
          <li><strong>Sessão de login:</strong> mantém você conectado com segurança.</li>
          <li><strong>Tema:</strong> lembra se você usa o modo claro ou escuro.</li>
          <li><strong>Avisos:</strong> lembra que você já viu o aviso de cookies e controla quantas vezes o aviso de plano aparece.</li>
        </ul>
        <p><strong>Marketing (opcional):</strong> se você clicar em “Aceitar” no aviso de cookies, usamos o pixel da Meta (Facebook e Instagram) apenas nas páginas de divulgação do VEIO (página inicial, entrar e criar conta), para saber quantas visitas e cadastros vieram dos nossos anúncios. Ele nunca roda dentro do sistema nem nos links de orçamento enviados aos seus clientes. Se clicar em “Só essenciais”, o pixel não é carregado. A Meta trata esses dados conforme a política de privacidade dela.</p>
        <p><strong>Contagem de visitas:</strong> somamos quantas vezes as páginas de divulgação são abertas por dia e quantas dessas visitas vieram do Instagram ou do Facebook. É só um número: não usa cookies, não guarda seu endereço IP e não identifica você.</p>
        <p><strong>Assinaturas:</strong> quando alguém assina um plano pago, informamos à Meta que houve uma compra (plano e valor), junto com o e-mail em formato codificado (hash SHA-256, que não pode ser lido de volta), para medir quais anúncios trouxeram assinantes. Nenhum outro dado da sua conta ou dos seus orçamentos é enviado.</p>
        <p><button className="link" onClick={reabrirEscolhaCookies}>Mudar minha escolha de cookies</button></p>
        <p>Na página de pagamento, a Stripe usa os próprios cookies para segurança e prevenção de fraude.</p>
      </section>

      <section>
        <h2>Quem nos ajuda a operar</h2>
        <ul>
          <li><strong>Supabase:</strong> banco de dados, login e arquivos.</li>
          <li><strong>Vercel:</strong> hospedagem do site.</li>
          <li><strong>Stripe:</strong> pagamentos das assinaturas.</li>
          <li><strong>Groq:</strong> inteligência artificial que responde na Ajuda do VEIO. Recebe o que você escreve nessa conversa, o ramo da empresa, seu plano, a tela aberta e quantos materiais, serviços e orçamentos você já cadastrou. Nunca recebe nomes de clientes nem valores dos seus orçamentos. A conversa fica salva no VEIO e também é lida por quem atende o suporte.</li>
        </ul>
        <p>Esses fornecedores podem guardar dados em servidores fora do Brasil (transferência internacional, art. 33 da LGPD). Todos têm políticas próprias de proteção de dados e a comunicação com eles é criptografada.</p>
      </section>

      <section>
        <h2>Seus direitos</h2>
        <p>Você pode confirmar quais dados temos, acessar, corrigir, levar para outro serviço, apagar e revogar consentimentos. A exclusão completa é feita por você mesmo em Ajustes → Conta e segurança → “Excluir minha conta”. Para os outros pedidos, chame no <a href={WHATS} target="_blank" rel="noopener noreferrer">WhatsApp do VEIO</a>. Você também pode reclamar à ANPD (Autoridade Nacional de Proteção de Dados).</p>
        <p>Guardamos os dados enquanto a conta estiver ativa. Após a exclusão, só mantemos o que a lei obriga (como registros de pagamento e de acesso), pelo prazo legal.</p>
      </section>
    </PaginaLegal>
  );
}
