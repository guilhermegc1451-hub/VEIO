import { irPara } from '../lib/rota';
import { useDados } from '../lib/dados';
import { vocab } from '../lib/ramos';
import { IcMais } from '../components/Icones';
import '../comecar.css';
import '../reajuste.css';
import { Pedras } from './Pedras';
import { Servicos } from './Servicos';

export function AbasCatalogo({ atual }: { atual: 'pedras' | 'servicos' }) {
  const { empresa, pedras, servicos, jaFez } = useDados();
  return (
    <>
    <div className="abas-linha entrar" role="tablist" aria-label="Catálogo">
      <button role="tab" className="chip" aria-selected={atual === 'pedras'} onClick={() => irPara('/catalogo', true)}>{vocab(empresa?.ramo).materiais}</button>
      <button role="tab" className="chip" aria-selected={atual === 'servicos'} onClick={() => irPara('/servicos', true)}>Serviços e acabamentos</button>
    </div>
    {pedras.some((p) => p.ativo && p.preco_m2 > 0) || servicos.some((s) => s.ativo && s.preco > 0) ? (
      <button className="btn btn-secundario btn-pequeno reaj-atalho entrar" onClick={() => irPara('/catalogo/reajuste')}>Reajustar preços</button>
    ) : null}
    {!jaFez && pedras.length + servicos.length > 0 && (
      <section className="cartao proximo entrar" aria-labelledby="t-proximo">
        <div><h2 id="t-proximo">Já dá para fazer um orçamento</h2><p>Coloque a medida e o VEIO calcula com o seu preço. O resto do catálogo pode vir depois.</p></div>
        <button className="btn btn-primario" onClick={() => irPara('/orcamentos/novo')}><IcMais />Fazer orçamento</button>
      </section>
    )}
    </>
  );
}

export function Catalogo({ aba }: { aba: 'pedras' | 'servicos' }) {
  return aba === 'pedras' ? <Pedras /> : <Servicos />;
}
