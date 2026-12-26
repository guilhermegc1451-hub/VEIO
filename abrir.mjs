// Abre o pacote do site durante a publicação. A chave fica só na Vercel (CHAVE).
import { createDecipheriv } from 'node:crypto'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const b = readFileSync('pacote.bin'), d = createDecipheriv('aes-256-gcm', Buffer.from(process.env.CHAVE, 'hex'), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
writeFileSync('p.tgz', Buffer.concat([d.update(b.subarray(28)), d.final()])); mkdirSync('publico', { recursive: true }); execFileSync('tar', ['xzf', 'p.tgz', '-C', 'publico']);
