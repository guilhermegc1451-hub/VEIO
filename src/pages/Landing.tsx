import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { irPara } from '../lib/rota';
import { LANCAMENTO, LIMITE_GRATIS, PRECO, emLancamento, mesVitalicio, precoAgora, reais } from '../lib/planos';
import { aplicarTema } from '../lib/tema';
import { CalculoRamo } from '../components/CalculoRamo';
import { LinksLegais, WHATS_VEIO } from './Legal';
import { IcCheckCirc, IcDinheiro, IcEnviar, IcLink, IcOk, IcClientes } from '../components/Icones';
import { Veios } from '../components/Veios';
import '../landing.css';
import '../comecar.css';

const ir = (caminho: string) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); irPara(caminho); };

const brl = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Orçamento de exemplo desenhado no celular do topo (valores ilustrativos, marcados como exemplo).
const EXEMPLO = [
  { nome: 'Bancada da cozinha', medida: '2,40 × 0,60 m', qtd: '1,44 m²', valor: 1.44 * 650 },
  { nome: 'Rodapé', medida: '', qtd: '3,20 m', valor: 3.2 * 45 },
  { nome: 'Cuba de inox', medida: '', qtd: '1 un', valor: 280 },
];
const TOTAL = EXEMPLO.reduce((s, i) => s + i.valor, 0);

// A partir de qual mensalidade o Vitalício já saiu mais barato (conta feita com os preços reais).
const MES_VITALICIO = mesVitalicio();
const LANC = emLancamento();

const RECURSOS = [
  { Icone: IcLink, titulo: 'Link para o cliente aprovar', texto: 'O cliente abre no celular, vê tudo e aprova assinando com o dedo. Sem imprimir nada.' },
  { Icone: IcDinheiro, titulo: 'Pix no orçamento', texto: 'Coloque sua chave Pix e o cliente já vê o código para pagar depois de aprovar.' },
  { Icone: IcEnviar, titulo: 'Botão “quero negociar”', texto: 'Se o cliente achar caro, ele avisa pelo link em vez de sumir. Você fica sabendo e responde.' },
  { Icone: IcClientes, titulo: 'Lembretes para não perder venda', texto: 'O VEIO mostra quem não respondeu e quem falta pagar, com a mensagem pronta para o WhatsApp.' },
];

const TELAS = [
  { img: 'editor-marmoraria', alt: 'Tela de novo orçamento com a medida, o preço e o total de uma bancada', titulo: 'Você digita a medida', texto: 'A área, o preço e o total saem na hora, peça por peça.' },
  { img: 'cliente-marmoraria', alt: 'Link do orçamento aberto no celular do cliente, com botão para aprovar', titulo: 'O cliente aprova no celular', texto: 'Ele abre o link, confere os itens e assina com o dedo ou pede para negociar.' },
  { img: 'acompanhar-marmoraria', alt: 'Tela Acompanhamento com quem não respondeu', titulo: 'Você sabe quem chamar', texto: 'Quem não respondeu e quem falta pagar, com a mensagem pronta.' },
];

const PERGUNTAS = [
  { p: 'Preciso criar conta para fazer um orçamento?', r: 'Para montar, não. Você coloca as medidas e o preço e vê o total na hora. A conta grátis só é pedida para salvar, baixar o PDF e mandar o link ao cliente.' },
  { p: 'Por que não usar um app grátis de orçamento?', r: 'Se você cobra um valor fechado por serviço, um app simples pode resolver. O VEIO é para quem cobra pela medida: ele calcula o m² ou o metro de cada peça com o seu preço, manda um link para o cliente aprovar e mostra quem ficou sem responder.' },
  { p: 'O VEIO é um aplicativo?', r: 'Sim. Você instala pelo próprio site, sem passar pela loja, e ele abre pelo ícone, em tela cheia. Se preferir, use direto no navegador do celular ou do computador. A conta é a mesma. É preciso ter internet.' },
  { p: 'Preciso de cartão para testar?', r: `Não. Você cria a conta e usa tudo liberado por 14 dias. Depois, se não assinar, continua no plano Grátis com ${LIMITE_GRATIS} orçamentos por mês.` },
  { p: 'Posso cancelar o Mensal quando quiser?', r: 'Pode. O cancelamento é feito por você mesmo, sem multa. Seus orçamentos continuam salvos.' },
  { p: 'E se eu me arrepender da compra?', r: 'Você tem 7 dias depois do pagamento para pedir o reembolso, como garante o Código de Defesa do Consumidor.' },
  { p: 'Serve para o meu ramo?', r: 'Serve para quem vende sob medida: o preço pode ser por metro quadrado, por metro linear ou por unidade. Marmorarias, vidraçarias, marcenarias, serralherias, gesso, pisos e cortinas já estão na lista.' },
  { p: 'Meus dados ficam seguros?', r: 'Cada empresa só enxerga os próprios orçamentos e clientes. O acesso é protegido por senha ou pela sua conta Google.' },
];

