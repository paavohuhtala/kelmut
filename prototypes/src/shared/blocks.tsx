import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type Ref } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useAssetUrl } from './assets'
import { RichEditor, useRichSource } from './RichEditor'
import { renderRich, type RichDoc, type RichKind } from './richText'
import type { Block } from './types'

type EditableProps = {
  as?: ElementType
  value: string
  editable: boolean
  className?: string
  placeholder?: string
  onCommit: (value: string) => void
}

/** Plain text fields: captions, attributions and code. */
function Editable({ as: Tag = 'div', value, editable, className, placeholder, onCommit }: EditableProps) {
  if (!editable) return <Tag className={className}>{value}</Tag>
  return (
    <Tag
      className={[className, 'editable', value ? '' : 'is-empty'].join(' ')}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      tabIndex={-1}
      data-placeholder={placeholder}
      // The value only commits on blur, so the placeholder follows the live text instead.
      onInput={(e: React.FormEvent<HTMLElement>) => e.currentTarget.classList.toggle('is-empty', !e.currentTarget.textContent)}
      onBlur={(e: React.FocusEvent<HTMLElement>) => {
        const next = e.currentTarget.innerText.replace(/\n$/, '')
        if (next !== value) onCommit(next)
      }}
      onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
        if (e.key === 'Escape') e.currentTarget.blur()
        e.stopPropagation()
      }}
    >
      {value}
    </Tag>
  )
}

const FIT_STEPS = 2

/**
 * Steps text down the theme's type scale until it fits its area, then reports overflow. Areas never grow to fit text,
 * so this is the only response to too much content.
 */
function useTextFit(content: unknown) {
  const ref = useRef<HTMLElement>(null)
  const [overflow, setOverflow] = useState(false)
  const fit = useCallback(() => {
    const el = ref.current
    const box = el?.closest<HTMLElement>('.slot')
    // Measuring a slide the browser is skipping (an off-screen thumbnail) would force its layout. It fits once shown.
    if (!el || !box || !el.checkVisibility({ contentVisibilityAuto: true })) return
    let step = 0
    for (; step <= FIT_STEPS; step++) {
      el.dataset.fit = String(step)
      if (el.scrollHeight <= box.clientHeight + 1 && el.scrollWidth <= box.clientWidth + 1) break
    }
    setOverflow(step > FIT_STEPS)
  }, [])
  useLayoutEffect(fit, [content, fit])
  useEffect(() => {
    const box = ref.current?.closest('.slot')
    if (!box) return
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    document.fonts.ready.then(fit)
    const frame = box.closest('.slide-frame')
    const onShown = (e: Event) => !(e as ContentVisibilityAutoStateChangeEvent).skipped && fit()
    frame?.addEventListener('contentvisibilityautostatechange', onShown)
    return () => {
      observer.disconnect()
      frame?.removeEventListener('contentvisibilityautostatechange', onShown)
    }
  }, [fit])
  return { ref, overflow, fit }
}

function AssetImage({ src, ...props }: { src: string; alt: string; style: CSSProperties }) {
  const url = useAssetUrl(src)
  return url ? <img src={url} draggable={false} {...props} /> : <div className="image-loading" />
}

const FitWarning = () => (
  <span className="fit-warning">
    <TriangleAlert size={12} strokeWidth={2} aria-hidden />
    Text doesn't fit
  </span>
)

type BlockViewProps = {
  block: Block
  editable: boolean
  emphasis?: boolean
  subheading?: boolean
  onChange: (block: Block) => void
}

export function BlockView({ block, editable, emphasis, subheading, onChange }: BlockViewProps) {
  const fitContent = block.kind === 'image' ? null : block.kind === 'code' ? block.code : block.content
  const { ref, overflow, fit } = useTextFit(fitContent)
  const warning = editable && overflow && <FitWarning />
  const source = useRichSource()
  const fragment = editable ? source?.fragment(block.id) : undefined
  const rich = (kind: RichKind, as: ElementType, className: string, placeholder: string, doc: RichDoc) =>
    fragment && source ? (
      <RichEditor key={block.id} fragment={fragment} undoManager={source.undoManager} kind={kind} as={as} className={className} placeholder={placeholder} onInput={fit} />
    ) : (
      <Static as={as} className={className}>
        {renderRich(doc)}
      </Static>
    )

  switch (block.kind) {
    case 'heading':
      return (
        <Fitted ref={ref} warning={warning}>
          {rich('line', subheading ? 'h3' : emphasis ? 'h1' : 'h2', 'b-heading', 'Heading', block.content)}
        </Fitted>
      )
    case 'text':
      return (
        <Fitted ref={ref} warning={warning}>
          {rich('flow', 'div', 'b-text', 'Text', block.content)}
        </Fitted>
      )
    case 'image':
      return (
        <figure className="b-image">
          <AssetImage src={block.src} alt={block.alt} style={{ objectFit: block.fit ?? 'cover', objectPosition: block.anchor ?? 'center center' }} />
          {block.caption !== undefined && (
            <Editable
              as="figcaption"
              value={block.caption}
              editable={editable}
              placeholder="Caption"
              onCommit={(caption) => onChange({ ...block, caption })}
            />
          )}
        </figure>
      )
    case 'quote':
      return (
        <Fitted ref={ref} warning={warning}>
          <blockquote className="b-quote">
            {rich('line', 'div', 'b-quote-text', 'Quote', block.content)}
            <Editable
              as="footer"
              value={block.attribution}
              editable={editable}
              placeholder="Attribution"
              onCommit={(attribution) => onChange({ ...block, attribution })}
            />
          </blockquote>
        </Fitted>
      )
    case 'code':
      return (
        <Fitted ref={ref} warning={warning} className="b-code-fit">
          <Editable as="pre" className="b-code" value={block.code} editable={editable} placeholder="Code" onCommit={(code) => onChange({ ...block, code })} />
        </Fitted>
      )
  }
}

const Static = ({ as: Tag, className, children }: { as: ElementType; className: string; children: ReactNode }) => <Tag className={className}>{children}</Tag>

/** The element whose size is measured against its area and that carries the fit step for the theme's type scale. */
function Fitted({ ref, warning, className, children }: { ref: Ref<HTMLElement>; warning: ReactNode; className?: string; children: ReactNode }) {
  return (
    <>
      <div ref={ref as Ref<HTMLDivElement>} className={['fit', className ?? ''].join(' ')}>
        {children}
      </div>
      {warning}
    </>
  )
}
