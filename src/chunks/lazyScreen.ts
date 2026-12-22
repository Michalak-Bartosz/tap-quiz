import { createElement, lazy, type ComponentType } from 'react';
import { importWithRetry } from './importWithRetry';

export type LazyScreen<P> = ComponentType<P> & { preload: () => void };

const failed = new Set<() => void>();

/**
 * A lazy component whose load retries, and which can be asked to try again after it failed
 * (React.lazy caches a rejection for good, so a fresh lazy is created by `retryFailedScreens`).
 */
export function lazyScreen<K extends string, P>(load: () => Promise<Record<K, ComponentType<P>>>, name: K): LazyScreen<P> {
  const make = () => lazy(() => importWithRetry(load).then((module) => ({ default: module[name] }), (error) => {
    failed.add(reset);
    throw error;
  }));
  let current = make();
  function reset() { failed.delete(reset); current = make(); }
  const Screen = ((props: P & object) => createElement(current as ComponentType<P & object>, props)) as LazyScreen<P>;
  Screen.preload = () => { importWithRetry(load).catch(() => {}); };
  return Screen;
}

/** Gives every screen that failed to load a fresh attempt; call before the boundary re-renders its children. */
export function retryFailedScreens() {
  for (const reset of [...failed]) reset();
}
