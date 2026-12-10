import { codeBlock, headingBlock, imageBlock, quoteBlock, textBlock } from './blocks'
import type { LayoutId } from './layouts'
import { slideFromLayout } from './ops'
import { sampleImages } from './sampleImages'
import type { Block, Deck } from './types'

const samples = (): [LayoutId, Block[]][] => [
  ['title', [headingBlock('Restoring the Kallio Point light'), textBlock('Field report, autumn season')]],
  [
    'side-by-side',
    [
      headingBlock('Why the light still matters'),
      textBlock(
        '- Small craft still navigate by it after dark\n- The tower anchors the island trail\n- Volunteers kept it running for 40 years',
      ),
      imageBlock(sampleImages.lighthouse, 'Lighthouse on a rocky islet at dusk'),
    ],
  ],
  ['one-area', [quoteBlock('The light was never the hard part. Getting people out here was.', 'Harbour master, Kallio Point')]],
  [
    'two-columns',
    [
      headingBlock('Before and after'),
      imageBlock(sampleImages.before, 'Weathered tower before restoration', 'March, before work started'),
      imageBlock(sampleImages.after, 'Freshly painted tower after restoration', 'September, after repainting'),
    ],
  ],
  [
    'heading-content',
    [
      headingBlock('What the first survey found'),
      textBlock(
        "The spring survey covered the tower, the keeper's house and the landing. Most of the structure was sound, but three problems needed work before the season.\n- The lantern glazing had cracked in two places and let water onto the lens table\n- Rust had spread under the gallery railing where the paint had failed\n- The landing steps had shifted after the winter storms and were unsafe at low tide\n- The old controller drew too much power for the new solar array\nWe fixed the glazing and the railing first, since both affected the light itself.",
      ),
    ],
  ],
  [
    'two-columns',
    [
      headingBlock('The new lamp controller'),
      codeBlock(
        'const pattern = [0.5, 1.5, 0.5, 4.5]\n\nfor (const [i, seconds] of pattern.entries()) {\n  lamp.set(i % 2 === 0)\n  await sleep(seconds)\n}',
      ),
      textBlock('Two flashes every seven seconds, same as the 1912 character.'),
    ],
  ],
  ['title-background', [headingBlock('Next season'), imageBlock(sampleImages.coast, 'Coastline seen from the tower')]],
  [
    'side-by-side',
    [
      headingBlock('Next season'),
      { ...textBlock('- Rebuild the landing steps\n- Open the tower to visitors on summer weekends'), reveal: true },
      imageBlock(sampleImages.coast, 'Coastline seen from the tower'),
    ],
  ],
]

export const sampleDeck = (): Deck => ({
  title: 'Kallio Point light',
  theme: 'clear',
  slides: samples().map(([layout, blocks]) => slideFromLayout(layout, blocks)),
  shelf: [],
})
