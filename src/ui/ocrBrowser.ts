import type { GrayImage } from '../core/image';
import type { Recognize } from '../diary/ocr';

/**
 * ブラウザで動く文字認識(Tesseract.js)。はじめて使うときに読み込む。
 * 部品と日本語データは、アプリと同じ場所の ocr/ から読む(外のサーバーは使わない)。
 */
export function createBrowserRecognizer(): Recognize {
  let workerPromise: Promise<{ recognize(img: HTMLCanvasElement): Promise<{ data: { text: string } }> }> | null = null;
  const getWorker = () => {
    if (!workerPromise) {
      workerPromise = import('tesseract.js').then(async ({ createWorker }) => {
        const base = new URL('ocr/', document.baseURI).href;
        const worker = await createWorker('jpn', 1, {
          workerPath: base + 'worker.min.js',
          corePath: base,
          langPath: base,
          gzip: true,
          workerBlobURL: false,
        });
        // 1行ずつ読む
        await worker.setParameters({ tessedit_pageseg_mode: '7' as never });
        return worker;
      });
      workerPromise.catch(() => (workerPromise = null));
    }
    return workerPromise;
  };
  return async (row: GrayImage) => {
    const worker = await getWorker();
    const c = document.createElement('canvas');
    c.width = row.width;
    c.height = row.height;
    const g = c.getContext('2d')!;
    const d = g.createImageData(row.width, row.height);
    for (let i = 0; i < row.data.length; i++) {
      d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = row.data[i];
      d.data[i * 4 + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    return (await worker.recognize(c)).data.text;
  };
}
