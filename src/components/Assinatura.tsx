import { useEffect, useRef, useState } from 'react';

/** Quadro para assinar com o dedo (ou mouse). Devolve PNG pequeno em base64, ou null se vazio. */
export function QuadroAssinatura({ onChange }: { onChange: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [vazio, setVazio] = useState(true);

  useEffect(() => {
    const c = ref.current!;
    const ajustar = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      const ctx = c.getContext('2d')!;
      ctx.scale(dpr, dpr); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1c1d20';
      setVazio(true); onChange(null);
    };
    ajustar();
    window.addEventListener('resize', ajustar);
    return () => window.removeEventListener('resize', ajustar);
  }, [onChange]);

  const ponto = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  function inicio(e: React.PointerEvent) {
    e.preventDefault(); ref.current!.setPointerCapture(e.pointerId);
    desenhando.current = true; ultimo.current = ponto(e);
    const ctx = ref.current!.getContext('2d')!; const p = ultimo.current;
    ctx.beginPath(); ctx.arc(p.x, p.y, 1.1, 0, Math.PI * 2); ctx.fillStyle = '#1c1d20'; ctx.fill();
  }
  function mover(e: React.PointerEvent) {
    if (!desenhando.current || !ultimo.current) return;
    const ctx = ref.current!.getContext('2d')!; const p = ponto(e);
    ctx.beginPath(); ctx.moveTo(ultimo.current.x, ultimo.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    ultimo.current = p;
  }
  function fim() {
    if (!desenhando.current) return;
    desenhando.current = false; ultimo.current = null; setVazio(false);
    // Exporta em tamanho reduzido para ficar leve.
    const c = ref.current!, out = document.createElement('canvas');
    out.width = 600; out.height = Math.round((600 * c.height) / c.width);
    out.getContext('2d')!.drawImage(c, 0, 0, out.width, out.height);
    onChange(out.toDataURL('image/png'));
  }
  function limpar() {
    const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setVazio(true); onChange(null);
  }

  return (
    <div className="assinatura">
      <canvas ref={ref} className="assinatura-quadro" aria-label="Quadro para assinar com o dedo"
        onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim} onPointerLeave={fim} />
      {vazio && <span className="assinatura-dica" aria-hidden="true">Assine aqui com o dedo</span>}
      <div className="assinatura-linha" aria-hidden="true" />
      {!vazio && <button type="button" className="link assinatura-limpar" onClick={limpar}>Limpar</button>}
    </div>
  );
}
