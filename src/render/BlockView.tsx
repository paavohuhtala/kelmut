import { useState, type CSSProperties, type ElementType, type ReactNode, type Ref } from 'react'
import { cropOf, withCrop, type Crop } from '../model/crop'
import { TriangleAlert } from 'lucide-react'
import { isRich, richKindOf, type Block, type RichBlock } from '../model/types'
import { useAssetUrl } from '../storage/assets'
import { RichEditor } from '../text/RichEditor'
import { useEditing } from './editing'
import { PlainField } from './PlainField'
import { RichText } from './RichText'
import type { RenderMode } from './Slide'
import { ImageCropper } from './ImageCropper'
import { useTextFit } from './useTextFit'

type Props = { block: Block; mode: RenderMode; slotId: string; emphasis?: boolean; subheading?: boolean }

export function BlockView(props: Props) {
  return props.mode === 'edit' ? <EditableBlock {...props} /> : <BlockContent {...props} />
}

const placeholders: Record<RichBlock['kind'], string> = { heading: 'Heading', text: 'Text', quote: 'Quote' }

/** In edit mode, rich text binds to the block's live text and plain fields save through the editor. */
function EditableBlock(props: Props) {
  const { fragment, undoManager, updateBlock, croppingSlotId, endCrop } = useEditing()
  const { block, slotId } = props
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
      cropper={() =>
        block.kind === 'image' && croppingSlotId === slotId ? (
          <ImageCropper
            block={block}
            onCommit={(crop) => {
              if (JSON.stringify(crop) !== JSON.stringify(cropOf(block))) updateBlock(withCrop(block, crop))
            }}
            onDone={endCrop}
          />
        ) : null
      }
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
  /** Replaces an image with its crop editor while it is being cropped. Returns null otherwise. */
  cropper?: () => ReactNode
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

function BlockContent({ block, emphasis, subheading, rich, plain, overflowWarning, cropper }: Props & Slots) {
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
          <div className="b-image-frame">{cropper?.() ?? <CroppedImage src={block.src} alt={block.alt} crop={cropOf(block)} />}</div>
          {block.caption !== undefined &&
            plainText('figcaption', block.caption, undefined, 'Caption', (caption) => ({ ...block, caption }))}
        </figure>
      )
  }
}

// Proportions by image, kept once known so the next slide showing an image crops it right from its first render.
const knownRatios = new Map<string, number>()

/** An image in its crop. Its proportions come from the picture itself, so they are known once it loads. */
export function CroppedImage({ src, alt, crop, ref }: { src: string; alt: string; crop: Crop; ref?: Ref<HTMLImageElement> }) {
  const url = useAssetUrl(src)
  const [measured, setMeasured] = useState<{ src: string; ratio: number }>()
  const ratio = measured?.src === src ? measured.ratio : knownRatios.get(src)
  const measure = (img: HTMLImageElement) => {
    if (!img.naturalWidth || !img.naturalHeight) return
    const next = img.naturalWidth / img.naturalHeight
    knownRatios.set(src, next)
    if (next !== ratio) setMeasured({ src, ratio: next })
  }
  if (!url) return <div className="image-loading" />
  const style = { '--x': crop.x, '--y': crop.y, '--zoom': crop.zoom, ...(ratio && { '--ratio': ratio }) } as CSSProperties
  return (
    <img
      ref={(img) => {
        if (img?.complete) measure(img)
        if (typeof ref === 'function') ref(img)
        else if (ref) ref.current = img
      }}
      src={url}
      alt={alt}
      style={style}
      draggable={false}
      onLoad={(e) => measure(e.currentTarget)}
    />
  )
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
