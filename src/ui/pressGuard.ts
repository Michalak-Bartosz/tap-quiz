import { useLayoutEffect } from 'react';

/**
 * One press, one action, for every control of the app. A double-click, a double tap or a held Enter is one intention, but the
 * screen may have changed under it: the next screen, a dialog or the next row of a list now stands where the finger is.
 */

/** Taps closer than this, in time and place, are one double tap. Phones do not always count them as such. */
const DOUBLE_TAP_MS = 500;
const DOUBLE_TAP_PX = 40;
/** A control that has moved further than this is no longer the one that was there. */
const MOVED_PX = 8;

const PRESSABLE = 'button, a[href], summary, [role="button"], [role="option"], [role="menuitem"], [role="tab"], [role="radio"]';
const CONTROLS = `${PRESSABLE}, input, select, textarea, label`;

type Seen = { label: string; left: number; top: number };
type Press = { view: string; at: number; x: number; y: number; pressed: Element | null; around: Map<Element, Seen> };

let view = '';

/**
 * Names what is on the screen, for the changes a control cannot show by itself: the same "Wrong" button now judging the next
 * Player. A second press of one series does not count once `key` has changed.
 */
export function useOwnClicks(key: string) {
  useLayoutEffect(() => {
    view = key;
    return () => { view = ''; };
  }, [key]);
}

function see(control: Element): Seen {
  const { left, top } = control.getBoundingClientRect();
  return { label: control.getAttribute('aria-label') ?? control.textContent ?? '', left, top };
}

/** The controls a second press of this one could reach, as they are now. */
function controlsAround(x: number, y: number, target: Element | null) {
  const around = new Map<Element, Seen>();
  const add = (control: Element | null | undefined) => {
    if (!control || around.has(control)) return;
    around.set(control, see(control));
    if (control instanceof HTMLLabelElement) add(control.control);
  };
  add(target);
  for (const dx of [-DOUBLE_TAP_PX, 0, DOUBLE_TAP_PX]) {
    for (const dy of [-DOUBLE_TAP_PX, 0, DOUBLE_TAP_PX]) add(document.elementFromPoint(x + dx, y + dy)?.closest(CONTROLS));
  }
  return around;
}

/**
 * Whether a press on this control repeats one already meant for it. The control pressed before stays itself wherever the layout
 * has pushed it: a buzzer that shifts with the message above it must go on taking the taps of an impatient Player.
 */
function wasThere(control: Element, before: Press) {
  const then = before.around.get(control);
  if (!then) return false;
  const now = see(control);
  if (now.label !== then.label) return false;
  return control === before.pressed || (Math.abs(now.left - then.left) <= MOVED_PX && Math.abs(now.top - then.top) <= MOVED_PX);
}

/** Installed once, before the app renders. */
export function installPressGuard() {
  let last: Press | undefined;

  document.addEventListener('click', (event) => {
    // 0 from the keyboard; 1 for a single press, more for every repeat at the same spot.
    if (event.detail === 0) return;
    const { clientX: x, clientY: y, timeStamp: at } = event;
    const doubleTap = (event as PointerEvent).pointerType === 'touch' && last !== undefined &&
      at - last.at < DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) < DOUBLE_TAP_PX;
    const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    if ((event.detail > 1 || doubleTap) && (last?.view !== view || (control && !wasThere(control, last)))) {
      event.preventDefault();
      event.stopPropagation();
      // The series goes on, so the next press of it is still one of them.
      if (last) last.at = at;
      return;
    }
    last = { view, at, x, y, pressed: control, around: controlsAround(x, y, control) };
  }, true);

  // A held Enter repeats and presses the focused control again each time: pause, resume, pause.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.repeat && event.target instanceof Element && event.target.closest(PRESSABLE)) event.preventDefault();
  }, true);
}
