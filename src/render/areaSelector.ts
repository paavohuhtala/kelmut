/** Matches an area of a rendered slide. Every rendering marks its areas, so scope it to find one in particular. */
export const areaSelector = (slotId: string) => `[data-slot-id="${CSS.escape(slotId)}"]`
