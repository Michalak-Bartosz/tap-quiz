import { describe, expect, it, vi } from 'vitest';
import { MAX_TOASTS, createToastStore, defaultDuration } from './toastStore';

describe('toast store', () => {
  it('collapses identical messages into one toast with a count and restarts its timer', () => {
    const store = createToastStore();
    store.show({ message: 'Saved' });
    store.show({ message: 'Saved' });
    const [toast] = store.getSnapshot();
    expect(store.getSnapshot()).toHaveLength(1);
    expect(toast.count).toBe(2);
    expect(toast.revision).toBe(1);
  });

  it('keeps different tones apart and updates by id in place', () => {
    const store = createToastStore();
    store.show({ message: 'Done', tone: 'success' });
    store.show({ message: 'Done', tone: 'error' });
    expect(store.getSnapshot()).toHaveLength(2);
    store.show({ id: 'conn', message: 'Reconnecting', tone: 'warning', sticky: true });
    store.show({ id: 'conn', message: 'Offline', tone: 'error', sticky: true });
    const conn = store.getSnapshot().filter((toast) => toast.id === 'conn');
    expect(conn).toHaveLength(1);
    expect(conn[0].message).toBe('Offline');
    expect(conn[0].count).toBe(1);
  });

  it('calls onDismiss only for dismissals made by the person', () => {
    const store = createToastStore();
    const onDismiss = vi.fn();
    store.show({ id: 'a', message: 'A', onDismiss });
    store.dismiss('a');
    expect(onDismiss).not.toHaveBeenCalled();
    store.show({ id: 'a', message: 'A', onDismiss });
    store.dismiss('a', true);
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toHaveLength(0);
  });

  it('makes sticky toasts permanent and gives errors and actions longer to read', () => {
    const store = createToastStore();
    store.show({ message: 'Update', sticky: true });
    expect(store.getSnapshot()[0].duration).toBeNull();
    expect(defaultDuration('error', false)).toBeGreaterThan(defaultDuration('info', false));
    expect(defaultDuration('info', true)).toBeGreaterThan(defaultDuration('info', false));
  });

  it('evicts the oldest transient toast, never a sticky one, past the cap', () => {
    const store = createToastStore();
    store.show({ id: 'keep', message: 'sticky', sticky: true });
    for (let i = 0; i < MAX_TOASTS + 5; i += 1) store.show({ message: `n${i}` });
    const list = store.getSnapshot();
    expect(list.length).toBe(MAX_TOASTS);
    expect(list.some((toast) => toast.id === 'keep')).toBe(true);
    expect(list.some((toast) => toast.message === 'n0')).toBe(false);
  });
});
