import { useEffect, useMemo, useRef, useState } from "react";
import type { StaffData } from "../logic/notation";

export interface StaffProps {
  data: StaffData;
  /** Read out instead of the drawing. */
  label: string;
  /** CSS state per note id ("good", "flat", "current" ...). */
  states?: Record<string, string>;
}

/** Room at the bottom of the screen for the live meter and the tab bar. */
const COVERED = 250;

/** Scrolls only when the note being played has left the visible part of the page. */
function follow(el: SVGElement) {
  const box = el.getBoundingClientRect();
  if (box.top > 40 && box.bottom < window.innerHeight - COVERED) return;
  const calm = document.documentElement.dataset.motion === "reduce" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollBy({ top: box.top - Math.max(60, (window.innerHeight - COVERED) / 3), behavior: calm ? "auto" : "smooth" });
}

/** Treble staff drawn with VexFlow, which is loaded only when a staff is shown. Lines wrap to the available width. */
export function Staff({ data, label, states }: StaffProps) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [drawn, setDrawn] = useState(0);
  const [failed, setFailed] = useState(false);
  const prefix = useMemo(() => `s${Math.random().toString(36).slice(2, 8)}`, []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (width < 120) return;
    let live = true;
    import("./drawStaff")
      .then(({ drawStaff }) => {
        if (!live || !host.current) return;
        drawStaff(host.current, data, width, prefix);
        setDrawn((n) => n + 1);
      })
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [data, width, prefix]);

  // Note states are classes on the drawn notes, so highlighting never redraws the staff.
  useEffect(() => {
    host.current?.querySelectorAll<SVGElement>("[data-note]").forEach((el) => {
      const state = states?.[el.dataset.note!];
      if (state) el.dataset.state = state;
      else delete el.dataset.state;
      if (state === "current") follow(el);
    });
  }, [states, drawn]);

  return (
    <div className="staff" dir="ltr" role="img" aria-label={label}>
      <div ref={host} className="staff-host" data-ready={drawn > 0} />
      {failed && <p className="sub">{label}</p>}
    </div>
  );
}
