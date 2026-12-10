import { putAsset } from '../../shared/assets'
import { richFromPlain } from '../../shared/richText'
import { sampleDeck } from '../../shared/sample'
import type { Block } from '../../shared/types'
import { deckFromSample, type Deck } from './model'

/** A large deck for performance testing. Open with ?perf (and ?perf&reset to regenerate). */
export const perfParams = () => {
  const params = new URLSearchParams(location.search)
  return params.has('perf') ? { slides: Number(params.get('slides')) || 300, images: Number(params.get('images')) || 60 } : null
}

let seed = 1
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

/** A photo-sized JPEG. The noise keeps it from compressing far below a real photo. */
async function photo(index: number) {
  const canvas = new OffscreenCanvas(1920, 1080)
  const ctx = canvas.getContext('2d')!
  const hue = (index * 47) % 360
  const sky = ctx.createLinearGradient(0, 0, 0, 1080)
  sky.addColorStop(0, `hsl(${hue} 40% 80%)`)
  sky.addColorStop(1, `hsl(${(hue + 30) % 360} 30% 55%)`)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 1920, 1080)
  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = `hsl(${(hue + 180) % 360} 25% ${50 - layer * 10}%)`
    ctx.beginPath()
    ctx.moveTo(0, 1080)
    for (let x = 0; x <= 1920; x += 160) ctx.lineTo(x, 450 + layer * 150 + random() * 160)
    ctx.lineTo(1920, 1080)
    ctx.fill()
  }
  const pixels = ctx.getImageData(0, 0, 1920, 1080)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (random() - 0.5) * 18
    pixels.data[i] += n
    pixels.data[i + 1] += n
    pixels.data[i + 2] += n
  }
  ctx.putImageData(pixels, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
  return putAsset(blob)
}

export async function perfDeck(slideCount: number, imageCount: number): Promise<Deck> {
  seed = 1
  const photos: string[] = []
  for (let i = 0; i < imageCount; i++) photos.push(await photo(i))
  let used = 0
  const samples = []
  while (samples.length < slideCount) {
    for (const sample of sampleDeck()) {
      const n = samples.length + 1
      const blocks = sample.blocks.map((block): Block => {
        if (block.kind === 'image') return { ...block, src: photos[used++ % photos.length], alt: `Photo ${(used % photos.length) + 1}` }
        if (block.kind === 'heading') return { ...block, content: richFromPlain(`Slide ${n}`, 'line') }
        return block
      })
      samples.push({ ...sample, blocks })
      if (samples.length === slideCount) break
    }
  }
  const deck = deckFromSample(samples)
  return { ...deck, slides: deck.slides.map((s, i) => ({ ...s, notes: `Speaker notes for slide ${i + 1}. Mention the survey dates and who joined.` })) }
}
