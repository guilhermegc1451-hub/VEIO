// Tela de carregamento: logo branca + "veio" sendo desenhado + barra de progresso.
export function Splash({ saindo }: { saindo: boolean }) {
  return (
    <div className={`splash${saindo ? ' saindo' : ''}`} role="status" aria-label="Carregando o VEIO">
      <div className="splash-centro">
        <div className="splash-marca">
          <img src="/logo-veio-branca.png" alt="VEIO" width={220} height={70} />
          <svg className="splash-veio" viewBox="0 0 246 70" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 44 C 40 36, 70 52, 110 42 S 180 30, 244 38" />
          </svg>
        </div>
        <div className="splash-barra" aria-hidden="true"><span /></div>
        <p className="splash-texto">Orçamento sob medida, do jeito profissional</p>
      </div>
    </div>
  );
}
