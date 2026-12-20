// Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central).
export type TipoPix = 'cpf' | 'cnpj' | 'celular' | 'email' | 'aleatoria';
export const TIPOS_PIX: Record<TipoPix, string> = { cpf: 'CPF', cnpj: 'CNPJ', celular: 'Celular', email: 'E-mail', aleatoria: 'Chave aleatória' };

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;
const limpar = (s: string, max: number) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .,-]/g, '').trim().slice(0, max).toUpperCase() || 'NA';

function crc16(payload: string) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Deixa a chave no formato que os bancos aceitam. */
export function normalizarChave(tipo: TipoPix, chave: string) {
  const c = chave.trim();
  if (tipo === 'cpf' || tipo === 'cnpj') return c.replace(/\D/g, '');
  if (tipo === 'celular') { const d = c.replace(/\D/g, ''); return `+${d.startsWith('55') && d.length > 11 ? d : `55${d}`}`; }
  if (tipo === 'email') return c.toLowerCase();
  return c.toLowerCase();
}

export function validarChave(tipo: TipoPix, chave: string): string | null {
  const n = normalizarChave(tipo, chave);
  if (tipo === 'cpf' && n.length !== 11) return 'CPF precisa ter 11 números.';
  if (tipo === 'cnpj' && n.length !== 14) return 'CNPJ precisa ter 14 números.';
  if (tipo === 'celular' && !/^\+55\d{10,11}$/.test(n)) return 'Celular com DDD. Ex.: (11) 98888-7777';
  if (tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n)) return 'E-mail inválido.';
  if (tipo === 'aleatoria' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(n)) return 'A chave aleatória tem 32 letras e números com hífens.';
  return null;
}

/** Monta o Pix copia e cola. Sem valor, o cliente digita o valor no banco. */
export function pixCopiaECola(o: { chave: string; tipo: TipoPix; nome: string; cidade?: string | null; valor?: number }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', normalizarChave(o.tipo, o.chave));
  let p = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986');
  if (o.valor && o.valor > 0) p += campo('54', o.valor.toFixed(2));
  p += campo('58', 'BR') + campo('59', limpar(o.nome, 25)) + campo('60', limpar(o.cidade || 'BRASIL', 15)) + campo('62', campo('05', '***'));
  p += '6304';
  return p + crc16(p);
}

export { crc16 as _crc16 };
