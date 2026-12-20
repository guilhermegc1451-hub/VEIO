import type { Empresa, Item, Orcamento, Pedra, Servico } from './supabase';
import { data, formatarTelefone, moeda, numero, UNIDADE_CURTA } from './formato';
import { urlParaDataUrl } from './imagem';

interface Dados {
  empresa: Empresa; orcamento: Orcamento; itens: Item[]; pedras: Pedra[]; servicos: Servico[];
  logoUrl: string | null; link: string; assinatura?: string | null;
}
type RGB = [number, number, number];
const TINTA: RGB = [35, 36, 40];
const CINZA: RGB = [110, 112, 119];
const LINHA: RGB = [228, 226, 220];
const PEDRA: RGB = [246, 245, 241];
const VEIO: RGB = [185, 164, 126];
const sem2 = (t: string) => t.replace(/²/g, '2'); // fonte padrão do PDF não tem "²"

/** PDF do orçamento gerado no próprio aparelho (sem servidor, sem custo). */
export async function gerarPdf({ empresa, orcamento: o, itens, pedras, servicos, logoUrl, link, assinatura }: Dados): Promise<File> {
  const [{ jsPDF }, QR, logo] = await Promise.all([
    import('jspdf'),
    import('qrcode'),
    logoUrl ? urlParaDataUrl(logoUrl) : Promise.resolve(null),
  ]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const L = 16, R = 194, W = R - L;
  let y = 16;

  // ---------- Cabeçalho ----------
  let xTexto = L;
  if (logo) {
    const h = 20, w = Math.min(46, (logo.w / logo.h) * h);
    doc.addImage(logo.data, 'PNG', L, y - 2, w, h);
    xTexto = L + w + 6;
  }
  doc.setTextColor(...TINTA); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text(doc.splitTextToSize(empresa.nome, 82)[0], xTexto, y + 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...CINZA);
  const contato = [formatarTelefone(empresa.telefone), empresa.cidade].filter(Boolean).join('  ·  ');
  if (contato) doc.text(contato, xTexto, y + 10);
  if (empresa.documento) doc.text(`${empresa.documento.length === 14 ? 'CNPJ' : 'CPF'} ${empresa.documento}`, xTexto, y + 14.5);

  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...CINZA);
  doc.text('ORÇAMENTO', R, y, { align: 'right' });
  doc.setFontSize(22); doc.setTextColor(...TINTA);
  doc.text(`Nº ${o.numero}`, R, y + 9, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...CINZA);
  const vence = new Date(new Date(o.criado_em).getTime() + o.validade_dias * 86400000);
  doc.text(`Emitido em ${data(o.criado_em)}  ·  válido até ${vence.toLocaleDateString('pt-BR')}`, R, y + 15, { align: 'right' });

  // Veio de mármore como separador
  y += 24;
  doc.setDrawColor(...VEIO); doc.setLineWidth(0.5);
  doc.lines([[40, -2.5, 90, 3, W, 0]], L, y, [1, 1], 'S', false);
  doc.setLineWidth(0.2);
  y += 8;

  // ---------- Cliente ----------
  doc.setFillColor(...PEDRA); doc.roundedRect(L, y, W, 17, 2.5, 2.5, 'F');
  doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...CINZA);
  doc.text('PARA', L + 5, y + 6);
  doc.setFontSize(12); doc.setTextColor(...TINTA);
  doc.text(o.cliente_nome, L + 5, y + 12.5);
  if (o.cliente_telefone) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...CINZA);
    doc.text(formatarTelefone(o.cliente_telefone), R - 5, y + 12.5, { align: 'right' });
  }
  y += 25;

  // ---------- Tabela ----------
  // Colunas com largura máxima: nada passa por cima da coluna vizinha (o texto quebra linha).
  const c = { item: L + 4, mat: L + 44, med: L + 86, qtd: L + 117, val: R - 4 };
  const larg = { item: 37, mat: 39, med: 28, qtd: 27, val: 30 };
  const cabecalho = () => {
    doc.setFillColor(...TINTA); doc.roundedRect(L, y - 5.5, W, 9, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(255, 255, 255);
    doc.text('ITEM', c.item, y); doc.text('MATERIAL / SERVIÇO', c.mat, y); doc.text('MEDIDAS', c.med, y);
    doc.text('QTD.', c.qtd, y); doc.text('VALOR', c.val, y, { align: 'right' });
    y += 8;
  };
  cabecalho();
  doc.setFontSize(9.5);
  itens.forEach((it, k) => {
    const material = it.tipo === 'peca'
      ? pedras.find((p) => p.id === it.pedra_id)?.nome ?? 'Material'
      : servicos.find((s) => s.id === it.servico_id)?.nome ?? 'Serviço';
    const un = servicos.find((s) => s.id === it.servico_id)?.unidade ?? 'un';
    const unP = it.unidade ?? 'm2';
    const medidas = it.tipo !== 'peca' || unP === 'un' ? '—'
      : unP === 'ml' ? `${numero(it.comprimento_cm)} cm` : `${numero(it.comprimento_cm)} × ${numero(it.largura_cm)} cm`;
    // Quantidade: total na unidade do material e, embaixo, o número de peças (quando for mais de 1).
    const qtdLinhas: string[] = it.tipo === 'peca'
      ? (unP === 'un'
        ? [`${numero(it.quantidade)} un`]
        : [`${numero(it.area_m2)} ${unP === 'ml' ? 'm' : 'm2'}`, ...(Number(it.quantidade) !== 1 ? [`${numero(it.quantidade)} peças`] : [])])
      : [`${numero(it.quantidade)} ${sem2(UNIDADE_CURTA[un])}`];
    doc.setFont('helvetica', 'normal');
    const linhasMed = doc.splitTextToSize(medidas, larg.med) as string[];
    const linhasQtd = qtdLinhas.flatMap((t) => doc.splitTextToSize(t, larg.qtd) as string[]);
    const linhasMat = doc.splitTextToSize(material, larg.mat) as string[];
    doc.setFont('helvetica', 'bold');
    const linhasItem = doc.splitTextToSize(it.descricao, larg.item) as string[];
    const valor = moeda(it.subtotal);
    const tamValor = doc.getTextWidth(valor) > larg.val ? 8 : 9.5;
    const alt = Math.max(linhasItem.length, linhasMat.length, linhasMed.length, linhasQtd.length) * 4.4 + 4;
    if (y + alt > 262) { doc.addPage(); y = 20; cabecalho(); doc.setFontSize(9.5); }
    if (k % 2 === 1) { doc.setFillColor(...PEDRA); doc.rect(L, y - 4.6, W, alt, 'F'); }
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...TINTA); doc.text(linhasItem, c.item, y);
    doc.setFont('helvetica', 'normal'); doc.text(linhasMat, c.mat, y);
    doc.setTextColor(...CINZA); doc.text(linhasMed, c.med, y); doc.text(linhasQtd, c.qtd, y);
    doc.setTextColor(...TINTA); doc.setFont('helvetica', 'bold'); doc.setFontSize(tamValor);
    doc.text(valor, c.val, y, { align: 'right' }); doc.setFontSize(9.5);
    y += alt;
  });
  doc.setDrawColor(...LINHA); doc.line(L, y - 3, R, y - 3);

  // ---------- Totais ----------
  y += 3;
  if (y > 236) { doc.addPage(); y = 20; }
  const temDesc = Number(o.desconto) > 0;
  const bx = R - 78, bh = temDesc ? 30 : 22;
  doc.setFillColor(...PEDRA); doc.roundedRect(bx, y, 78, bh, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...CINZA);
  let ty = y + 7;
  doc.text('Subtotal', bx + 5, ty); doc.text(moeda(o.subtotal), R - 5, ty, { align: 'right' });
  if (temDesc) { ty += 6; doc.text('Desconto', bx + 5, ty); doc.text('- ' + moeda(o.desconto), R - 5, ty, { align: 'right' }); }
  ty += 3;
  doc.setFillColor(...TINTA); doc.roundedRect(bx, ty, 78, 12, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255); doc.setFontSize(10);
  doc.text('TOTAL', bx + 5, ty + 7.8);
  doc.setFontSize(14); doc.text(moeda(o.total), R - 5, ty + 8.2, { align: 'right' });
  y += bh + 10;

  // ---------- Condições ----------
  const cond = [
    ['PAGAMENTO', [o.cond_pagamento, empresa.chave_pix ? `Pix: ${empresa.chave_pix}` : null].filter(Boolean).join('\n') || null],
    ['PRAZO DE ENTREGA', o.prazo_entrega], ['GARANTIA', o.garantia],
  ].filter(([, v]) => v) as [string, string][];
  if (cond.length) {
    const largura = (W - (cond.length - 1) * 4) / cond.length;
    const linhas = cond.map(([, v]) => doc.splitTextToSize(v, largura - 8) as string[]);
    const alt = Math.max(...linhas.map((l) => l.length)) * 4.3 + 12;
    if (y + alt > 262) { doc.addPage(); y = 20; }
    cond.forEach(([rot], i) => {
      const x = L + i * (largura + 4);
      doc.setDrawColor(...LINHA); doc.roundedRect(x, y, largura, alt, 2.5, 2.5, 'S');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...CINZA); doc.text(rot, x + 4, y + 6);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...TINTA); doc.text(linhas[i], x + 4, y + 11.5);
    });
    y += alt + 7;
  }

  if (o.observacoes) {
    const linhas = doc.splitTextToSize(o.observacoes, W);
    if (y + linhas.length * 4.3 + 10 > 262) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...CINZA); doc.text('OBSERVAÇÕES', L, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...TINTA); doc.text(linhas, L, y + 5.5);
    y += linhas.length * 4.3 + 10;
  }

  // ---------- Aprovar pelo celular + assinaturas ----------
  if (y > 230) { doc.addPage(); y = 20; }
  y = Math.max(y, 232);
  const qr = await QR.toDataURL(link, { margin: 0, width: 320, color: { dark: '#232428', light: '#ffffff' } });
  doc.addImage(qr, 'PNG', L, y, 26, 26);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...TINTA);
  doc.text('Aprove pelo celular', L + 31, y + 6);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...CINZA);
  doc.text(doc.splitTextToSize('Aponte a câmera para o código ou abra o link enviado no WhatsApp.', 48), L + 31, y + 11.5);

  const sx = L + 92, sw = (R - sx - 6) / 2;
  doc.setDrawColor(...TINTA); doc.setLineWidth(0.3);
  [['Cliente', o.cliente_nome], [empresa.nome, 'Responsável']].forEach(([a, b], i) => {
    const x = sx + i * (sw + 6);
    if (i === 0 && assinatura) {
      try { doc.addImage(assinatura, 'PNG', x + 2, y + 2, sw - 4, 15); } catch { /* assinatura ilegível: fica só a linha */ }
    }
    doc.line(x, y + 18, x + sw, y + 18);
    doc.setFontSize(8); doc.setTextColor(...TINTA); doc.text(doc.splitTextToSize(a, sw)[0], x, y + 22.5);
    doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(b, sw)[0], x, y + 26.5);
  });
  if (o.aprovado_em) {
    doc.setFontSize(7); doc.setTextColor(...CINZA);
    doc.text(`Aprovado pelo link por ${o.aprovado_por ?? o.cliente_nome} em ${new Date(o.aprovado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, sx, y + 30.5);
  }

  // ---------- Rodapé ----------
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.2); doc.line(L, 284, R, 284);
    doc.setFontSize(7.5); doc.setTextColor(...CINZA);
    doc.text(`${empresa.nome}  ·  Orçamento nº ${o.numero}`, L, 289);
    doc.text(`Feito com VEIO  ·  ${i}/${paginas}`, R, 289, { align: 'right' });
  }

  const blob = doc.output('blob');
  const primeiro = o.cliente_nome.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  return new File([blob], `orcamento-${o.numero}${primeiro ? '-' + primeiro : ''}.pdf`, { type: 'application/pdf' });
}

/** Compartilha o PDF (WhatsApp, e-mail…) se o aparelho permitir; senão baixa o arquivo. */
export async function compartilharOuBaixar(arquivo: File, texto: string): Promise<'compartilhado' | 'baixado'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [arquivo] })) {
    try { await nav.share({ files: [arquivo], text: texto }); return 'compartilhado'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'compartilhado'; }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a'); a.href = url; a.download = arquivo.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'baixado';
}
