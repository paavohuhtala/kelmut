import { EditorState } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import type { Node as PMNode } from 'prosemirror-model'
import { pasteProps } from './paste'
import { schemaFor, type RichKind } from './richText'

/**
 * Clipboard HTML as the apps produce it, trimmed to the parts that matter. Run from the console:
 * (await import('/src/shared/pasteFixtures.ts')).report()
 */
export const fixtures: Record<string, string> = {
  word: `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body lang=EN-US><!--StartFragment-->
<h1>Survey results<o:p></o:p></h1>
<p class=MsoNormal>The tower needs <b>three</b> repairs before <i>winter</i>.<o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>Replace the glazing<o:p></o:p></p>
<p class=MsoListParagraphCxSpMiddle style='margin-left:72.0pt;text-indent:-18.0pt;mso-list:l0 level2 lfo1'><![if !supportLists]><span style='font-family:"Courier New"'><span style='mso-list:Ignore'>o<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span></span><![endif]>Order glass in May<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>Repaint the <b>railing</b><o:p></o:p></p>
<p class=MsoNormal><o:p>&nbsp;</o:p></p>
<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l1 level1 lfo2'><![if !supportLists]><span><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>Book the boat<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='text-indent:-18.0pt;mso-list:l1 level1 lfo2'><![if !supportLists]><span><span style='mso-list:Ignore'>2.<span>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>Pack the tools<o:p></o:p></p>
<p class=MsoNormal><a href="https://example.com/report">Full report</a><o:p></o:p></p>
<!--EndFragment--></body></html>`,

  wordOnline: `<div class="OutlineElement Ltr"><p class="Paragraph" paraid="1"><span class="TextRun"><span class="NormalTextRun">The tower needs </span></span><span class="TextRun" style="font-weight:bold"><span class="NormalTextRun">three</span></span><span class="TextRun"><span class="NormalTextRun"> repairs.</span></span></p></div>
<div class="ListContainerWrapper"><ul role="list" class="BulletListStyle1"><li data-aria-level="1" role="listitem" class="OutlineElement"><p class="Paragraph"><span class="TextRun"><span class="NormalTextRun">Replace the glazing</span></span></p></li></ul></div>
<div class="ListContainerWrapper"><ul role="list" class="BulletListStyle2"><li data-aria-level="2" role="listitem" class="OutlineElement"><p class="Paragraph"><span class="TextRun"><span class="NormalTextRun">Order glass in May</span></span></p></li></ul></div>
<div class="ListContainerWrapper"><ul role="list" class="BulletListStyle1"><li data-aria-level="1" role="listitem" class="OutlineElement"><p class="Paragraph"><span class="TextRun"><span class="NormalTextRun">Repaint the railing</span></span></p></li></ul></div>`,

  googleDocs: `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-6a1c2f3e-7fff-1234"><h1 dir="ltr" style="line-height:1.38;margin-top:20pt"><span style="font-size:20pt;font-family:Arial;font-weight:400;">Survey results</span></h1><p dir="ltr" style="line-height:1.38"><span style="font-size:11pt;font-weight:400;">The tower needs </span><span style="font-size:11pt;font-weight:700;">three</span><span style="font-size:11pt;font-weight:400;"> repairs before </span><span style="font-size:11pt;font-weight:400;font-style:italic;">winter</span><span style="font-size:11pt;font-weight:400;">.</span></p><ul style="margin-top:0;margin-bottom:0;"><li dir="ltr" style="list-style-type:disc;font-weight:400;" aria-level="1"><p dir="ltr" role="presentation"><span style="font-weight:400;">Replace the glazing</span></p></li><ul style="margin-top:0;margin-bottom:0;"><li dir="ltr" style="list-style-type:circle;font-weight:400;" aria-level="2"><p dir="ltr" role="presentation"><span style="font-weight:400;">Order glass in May</span></p></li></ul><li dir="ltr" style="list-style-type:disc;font-weight:400;" aria-level="1"><p dir="ltr" role="presentation"><span style="font-weight:400;">Repaint the </span><span style="font-weight:700;">railing</span></p></li></ul><br><ol style="margin-top:0;margin-bottom:0;"><li dir="ltr" style="list-style-type:decimal;font-weight:400;" aria-level="1"><p dir="ltr" role="presentation"><span style="font-weight:400;">Book the boat</span></p></li><li dir="ltr" style="list-style-type:decimal;font-weight:400;" aria-level="1"><p dir="ltr" role="presentation"><span style="font-weight:400;">Pack the tools</span></p></li></ol><p dir="ltr"><a href="https://example.com/report" style="text-decoration:none;"><span style="color:#1155cc;font-weight:400;text-decoration:underline;">Full report</span></a></p></b><br class="Apple-interchange-newline">`,

  webPage: `<h2 id="results">Survey results<a class="anchor" href="#results" aria-hidden="true">#</a></h2><p>The tower needs <strong>three</strong> repairs before <em>winter</em>. See <a href="javascript:alert(1)">this</a> and <a href="/docs/report">the report</a>.</p><figure><img src="https://example.com/tower.jpg" alt="Tower"><figcaption>The tower in March</figcaption></figure><ul><li>Replace the glazing<ul><li>Order glass in May</li></ul></li><li><p>Repaint the</p><p>railing</p></li></ul><table><tbody><tr><th>Item</th><th>Cost</th></tr><tr><td>Glass</td><td>1200</td></tr></tbody></table><pre><code>lamp.on()\nlamp.blink(2)</code></pre><blockquote><p>The light was never the hard part.</p></blockquote>`,
}

