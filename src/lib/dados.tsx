import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, type Empresa, type Pedra, type Servico } from './supabase';

interface Dados {
  empresa: Empresa | null;
  pedras: Pedra[];
  servicos: Servico[];
  carregando: boolean;
  erro: boolean;
  recarregar: () => Promise<void>;
}
const Ctx = createContext<Dados>(null as unknown as Dados);
export const useDados = () => useContext(Ctx);

export function DadosProvider({ children }: { children: ReactNode }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [pedras, setPedras] = useState<Pedra[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);

  const recarregar = useCallback(async () => {
    setErro(false);
    const [e, p, s] = await Promise.all([
      supabase.from('empresas')
        .select('id, nome, telefone, cidade, documento, validade_dias, plano, teste_ate, logo_path, cond_pagamento, prazo_entrega, garantia')
        .limit(1).maybeSingle(),
      supabase.from('pedras').select('*').order('nome'),
      supabase.from('servicos').select('*').order('nome'),
    ]);
    if (e.error || p.error || s.error) setErro(true);
    setEmpresa((e.data as Empresa) ?? null);
    setPedras(((p.data ?? []) as Pedra[]).map((x) => ({ ...x, preco_m2: Number(x.preco_m2) })));
    setServicos(((s.data ?? []) as Servico[]).map((x) => ({ ...x, preco: Number(x.preco) })));
    setCarregando(false);
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);
  return <Ctx.Provider value={{ empresa, pedras, servicos, carregando, erro, recarregar }}>{children}</Ctx.Provider>;
}

export function planoAtivo(e: Empresa | null) {
  if (!e) return false;
  if (e.plano === 'bloqueado') return false;
  if (e.plano === 'teste') return new Date(e.teste_ate) > new Date();
  return true;
}
export function diasDeTeste(e: Empresa | null) {
  if (!e || e.plano !== 'teste') return null;
  return Math.ceil((new Date(e.teste_ate).getTime() - Date.now()) / 86400000);
}
export const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
