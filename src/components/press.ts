import type { ComponentProps } from 'react';

/**
 * UI buttons answer on `pointerup`, not `click`.
 *
 * A tap made with a second finger while another finger is already down (the
 * joystick, or a thumb still resting from the tap that opened an overlay)
 * never turns into a `click`, so `onClick` buttons look dead exactly when the
 * player is moving. Pointer events still arrive, one per finger.
 *
 * Release semantics are kept, so the control still behaves like a button:
 * sliding off before lifting cancels, and the keyboard (Enter / Space, whose
 * clicks carry `detail === 0`) keeps working through `onClick`.
 */
const pressed = new WeakMap<HTMLElement, number>();

export function press(
  handler: () => void,
): Pick<
  ComponentProps<'button'>,
  'onPointerDown' | 'onPointerUp' | 'onPointerCancel' | 'onClick' | 'onContextMenu'
> {
  return {
    onPointerDown: (event) => {
      event.preventDefault();
      pressed.set(event.currentTarget, event.pointerId);
    },
    onPointerUp: (event) => {
      if (pressed.get(event.currentTarget) !== event.pointerId) return;
      pressed.delete(event.currentTarget);
      event.preventDefault();
      const target = event.currentTarget;
      if (target.disabled) return;
      // Touch pointers are implicitly captured by the element they went down
      // on, so a slide-off still reports its release here; treat it like a
      // click and only fire when the finger is still over the button.
      const rect = target.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (event.pointerType === 'touch' && !inside) return;
      handler();
    },
    onPointerCancel: (event) => {
      pressed.delete(event.currentTarget);
    },
    onClick: (event) => {
      // Keyboard activation only; pointer taps were handled on pointerup.
      if (event.detail !== 0 || event.currentTarget.disabled) return;
      handler();
    },
    onContextMenu: (event) => event.preventDefault(),
  };
}