/** What each fixture should become in body text, one line per paragraph or list item. */
const expected: Record<string, string> = {
  word: `P Survey results
P The tower needs *three* repairs before _winter_.
• Replace the glazing
  • Order glass in May
• Repaint the *railing*
1. Book the boat
1. Pack the tools
P [Full report](https://example.com/report)`,
  wordOnline: `P The tower needs *three* repairs.
• Replace the glazing
  • Order glass in May
• Repaint the railing`,
  googleDocs: `P Survey results
P The tower needs *three* repairs before _winter_.
• Replace the glazing
  • Order glass in May
• Repaint the *railing*
1. Book the boat
1. Pack the tools
P [Full report](https://example.com/report)`,
  webPage: `P Survey results#
P The tower needs *three* repairs before _winter_. See this and the report.
P The tower in March
• Replace the glazing
  • Order glass in May
• Repaint the railing
P Item, Cost
P Glass, 1200
P \`lamp.on() lamp.blink(2)\`
P The light was never the hard part.`,
}

function describe(doc: PMNode) {
  const lines: string[] = []
  const inline = (node: PMNode) => {
    let out = ''
    node.forEach((child) => {
      if (child.isText) {
        let text = child.text!
        for (const mark of child.marks) {
          if (mark.type.name === 'strong') text = `*${text}*`
          if (mark.type.name === 'em') text = `_${text}_`
          if (mark.type.name === 'code') text = `\`${text}\``
          if (mark.type.name === 'link') text = `[${text}](${mark.attrs.href})`
        }
        out += text
      } else if (child.type.name === 'hard_break') out += ' '
    })
    return out.replace(/\s+/g, ' ').trim()
  }
  const walk = (node: PMNode, depth: number, marker?: string) => {
    node.forEach((child) => {
      if (child.type.name === 'paragraph') lines.push(`${'  '.repeat(depth)}${marker ?? 'P'} ${inline(child)}`)
      else if (child.type.name === 'bullet_list') child.forEach((item) => walk(item, depth + (marker ? 1 : 0), '•'))
      else if (child.type.name === 'ordered_list') child.forEach((item) => walk(item, depth + (marker ? 1 : 0), '1.'))
      else walk(child, depth, marker)
    })
  }
  walk(doc, 0)
  return lines.join('\n')
}

export function paste(html: string, kind: RichKind = 'flow') {
  const schema = schemaFor(kind)
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({ schema }),
    ...pasteProps(schema, kind),
  })
  view.pasteHTML(html)
  const doc = view.state.doc
  view.destroy()
  return doc
}

export function report() {
  const results = Object.entries(fixtures).map(([name, html]) => {
    const got = describe(paste(html))
    return { name, pass: got === expected[name], got, expected: expected[name], heading: describe(paste(html, 'line')) }
  })
  console.table(results.map(({ name, pass, heading }) => ({ name, pass, heading })))
  results.filter((r) => !r.pass).forEach((r) => console.log(`${r.name}\n--- got\n${r.got}\n--- expected\n${r.expected}`))
  return results
}
