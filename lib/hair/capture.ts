const HEIGHT = 1600
const RATIO = 3 / 4

// Every photo is the same upright 3:4 crop, so weeks line up side by side.
// Drawing to a canvas also drops EXIF, including location. If that fails, throw:
// never fall back to the original file, which may carry GPS.
export async function toHairJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const w = Math.min(width, height * RATIO)
  const h = w / RATIO
  const outH = Math.round(Math.min(HEIGHT, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(outH * RATIO)
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas')
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
  if (!blob) throw new Error('Could not encode photo')
  return blob
}

export async function fileToHairJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    return await toHairJpeg(bitmap, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}
