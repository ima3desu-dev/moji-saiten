import type { GroupKey } from '../data/sets';

/** 印刷用 PDF の場所(アプリからの相対パス)。`npm run sheets` で public/sheets/ に作る(公開時に自動で作る) */
export const sheetPdfPath = (setId: number) => `sheets/sheet-${String(setId).padStart(3, '0')}.pdf`;
/** そのグループ(ひらがな・学年)の全セットを1つにまとめた PDF */
export const groupPdfPath = (group: GroupKey) => `sheets/${group}.pdf`;
