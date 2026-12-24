import { useEffect, useState } from "react";

const DESIGN_WIDTH = 1120;
const COMPACT_LANDSCAPE_MAX_HEIGHT = 540;
const PORTRAIT_LOCK_MAX_WIDTH = 920;

export interface ViewportLayout {
  portraitLock: boolean;
  compactLandscape: boolean;
}

function readViewportSize(): { width: number; height: number } {
  const vv = window.visualViewport;
  return {
    width: Math.round(vv?.width ?? window.innerWidth),
    height: Math.round(vv?.height ?? window.innerHeight),
  };
}

function classify(width: number, height: number): ViewportLayout {
  return {
    portraitLock: height >= width && width <= PORTRAIT_LOCK_MAX_WIDTH,
    compactLandscape: width > height && height <= COMPACT_LANDSCAPE_MAX_HEIGHT,
  };
}

function applyCompactFit(compact: boolean, width: number, height: number): void {
  const root = document.documentElement;
  if (!compact) {
    root.style.removeProperty("--t8-fit-scale");
    root.style.removeProperty("--t8-design-height");
    root.style.removeProperty("--t8-design-width");
    return;
  }

  const stage = document.querySelector<HTMLElement>(".t8-stage");
  const top = document.querySelector<HTMLElement>(".t8-top-status");
  const desk = document.querySelector<HTMLElement>(".t8-desk");
  if (!stage || !top || !desk) return;

  // Measure unscaled layout metrics directly (offsetWidth/offsetHeight ignore CSS transform: scale)
  // so we never mutate --t8-fit-scale to 1 mid-gesture or trigger click-canceling layout jumps on mobile.
  const deskStyle = getComputedStyle(desk);
  const padX = parseFloat(deskStyle.paddingLeft) + parseFloat(deskStyle.paddingRight);
  const padY = parseFloat(deskStyle.paddingTop) + parseFloat(deskStyle.paddingBottom);
  const gap = parseFloat(deskStyle.rowGap || deskStyle.gap) || 0;
  const availW = Math.max(1, width - padX);
  const availH = Math.max(1, height - padY - top.offsetHeight - gap);

  const visualW = Math.max(stage.offsetWidth, DESIGN_WIDTH, 1);
  // Keep a 3D tilt/shadow allowance so TOP ↔ 3D toggles never clip or rescale mid-animation.
  const visualH = Math.max(stage.offsetHeight, 540) + 52;
  const nextScale = Math.max(0.28, Math.min(1, availW / visualW, availH / visualH));

  const prevScale = parseFloat(root.style.getPropertyValue("--t8-fit-scale") || "0");
  root.style.setProperty("--t8-design-width", `${DESIGN_WIDTH}px`);
  root.style.setProperty("--t8-design-height", `${visualH}px`);
  if (!Number.isFinite(prevScale) || Math.abs(prevScale - nextScale) > 0.002) {
    root.style.setProperty("--t8-fit-scale", nextScale.toFixed(4));
  }
}

export function useViewportLayout(_menuOpen: boolean): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(() => {
    if (typeof window === "undefined") {
      return { portraitLock: false, compactLandscape: false };
    }
    const size = readViewportSize();
    return classify(size.width, size.height);
  });

  useEffect(() => {
    let rafId = 0;
    let lastW = -1;
    let lastH = -1;

    const runApply = (force: boolean) => {
      const { width, height } = readViewportSize();
      if (!force && width === lastW && height === lastH) return;
      lastW = width;
      lastH = height;

      const next = classify(width, height);
      const root = document.documentElement;
      root.classList.toggle("t8-portrait-lock", next.portraitLock);
      root.classList.toggle("t8-compact-landscape", next.compactLandscape);
      setLayout((prev) =>
        prev.portraitLock === next.portraitLock && prev.compactLandscape === next.compactLandscape
          ? prev
          : next
      );
      applyCompactFit(next.compactLandscape, width, height);
    };

    const scheduleApply = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        runApply(false);
      });
    };

    runApply(true);
    const settleTimer = window.setTimeout(() => runApply(true), 360);

    window.addEventListener("resize", scheduleApply, { passive: true });
    window.addEventListener("orientationchange", scheduleApply, { passive: true });
    window.visualViewport?.addEventListener("resize", scheduleApply, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", scheduleApply);
      window.removeEventListener("orientationchange", scheduleApply);
      window.visualViewport?.removeEventListener("resize", scheduleApply);
      document.documentElement.classList.remove("t8-portrait-lock", "t8-compact-landscape");
      document.documentElement.style.removeProperty("--t8-fit-scale");
      document.documentElement.style.removeProperty("--t8-design-height");
      document.documentElement.style.removeProperty("--t8-design-width");
    };
  }, []);

  return layout;
}
