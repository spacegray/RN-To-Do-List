import type { ExportDoc } from './exportDocs';

/** PDFs are made on the website for now (makePdf.web.ts); the phone apps offer the text versions. */
export const canPdf = false;
export type PdfSize = 'phone' | 'print';
export const pdfSize = (): PdfSize => 'phone';
export async function makePdf(_doc: ExportDoc, _size?: PdfSize): Promise<{ data: Uint8Array; skipped: boolean }> { throw new Error('No PDF here'); }
