// OpenCV.js(@techstark/opencv-js)を一度だけ読み込む。
// 注意: Emscripten のモジュールは自分自身を返す then を持つため、そのまま resolve や await をすると止まる。
// then を隠したラッパーで返す。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CV = any;

let loading: Promise<CV> | null = null;

const unthenable = (cv: CV): CV => new Proxy(cv, { get: (t, k) => (k === 'then' ? undefined : t[k]) });

/** 必ず { cv } で包んで返すこと(モジュールそのものを返すと then のせいで止まる) */
export type CvImporter = () => Promise<{ cv: CV }>;
let importer: CvImporter | null = null;

/**
 * OpenCV の読み込み方法を登録する。アプリは src/main.ts で動的 import を、
 * テストは Node の require を登録する(Vitest は 10MB の opencv.js の変換で止まるため、
 * このファイルにはモジュール名を書かない)。
 */
export function setCvImporter(fn: CvImporter): void {
  importer = fn;
  loading = null;
}

export function loadCv(): Promise<CV> {
  if (!loading) {
    if (!importer) return Promise.reject(new Error('OpenCV importer is not registered (call setCvImporter)'));
    loading = importer().then(
      ({ cv }) =>
        new Promise<CV>((resolve) => {
          if (cv.Mat) resolve(unthenable(cv));
          else cv.onRuntimeInitialized = () => resolve(unthenable(cv));
        }),
    );
  }
  return loading;
}
