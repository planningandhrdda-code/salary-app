import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { gridsFromText, type Piece } from './pdfgrid.ts'
import type { Grid } from './sheet.ts'

/** Reads the text of a PDF with its place on the page. Loaded only when somebody imports a PDF. */
export async function readPdf(data: Uint8Array, name: string): Promise<Grid[]> {
  const { getDocument, GlobalWorkerOptions, Util } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data })
  try {
    const doc = await task.promise.catch((e: Error) => {
      throw new Error(e.name === 'PasswordException' ? 'This PDF has a password. Save a copy with no password, then try again.' : 'This PDF could not be opened. Export it again, then try again.')
    })
    const pages: Piece[][] = []
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p), view = page.getViewport({ scale: 1 })
      pages.push((await page.getTextContent()).items.flatMap((i) => {
        if (!('str' in i) || !i.str.trim()) return []
        const t: number[] = Util.transform(view.transform, i.transform)
        return Math.abs(t[1]) > Math.abs(t[0]) ? [] : [{ text: i.str, x: t[4], y: t[5], w: i.width, h: Math.hypot(t[2], t[3]) || i.height, rtl: i.dir === 'rtl' }]
      }))
    }
    if (!pages.some((p) => p.length)) throw new Error('This PDF is a scan or a photo, so there is no text to read. Export it from Google Sheets or Excel, or import the sheet itself.')
    return gridsFromText(pages, name)
  } finally { await task.destroy() }
}
