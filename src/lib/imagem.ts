/** Reduz a foto no próprio celular antes de enviar (economiza internet e espaço). */
export async function comprimir(arquivo: File, lado = 1600, qualidade = 0.82): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(arquivo.type) && !/\.(jpe?g|png|webp|heic)$/i.test(arquivo.name)) {
    throw new Error('FORMATO');
  }
  const bitmap = await createImageBitmap(arquivo).catch(() => null);
  if (!bitmap) throw new Error('FORMATO');
  const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * escala), h = Math.round(bitmap.height * escala);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return await new Promise<Blob>((ok, falha) =>
    canvas.toBlob((b) => (b ? ok(b) : falha(new Error('FORMATO'))), 'image/jpeg', qualidade),
  );
}

/** Logo: mantém transparência (PNG), no máximo 600px. */
export async function prepararLogo(arquivo: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/i.test(arquivo.type)) throw new Error('FORMATO');
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala); canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise<Blob>((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('FORMATO'))), 'image/png'));
}

/** Converte uma imagem de uma URL em dataURL (para pôr no PDF). */
export async function urlParaDataUrl(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    const blob = await r.blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    const res = { data: canvas.toDataURL('image/png'), w: bitmap.width, h: bitmap.height };
    bitmap.close();
    return res;
  } catch {
    return null;
  }
}
