import type { ImageVariant, SourceAsset } from './models.ts'
import { renderPdfFirstPage } from './pdf.ts'

interface PreprocessOptions {
  rotationDegrees: number
}

async function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл.'))
    reader.readAsDataURL(file)
  })
}

async function loadImage(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Не удалось декодировать изображение.'))
    image.src = dataUrl
  })
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function drawNormalizedCanvas(image: HTMLImageElement, rotationDegrees: number) {
  const maxEdge = 2200
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
  const scaledWidth = Math.max(1, Math.round(image.width * scale))
  const scaledHeight = Math.max(1, Math.round(image.height * scale))
  const radians = (rotationDegrees * Math.PI) / 180
  const sin = Math.abs(Math.sin(radians))
  const cos = Math.abs(Math.cos(radians))
  const outputWidth = Math.max(1, Math.round(scaledWidth * cos + scaledHeight * sin + 24))
  const outputHeight = Math.max(1, Math.round(scaledWidth * sin + scaledHeight * cos + 24))
  const canvas = createCanvas(outputWidth, outputHeight)
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Не удалось создать canvas.')
  }

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate(radians)
  context.drawImage(image, -scaledWidth / 2, -scaledHeight / 2, scaledWidth, scaledHeight)

  return canvas
}

function canvasToImageData(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas context is unavailable.')
  }

  return context.getImageData(0, 0, canvas.width, canvas.height)
}

function grayscaleAndStretch(canvas: HTMLCanvasElement) {
  const imageData = canvasToImageData(canvas)
  const data = imageData.data
  let min = 255
  let max = 0

  for (let index = 0; index < data.length; index += 4) {
    const gray = Math.round(data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114)
    data[index] = gray
    data[index + 1] = gray
    data[index + 2] = gray
    min = Math.min(min, gray)
    max = Math.max(max, gray)
  }

  const range = Math.max(max - min, 1)
  for (let index = 0; index < data.length; index += 4) {
    const stretched = Math.round(((data[index] - min) / range) * 255)
    data[index] = stretched
    data[index + 1] = stretched
    data[index + 2] = stretched
    data[index + 3] = 255
  }

  return imageData
}

function makeCanvasFromPixels(width: number, height: number, pixels: Uint8ClampedArray) {
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas context is unavailable.')
  }

  context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  return canvas
}

function applyOtsu(imageData: ImageData) {
  const histogram = new Array<number>(256).fill(0)
  const data = imageData.data

  for (let index = 0; index < data.length; index += 4) {
    histogram[data[index]] += 1
  }

  const total = imageData.width * imageData.height
  let sum = 0

  for (let index = 0; index < histogram.length; index += 1) {
    sum += index * histogram[index]
  }

  let sumBackground = 0
  let weightBackground = 0
  let bestVariance = 0
  let threshold = 0

  for (let index = 0; index < histogram.length; index += 1) {
    weightBackground += histogram[index]
    if (!weightBackground) {
      continue
    }

    const weightForeground = total - weightBackground
    if (!weightForeground) {
      break
    }

    sumBackground += index * histogram[index]
    const meanBackground = sumBackground / weightBackground
    const meanForeground = (sum - sumBackground) / weightForeground
    const variance = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2

    if (variance > bestVariance) {
      bestVariance = variance
      threshold = index
    }
  }

  const output = new Uint8ClampedArray(data.length)
  for (let index = 0; index < data.length; index += 4) {
    const value = data[index] > threshold ? 255 : 0
    output[index] = value
    output[index + 1] = value
    output[index + 2] = value
    output[index + 3] = 255
  }

  return output
}

function applyAdaptiveThreshold(imageData: ImageData) {
  const width = imageData.width
  const height = imageData.height
  const integral = new Uint32Array((width + 1) * (height + 1))
  const output = new Uint8ClampedArray(imageData.data.length)
  const radius = 10
  const correction = 12

  for (let row = 1; row <= height; row += 1) {
    let rowSum = 0

    for (let column = 1; column <= width; column += 1) {
      const gray = imageData.data[((row - 1) * width + (column - 1)) * 4]
      rowSum += gray
      integral[row * (width + 1) + column] = integral[(row - 1) * (width + 1) + column] + rowSum
    }
  }

  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const left = Math.max(0, column - radius)
      const top = Math.max(0, row - radius)
      const right = Math.min(width - 1, column + radius)
      const bottom = Math.min(height - 1, row + radius)
      const count = (right - left + 1) * (bottom - top + 1)
      const sum =
        integral[(bottom + 1) * (width + 1) + (right + 1)] -
        integral[top * (width + 1) + (right + 1)] -
        integral[(bottom + 1) * (width + 1) + left] +
        integral[top * (width + 1) + left]

      const mean = sum / count
      const gray = imageData.data[(row * width + column) * 4]
      const value = gray > mean - correction ? 255 : 0
      const offset = (row * width + column) * 4
      output[offset] = value
      output[offset + 1] = value
      output[offset + 2] = value
      output[offset + 3] = 255
    }
  }

  return output
}

export async function loadSourceAsset(file: File, options: PreprocessOptions) {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return renderPdfFirstPage(file)
  }

  const dataUrl = await fileToDataUrl(file)
  const image = await loadImage(dataUrl)
  const canvas = drawNormalizedCanvas(image, options.rotationDegrees)

  return {
    id: `source-${Date.now()}`,
    fileName: file.name,
    kind: 'image',
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
    pageCount: 1,
  } satisfies SourceAsset
}

export async function buildVariants(source: SourceAsset, options: PreprocessOptions) {
  const image = await loadImage(source.dataUrl)
  const baseCanvas = drawNormalizedCanvas(image, options.rotationDegrees)
  const grayscale = grayscaleAndStretch(baseCanvas)
  const balancedCanvas = makeCanvasFromPixels(baseCanvas.width, baseCanvas.height, grayscale.data)
  const otsuCanvas = makeCanvasFromPixels(baseCanvas.width, baseCanvas.height, applyOtsu(grayscale))
  const adaptiveCanvas = makeCanvasFromPixels(baseCanvas.width, baseCanvas.height, applyAdaptiveThreshold(grayscale))

  return [
    {
      id: 'balanced',
      label: 'Balanced Grayscale',
      summary: 'Нормализованный grayscale с авторастяжкой контраста.',
      dataUrl: balancedCanvas.toDataURL('image/png'),
      width: balancedCanvas.width,
      height: balancedCanvas.height,
    },
    {
      id: 'otsu',
      label: 'Otsu Threshold',
      summary: 'Глобальная бинаризация для ровно освещённых страниц.',
      dataUrl: otsuCanvas.toDataURL('image/png'),
      width: otsuCanvas.width,
      height: otsuCanvas.height,
    },
    {
      id: 'adaptive',
      label: 'Adaptive Threshold',
      summary: 'Локальная бинаризация для теней, жёлтой бумаги и неравномерного света.',
      dataUrl: adaptiveCanvas.toDataURL('image/png'),
      width: adaptiveCanvas.width,
      height: adaptiveCanvas.height,
    },
  ] satisfies ImageVariant[]
}
