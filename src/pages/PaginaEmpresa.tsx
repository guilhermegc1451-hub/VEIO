import { useCallback, useEffect, useState } from 'react';
import { supabase, urlLogo } from '../lib/supabase';
import { iniciais } from '../lib/dados';
import { linkWhatsApp } from '../lib/formato';
import { Veios } from '../components/Veios';
import { IcEnviar } from '../components/Icones';

interface Pagina { nome: string; cidade: string | null; telefone: string | null; logo_path: string | null }

/** veioapp.com.br/<empresa>: cartão de visita da empresa, para a bio do Instagram. */
export function PaginaEmpresa({ link }: { link: string }) {
  const [p, setP] = useState<Pagina | null | undefined>(undefined);
  const [falhou, setFalhou] = useState(false);
  const buscar = useCallback(() => {
    setFalhou(false);
    supabase.rpc('pagina_empresa', { p_link: link }).then(({ data, error }) => { if (error) setFalhou(true); else setP((data as Pagina | null) ?? null); });
  }, [link]);
  useEffect(buscar, [buscar]);
  useEffect(() => { document.title = p?.nome ?? 'VEIO'; }, [p]);
  const logo = urlLogo(p?.logo_path);
  return (
    <main className="pg-empresa">
      <Veios variante={2} />
      {falhou ? <div className="pg-miolo"><h1>Não abriu</h1><p>Verifique sua internet e tente de novo.</p><button className="btn pg-zap" onClick={buscar}>Tentar de novo</button></div>
        : p === undefined ? <div className="pg-miolo" role="status" aria-label="Carregando" />
        : p === null ? <div className="pg-miolo"><h1>Página não encontrada</h1><p>Se você recebeu um orçamento, abra o link completo que a empresa mandou.</p></div>
        : (
          <div className="pg-miolo">
            {logo ? <img src={logo} alt={`Logo de ${p.nome}`} /> : <span className="pg-ini" aria-hidden="true">{iniciais(p.nome)}</span>}
            <h1>{p.nome}</h1>
            {p.cidade && <p>{p.cidade}</p>}
            {p.telefone && <a className="btn pg-zap" href={linkWhatsApp(p.telefone, 'Olá! Gostaria de pedir um orçamento.')} target="_blank" rel="noopener noreferrer"><IcEnviar />Pedir orçamento no WhatsApp</a>}
          </div>
        )}
      <a className="pg-pe" href="/">Feito com VEIO</a>
    </main>
  );
}