export function Landing() {
  // Barra fixa no celular: aparece quando o botão do topo sai da tela e some na calculadora e perto do convite final.
  const ctaTopo = useRef<HTMLDivElement>(null);
  const final = useRef<HTMLElement>(null);
  const conta = useRef<HTMLElement>(null);
  const [contaVisivel, setContaVisivel] = useState(false);
  const sentinela = useRef<HTMLDivElement>(null);
  const [topoFora, setTopoFora] = useState(false);
  const [finalVisivel, setFinalVisivel] = useState(false);
  const [rolou, setRolou] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const obs = new IntersectionObserver((itens) => {
      for (const i of itens) {
        if (i.target === ctaTopo.current) setTopoFora(!i.isIntersecting && i.boundingClientRect.top < 0);
        if (i.target === conta.current) setContaVisivel(i.isIntersecting);
        if (i.target === final.current) setFinalVisivel(i.isIntersecting);
        if (i.target === sentinela.current) setRolou(!i.isIntersecting);
      }
    });
    [ctaTopo.current, conta.current, final.current, sentinela.current].forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, []);
  // Cor da barra do navegador acompanha a capa escura.
  useEffect(() => { aplicarTema(); return () => aplicarTema(); }, []);
  const barra = topoFora && !finalVisivel && !contaVisivel;

  return (
    <div className="lp">
      <div ref={sentinela} className="lp-sentinela" aria-hidden="true" />
      <header className="lp-topo" data-rolou={rolou || undefined}>
        <a href="/" className="lp-marca" aria-label="VEIO, início">
          <img src="/logo-veio-branca.png" alt="VEIO" width={96} height={31} className="lp-logo-capa" />
          <img src="/logo-veio.png" alt="" width={96} height={31} className="lp-logo-rolou logo-escura" />
        </a>
        <nav className="lp-nav" aria-label="Seções">
          <a href="#conta">Faça a conta</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="#planos">Planos</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <div className="lp-acoes">
          <a href="/entrar" onClick={ir('/entrar')} className="lp-entrar">Entrar</a>
          <a href="/comecar" onClick={ir('/comecar')} className="btn btn-primario lp-btn-p">Fazer orçamento</a>
        </div>
      </header>

      <main>
        <div className="lp-capa">
        <div className="lp-capa-fundo" aria-hidden="true"><Veios /><Veios variante={2} /></div>
        <section className="lp-hero">
          <div className="lp-hero-texto">
            <p className="lp-para">Para marmorarias, vidraçarias e quem vende por medida</p>
            <h1>Orçamento pronto antes do cliente esfriar.</h1>
            <p className="lp-sub">Você mede, o VEIO calcula, gera o PDF com a sua logo e manda um link para o cliente aprovar pelo celular.</p>
            <div className="lp-cta" ref={ctaTopo}>
              <a href="/comecar" onClick={ir('/comecar')} className="btn lp-btn-claro lp-btn-g">Fazer um orçamento agora</a>
            </div>
            <p className="lp-ou">ou <a href="/criar" onClick={ir('/criar')}>criar conta grátis</a></p>
            <p className="lp-nota">Monte sem cadastro. Para mandar, crie a conta: 14 dias com tudo liberado, sem cartão. <a className="lp-instalar" href="/instalar" onClick={ir('/instalar')}>Instala no celular como aplicativo</a>.</p>
          </div>

          <div className="lp-palco" aria-hidden="true">
            <div className="lp-cel">
              <div className="lp-cel-tela">
                <div className="lp-o-topo">
                  <span className="lp-o-empresa">Sua empresa</span>
                  <span className="lp-o-tag">Exemplo</span>
                </div>
                <p className="lp-o-titulo">Orçamento nº 128</p>
                <ul className="lp-o-itens">
                  {EXEMPLO.map((i, n) => (
                    <li key={i.nome} style={{ animationDelay: `${0.35 + n * 0.22}s` }}>
                      <span className="lp-o-nome">{i.nome}</span>
                      <span className="lp-o-med">{i.medida ? `${i.medida} · ` : ''}{i.qtd}</span>
                      <span className="lp-o-valor">R$ {brl(i.valor)}</span>
                    </li>
                  ))}
                </ul>
                <div className="lp-o-total"><span>Total</span><strong>R$ {brl(TOTAL)}</strong></div>
                <div className="lp-o-assina">
                  <svg viewBox="0 0 220 60" className="lp-rubrica">
                    <path d="M8 42 C 22 10, 34 12, 30 38 S 52 52, 62 28 C 70 10, 78 44, 92 36 C 104 29, 108 20, 118 30 S 140 46, 152 26 C 160 14, 168 40, 182 34 S 204 22, 212 30" />
                  </svg>
                  <span className="lp-o-linha">Assinatura do cliente</span>
                </div>
                <div className="lp-o-aprovado"><IcCheckCirc width={18} height={18} />Aprovado pelo cliente</div>
              </div>
            </div>
          </div>
        </section>
        </div>

        <section className="lp-sec lp-primeira" ref={conta}>
          <CalculoRamo aoCriar={() => irPara('/comecar')} />
        </section>

        <section className="lp-sec lp-fala" aria-label="Quem usa o VEIO">
          <figure>
            <blockquote>“Me deu o resultado na hora. Antes eu tinha que tá calculando.”</blockquote>
            <figcaption><strong>Roni</strong><span>RA Roni Azulejista</span></figcaption>
            <img src="/conversa-roni.webp" width={884} height={516} loading="lazy" decoding="async"
              alt="Conversa no WhatsApp. Roni: “Ta sensacional consegui fazer meu orçamento direitinho”. VEIO: “Me conta uma coisa: o que faltou ou o que você mudaria?” Roni: “Pra mim nao faltou nada porque me deu o resultado na hora e antes eu tinha q ta calculando resultado”." />
          </figure>
        </section>

        <section className="lp-sec">
          <h2>Do caderno para o link aprovado</h2>
          <div className="lp-comparar">
            <div>
              <h3>Do jeito de sempre</h3>
              <ul>
                <li>Conta na calculadora, medida por medida</li>
                <li>Orçamento escrito à mão ou digitado no WhatsApp</li>
                <li>Cliente visualiza e some sem responder</li>
                <li>Você esquece de cobrar quem ficou de pensar</li>
              </ul>
            </div>
            <div className="lp-comparar-veio">
              <h3>Com o VEIO</h3>
              <ul>
                <li><IcOk />A conta sai certa a partir da medida</li>
                <li><IcOk />PDF profissional com a sua logo</li>
                <li><IcOk />Cliente aprova ou pede para negociar pelo link</li>
                <li><IcOk />Lista de quem retomar e de quem cobrar</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="lp-sec" id="como-funciona">
          <h2>Como funciona</h2>
          <ol className="lp-passos">
            <li><h3>Coloque a medida e o seu preço</h3><p>Por m², por metro ou por unidade. O total aparece na hora, e você nem precisa ter conta para montar.</p></li>
            <li><h3>Crie a conta grátis</h3><p>O orçamento que você montou já entra nela, com o material e o preço salvos para os próximos.</p></li>
            <li><h3>Mande pelo WhatsApp</h3><p>Envie o link ou o PDF. Quando o cliente aprovar, você vê no VEIO.</p></li>
          </ol>
        </section>

        <section className="lp-sec lp-pdf-sec">
          <div className="lp-pdf-texto">
            <h2>O orçamento que seu cliente recebe</h2>
            <p>Um PDF limpo, com a sua logo, as peças com medida e valor, as condições de pagamento, o prazo e a garantia. Embaixo, um código para o cliente aprovar pelo celular, e o espaço da assinatura.</p>
            <ul className="lp-pdf-lista">
              <li><IcOk />Sai pronto para mandar no WhatsApp</li>
              <li><IcOk />Mostra a chave Pix com o valor</li>
              <li><IcOk />Depois de aprovado, vem com a assinatura do cliente</li>
            </ul>
          </div>
          <div className="lp-folha-palco" aria-hidden="true">
            <div className="lp-folha">
              <div className="lp-f-topo">
                <div className="lp-f-empresa">
                  <span className="lp-f-logo">Sua logo</span>
                  <div><strong>Sua empresa</strong><span>(11) 90000-0000 · Sua cidade</span></div>
                </div>
                <div className="lp-f-num"><span>Orçamento</span><strong>Nº 128</strong><span>Válido por 15 dias</span></div>
              </div>
              <div className="lp-f-para"><span>Para</span><strong>Nome do cliente</strong></div>
              <div className="lp-f-tabela">
                <div className="lp-f-cab"><span>Item</span><span>Medidas</span><span>Qtd.</span><span>Valor</span></div>
                {EXEMPLO.map((i) => (
                  <div className="lp-f-linha" key={i.nome}><span>{i.nome}</span><span>{i.medida || '—'}</span><span>{i.qtd}</span><span>R$ {brl(i.valor)}</span></div>
                ))}
              </div>
              <div className="lp-f-totais">
                <div className="lp-f-sub"><span>Subtotal</span><span>R$ {brl(TOTAL)}</span></div>
                <div className="lp-f-total"><span>Total</span><strong>R$ {brl(TOTAL)}</strong></div>
              </div>
              <div className="lp-f-cond">
                <div><span>Pagamento</span>50% na aprovação</div>
                <div><span>Prazo</span>10 dias úteis</div>
                <div><span>Garantia</span>12 meses</div>
              </div>
              <div className="lp-f-pix"><span>Pix</span>Chave Pix da sua empresa · copia e cola com o valor de R$ {brl(TOTAL)}</div>
              <div className="lp-f-obs"><span>Observações</span>Medidas conferidas no local. Instalação inclusa.</div>
              <div className="lp-f-rodape">
                <div className="lp-f-qr"><i /><div><strong>Aprove pelo celular</strong><span>Aponte a câmera ou abra o link.</span></div></div>
                <div className="lp-f-ass"><i />Cliente</div>
              </div>
              <div className="lp-f-pe"><span>Sua empresa · Orçamento nº 128</span><span>Feito com VEIO</span></div>
            </div>
            <span className="lp-folha-tag">Exemplo</span>
          </div>
        </section>

        <section className="lp-sec">
          <h2>Por dentro do VEIO</h2>
          <div className="lp-telas">
            {TELAS.map((t) => (
              <figure className="lp-tela" key={t.img}>
                <div className="lp-tela-img"><img src={`/telas/${t.img}.webp`} width={585} height={1266} alt={t.alt} loading="lazy" decoding="async" /></div>
                <figcaption><strong>{t.titulo}</strong><span>{t.texto}</span></figcaption>
              </figure>
            ))}
          </div>
          <p className="lp-ramos-nota">Telas reais do VEIO com dados de exemplo.</p>
        </section>

        <section className="lp-sec">
          <h2>Depois que você manda o orçamento</h2>
          <div className="lp-recursos">
            {RECURSOS.map(({ Icone, titulo, texto }) => (
              <div key={titulo} className="lp-recurso">
                <Icone width={22} height={22} />
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-sec" id="planos">
          <h2>Planos</h2>
          <p className="lp-sec-sub">Todo cadastro começa com 14 dias com tudo liberado.</p>
          {LANC && <p className="lanc-nota"><strong>Preço de lançamento até {LANCAMENTO.ate}.</strong> Quem assina até lá garante os valores abaixo.</p>}
          <div className="lp-planos">
            <div className="lp-plano">
              <h3>Grátis</h3>
              <p className="lp-preco">R$ 0</p>
              <ul>
                <li><IcOk />{LIMITE_GRATIS} orçamentos por mês</li>
                <li><IcOk />Todas as ferramentas</li>
                <li><IcOk />Seus dados sempre salvos</li>
              </ul>
              <a href="/criar" onClick={ir('/criar')} className="btn btn-secundario btn-bloco">Criar conta grátis</a>
            </div>
            <div className="lp-plano lp-plano-destaque">
              <h3>Mensal</h3>
              <p className="lp-preco">{reais(precoAgora('mensal'))}<span>/mês</span></p>
              {LANC && <p className="lp-depois">Nos {LANCAMENTO.meses} primeiros meses. Depois, {reais(PRECO.mensal)}/mês.</p>}
              <ul>
                <li><IcOk />Orçamentos ilimitados</li>
                <li><IcOk />Link de aprovação e PDF com sua logo</li>
                <li><IcOk />Clientes, fotos e pagamentos</li>
                <li><IcOk />Cartão ou boleto</li>
                <li><IcOk />Cancele quando quiser</li>
              </ul>
              <a href="/criar" onClick={ir('/criar')} className="btn btn-primario btn-bloco">Começar o teste</a>
            </div>
            <div className="lp-plano">
              <h3>Vitalício</h3>
              <p className="lp-preco">{reais(precoAgora('vitalicio'))}<span> uma vez</span></p>
              {LANC && <p className="lp-depois">Depois de {LANCAMENTO.ate}, passa para {reais(PRECO.vitalicio)}.</p>}
              <ul>
                <li><IcOk />Tudo do Mensal</li>
                <li><IcOk />Sem mensalidade</li>
                <li><IcOk />Cartão, Pix ou boleto</li>
                <li><IcOk />Sai mais barato que o Mensal a partir do {MES_VITALICIO}º mês</li>
                <li><IcOk />Orçamentos ilimitados para sempre</li>
              </ul>
              <a href="/criar" onClick={ir('/criar')} className="btn btn-secundario btn-bloco">Começar o teste</a>
            </div>
          </div>
          <p className="lp-ramos-nota">Você só escolhe o plano depois de testar, dentro do próprio VEIO. Parou de pagar? Seus orçamentos e clientes continuam salvos no plano Grátis.</p>
        </section>

        <section className="lp-sec" id="duvidas">
          <h2>Dúvidas</h2>
          <div className="lp-faq">
            {PERGUNTAS.map(({ p, r }) => (
              <details key={p}>
                <summary>{p}</summary>
                <p>{r}</p>
              </details>
            ))}
          </div>
          <p className="lp-ramos-nota">Outra dúvida? <a href={WHATS_VEIO} target="_blank" rel="noopener noreferrer">Fale com a gente no WhatsApp</a>.</p>
        </section>

        <section className="lp-final" ref={final}>
          <Veios variante={2} />
          <h2>Seu próximo orçamento pode sair em minutos.</h2>
          <a href="/comecar" onClick={ir('/comecar')} className="btn lp-btn-claro lp-btn-g">Fazer um orçamento agora</a>
        </section>
      </main>

      <div className="lp-barra" data-visivel={barra || undefined} aria-hidden={!barra}>
        <span>Monte sem cadastro</span>
        <a href="/comecar" onClick={ir('/comecar')} className="btn btn-primario" tabIndex={barra ? 0 : -1}>Fazer orçamento</a>
      </div>

      <footer className="lp-rodape">
        <img src="/logo-veio.png" alt="VEIO" width={80} height={26} className="logo-escura" />
        <LinksLegais className="links-legais" />
      </footer>
    </div>
  );
}
