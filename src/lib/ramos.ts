// Vocabulário do VEIO para cada ramo. O sistema é o mesmo; mudam os nomes e os exemplos.
export type Ramo = 'marmoraria' | 'vidracaria' | 'marcenaria' | 'serralheria' | 'gesso' | 'pisos' | 'cortinas' | 'outro';
export type UnidadeMaterial = 'm2' | 'ml' | 'un';

export const RAMOS: { id: Ramo; nome: string }[] = [
  { id: 'marmoraria', nome: 'Marmoraria' },
  { id: 'vidracaria', nome: 'Vidraçaria' },
  { id: 'marcenaria', nome: 'Marcenaria / móveis planejados' },
  { id: 'serralheria', nome: 'Serralheria' },
  { id: 'gesso', nome: 'Gesso e drywall' },
  { id: 'pisos', nome: 'Pisos e revestimentos' },
  { id: 'cortinas', nome: 'Cortinas, persianas e toldos' },
  { id: 'outro', nome: 'Outro ramo' },
];

export const UNIDADES: Record<UnidadeMaterial, { curto: string; nome: string; preco: string }> = {
  m2: { curto: 'm²', nome: 'm²', preco: 'Preço do m²' },
  ml: { curto: 'm', nome: 'Metro', preco: 'Preço do metro' },
  un: { curto: 'un', nome: 'Unidade', preco: 'Preço da unidade' },
};

interface Vocab {
  fem?: boolean;             // "a pedra" (feminino) ou "o vidro"
  material: string;          // "Pedra", "Vidro", "Material"
  materiais: string;         // plural
  exMaterial: string;        // exemplo de nome
  tipos: string[];           // sugestões de tipo
  pecas: string[];           // peças comuns (o editor acrescenta "Outra peça")
  exServicos: string;        // exemplos de serviços
  unidade?: UnidadeMaterial; // como o ramo costuma vender (padrão: m²)
  altura?: boolean;          // mede largura × altura (vidro, cortina) em vez de comprimento × largura
}

const V: Record<Ramo, Vocab> = {
  marmoraria: { fem: true, material: 'Pedra', materiais: 'Pedras', exMaterial: 'Granito São Gabriel', tipos: ['Granito', 'Mármore', 'Quartzo', 'Porcelanato'],
    pecas: ['Bancada', 'Pia', 'Lavatório', 'Soleira', 'Peitoril', 'Degrau', 'Espelho', 'Rodapé', 'Nicho', 'Tampo'], exServicos: 'saia, rodobanca, furo de cuba' },
  vidracaria: { altura: true, material: 'Vidro', materiais: 'Vidros', exMaterial: 'Temperado 8 mm incolor', tipos: ['Temperado', 'Comum', 'Laminado', 'Espelho', 'Alumínio'],
    pecas: ['Box', 'Janela', 'Porta', 'Espelho', 'Guarda-corpo', 'Fechamento de sacada', 'Divisória', 'Tampo'], exServicos: 'instalação, kit de ferragens, puxador' },
  marcenaria: { unidade: 'un', material: 'Material', materiais: 'Materiais', exMaterial: 'MDF branco 18 mm', tipos: ['MDF', 'MDP', 'Madeira maciça', 'Ferragem', 'Vidro'],
    pecas: ['Armário', 'Guarda-roupa', 'Painel de TV', 'Balcão', 'Cozinha planejada', 'Prateleira', 'Gaveteiro', 'Porta'], exServicos: 'montagem, frete, puxadores' },
  serralheria: { unidade: 'un', material: 'Material', materiais: 'Materiais', exMaterial: 'Portão de alumínio', tipos: ['Alumínio', 'Ferro', 'Inox', 'Aço galvanizado'],
    pecas: ['Portão', 'Grade', 'Corrimão', 'Guarda-corpo', 'Escada', 'Cobertura', 'Estrutura'], exServicos: 'pintura, motor de portão, instalação' },
  gesso: { material: 'Material', materiais: 'Materiais', exMaterial: 'Forro de gesso liso', tipos: ['Gesso', 'Drywall', 'Sanca', 'Moldura'],
    pecas: ['Forro', 'Parede', 'Sanca', 'Moldura', 'Nicho', 'Rebaixamento'], exServicos: 'pintura, iluminação embutida, retirada de entulho' },
  pisos: { material: 'Revestimento', materiais: 'Revestimentos', exMaterial: 'Porcelanato 60x60', tipos: ['Porcelanato', 'Cerâmica', 'Vinílico', 'Laminado', 'Rodapé'],
    pecas: ['Piso', 'Parede', 'Rodapé', 'Escada', 'Bancada', 'Área externa'], exServicos: 'assentamento, rejunte, retirada do piso antigo' },
  cortinas: { altura: true, material: 'Modelo', materiais: 'Modelos', exMaterial: 'Persiana rolô blackout', tipos: ['Persiana', 'Cortina', 'Toldo', 'Tela mosquiteira'],
    pecas: ['Janela', 'Porta', 'Sacada', 'Varanda', 'Fachada'], exServicos: 'instalação, trilho, motorização' },
  outro: { material: 'Material', materiais: 'Materiais', exMaterial: 'Placa de acrílico 3 mm', tipos: [],
    pecas: ['Item'], exServicos: 'instalação, frete, mão de obra' },
};

