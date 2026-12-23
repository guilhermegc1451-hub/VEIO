import { useEffect, useState } from 'react';
import { instalar, ondeEstou, podeInstalar } from '../lib/instalar';
import { useAviso } from './UI';
import { IcCopiar, IcMais, IcSeta } from './Icones';

const CHAVE = 'veio:convite-tela';
const DIAS = 3;
const adiado = () => { try { return Date.now() < Number(localStorage.getItem(CHAVE) || 0); } catch { return false; } };

/** Ensina a guardar o VEIO no celular. Quem chega pelo anúncio está no navegador do Instagram e, ao fechar, não acha mais o app. */
export function ConviteTela() {
  const avisar = useAviso();
  const [lugar] = useState(ondeEstou);
  const [fechado, setFechado] = useState(adiado);
  const [, redesenhar] = useState(0);
  useEffect(() => {
    const f = () => redesenhar((n) => n + 1);
    window.addEventListener('veio:instalar', f);
    return () => window.removeEventListener('veio:instalar', f);
  }, []);
  if (fechado || lugar === 'instalado' || lugar === 'computador') return null;

  const fechar = (dias = DIAS) => { try { localStorage.setItem(CHAVE, String(Date.now() + dias * 86_400_000)); } catch { /* ignora */ } setFechado(true); };
  const site = `${location.host}/entrar`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(`https://${site}`); avisar('Link copiado. Cole no navegador do celular.'); }
    catch { avisar(`Anote o endereço: ${location.host}`, true); }
  };
  const rede = lugar === 'rede-android' || lugar === 'rede-iphone';

  return (
    <section className="convite-tela entrar-2" aria-labelledby="t-convite">
      <img src="/icon-192.png" alt="" width={48} height={48} />
      <div className="convite-txt">
        <h2 id="t-convite">{rede ? 'Não perca o VEIO de vista' : 'Deixe o VEIO na tela do celular'}</h2>
        <p>
          {lugar === 'rede-android' && 'Você abriu por dentro de uma rede social. Abra no Chrome e entre com o mesmo login para achar o VEIO sempre que precisar.'}
          {lugar === 'rede-iphone' && 'Você abriu por dentro de uma rede social. Toque nos três pontinhos no canto da tela, escolha abrir no navegador e entre com o mesmo login.'}
          {lugar === 'android' && (podeInstalar() ? 'Ele vira um ícone, como qualquer app, e abre com um toque.' : 'No menu do navegador (três pontinhos), toque em “Adicionar à tela inicial”.')}
          {lugar === 'iphone' && 'Toque em Compartilhar e depois em “Adicionar à Tela de Início”.'}
        </p>
      </div>
      <div className="convite-acoes">
        {lugar === 'rede-android' && <a className="btn btn-primario btn-pequeno" href={`intent://${site}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${site}`)};end`}>Abrir no Chrome<IcSeta /></a>}
        {rede && <button className={`btn btn-pequeno ${lugar === 'rede-iphone' ? 'btn-primario' : 'btn-secundario'}`} onClick={copiar}><IcCopiar />Copiar link</button>}
        {lugar === 'android' && podeInstalar() && <button className="btn btn-primario btn-pequeno" onClick={async () => { if (await instalar()) fechar(365); }}><IcMais />Colocar na tela</button>}
        <button className="btn btn-fantasma btn-pequeno" onClick={() => fechar()}>Agora não</button>
      </div>
    </section>
  );
}
