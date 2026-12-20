import { IcVoltar } from '../components/Icones';
import { irPara } from '../lib/rota';

const WHATS = 'https://wa.me/5512997079233';

export function Privacidade() {
  const voltar = () => (history.length > 1 ? history.back() : irPara('/', true));
  return (
    <main className="privacidade">
      <header className="topo">
        <div className="topo-titulo">
          <button className="btn-icone" onClick={voltar} aria-label="Voltar"><IcVoltar /></button>
          <h1>Privacidade e cookies</h1>
        </div>
      </header>
      <p className="sub">Atualizado em 19/12/2026</p>

      <section>
        <h2>O que é o VEIO</h2>
        <p>O VEIO é um sistema de orçamentos para marmorarias. Esta página explica quais dados usamos, por quê e como você controla isso, conforme a Lei Geral de Proteção de Dados (LGPD).</p>
      </section>

      <section>
        <h2>Dados que guardamos</h2>
        <ul>
          <li><strong>Sua conta:</strong> e-mail, senha (guardada criptografada, nunca em texto) e nome da marmoraria.</li>
          <li><strong>O que você cadastra:</strong> pedras, serviços, orçamentos, clientes, pagamentos, fotos da obra e a logo.</li>
          <li><strong>Assinatura:</strong> plano e identificação do cliente na Stripe. Os dados do cartão ficam só na Stripe; o VEIO não vê nem guarda.</li>
        </ul>
        <p>Os dados dos clientes da marmoraria pertencem à marmoraria. O VEIO só guarda e mostra essas informações para quem tem acesso à conta, e para o cliente final apenas o orçamento do link enviado a ele.</p>
      </section>

      <section>
        <h2>Para que usamos</h2>
        <ul>
          <li>Fazer o sistema funcionar: login, orçamentos, PDF e link de aprovação.</li>
          <li>Liberar e cobrar o plano escolhido.</li>
          <li>Segurança: impedir acesso de outras contas aos seus dados.</li>
        </ul>
        <p>Não vendemos dados e não usamos para propaganda.</p>
      </section>

      <section>
        <h2>Cookies e armazenamento no aparelho</h2>
        <p>Usamos apenas itens essenciais, guardados no seu navegador:</p>
        <ul>
          <li><strong>Sessão de login:</strong> mantém você conectado com segurança.</li>
          <li><strong>Tema:</strong> lembra se você usa o modo claro ou escuro.</li>
          <li><strong>Avisos:</strong> lembra que você já viu o aviso de cookies e controla quantas vezes o aviso de plano aparece.</li>
        </ul>
        <p>Não usamos cookies de propaganda, de rastreamento nem de análise de terceiros. Na página de pagamento, a Stripe usa os próprios cookies para segurança e prevenção de fraude.</p>
      </section>

      <section>
        <h2>Quem nos ajuda a operar</h2>
        <ul>
          <li><strong>Supabase:</strong> banco de dados, login e arquivos.</li>
          <li><strong>Vercel:</strong> hospedagem do site.</li>
          <li><strong>Stripe:</strong> pagamentos das assinaturas.</li>
        </ul>
      </section>

      <section>
        <h2>Seus direitos</h2>
        <p>Você pode pedir para ver, corrigir, exportar ou apagar seus dados, e cancelar a conta quando quiser. Peça pelo <a href={WHATS} target="_blank" rel="noopener noreferrer">WhatsApp do VEIO</a>.</p>
        <p>Guardamos os dados enquanto a conta estiver ativa ou pelo tempo exigido por lei.</p>
      </section>
    </main>
  );
}
