import type { ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'

type Option<T extends string> = { id: T; name: string; preview: ReactNode; incompatible?: boolean }

type Props<T extends string> = { options: Option<T>[]; current: T | null; onPick: (id: T) => void; onPreview?: (id: T | null) => void }

export function TemplatePicker<T extends string>({ options, current, onPick, onPreview }: Props<T>) {
  return (
    <div className="template-picker" role="radiogroup" onPointerLeave={() => onPreview?.(null)} onBlur={() => onPreview?.(null)}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === current}
          aria-description={o.incompatible ? "Some content won't fit" : undefined}
          title={o.incompatible ? "Some content won't fit" : undefined}
          className={`template-option${o.incompatible ? ' is-incompatible' : ''}`}
          onClick={() => onPick(o.id)}
          onPointerEnter={() => onPreview?.(o.id)}
          onFocus={() => onPreview?.(o.id)}
        >
          <span className="template-preview" inert>
            {o.preview}
            {o.incompatible && (
              <span className="template-warning">
                <TriangleAlert size={12} strokeWidth={2} />
              </span>
            )}
          </span>
          <span className="template-name">{o.name}</span>
        </button>
      ))}
    </div>
  )
}
