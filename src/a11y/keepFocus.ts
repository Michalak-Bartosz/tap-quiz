import { useEffect } from 'react';

/*
 * A button that removes, disables or replaces itself takes the focus with it: the next Tab starts again from the top of the
 * page and a screen reader loses its place (WCAG 2.4.3). Rather than every such button naming a successor, the place of the
 * focused control is remembered, and once the control is gone the focus moves to whatever stands there now. Only for the
 * keyboard: after a tap a focused field would open the phone's keyboard.
 */

const CONTROLS = 'button, a[href], input:not([type="hidden"]), textarea, summary, [tabindex]:not([tabindex="-1"])';

/** A container around the control and how many controls stood before it there. */
type Place = Array<{ box: HTMLElement; index: number }>;
type Held = { element: HTMLElement; label: string; main: HTMLElement | null; place: Place };

const labelOf = (element: HTMLElement) => (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
const destructive = (element: HTMLElement) => element.matches('.danger, .button-danger');
/** An "i" opens its tip the moment it has the focus. */
const tip = (element: HTMLElement) => element.matches('.info-tip');

const usable = (element: HTMLElement) => element.isConnected && !element.matches(':disabled') && !element.closest('[inert]')
  && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';

function placeOf(element: HTMLElement): Place {
  const place: Place = [];
  for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) {
    const before = Array.from(box.querySelectorAll<HTMLElement>(CONTROLS))
      .filter((other) => other !== element && other.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);
    place.push({ box, index: before.length });
    // Beyond the screen or the dialog the neighbours have nothing to do with the control.
    if (box.matches('main, [aria-modal="true"]')) break;
  }
  return place;
}

/** Puts the focus on the heading of the screen shown; false while there is none yet. */
export function focusScreenHeading(): boolean {
  const heading = [...document.querySelectorAll<HTMLElement>('main h1')].find((h) => h.checkVisibility());
  if (!heading) return false;
  heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
  return true;
}

/**
 * The control that now stands where the lost one did, in the closest container that is still on the page: one of the same
 * name (the next "Duplicate question"), else the one at the same place, never a delete button or an "i" in place of something else.
 */
function successor({ element, label, main, place }: Held): HTMLElement | undefined {
  // Another screen: App moves the focus to its heading.
  if (main && !main.isConnected) return undefined;
  const dialogs = document.querySelectorAll<HTMLElement>('[aria-modal="true"]');
  const dialog = dialogs[dialogs.length - 1];
  for (const { box, index } of place) {
    if (!box.isConnected || (dialog && !dialog.contains(box))) continue;
    const controls = Array.from(box.querySelectorAll<HTMLElement>(CONTROLS)).filter(usable);
    // A button that is only switched off ("Move down" on the last row) hands over to the one before it.
    const at = element.isConnected ? index - 1 : index;
    const distance = (control: HTMLElement) => Math.abs(controls.indexOf(control) - at);
    const nearest = (of: HTMLElement[]) => of.sort((a, b) => distance(a) - distance(b))[0];
    const found = nearest(controls.filter((control) => label && labelOf(control) === label))
      ?? nearest(controls.filter((control) => (destructive(element) || !destructive(control)) && (tip(element) || !tip(control))));
    if (found) return found;
  }
  return undefined;
}

export function useKeepFocus() {
  useEffect(() => {
    let keyboard = false;
    let timer = 0;
    // The latest last. A dialog takes the control that opened it with it when it deletes, so earlier ones are kept too.
    let held: Held[] = [];
    const remember = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement) || !target.matches(CONTROLS)) return;
      held = [...held.filter((entry) => entry.element !== target), { element: target, label: labelOf(target), main: target.closest('main'), place: placeOf(target) }].slice(-4);
    };
    const check = () => {
      timer = 0;
      const last = held[held.length - 1];
      const active = document.activeElement;
      if (!keyboard || !last || usable(last.element) || (active && active !== document.body && active !== last.element)) return;
      for (let i = held.length - 1; i >= 0; i -= 1) {
        const next = successor(held[i]);
        if (next) { next.focus(); return; }
      }
      // Nothing left of where it was: a dialog that opened its own screen, such as the AI helper from the library.
      if (!document.querySelector('[aria-modal="true"]')) focusScreenHeading();
    };
    const onKey = (event: KeyboardEvent) => { keyboard = true; remember(event.target); };
    // The pointer makes every remembered place stale: a button clicked away must not pull the focus at the next key press,
    // where it would take Space from the clip.
    const onPointer = () => { keyboard = false; held = []; };
    const onFocus = (event: FocusEvent) => { if (keyboard) remember(event.target); };
    // After the app's own effects, which may know better where the focus belongs.
    const observer = new MutationObserver(() => { if (keyboard && held.length && !timer) timer = window.setTimeout(check, 50); });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'inert', 'class'] });
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('focusin', onFocus, true);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('focusin', onFocus, true);
    };
  }, []);
}
