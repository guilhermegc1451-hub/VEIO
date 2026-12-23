const moedaFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const numFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export const moeda = (v: number | string | null | undefined) => moedaFmt.format(Number(v ?? 0));
export const numero = (v: number | string | null | undefined) => numFmt.format(Number(v ?? 0));
export const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/** Lê número digitado no padrão brasileiro: "1.234,5" ou "1234.5". Retorna NaN se inválido. */
export function lerNumero(txt: string): number {
  const t = txt.trim().replace(/\s/g, '').replace(/^R\$/i, '');
  if (!t) return NaN;
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  if (!/^\d+(\.\d+)?$/.test(normal)) return NaN;
  return Number(normal);
}

/** Valor em reais. "1.500" é mil e quinhentos (ponto de milhar), não 1,50; "1.50" e "1,50" são um e cinquenta. */
export function lerDinheiro(txt: string): number {
  const t = txt.trim().replace(/\s/g, '').replace(/^R\$/i, '');
  return /^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : lerNumero(t);
}

/** Mantém só dígitos do telefone; aceita 10 a 13 dígitos (com ou sem 55). */
export const soDigitos = (t: string) => t.replace(/\D/g, '');
export function telefoneValido(t: string) {
  const d = soDigitos(t);
  return d.length === 0 || (d.length >= 10 && d.length <= 13);
}
export function formatarTelefone(t: string | null | undefined) {
  const d = soDigitos(t ?? '').replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t ?? '';
}
export function linkWhatsApp(telefone: string | null, texto: string) {
  let d = soDigitos(telefone ?? '');
  if (d && d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}

export const STATUS: Record<string, { rotulo: string; classe: string }> = {
  rascunho: { rotulo: 'Rascunho', classe: 's-rascunho' },
  enviado: { rotulo: 'Enviado', classe: 's-enviado' },
  aprovado: { rotulo: 'Aprovado', classe: 's-aprovado' },
  producao: { rotulo: 'Em produção', classe: 's-producao' },
  instalado: { rotulo: 'Instalado', classe: 's-instalado' },
  recusado: { rotulo: 'Recusado', classe: 's-recusado' },
};

export const UNIDADE: Record<string, string> = { m: 'metro linear', un: 'unidade', m2: 'm²' };
export const UNIDADE_CURTA: Record<string, string> = { m: 'm', un: 'un', m2: 'm²' };

export const TIPOS_PEDRA: Record<string, string> = {
  granito: 'Granito', marmore: 'Mármore', quartzo: 'Quartzo', porcelanato: 'Porcelanato', outro: 'Outro',
};

/** Força da senha: mínimo 8, com letra e número. */
export function avaliarSenha(s: string) {
  const regras = [
    { ok: s.length >= 8, texto: 'Pelo menos 8 caracteres' },
    { ok: /[A-Za-zÀ-ú]/.test(s), texto: 'Uma letra' },
    { ok: /\d/.test(s), texto: 'Um número' },
  ];
  const extra = (s.length >= 12 ? 1 : 0) + (/[^A-Za-z0-9]/.test(s) ? 1 : 0);
  const pontos = regras.filter((r) => r.ok).length + extra;
  return { regras, valida: regras.every((r) => r.ok), pontos };
}

export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) && e.length <= 254;

/** Texto para busca: sem acento e em minúsculas ("João" acha com "joao"). */
export const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
