import type { ComponentProps } from 'react';

/**
 * Touch lives on `pointerdown`. When one finger is already held down (the
 * joystick, or a thumb still resting from the tap that opened the overlay),
 * the browser never synthesises a `click` for the second finger's tap, so an
 * `onClick` button looks dead exactly when the player is moving.
 */
export function press(
  handler: () => void,
): Pick<ComponentProps<'button'>, 'onPointerDown' | 'onContextMenu'> {
  return {
    onPointerDown: (event) => {
      event.preventDefault();
      event.stopPropagation();
      handler();
    },
    onContextMenu: (event) => event.preventDefault(),
  };
}
