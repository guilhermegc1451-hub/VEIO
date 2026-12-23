import { useEffect, useState } from 'react';
import { instalar, ondeEstou, podeInstalar } from '../lib/instalar';
import { useAviso } from './UI';
import { IcCheckCirc, IcCopiar, IcPdf, IcSeta } from './Icones';

/** Botão de instalar quando o navegador deixa; senão, o passo a passo do aparelho da pessoa. */
export function InstalarApp() {
  const avisar = useAviso();
  const [lugar] = useState(ondeEstou);
  const [feito, setFeito] = useState(false);
  const [, redesenhar] = useState(0);
  useEffect(() => {
    const f = () => redesenhar((n) => n + 1);
    const ok = () => setFeito(true);
    window.addEventListener('veio:instalar', f);
    window.addEventListener('appinstalled', ok);
    return () => { window.removeEventListener('veio:instalar', f); window.removeEventListener('appinstalled', ok); };
  }, []);

  const endereco = `${location.host}/instalar`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(`https://${endereco}`); avisar('Link copiado. Cole no navegador do celular.'); }
    catch { avisar(`Anote o endereço: ${endereco}`, true); }
  };

  if (lugar === 'instalado') return <p className="inst-ok" role="status"><IcCheckCirc />O VEIO já está instalado e aberto como aplicativo.</p>;
  if (feito) return <p className="inst-ok" role="status"><IcCheckCirc />Pronto. Procure o ícone do VEIO entre os seus aplicativos.</p>;

  const direto = podeInstalar();
  const passos = lugar === 'android' ? ['Toque nos três pontinhos do navegador.', 'Toque em “Instalar app” ou “Adicionar à tela inicial”.', 'Confirme. O ícone do VEIO aparece no celular.']
    : lugar === 'iphone' ? ['Toque em Compartilhar, o quadrado com a seta para cima. Se não achar, toque antes nos três pontinhos.', 'Escolha “Adicionar à Tela de Início”.', 'Toque em Adicionar. O ícone do VEIO aparece no celular.']
    : lugar === 'rede-android' ? ['Você abriu por dentro de uma rede social, e por aqui não dá para instalar.', 'Toque em “Abrir no Chrome” e siga por lá.']
    : lugar === 'rede-iphone' ? ['Você abriu por dentro de uma rede social, e por aqui não dá para instalar.', 'Copie o link, abra o Safari e cole no endereço.']
    : [`No celular, abra ${endereco} e siga o passo a passo.`];

  return (
    <div className="inst">
      {direto ? (
        <button className="btn btn-primario btn-bloco" onClick={async () => { if (await instalar()) setFeito(true); }}><IcPdf />{lugar === 'computador' ? 'Instalar neste computador' : 'Instalar o app'}</button>
      ) : lugar !== 'computador' && <ol className="inst-passos">{passos.map((p) => <li key={p}>{p}</li>)}</ol>}
      {lugar === 'computador' && <p className="sub">{passos[0]}</p>}
      {lugar === 'rede-android' && <a className="btn btn-primario btn-bloco" href={`intent://${endereco}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${endereco}`)};end`}>Abrir no Chrome<IcSeta /></a>}
      {(lugar === 'rede-iphone' || lugar === 'rede-android' || lugar === 'computador') && <button className={`btn ${lugar === 'rede-iphone' ? 'btn-primario' : 'btn-secundario'} btn-bloco`} onClick={copiar}><IcCopiar />Copiar link</button>}
    </div>
  );
}
