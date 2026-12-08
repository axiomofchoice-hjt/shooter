/**
 * Live OS-level motion preference. `MediaQueryList#matches` is updated in
 * place, so reading it each frame also handles the setting changing while the
 * game is open.
 */
const reducedMotionQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

export function prefersReducedMotion(): boolean {
  return reducedMotionQuery?.matches ?? false;
}
