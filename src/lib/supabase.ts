import { createClient } from '@supabase/supabase-js';

// Aceita a URL mesmo se colarem com /rest/v1/, barra no fim ou espaços.
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?.trim()
  .replace(/\/(rest|auth)\/v1\/?.*$/i, '')
  .replace(/\/+$/, '');
const chave = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const configurado = Boolean(SUPABASE_URL && chave);

// Só a chave pública vai para o navegador. A proteção real está no banco (RLS).
export const supabase = createClient(SUPABASE_URL ?? 'https://invalido.supabase.co', chave ?? 'invalido', {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const urlLogo = (path: string | null | undefined) =>
  path && SUPABASE_URL ? `${SUPABASE_URL}/storage/v1/object/public/logos/${path.split('/').map(encodeURIComponent).join('/')}` : null;

export type Unidade = 'm' | 'un' | 'm2';
export type Status = 'rascunho' | 'enviado' | 'aprovado' | 'producao' | 'instalado' | 'recusado';

export interface Empresa {
  id: string; nome: string; telefone: string | null; cidade: string | null; documento: string | null;
  validade_dias: number; plano: 'teste' | 'gratis' | 'mensal' | 'vitalicio' | 'basico' | 'pro' | 'bloqueado'; teste_ate: string; plano_ate: string | null; ramo: string; link_avaliacao: string | null; chave_pix: string | null; tipo_pix: 'cpf' | 'cnpj' | 'celular' | 'email' | 'aleatoria' | null;
  logo_path: string | null; cond_pagamento: string | null; prazo_entrega: string | null; garantia: string | null; link: string; pagina: boolean;
}
export interface Pedra { id: string; empresa_id: string; nome: string; tipo: string; unidade: 'm2' | 'ml' | 'un'; preco_m2: number; ativo: boolean }
export interface Servico { id: string; empresa_id: string; nome: string; unidade: Unidade; preco: number; ativo: boolean }
export interface Cliente { id: string; empresa_id: string; nome: string; telefone: string | null; criado_em: string }
export interface Orcamento {
  id: string; empresa_id: string; numero: number; cliente_id: string | null; cliente_nome: string; cliente_telefone: string | null;
  status: Status; observacoes: string | null; desconto: number; subtotal: number; total: number; validade_dias: number;
  criado_em: string; atualizado_em: string; cond_pagamento: string | null; prazo_entrega: string | null; garantia: string | null;
  token_publico: string; link_codigo: string; visto_em: string | null; aprovado_em: string | null; aprovado_por: string | null;
  lembrete_em?: string | null; cobranca_em?: string | null; avaliacao_em?: string | null;
  negociar_em?: string | null; negociar_motivo?: 'valor' | 'pagamento' | 'prazo' | 'itens' | null; negociar_obs?: string | null;
}

export const MOTIVOS_NEGOCIAR: Record<string, { rotulo: string; texto: string }> = {
  valor: { rotulo: 'Valor', texto: 'o valor' },
  pagamento: { rotulo: 'Forma de pagamento', texto: 'a forma de pagamento' },
  prazo: { rotulo: 'Prazo', texto: 'o prazo de entrega' },
  itens: { rotulo: 'Mudar algum item', texto: 'alguns itens' },
};
export interface Item {
  id: string; orcamento_id: string; ordem: number; tipo: 'peca' | 'servico'; descricao: string;
  pedra_id: string | null; servico_id: string | null; comprimento_cm: number | null; largura_cm: number | null;
  quantidade: number; preco_unit: number; area_m2: number; subtotal: number; unidade?: string | null;
}
export interface Pagamento { id: string; orcamento_id: string; valor: number; forma: string; pago_em: string; observacao: string | null }

export const CAMPOS_ORC =
  'id, empresa_id, numero, cliente_id, cliente_nome, cliente_telefone, status, observacoes, desconto, subtotal, total, validade_dias, criado_em, atualizado_em, cond_pagamento, prazo_entrega, garantia, token_publico, link_codigo, visto_em, aprovado_em, aprovado_por, lembrete_em, cobranca_em, avaliacao_em, negociar_em, negociar_motivo, negociar_obs';

/** Busca todas as linhas, de 1000 em 1000 (o banco devolve no máximo 1000 por vez). A consulta precisa ter ordem fixa. */
export async function buscarTudo<T>(pagina: (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<{ data: T[]; error: unknown }> {
  const LOTE = 1000;
  const tudo: T[] = [];
  for (let de = 0; ; de += LOTE) {
    const { data, error } = await pagina(de, de + LOTE - 1);
    if (error) return { data: tudo, error };
    const linhas = (data ?? []) as T[];
    tudo.push(...linhas);
    if (linhas.length < LOTE) return { data: tudo, error: null };
  }
}

// Traduz erros para mensagens claras (sem expor detalhes internos).
export function mensagemErro(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? '';
  // Bateu no limite do grátis: abre o card de assinatura.
  if (/LIMITE_GRATIS/.test(msg)) window.dispatchEvent(new CustomEvent('veio:assinar', { detail: 'limite' }));
  const mapa: [RegExp, string][] = [
    [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/Email not confirmed/i, 'Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.'],
    [/User already registered/i, 'Este e-mail já tem conta. Tente entrar.'],
    [/rate limit|too many/i, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'],
    [/Password should be|weak|pwned/i, 'Senha fraca ou já vazada na internet. Use outra com 8+ caracteres, letras e números.'],
    [/ASSINATURA_ATIVA/, 'Cancele a assinatura Mensal antes de excluir a conta.'],
    [/CONFIRMACAO_INVALIDA/, 'Digite EXCLUIR para confirmar.'],
    [/LIMITE_GRATIS/, 'Você usou os 5 orçamentos grátis deste mês. Assine para continuar criando.'],
    [/ASSINATURA_INVALIDA/, 'Não foi possível ler a assinatura. Limpe e assine de novo.'],
    [/MOTIVO_INVALIDO/, 'Escolha o que você quer negociar.'],
    [/MEDIDA_INVALIDA/, 'Confira as medidas das peças.'],
    [/LINK_EM_USO/, 'Esse nome já é de outra empresa. Tente com a cidade no fim.'],
    [/LINK_PROIBIDO/, 'Esse nome não pode ser usado no link. Escolha outro.'],
    [/LINK_CURTO/, 'Use pelo menos 3 letras ou números.'],
    [/LINK_MUITAS_TROCAS/, 'Você já trocou o link muitas vezes. Fale com o suporte.'],
    [/PLANO_EXPIRADO/, 'Esta conta está bloqueada. Fale com o suporte do VEIO.'],
    [/PRECO_MUDOU/, 'Algum preço mudou nesse meio tempo e nada foi gravado. Confira a lista e tente de novo.'],
    [/REAJUSTE_INVALIDO/, 'Não deu para reajustar. Confira a porcentagem e tente de novo.'],
    [/VENCIDO/, 'Este orçamento passou da validade. Fale com a empresa para atualizar.'],
    [/JA_RESPONDIDO/, 'Este orçamento já foi respondido.'],
    [/NOME_INVALIDO/, 'Digite seu nome para aprovar.'],
    [/NAO_ENCONTRADO/, 'Orçamento não encontrado.'],
    [/violates foreign key.*pedras|violates foreign key.*servicos/i, 'Este item está em orçamentos. Desative em vez de apagar.'],
    [/Payload too large|exceeded the maximum/i, 'Arquivo grande demais.'],
    [/mime type|not supported/i, 'Formato de imagem não aceito. Use JPG ou PNG.'],
    [/Failed to fetch|NetworkError|network/i, 'Sem conexão com a internet. Tente de novo.'],
    [/JWT|session/i, 'Sua sessão expirou. Entre de novo.'],
  ];
  for (const [re, texto] of mapa) if (re.test(msg)) return texto;
  return 'Algo deu errado. Tente de novo.';
}
