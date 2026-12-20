import { createClient } from '@supabase/supabase-js';

// Aceita a URL mesmo se colarem com /rest/v1/, barra no fim ou espaços.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?.trim()
  .replace(/\/(rest|auth)\/v1\/?.*$/i, '')
  .replace(/\/+$/, '');
const chave = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const configurado = Boolean(url && chave);

// Só a chave pública vai para o navegador. A proteção real está no banco (RLS).
export const supabase = createClient(url ?? 'https://invalido.supabase.co', chave ?? 'invalido', {
  auth: {
    flowType: 'pkce', // fluxo mais seguro para links de e-mail (confirmação e nova senha)
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type Unidade = 'm' | 'un' | 'm2';
export type Status = 'rascunho' | 'enviado' | 'aprovado' | 'producao' | 'instalado' | 'recusado';

export interface Empresa {
  id: string;
  nome: string;
  telefone: string | null;
  cidade: string | null;
  documento: string | null;
  validade_dias: number;
  plano: 'teste' | 'basico' | 'pro' | 'bloqueado';
  teste_ate: string;
}
export interface Pedra {
  id: string; empresa_id: string; nome: string; tipo: string; preco_m2: number; ativo: boolean;
}
export interface Servico {
  id: string; empresa_id: string; nome: string; unidade: Unidade; preco: number; ativo: boolean;
}
export interface Orcamento {
  id: string; empresa_id: string; numero: number; cliente_nome: string; cliente_telefone: string | null;
  status: Status; observacoes: string | null; desconto: number; subtotal: number; total: number;
  validade_dias: number; criado_em: string; atualizado_em: string;
}
export interface Item {
  id: string; orcamento_id: string; ordem: number; tipo: 'peca' | 'servico'; descricao: string;
  pedra_id: string | null; servico_id: string | null; comprimento_cm: number | null; largura_cm: number | null;
  quantidade: number; preco_unit: number; area_m2: number; subtotal: number;
}

// Traduz erros comuns do Supabase para mensagens claras (sem expor detalhes internos).
export function mensagemErro(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? '';
  const mapa: [RegExp, string][] = [
    [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/Email not confirmed/i, 'Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.'],
    [/User already registered/i, 'Este e-mail já tem conta. Tente entrar.'],
    [/rate limit|too many/i, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'],
    [/Password should be|weak/i, 'Senha fraca. Use pelo menos 8 caracteres com letras e números.'],
    [/PLANO_EXPIRADO/, 'Seu período de teste acabou. Assine um plano para criar novos orçamentos.'],
    [/violates foreign key.*pedras|violates foreign key.*servicos/i, 'Este item está em orçamentos. Desative em vez de apagar.'],
    [/Failed to fetch|NetworkError|network/i, 'Sem conexão com a internet. Tente de novo.'],
    [/JWT|session/i, 'Sua sessão expirou. Entre de novo.'],
  ];
  for (const [re, texto] of mapa) if (re.test(msg)) return texto;
  return 'Algo deu errado. Tente de novo.';
}
