import type { ReactNode } from 'react'
import type { RichDoc, RichMark, RichNode } from '../text/richDoc'

const markWrappers: Record<string, (children: ReactNode, mark: RichMark, key: number) => ReactNode> = {
  strong: (c, _, k) => <strong key={k}>{c}</strong>,
  em: (c, _, k) => <em key={k}>{c}</em>,
  code: (c, _, k) => <code key={k}>{c}</code>,
  link: (c, m, k) => (
    <a key={k} href={String(m.attrs?.href ?? '')} rel="noopener noreferrer">
      {c}
    </a>
  ),
}

const tags: Record<string, 'p' | 'ul' | 'ol' | 'li'> = { paragraph: 'p', bullet_list: 'ul', ordered_list: 'ol', list_item: 'li' }

function renderNode(node: RichNode, key: number): ReactNode {
  if (node.type === 'text')
    return (node.marks ?? []).reduceRight<ReactNode>((acc, m) => markWrappers[m.type]?.(acc, m, key) ?? acc, node.text)
  if (node.type === 'hard_break') return <br key={key} />
  const children = (node.content ?? []).map(renderNode)
  if (node.type === 'ordered_list') {
    const order = Number(node.attrs?.order ?? 1)
    return (
      <ol key={key} start={order === 1 ? undefined : order}>
        {children}
      </ol>
    )
  }
  const Tag = tags[node.type] ?? 'div'
  return <Tag key={key}>{children}</Tag>
}

/** Static rich text, with the same DOM as the editor so fitting measures the same either way. */
export const RichText = ({ doc }: { doc: RichDoc }) => (doc.content ?? []).map(renderNode)
