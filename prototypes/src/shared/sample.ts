import { newId } from './ids'
import { sampleImages } from './images'
import { richFromPlain } from './richText'
import type { LayoutId } from './templateTrees'
import type { Block } from './types'

export type SampleSlide = { layout: LayoutId; blocks: Block[] }

const heading = (text: string): Block => ({ id: newId('b'), kind: 'heading', content: richFromPlain(text, 'line') })
const text = (value: string): Block => ({ id: newId('b'), kind: 'text', content: richFromPlain(value, 'flow') })
const image = (src: string, alt: string, caption?: string): Block => ({ id: newId('b'), kind: 'image', src, alt, caption })

export const sampleDeck = (): SampleSlide[] => [
  {
    layout: 'title',
    blocks: [heading('Restoring the Kallio Point light'), text('Field report, autumn season')],
  },
  {
    layout: 'side-by-side',
    blocks: [
      heading('Why the light still matters'),
      text('- Small craft still navigate by it after dark\n- The tower anchors the island trail\n- Volunteers kept it running for 40 years'),
      image(sampleImages.lighthouse, 'Lighthouse on a rocky islet at dusk'),
    ],
  },
  {
    layout: 'one-area',
    blocks: [
      {
        id: newId('b'),
        kind: 'quote',
        content: richFromPlain('The light was never the hard part. Getting people out here was.', 'line'),
        attribution: 'Harbour master, Kallio Point',
      },
    ],
  },
  {
    layout: 'two-columns',
    blocks: [
      heading('Before and after'),
      image(sampleImages.before, 'Weathered tower before restoration', 'March, before work started'),
      image(sampleImages.after, 'Freshly painted tower after restoration', 'September, after repainting'),
    ],
  },
  {
    layout: 'heading-content',
    blocks: [
      heading('What the first survey found'),
      text(
        'The spring survey covered the tower, the keeper\'s house and the landing. Most of the structure was sound, but three problems needed work before the season.\n- The lantern glazing had cracked in two places and let water onto the lens table\n- Rust had spread under the gallery railing where the paint had failed\n- The landing steps had shifted after the winter storms and were unsafe at low tide\n- The old controller drew too much power for the new solar array\nWe fixed the glazing and the railing first, since both affected the light itself.',
      ),
    ],
  },
  {
    layout: 'two-columns',
    blocks: [
      heading('The new lamp controller'),
      {
        id: newId('b'),
        kind: 'code',
        code: 'const pattern = [0.5, 1.5, 0.5, 4.5]\n\nfor (const [i, seconds] of pattern.entries()) {\n  lamp.set(i % 2 === 0)\n  await sleep(seconds)\n}',
      },
      text('Two flashes every seven seconds, same as the 1912 character.'),
    ],
  },
  {
    layout: 'title-background',
    blocks: [heading('Next season'), image(sampleImages.coast, 'Coastline seen from the tower')],
  },
]
