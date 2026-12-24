import React, { useLayoutEffect, useState } from "react";

interface ArrowPos {
  x: number;
  y: number;
  place: "above" | "below";
}

export const TutorialArrow: React.FC<{ enabled: boolean; token: string }> = ({ enabled, token }) => {
  const [pos, setPos] = useState<ArrowPos | null>(null);

  useLayoutEffect(() => {
    if (!enabled) {
      setPos(null);
      return;
    }

    const update = () => {
      const el = document.querySelector<HTMLElement>("[data-tutorial-arrow='true']");
      if (!el) {
        setPos(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      const place: ArrowPos["place"] = rect.top > 52 ? "above" : "below";
      setPos({
        x: rect.left + rect.width / 2,
        y: place === "above" ? rect.top : rect.bottom,
        place,
      });
    };

    update();
    const onRigEnd = () => update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    document.querySelector(".t8-rig")?.addEventListener("transitionend", onRigEnd);
    const settle = window.setTimeout(update, 460);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      document.querySelector(".t8-rig")?.removeEventListener("transitionend", onRigEnd);
    };
  }, [enabled, token]);

  if (!enabled || !pos) return null;

  return (
    <div
      className={`t8-tutorial-arrow is-${pos.place}`}
      style={{ left: pos.x, top: pos.y }}
      aria-hidden="true"
    />
  );
};
