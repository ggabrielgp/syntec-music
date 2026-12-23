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
    width: vv?.width ?? window.innerWidth,
    height: vv?.height ?? window.innerHeight,
  };
}

function classify(width: number, height: number): ViewportLayout {
  return {
    portraitLock: height >= width && width <= PORTRAIT_LOCK_MAX_WIDTH,
    compactLandscape: width > height && height <= COMPACT_LANDSCAPE_MAX_HEIGHT,
  };
}

function applyCompactFit(compact: boolean): void {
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

  root.style.setProperty("--t8-fit-scale", "1");
  const { width, height } = readViewportSize();
  const deskStyle = getComputedStyle(desk);
  const padX = parseFloat(deskStyle.paddingLeft) + parseFloat(deskStyle.paddingRight);
  const padY = parseFloat(deskStyle.paddingTop) + parseFloat(deskStyle.paddingBottom);
  const gap = parseFloat(deskStyle.rowGap || deskStyle.gap) || 0;
  const availW = Math.max(1, width - padX);
  const availH = Math.max(1, height - padY - top.offsetHeight - gap);
  const designW = Math.max(stage.offsetWidth, DESIGN_WIDTH, 1);
  const designH = Math.max(stage.offsetHeight, 1);
  const scale = Math.min(1, availW / designW, availH / designH);
  root.style.setProperty("--t8-design-width", `${designW}px`);
  root.style.setProperty("--t8-design-height", `${designH}px`);
  root.style.setProperty("--t8-fit-scale", String(Math.max(0.28, scale)));
}

export function useViewportLayout(menuOpen: boolean): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(() => {
    if (typeof window === "undefined") {
      return { portraitLock: false, compactLandscape: false };
    }
    const size = readViewportSize();
    return classify(size.width, size.height);
  });

  useEffect(() => {
    const apply = () => {
      const { width, height } = readViewportSize();
      const next = classify(width, height);
      const root = document.documentElement;
      root.classList.toggle("t8-portrait-lock", next.portraitLock);
      root.classList.toggle("t8-compact-landscape", next.compactLandscape);
      setLayout(next);
      requestAnimationFrame(() => {
        applyCompactFit(next.compactLandscape);
        requestAnimationFrame(() => applyCompactFit(next.compactLandscape));
      });
    };

    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    window.visualViewport?.addEventListener("resize", apply);
    window.visualViewport?.addEventListener("scroll", apply);
    return () => {
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      window.visualViewport?.removeEventListener("resize", apply);
      window.visualViewport?.removeEventListener("scroll", apply);
      document.documentElement.classList.remove("t8-portrait-lock", "t8-compact-landscape");
      document.documentElement.style.removeProperty("--t8-fit-scale");
      document.documentElement.style.removeProperty("--t8-design-height");
      document.documentElement.style.removeProperty("--t8-design-width");
    };
  }, [menuOpen]);

  return layout;
}
