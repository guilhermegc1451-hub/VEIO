import { useEffect, useRef, useState, type ComponentType, type MouseEvent, type SVGProps } from 'react';
import { urlLogo } from '../lib/supabase';
import { irPara, useRota } from '../lib/rota';
import { iniciais, planoAtivo, useDados } from '../lib/dados';
import { LIMITE_GRATIS, mesAtual, situacao } from '../lib/planos';
import { useTema } from '../lib/tema';
import { useAcompanhamento } from '../pages/Acompanhamento';
import { Veios } from './Veios';
import { IcAjuda, IcLua, IcMais, IcSol } from './Icones';

export interface ItemMenu { href: string; rotulo: string; Icone: ComponentType<SVGProps<SVGSVGElement>>; telas: string[]; soLateral?: boolean }

const DIAS_TESTE = 14;
const LARGURA = '(min-width: 900px)';
const ir = (href: string) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); irPara(href); };

/** O menu lateral só existe no computador; no celular ele nem é montado (não busca dados à toa). */
export function useComputador(largura = LARGURA) {
  const [grande, setGrande] = useState(() => matchMedia(largura).matches);
  useEffect(() => {
    const m = matchMedia(largura);
    const mudar = () => setGrande(m.matches);
    m.addEventListener('change', mudar);
    return () => m.removeEventListener('change', mudar);
  }, [largura]);
  return grande;
}

/** Quantos clientes estão esperando uma ação sua (retomar, cobrar ou pedir avaliação). */
function usePendencias() {
  const caminho = useRota();
  const { listas, carregar } = useAcompanhamento();
  const ultima = useRef(Date.now());
  useEffect(() => {
    if (Date.now() - ultima.current < 10_000) return;
    ultima.current = Date.now();
    carregar();
  }, [caminho, carregar]);
  useEffect(() => {
    const atualizar = () => { ultima.current = Date.now(); carregar(); };
    window.addEventListener('veio:acompanhamento', atualizar);
    return () => window.removeEventListener('veio:acompanhamento', atualizar);
  }, [carregar]);
  return listas ? listas.retomar.length + listas.cobrar.length + listas.avaliar.length : 0;
}

export function Lateral({ menu, telaAtual, aoSugerir, aoPedirAjuda, respostas }: { menu: ItemMenu[]; telaAtual: string; aoSugerir: () => void; aoPedirAjuda: () => void; respostas: number }) {
  const { empresa, usoMes } = useDados();
  const { efetivo, alternar } = useTema();
  const pendencias = usePendencias();
  const sit = situacao(empresa);
  const logo = urlLogo(empresa?.logo_path);
  const usados = Math.min(usoMes, LIMITE_GRATIS);
  const plano = sit.tipo === 'vitalicio' ? 'Plano Vitalício' : sit.tipo === 'mensal' ? 'Plano Mensal' : sit.tipo === 'teste' ? 'Teste grátis' : sit.tipo === 'bloqueado' ? 'Conta bloqueada' : 'Plano Grátis';

  return (
    <nav className="lateral" aria-label="Menu principal">
      <div className="lateral-fundo" aria-hidden="true"><Veios /></div>
      <a href="/inicio" onClick={ir('/inicio')} className="lateral-logo" aria-label="VEIO, ir para o início"><img src="/logo-veio-branca.png" alt="" width={104} height={33} /></a>
      <button className="btn lateral-novo" onClick={() => irPara('/orcamentos/novo')} disabled={!planoAtivo(empresa)}><IcMais />Novo orçamento</button>

      <div className="lateral-menu">
        {menu.map((m) => (
          <a key={m.href} href={m.href} onClick={ir(m.href)} className="lateral-item" aria-current={m.telas.includes(telaAtual) ? 'page' : undefined}>
            <m.Icone /><span>{m.rotulo}</span>
            {m.href === '/acompanhamento' && pendencias > 0 && (
              <span className="lateral-num" aria-label={`${pendencias} ${pendencias === 1 ? 'pendência' : 'pendências'}`}>{pendencias > 99 ? '99+' : pendencias}</span>
            )}
          </a>
        ))}
      </div>

      <div className="lateral-pe">
        {empresa && sit.tipo === 'teste' && sit.diasTeste !== null && (
          <div className="lateral-plano">
            <p><strong>Teste grátis</strong><span>{sit.diasTeste === 1 ? 'Último dia' : `Faltam ${sit.diasTeste} dias`}</span></p>
            <div className="lateral-barra" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, sit.diasTeste / DIAS_TESTE)})` }} /></div>
            <a href="/planos" onClick={ir('/planos')}>Ver planos</a>
          </div>
        )}
        {empresa && sit.tipo === 'gratis' && (
          <div className="lateral-plano">
            <p><strong>Plano Grátis</strong><span>{usados} de {LIMITE_GRATIS} em {mesAtual()}</span></p>
            <div className="lateral-barra" aria-hidden="true"><i style={{ transform: `scaleX(${usados / LIMITE_GRATIS})` }} /></div>
            <a href="/planos" onClick={ir('/planos')}>Tirar o limite</a>
          </div>
        )}
        <button className="lateral-item lateral-ajuda" onClick={aoPedirAjuda}>
          <IcAjuda /><span>Ajuda</span>
          {respostas > 0 && <span className="lateral-num" aria-label={`${respostas} ${respostas === 1 ? 'resposta nova' : 'respostas novas'}`}>{respostas}</span>}
        </button>
        <button className="lateral-sugestao" onClick={aoSugerir}>Enviar sugestão</button>
        <div className="lateral-conta">
          <a href="/ajustes" onClick={ir('/ajustes')} aria-label={`${empresa?.nome ?? 'Sua empresa'}, abrir ajustes`}>
            {logo ? <img src={logo} alt="" /> : <span className="lateral-avatar" aria-hidden="true">{iniciais(empresa?.nome ?? 'V')}</span>}
            <span className="lateral-nome"><strong>{empresa?.nome ?? 'Carregando…'}</strong>{empresa && <small>{plano}</small>}</span>
          </a>
          <button className="btn-icone" onClick={alternar} aria-label={efetivo === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}>{efetivo === 'escuro' ? <IcSol /> : <IcLua />}</button>
        </div>
      </div>
    </nav>
  );
}
