import { lerNumero, numero } from './formato';

/** O banco guarda tudo em centímetros. A tela aceita centímetro ou metro, como a pessoa preferir. */
export type UnMedida = 'cm' | 'm';
const CHAVE = 'veio:medida';
export function lerUnMedida(): UnMedida { try { return localStorage.getItem(CHAVE) === 'm' ? 'm' : 'cm'; } catch { return 'cm'; } }
export function guardarUnMedida(u: UnMedida) { try { localStorage.setItem(CHAVE, u); } catch { /* ignora */ } }

const arred = (n: number) => Math.round(n * 10) / 10;
export const paraCm = (t: string, u: UnMedida) => { const n = lerNumero(t); return u === 'm' ? arred(n * 100) : n; };
export const deCm = (cm: number | null | undefined, u: UnMedida) => (cm === null || cm === undefined ? '' : String(u === 'm' ? Math.round(cm * 10) / 1000 : Number(cm)).replace('.', ','));

type Lado = 'comp' | 'larg';
/** Medida que quase certamente está na unidade errada: "1,2" em cm, ou "250" em metros. */
export function estranha(t: string, u: UnMedida, lado: Lado) {
  const n = lerNumero(t);
  if (!(n > 0)) return false;
  return u === 'm' ? n > 20 : n < (lado === 'comp' ? 10 : 3);
}
/** Troca a unidade. O número que só faz sentido na unidade nova fica como foi digitado. */
export function trocarUn(t: string, de: UnMedida, para: UnMedida, lado: Lado) {
  const n = lerNumero(t);
  if (de === para || !(n > 0) || estranha(t, de, lado)) return t;
  return deCm(paraCm(t, de), para);
}
/** Mantém a unidade da tela e corrige o número: 4,2 (cm) vira 420; 250 (m) vira 2,5. */
export const corrigir = (t: string, u: UnMedida) => deCm(paraCm(t, u === 'm' ? 'cm' : 'm'), u);
export const legivel = (t: string, u: UnMedida) => `${numero(lerNumero(t))} ${u}`;
