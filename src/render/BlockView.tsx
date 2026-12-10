import type { CSSProperties, ReactNode, Ref } from 'react'
import type { Block } from '../model/types'
import { useAssetUrl } from '../storage/assets'
import { RichText } from './RichText'
import type { RenderMode } from './Slide'
import { useTextFit } from './useTextFit'

type Props = { block: Block; mode: RenderMode; emphasis?: boolean; subheading?: boolean }

export function BlockView({ block, emphasis, subheading }: Props) {
  const { ref, overflow } = useTextFit(block.kind === 'image' ? null : block.kind === 'code' ? block.code : block.content)

  switch (block.kind) {
    case 'heading': {
      const Tag = subheading ? 'h3' : emphasis ? 'h1' : 'h2'
      return (
        <Fitted ref={ref} overflow={overflow}>
          <Tag className="b-heading">
            <RichText doc={block.content} />
          </Tag>
        </Fitted>
      )
    }
    case 'text':
      return (
        <Fitted ref={ref} overflow={overflow}>
          <div className="b-text">
            <RichText doc={block.content} />
          </div>
        </Fitted>
      )
    case 'quote':
      return (
        <Fitted ref={ref} overflow={overflow}>
          <blockquote className="b-quote">
            <div className="b-quote-text">
              <RichText doc={block.content} />
            </div>
            {block.attribution && <footer>{block.attribution}</footer>}
          </blockquote>
        </Fitted>
      )
    case 'code':
      return (
        <Fitted ref={ref} overflow={overflow} className="b-code-fit">
          <pre className="b-code">{block.code}</pre>
        </Fitted>
      )
    case 'image':
      return (
        <figure className="b-image">
          <AssetImage
            src={block.src}
            alt={block.alt}
            style={{ objectFit: block.fit ?? 'cover', objectPosition: block.anchor ?? 'center center' }}
          />
          {block.caption !== undefined && <figcaption>{block.caption}</figcaption>}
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
