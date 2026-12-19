import type { Empresa, Item, Orcamento, Pedra, Servico } from './supabase';
import { data, formatarTelefone, moeda, numero, UNIDADE_CURTA } from './formato';

interface Dados {
  empresa: Empresa;
  orcamento: Orcamento;
  itens: Item[];
  pedras: Pedra[];
  servicos: Servico[];
}

/** Gera o PDF do orçamento no próprio celular (sem servidor, sem custo). */
export async function gerarPdf({ empresa, orcamento, itens, pedras, servicos }: Dados): Promise<File> {
  const { jsPDF } = await import('jspdf'); // carregado só quando precisa
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const L = 18; // margem
  const R = 192;
  const tinta: [number, number, number] = [46, 47, 51];
  const cinza: [number, number, number] = [110, 112, 118];
  let y = 20;

  // Cabeçalho da marmoraria
  doc.setFillColor(...tinta);
  doc.rect(0, 0, 210, 6, 'F');
  doc.setTextColor(...tinta);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(empresa.nome, L, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...cinza);
  const contato = [formatarTelefone(empresa.telefone), empresa.cidade, empresa.documento ? `CNPJ/CPF ${empresa.documento}` : '']
    .filter(Boolean)
    .join('  ·  ');
  if (contato) doc.text(contato, L, y + 6);

  doc.setTextColor(...tinta);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`ORÇAMENTO Nº ${orcamento.numero}`, R, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...cinza);
  doc.text(`Emitido em ${data(orcamento.criado_em)}`, R, y + 6, { align: 'right' });
  doc.text(`Válido por ${orcamento.validade_dias} dias`, R, y + 11, { align: 'right' });

  y += 22;
  doc.setDrawColor(220, 220, 216);
  doc.line(L, y, R, y);
  y += 8;

  // Cliente
  doc.setFontSize(9);
  doc.setTextColor(...cinza);
  doc.text('CLIENTE', L, y);
  doc.setFontSize(11.5);
  doc.setTextColor(...tinta);
  doc.text(orcamento.cliente_nome, L, y + 6);
  if (orcamento.cliente_telefone) {
    doc.setFontSize(9.5);
    doc.setTextColor(...cinza);
    doc.text(formatarTelefone(orcamento.cliente_telefone), L, y + 11);
  }
  y += 20;

  // Tabela
  const cols = { desc: L, mat: 70, med: 122, qtd: 152, val: R };
  doc.setFillColor(243, 243, 240);
  doc.rect(L - 2, y - 5, R - L + 4, 8, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...cinza);
  doc.text('ITEM', cols.desc, y);
  doc.text('MATERIAL / SERVIÇO', cols.mat, y);
  doc.text('MEDIDAS', cols.med, y);
  doc.text('QTD', cols.qtd, y);
  doc.text('VALOR', cols.val, y, { align: 'right' });
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const it of itens) {
    if (y > 265) { doc.addPage(); y = 20; }
    const material =
      it.tipo === 'peca'
        ? pedras.find((p) => p.id === it.pedra_id)?.nome ?? 'Pedra'
        : servicos.find((s) => s.id === it.servico_id)?.nome ?? 'Serviço';
    const medidas =
      it.tipo === 'peca'
        ? `${numero(it.comprimento_cm)} × ${numero(it.largura_cm)} cm`
        : `${numero(it.quantidade)} ${(UNIDADE_CURTA[servicos.find((s) => s.id === it.servico_id)?.unidade ?? 'un']).replace('²', '2')}`;
    const qtd = it.tipo === 'peca' ? `${numero(it.quantidade)} (${numero(it.area_m2)} m2)` : '—';
    doc.setTextColor(...tinta);
    doc.text(doc.splitTextToSize(it.descricao, 50), cols.desc, y);
    doc.text(doc.splitTextToSize(material, 48), cols.mat, y);
    doc.setTextColor(...cinza);
    doc.text(medidas, cols.med, y);
    doc.text(qtd, cols.qtd, y);
    doc.setTextColor(...tinta);
    doc.text(moeda(it.subtotal), cols.val, y, { align: 'right' });
    y += 8;
    doc.setDrawColor(235, 235, 232);
    doc.line(L, y - 4, R, y - 4);
  }

  // Totais
  y += 4;
  if (y > 250) { doc.addPage(); y = 20; }
  const linhaTotal = (rotulo: string, valor: string, forte = false) => {
    doc.setFont('helvetica', forte ? 'bold' : 'normal');
    doc.setFontSize(forte ? 13 : 10);
    doc.setTextColor(...(forte ? tinta : cinza));
    doc.text(rotulo, 140, y, { align: 'right' });
    doc.text(valor, R, y, { align: 'right' });
    y += forte ? 9 : 6;
  };
  linhaTotal('Subtotal', moeda(orcamento.subtotal));
  if (Number(orcamento.desconto) > 0) linhaTotal('Desconto', '- ' + moeda(orcamento.desconto));
  y += 2;
  linhaTotal('TOTAL', moeda(orcamento.total), true);

  if (orcamento.observacoes) {
    y += 6;
    if (y > 255) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...cinza);
    doc.text('OBSERVAÇÕES', L, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...tinta);
    doc.text(doc.splitTextToSize(orcamento.observacoes, R - L), L, y + 6);
  }

  // Rodapé em todas as páginas
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...cinza);
    doc.text('Orçamento feito com VEIO', L, 289);
    doc.text(`${i}/${paginas}`, R, 289, { align: 'right' });
  }

  const blob = doc.output('blob');
  return new File([blob], `orcamento-${orcamento.numero}.pdf`, { type: 'application/pdf' });
}

/** Compartilha o PDF (WhatsApp, e-mail…) se o celular permitir; senão baixa o arquivo. */
export async function compartilharOuBaixar(arquivo: File, texto: string): Promise<'compartilhado' | 'baixado'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [arquivo] })) {
    try {
      await nav.share({ files: [arquivo], text: texto });
      return 'compartilhado';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'compartilhado';
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'baixado';
}
