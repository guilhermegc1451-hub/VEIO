// Linhas de veio de mármore (decorativas).
export function Veios({ variante = 1 }: { variante?: 1 | 2 }) {
  return (
    <svg className="veios" viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
      {variante === 1 ? (
        <>
          <path d="M-10 60 C 60 40, 110 90, 190 70 S 320 30, 420 55" strokeWidth="1.4" />
          <path d="M-10 150 C 80 120, 150 175, 250 150 S 360 120, 420 140" strokeWidth="1" />
          <path d="M120 -10 C 150 40, 130 90, 170 130 S 230 200, 260 240" strokeWidth="0.7" />
        </>
      ) : (
        <>
          <path d="M-10 40 C 90 70, 160 20, 260 50 S 380 90, 420 70" strokeWidth="1.2" />
          <path d="M-10 180 C 70 150, 170 200, 280 170 S 380 150, 420 165" strokeWidth="0.9" />
        </>
      )}
    </svg>
  );
}
