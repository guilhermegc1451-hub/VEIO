import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { Avisos } from './components/UI';
import { aplicarTema } from './lib/tema';
import { ouvirInstalacao } from './lib/instalar';

// Aba aberta durante uma atualização do site: os arquivos antigos somem, então recarrega uma vez.
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('veio:recarregou') || 0) < 30_000) return;
    sessionStorage.setItem('veio:recarregou', String(Date.now()));
  } catch { return; }
  e.preventDefault();
  location.reload();
});

ouvirInstalacao();
aplicarTema(); // aplica o tema antes de desenhar (sem piscar)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Avisos>
      <App />
    </Avisos>
  </StrictMode>,
);
