import type { CSSProperties, ElementType, ReactNode, Ref } from 'react'
import { TriangleAlert } from 'lucide-react'
import { isRich, richKindOf, type Block, type RichBlock } from '../model/types'
import { useAssetUrl } from '../storage/assets'
import { RichEditor } from '../text/RichEditor'
import { useEditing } from './editing'
import { PlainField } from './PlainField'
import { RichText } from './RichText'
import type { RenderMode } from './Slide'
import { useTextFit } from './useTextFit'

type Props = { block: Block; mode: RenderMode; emphasis?: boolean; subheading?: boolean }

export function BlockView(props: Props) {
  return props.mode === 'edit' ? <EditableBlock {...props} /> : <BlockContent {...props} />
}

const placeholders: Record<RichBlock['kind'], string> = { heading: 'Heading', text: 'Text', quote: 'Quote' }

/** In edit mode, rich text binds to the block's live text and plain fields save through the editor. */
function EditableBlock(props: Props) {
  const { fragment, undoManager, updateBlock } = useEditing()
  const { block } = props
  const overflowWarning = () =>
    block.kind !== 'image' && (
      <output className="fit-warning">
        <TriangleAlert size={14} strokeWidth={2} aria-hidden />
        Text doesn't fit
        {!block.shrinkToFit && (
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              updateBlock({ ...block, shrinkToFit: true })
            }}
          >
            Shrink to fit
          </button>
        )}
      </output>
    )
  const shared = isRich(block) ? fragment(block.id) : undefined
  return (
    <BlockContent
      {...props}
      rich={(as, className, refit) =>
        shared && isRich(block) ? (
          <RichEditor
            key={block.id}
            fragment={shared}
            undoManager={undoManager}
            kind={richKindOf(block.kind)}
            as={as}
            className={className}
            placeholder={placeholders[block.kind]}
            onInput={refit}
          />
        ) : null
      }
      overflowWarning={overflowWarning}
      plain={(as, value, className, placeholder, onCommit) => (
        <PlainField
          as={as}
          value={value}
          className={className}
          placeholder={placeholder}
          onCommit={(next) => updateBlock(onCommit(next))}
        />
      )}
    />
  )
}

type Slots = {
  /** Shown over text that doesn't fit its area. */
  overflowWarning?: () => ReactNode
  /** Replaces static rich text with an editor. Returns null to keep the static text. */
  rich?: (as: ElementType, className: string, refit: () => void) => ReactNode
  /** Replaces a plain text value with an editable field. `onCommit` returns the changed block. */
  plain?: (
    as: ElementType,
    value: string,
    className: string | undefined,
    placeholder: string,
    onCommit: (value: string) => Block,
  ) => ReactNode
}

function BlockContent({ block, emphasis, subheading, rich, plain, overflowWarning }: Props & Slots) {
  const { ref, overflow, fit } = useTextFit(
    block.kind === 'image' ? null : block.kind === 'code' ? block.code : block.content,
    block.kind !== 'image' && !!block.shrinkToFit,
  )
  const warning = overflow && overflowWarning?.()
  const richText = (as: ElementType, className: string) => {
    const editor = isRich(block) && rich?.(as, className, fit)
    if (editor) return editor
    const Tag = as
    return <Tag className={className}>{isRich(block) && <RichText doc={block.content} />}</Tag>
  }
  const plainText = (
    as: ElementType,
    value: string,
    className: string | undefined,
    placeholder: string,
    onCommit: (value: string) => Block,
  ) => {
    if (plain) return plain(as, value, className, placeholder, onCommit)
    const Tag = as
    return value ? <Tag className={className}>{value}</Tag> : null
  }

  switch (block.kind) {
    case 'heading':
      return (
        <>
          <Fitted ref={ref} overflow={overflow}>
            {richText(subheading ? 'h3' : emphasis ? 'h1' : 'h2', 'b-heading')}
          </Fitted>
          {warning}
        </>
      )
    case 'text':
      return (
        <>
          <Fitted ref={ref} overflow={overflow}>
            {richText('div', 'b-text')}
          </Fitted>
          {warning}
        </>
      )
    case 'quote':
      return (
        <>
          <Fitted ref={ref} overflow={overflow}>
            <blockquote className="b-quote">
              {richText('div', 'b-quote-text')}
              {plainText('footer', block.attribution, undefined, 'Attribution', (attribution) => ({ ...block, attribution }))}
            </blockquote>
          </Fitted>
          {warning}
        </>
      )
    case 'code':
      return (
        <>
          <Fitted ref={ref} overflow={overflow} className="b-code-fit">
            {plainText('pre', block.code, 'b-code', 'Code', (code) => ({ ...block, code }))}
          </Fitted>
          {warning}
        </>
      )
    case 'image':
      return (
        <figure className="b-image">
          <AssetImage
            src={block.src}
            alt={block.alt}
            style={{ objectFit: block.fit ?? 'cover', objectPosition: block.anchor ?? 'center center' }}
          />
          {block.caption !== undefined &&
            plainText('figcaption', block.caption, undefined, 'Caption', (caption) => ({ ...block, caption }))}
        </figure>
      )
  }
}

function AssetImage({ src, alt, style }: { src: string; alt: string; style: CSSProperties }) {
  const url = useAssetUrl(src)
  return url ? <img src={url} alt={alt} style={style} draggable={false} /> : <div className="image-loading" />
}

/** The element measured against its area. It carries the fit step for the theme's type scale. */
function Fitted({
  ref,
  overflow,
  className,
  children,
}: {
  ref: Ref<HTMLDivElement>
  overflow: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div ref={ref} className={className ? `fit ${className}` : 'fit'} data-overflow={overflow || undefined}>
      {children}
    </div>
  )
}