export type UnServ = 'm' | 'un' | 'm2';
const SERV: Record<Ramo, { nome: string; unidade: UnServ }[]> = {
  marmoraria: [{ nome: 'Saia', unidade: 'm' }, { nome: 'Rodobanca', unidade: 'm' }, { nome: 'Acabamento de borda', unidade: 'm' }, { nome: 'Furo de cuba', unidade: 'un' }, { nome: 'Recorte de cooktop', unidade: 'un' }, { nome: 'Furo de torneira', unidade: 'un' }, { nome: 'Instalação', unidade: 'un' }, { nome: 'Frete', unidade: 'un' }],
  vidracaria: [{ nome: 'Instalação', unidade: 'un' }, { nome: 'Kit de ferragens', unidade: 'un' }, { nome: 'Puxador', unidade: 'un' }, { nome: 'Perfil de alumínio', unidade: 'm' }, { nome: 'Lapidação', unidade: 'm' }, { nome: 'Frete', unidade: 'un' }],
  marcenaria: [{ nome: 'Montagem', unidade: 'un' }, { nome: 'Puxador', unidade: 'un' }, { nome: 'Dobradiça', unidade: 'un' }, { nome: 'Corrediça', unidade: 'un' }, { nome: 'Fita de borda', unidade: 'm' }, { nome: 'Frete', unidade: 'un' }],
  serralheria: [{ nome: 'Pintura', unidade: 'm2' }, { nome: 'Motor de portão', unidade: 'un' }, { nome: 'Instalação', unidade: 'un' }, { nome: 'Solda', unidade: 'un' }, { nome: 'Frete', unidade: 'un' }],
  gesso: [{ nome: 'Pintura', unidade: 'm2' }, { nome: 'Spot embutido', unidade: 'un' }, { nome: 'Fita de LED', unidade: 'm' }, { nome: 'Retirada de entulho', unidade: 'un' }],
  pisos: [{ nome: 'Assentamento', unidade: 'm2' }, { nome: 'Rejunte', unidade: 'm2' }, { nome: 'Retirada do piso antigo', unidade: 'm2' }, { nome: 'Contrapiso', unidade: 'm2' }, { nome: 'Frete', unidade: 'un' }],
  cortinas: [{ nome: 'Instalação', unidade: 'un' }, { nome: 'Trilho', unidade: 'm' }, { nome: 'Motorização', unidade: 'un' }, { nome: 'Varão', unidade: 'm' }],
  outro: [{ nome: 'Instalação', unidade: 'un' }, { nome: 'Mão de obra', unidade: 'un' }, { nome: 'Frete', unidade: 'un' }],
};
export const sugestoesServicos = (ramo?: string | null) => SERV[(ramo as Ramo) in SERV ? (ramo as Ramo) : 'outro'];

export const OUTRA_PECA = 'Outra peça';
/** Escolhe a forma masculina ou feminina conforme o material do ramo. */
export const g = (v: { fem?: boolean }, masc: string, fem: string) => (v.fem ? fem : masc);
export const vocab = (ramo?: string | null): Vocab => V[(ramo as Ramo) in V ? (ramo as Ramo) : 'outro'];
export const nomeRamo = (ramo?: string | null) => RAMOS.find((r) => r.id === ramo)?.nome ?? 'Outro ramo';
export const unidadeCurta = (u?: string | null) => (u === 'ml' ? 'm' : u === 'un' ? 'un' : 'm²');

/** Medida de uma peça na unidade do material (m², metros ou unidades). */
export function medidaPeca(unidade: string | undefined, compCm: number, largCm: number, qtd: number) {
  if (!(qtd > 0)) return 0;
  if (unidade === 'un') return qtd;
  if (unidade === 'ml') return compCm > 0 ? (compCm / 100) * qtd : 0;
  return compCm > 0 && largCm > 0 ? (compCm / 100) * (largCm / 100) * qtd : 0;
}

/** Texto da medida de uma peça: "200 × 60 cm × 2 = 2,4 m²", "250 cm × 2 = 5 m", "4 un". */
export function descreverMedida(
  i: { comprimento_cm: number | null; largura_cm: number | null; quantidade: number; area_m2: number; unidade?: string | null; preco_unit?: number },
  comPreco = false,
) {
  const n = (v: number | null | undefined) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(Number(v ?? 0));
  const r$ = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
  const un = i.unidade ?? 'm2';
  const q = Number(i.quantidade);
  const vezes = q !== 1 ? ` × ${n(q)}` : '';
  const preco = comPreco && i.preco_unit !== undefined ? ` a ${r$(Number(i.preco_unit))}/${unidadeCurta(un)}` : '';
  if (un === 'un') return `${n(q)} un${preco}`;
  if (un === 'ml') return `${n(i.comprimento_cm)} cm${vezes} = ${n(i.area_m2)} m${preco}`;
  return `${n(i.comprimento_cm)} × ${n(i.largura_cm)} cm${vezes} = ${n(i.area_m2)} m²${preco}`;
}

// Ramo tocado na página de vendas: já vem escolhido no cadastro.
const CHAVE_RAMO = 'veio:ramo';
export function guardarRamo(r: Ramo) { try { sessionStorage.setItem(CHAVE_RAMO, r); } catch { /* ignora */ } }
export function ramoEscolhido(): Ramo | '' {
  try { return RAMOS.find((r) => r.id === sessionStorage.getItem(CHAVE_RAMO))?.id ?? ''; } catch { return ''; }
}
