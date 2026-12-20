import { _crc16, pixCopiaECola, validarChave } from '../src/lib/pix.ts';
let f = 0; const ok = (c: boolean, m: string) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) f++; };
// Exemplo oficial do Manual de Padrões para Iniciação do Pix (Banco Central).
const oficial = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
ok(_crc16(oficial.slice(0, -4)) === '1D3D', 'CRC confere com o exemplo oficial do Banco Central');
const sem = pixCopiaECola({ chave: '123e4567-e12b-12d1-a456-426655440000', tipo: 'aleatoria', nome: 'Fulano de Tal', cidade: 'Brasilia' });
ok(sem === oficial.replace('Fulano de Tal', 'FULANO DE TAL').replace('BRASILIA', 'BRASILIA').replace(/6304.{4}$/, '6304') + _crc16(oficial.replace('Fulano de Tal', 'FULANO DE TAL').slice(0, -4)), 'Mesma estrutura do exemplo oficial');
const com = pixCopiaECola({ chave: '(11) 98888-7777', tipo: 'celular', nome: 'Vidraçaria São José', cidade: 'Santa Isabel', valor: 1250.5 });
ok(com.includes('0114+5511988887777') && com.includes('54071250.50') && com.includes('VIDRACARIA SAO JOSE'), 'Celular, valor e nome sem acento no formato certo');
ok(_crc16(com.slice(0, -4)) === com.slice(-4), 'CRC do Pix com valor confere');
ok(validarChave('cpf', '123.456.789-0') !== null && validarChave('cpf', '123.456.789-09') === null, 'Valida CPF');
ok(validarChave('email', 'nao-e-email') !== null, 'Recusa e-mail inválido');
process.exit(f ? 1 : 0);
