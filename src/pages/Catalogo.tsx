import { irPara } from '../lib/rota';
import { useDados } from '../lib/dados';
import { vocab } from '../lib/ramos';
import { Pedras } from './Pedras';
import { Servicos } from './Servicos';

export function AbasCatalogo({ atual }: { atual: 'pedras' | 'servicos' }) {
  const { empresa } = useDados();
  return (
    <div className="abas-linha entrar" role="tablist" aria-label="Catálogo">
      <button role="tab" className="chip" aria-selected={atual === 'pedras'} onClick={() => irPara('/catalogo', true)}>{vocab(empresa?.ramo).materiais}</button>
      <button role="tab" className="chip" aria-selected={atual === 'servicos'} onClick={() => irPara('/servicos', true)}>Serviços e acabamentos</button>
    </div>
  );
}

export function Catalogo({ aba }: { aba: 'pedras' | 'servicos' }) {
  return aba === 'pedras' ? <Pedras /> : <Servicos />;
}
