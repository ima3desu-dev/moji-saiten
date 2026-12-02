/** 印刷用 PDF の場所(アプリからの相対パス)。`npm run sheets` で public/sheets/ に作る */
export const sheetPdfPath = (setId: number) => `sheets/sheet-${String(setId).padStart(2, '0')}.pdf`;
export const ALL_SHEETS_PDF = 'sheets/all.pdf';
