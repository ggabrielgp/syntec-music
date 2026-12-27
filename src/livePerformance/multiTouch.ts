import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

export const DEFAULT_TAP_MAX_MOVE_PX = 12;

interface TapPoint {
  x: number;
  y: number;
}

const activeTapPoints = new WeakMap<object, Map<number, TapPoint>>();

export interface MultiTouchPressOptions {
  disabled?: boolean;
  stopPropagation?: boolean;
  preventDefault?: boolean;
}

export interface MultiTouchTapOptions {
  disabled?: boolean;
  stopPropagation?: boolean;
  maxMovePx?: number;
}

/**
 * Zero-latency pointer handler props for live performance pads and triggers.
 * Fires immediately on pointerdown (preventing default so iPadOS Safari never
 * suppresses multi-finger taps or starts text selection) and falls back to
 * onClick strictly for keyboard activation (e.detail === 0).
 */
export function createInstantPressProps<T extends HTMLElement = HTMLButtonElement>(
  onTrigger: (e: ReactPointerEvent<T> | ReactMouseEvent<T>) => void,
  options?: MultiTouchPressOptions
) {
  const disabled = Boolean(options?.disabled);
  const stopPropagation = Boolean(options?.stopPropagation);
  const preventDefault = options?.preventDefault ?? true;

  return {
    onContextMenu: (e: ReactMouseEvent<T>) => {
      e.preventDefault();
    },
    onPointerDown: (e: ReactPointerEvent<T>) => {
      if (disabled) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (preventDefault) {
        e.preventDefault();
      }
      if (stopPropagation) {
        e.stopPropagation();
      }
      onTrigger(e);
    },
    onClick: (e: ReactMouseEvent<T>) => {
      if (stopPropagation) {
        e.stopPropagation();
      }
      if (disabled) return;
      // Only handle keyboard activation (Enter/Space) to prevent double-firing.
      if (e.detail !== 0) return;
      onTrigger(e);
    },
  };
}

/**
 * Scroll-safe multi-touch tap handler props for toggles, tabs, and chips.
 * Tracks per-pointerId down coordinates in a module-scoped WeakMap keyed by
 * the target element so React re-renders between pointerdown and pointerup
 * never drop a tap. Deliberately avoids preventDefault() on pointerdown so
 * vertical pan-y scrolling continues to work on touch devices.
 */
export function createMultiTouchTapProps<T extends HTMLElement = HTMLElement>(
  onTap: (e: ReactPointerEvent<T> | ReactMouseEvent<T>) => void,
  options?: MultiTouchTapOptions
) {
  const disabled = Boolean(options?.disabled);
  const stopPropagation = Boolean(options?.stopPropagation);
  const maxMovePx = options?.maxMovePx ?? DEFAULT_TAP_MAX_MOVE_PX;

  const getMap = (target: object): Map<number, TapPoint> => {
    let map = activeTapPoints.get(target);
    if (!map) {
      map = new Map<number, TapPoint>();
      activeTapPoints.set(target, map);
    }
    return map;
  };

  const deletePoint = (target: object, pointerId: number): TapPoint | undefined => {
    const map = activeTapPoints.get(target);
    if (!map) return undefined;
    const point = map.get(pointerId);
    map.delete(pointerId);
    if (map.size === 0) {
      activeTapPoints.delete(target);
    }
    return point;
  };

  return {
    onPointerDown: (e: ReactPointerEvent<T>) => {
      if (disabled) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (stopPropagation) {
        e.stopPropagation();
      }
      if (!e.currentTarget) return;
      getMap(e.currentTarget).set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerUp: (e: ReactPointerEvent<T>) => {
      if (!e.currentTarget) return;
      const start = deletePoint(e.currentTarget, e.pointerId);
      if (disabled || !start) return;
      if (stopPropagation) {
        e.stopPropagation();
      }
      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (dist <= maxMovePx) {
        onTap(e);
      }
    },
    onPointerCancel: (e: ReactPointerEvent<T>) => {
      if (!e.currentTarget) return;
      deletePoint(e.currentTarget, e.pointerId);
    },
    onClick: (e: ReactMouseEvent<T>) => {
      if (stopPropagation) {
        e.stopPropagation();
      }
      if (disabled) return;
      // Only handle keyboard activation (Enter/Space) to prevent double-firing.
      if (e.detail !== 0) return;
      onTap(e);
    },
  };
}
