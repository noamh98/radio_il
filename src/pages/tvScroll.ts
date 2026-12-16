/**
 * Where to scroll the page so the player sits just below any sticky bar.
 * rectTop: player top in the viewport. scrollY: current scroll. stickyHeight: height of sticky bars at the top.
 * Returns scrollY when the player is already in view. Never negative.
 */
export function scrollTopFor(rectTop: number, scrollY: number, stickyHeight: number): number {
  if (rectTop >= stickyHeight) return Math.max(0, scrollY)
  return Math.max(0, scrollY + rectTop - stickyHeight)
}

/** Bottom edge of sticky bars stuck at the top of the viewport (such as the update banner). Measured at tap time. */
export function stuckTopHeight(): number {
  let bottom = 0
  for (const el of document.querySelectorAll<HTMLElement>('.sticky')) {
    const style = getComputedStyle(el)
    if (style.position !== 'sticky' || style.top !== '0px') continue
    const rect = el.getBoundingClientRect()
    if (rect.height > 0 && rect.top <= 1) bottom = Math.max(bottom, rect.bottom)
  }
  return bottom
}
