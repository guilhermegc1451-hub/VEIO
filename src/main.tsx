import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { Avisos } from './components/UI';
import { aplicarTema } from './lib/tema';

aplicarTema(); // aplica o tema antes de desenhar (sem piscar)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Avisos>
      <App />
    </Avisos>
  </StrictMode>,
);
