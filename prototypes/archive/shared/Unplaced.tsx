import { blockKindLabel, blockSummary, type Block } from './types'

const summary = (b: Block) => (b.kind === 'image' ? b.alt || 'Image' : blockSummary(b))

type Props = { blocks: Block[]; canPlace: (b: Block) => boolean; onPlace: (b: Block) => void }

export function Unplaced({ blocks, canPlace, onPlace }: Props) {
  return (
    <ul className="unplaced">
      {blocks.map((b) => (
        <li key={b.id}>
          <button type="button" disabled={!canPlace(b)} onClick={() => onPlace(b)}>
            <span className="unplaced-kind">{blockKindLabel[b.kind]}</span>
            <span className="unplaced-text">{summary(b)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
