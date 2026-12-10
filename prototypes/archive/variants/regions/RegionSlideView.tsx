import type { SlotRenderer } from '../../shared/layout'
import type { SlotNode } from '../../shared/types'
import { bleedMargins, gridStyle, templateById, type Region, type RegionSlide } from './model'

export const regionSlot = (slide: RegionSlide, r: Region): SlotNode => ({
  id: r.name,
  type: 'slot',
  block: slide.content[r.name] ?? null,
  accepts: r.accepts,
  role: r.accepts.length === 1 && r.accepts[0] === 'heading' ? 'title' : undefined,
  emphasis: r.emphasis,
})

type Props = { slide: RegionSlide; renderSlot: SlotRenderer; className?: string }

export function RegionSlideView({ slide, renderSlot, className }: Props) {
  const t = templateById(slide.template)
  const { areas, style } = gridStyle(t, slide.options)
  const base = t.regions.filter((r) => !r.overlay)
  const overlays = t.regions.filter((r) => r.overlay)
  return (
    <div className={`slide-frame ${className ?? ''}`}>
      <div className="slide pad">
        <div className={`r-grid${t.center ? ' is-centered' : ''}`} style={style}>
          {base.map((r) => (
            <div key={r.name} className="r-cell" style={{ gridArea: r.name, ...(r.bleed ? bleedMargins(areas, r.name) : {}) }}>
              {renderSlot(regionSlot(slide, r))}
            </div>
          ))}
          {overlays.length > 0 && (
            <div className="r-overlay pad" style={{ gridArea: overlays[0].overlay, ...bleedMargins(areas, overlays[0].overlay!) }}>
              {overlays.map((r) => (
                <div key={r.name} className="r-cell">
                  {renderSlot(regionSlot(slide, r))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
