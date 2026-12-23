import { InstalarApp } from '../components/InstalarApp';
import { irPara } from '../lib/rota';

/** Página para mandar ao cliente: www.veioapp.com.br/instalar */
export function Instalar() {
  return (
    <main className="auth-form inst-pagina">
      <div className="auth-caixa">
        <header className="inst-topo">
          <img src="/icon-192.png" alt="" width={88} height={88} />
          <h1>Instale o VEIO</h1>
          <p>Ele vira um aplicativo no seu celular: abre pelo ícone, em tela cheia, e quase não ocupa espaço.</p>
        </header>
        <InstalarApp />
        <a className="btn btn-fantasma btn-bloco" href="/" onClick={(e) => { e.preventDefault(); irPara('/'); }}>Ir para o VEIO</a>
      </div>
    </main>
  );
}
