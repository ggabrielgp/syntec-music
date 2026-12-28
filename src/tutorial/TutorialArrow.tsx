import React, { useLayoutEffect, useState } from "react";
import type { TutorialArrowBadge } from "./focus";

interface ArrowPos {
  x: number;
  y: number;
  place: "above" | "below";
}

export const TutorialArrow: React.FC<{
  enabled: boolean;
  token: string;
  badge?: TutorialArrowBadge | null;
}> = ({ enabled, token, badge }) => {
  const [pos, setPos] = useState<ArrowPos | null>(null);

  useLayoutEffect(() => {
    if (!enabled) {
      setPos(null);
      return;
    }

    let scrolledThisToken = false;
    let rafId: number | null = null;

    const update = () => {
      const el = document.querySelector<HTMLElement>("[data-tutorial-arrow='true']");
      if (!el) {
        setPos(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setPos(null);
        return;
      }
      if (
        !scrolledThisToken &&
        (rect.top < 16 || rect.bottom > window.innerHeight - 16)
      ) {
        scrolledThisToken = true;
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      }
      const topThreshold = badge ? 58 : 52;
      const place: ArrowPos["place"] = rect.top > topThreshold ? "above" : "below";
      setPos({
        x: rect.left + rect.width / 2,
        y: place === "above" ? rect.top : rect.bottom,
        place,
      });
    };

    const scheduleUpdate = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        update();
      });
    };

    update();
    const observer = new MutationObserver(scheduleUpdate);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-tutorial-arrow"],
    });

    const onRigEnd = () => update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    document.querySelector(".t8-rig")?.addEventListener("transitionend", onRigEnd);
    const settle = window.setTimeout(update, 460);
    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.clearTimeout(settle);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      document.querySelector(".t8-rig")?.removeEventListener("transitionend", onRigEnd);
    };
  }, [enabled, token, badge?.direction, badge?.label]);

  if (!enabled || !pos) return null;

  const dirClass = badge ? `is-dir-${badge.direction}` : "";
  const pill = badge ? (
    <span className={`t8-tutorial-arrow-badge is-${badge.direction}`}>
      {badge.label}
    </span>
  ) : null;

  return (
    <div
      className={`t8-tutorial-arrow is-${pos.place} ${dirClass}`.trim()}
      style={{ left: pos.x, top: pos.y }}
      aria-hidden="true"
    >
      {pos.place === "above" ? (
        <>
          {pill}
          <span className="t8-tutorial-arrow-tip" />
        </>
      ) : (
        <>
          <span className="t8-tutorial-arrow-tip" />
          {pill}
        </>
      )}
    </div>
  );
};
