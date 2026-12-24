import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, type Empresa, type Pedra, type Servico } from './supabase';
import { inicioDoMes } from './planos';

interface Dados {
  empresa: Empresa | null;
  pedras: Pedra[];
  servicos: Servico[];
  carregando: boolean;
  erro: boolean;
  usoMes: number;
  /** Já salvou algum orçamento / já mandou algum para o cliente. Na dúvida (sem resposta do banco), vale sim. */
  jaFez: boolean;
  jaMandou: boolean;
  admin: boolean;
  sugestoesNovas: number;
  recarregar: () => Promise<void>;
  atualizarUso: () => Promise<void>;
}
const Ctx = createContext<Dados>(null as unknown as Dados);
export const useDados = () => useContext(Ctx);

export function DadosProvider({ children }: { children: ReactNode }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [pedras, setPedras] = useState<Pedra[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [usoMes, setUsoMes] = useState(0);
  const [jaFez, setJaFez] = useState(true);
  const [jaMandou, setJaMandou] = useState(true);
  const [admin, setAdmin] = useState(false);
  const [sugestoesNovas, setSugestoesNovas] = useState(0);

  const atualizarUso = useCallback(async () => {
    const contar = () => supabase.from('orcamentos').select('id', { count: 'exact', head: true });
    const [mes, todos, mandados] = await Promise.all([contar().gte('criado_em', inicioDoMes()), contar(), contar().neq('status', 'rascunho')]);
    setUsoMes(mes.count ?? 0);
    setJaFez(todos.error ? true : (todos.count ?? 1) > 0);
    setJaMandou(mandados.error ? true : (mandados.count ?? 1) > 0);
  }, []);

  const recarregar = useCallback(async () => {
    setErro(false);
    const [e, p, s] = await Promise.all([
      supabase.from('empresas')
        .select('id, nome, telefone, cidade, documento, validade_dias, plano, teste_ate, plano_ate, ramo, link_avaliacao, chave_pix, tipo_pix, logo_path, cond_pagamento, prazo_entrega, garantia, link, pagina')
        .limit(1).maybeSingle(),
      supabase.from('pedras').select('*').order('nome'),
      supabase.from('servicos').select('*').order('nome'),
      atualizarUso(),
    ]);
    if (e.error || p.error || s.error) setErro(true);
    setEmpresa((e.data as Empresa) ?? null);
    setPedras(((p.data ?? []) as Pedra[]).map((x) => ({ ...x, preco_m2: Number(x.preco_m2) })));
    setServicos(((s.data ?? []) as Servico[]).map((x) => ({ ...x, preco: Number(x.preco) })));
    setCarregando(false);
  }, [atualizarUso]);

  useEffect(() => { recarregar(); }, [recarregar]);
  // Dono do VEIO: libera o painel de sugestões e conta as novas.
  useEffect(() => {
    supabase.rpc('sou_admin').then(({ data: a }) => {
      setAdmin(a === true);
      if (a === true) supabase.from('sugestoes').select('id', { count: 'exact', head: true }).eq('status', 'nova').then(({ count }) => setSugestoesNovas(count ?? 0));
    });
  }, []);
  return <Ctx.Provider value={{ empresa, pedras, servicos, carregando, erro, usoMes, jaFez, jaMandou, admin, sugestoesNovas, recarregar, atualizarUso }}>{children}</Ctx.Provider>;
}

/** A conta pode usar o painel (o limite do grátis é conferido no Editor e no servidor). */
export function planoAtivo(e: Empresa | null) {
  return !!e && e.plano !== 'bloqueado';
}
export function diasDeTeste(e: Empresa | null) {
  if (!e || e.plano !== 'teste' || new Date(e.teste_ate) <= new Date()) return null;
  return Math.ceil((new Date(e.teste_ate).getTime() - Date.now()) / 86400000);
}
export const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
