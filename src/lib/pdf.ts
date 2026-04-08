import type { SourceAsset } from './models.ts'

interface PdfModule {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument: (source: { data: ArrayBuffer }) => {
    promise: Promise<{
      numPages: number
      getPage: (pageNumber: number) => Promise<{
        getViewport: (input: { scale: number }) => { width: number; height: number }
        render: (input: {
          canvasContext: CanvasRenderingContext2D
          viewport: { width: number; height: number }
        }) => { promise: Promise<void> }
      }>
    }>
  }
}

let pdfModulePromise: Promise<PdfModule> | null = null

async function getPdfModule() {
  if (!pdfModulePromise) {
    pdfModulePromise = import('pdfjs-dist') as unknown as Promise<PdfModule>
  }

  const pdfjs = await pdfModulePromise
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()

  return pdfjs
}

export async function renderPdfFirstPage(file: File) {
  const pdfjs = await getPdfModule()
  const arrayBuffer = await file.arrayBuffer()
  const pdfDocument = await pdfjs.getDocument({ data: arrayBuffer }).promise
  const page = await pdfDocument.getPage(1)
  const viewport = page.getViewport({ scale: 2 })
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Не удалось инициализировать canvas для PDF.')
  }

  canvas.width = viewport.width
  canvas.height = viewport.height
  await page.render({ canvasContext: context, viewport }).promise

  return {
    id: `source-${Date.now()}`,
    fileName: file.name,
    kind: 'pdf',
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
    pageCount: pdfDocument.numPages,
    note: pdfDocument.numPages > 1 ? `Сейчас рендерится первая страница из ${pdfDocument.numPages}.` : undefined,
  } satisfies SourceAsset
}
