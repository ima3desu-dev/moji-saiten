/** 写真ファイルを、長辺 maxSide 以下の RGBA に読み込む(写真の向き情報も反映) */
export async function fileToRgba(file: Blob, maxSide = 2000): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s);
  const h = Math.round(bmp.height * s);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { rgba: ctx.getImageData(0, 0, w, h).data, width: w, height: h };
}
