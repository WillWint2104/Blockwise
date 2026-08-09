"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { LessonWidgetReference } from "./lesson-document";
import { getWidgetDefinition } from "./widget-registry";

type Position = { x: number; y: number };
type Size = { width: number; height: number };
type DragState = {
  pointerId: number;
  offsetX: number;
  offsetY: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  next: Position;
  animationFrame: number | null;
};
type ZoomMode = "fit" | "actual";

const EDGE_GAP = 16;
const HOST_CHROME_HEIGHT = 53;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

function clampPosition(position: Position, size: Size): Position {
  return {
    x: clamp(position.x, EDGE_GAP, Math.max(EDGE_GAP, window.innerWidth - size.width - EDGE_GAP)),
    y: clamp(position.y, EDGE_GAP, Math.max(EDGE_GAP, window.innerHeight - size.height - EDGE_GAP)),
  };
}

function positionsMatch(first: Position, second: Position) {
  return Math.abs(first.x - second.x) < 1 && Math.abs(first.y - second.y) < 1;
}

export function WidgetTray({ widgets }: { widgets: LessonWidgetReference[] }) {
  const registered = widgets
    .map((reference) => ({
      reference,
      definition: getWidgetDefinition(reference.registryKey),
    }))
    .filter((item) => item.definition !== undefined);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [fitScale, setFitScale] = useState(1);
  const [position, setPosition] = useState<Position>({ x: 150, y: 96 });
  const [requestedSize, setRequestedSize] = useState<Size>({ width: 320, height: 540 });

  const drag = useRef<DragState | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const restoreGeometry = useRef<{ position: Position; size: Size } | null>(null);

  const active = registered.find((item) => item.reference.id === activeId);
  const activeDefinition = active?.definition;

  const closeWidget = () => {
    const launcher = launcherRef.current;
    setActiveId(null);
    setMinimized(false);
    setMaximized(false);
    requestAnimationFrame(() => launcher?.focus());
  };

  const openWidget = (id: string, launcher: HTMLButtonElement) => {
    const item = registered.find((candidate) => candidate.reference.id === id);
    if (!item?.definition) return;

    const width = Math.min(item.definition.defaultWidth, window.innerWidth - EDGE_GAP * 2);
    const height = Math.min(item.definition.defaultHeight, window.innerHeight - EDGE_GAP * 2);
    const initialScale = Math.max(
      item.definition.minFitScale,
      Math.min(
        1,
        (width - 2) / item.definition.intrinsicWidth,
        (height - HOST_CHROME_HEIGHT) / item.definition.intrinsicHeight,
      ),
    );

    launcherRef.current = launcher;
    restoreGeometry.current = null;
    setRequestedSize({ width, height });
    setPosition({
      x: Math.max(EDGE_GAP, window.innerWidth - width - 24),
      y: Math.max(EDGE_GAP, Math.round((window.innerHeight - height) / 2)),
    });
    setFitScale(initialScale);
    setLoaded(false);
    setZoomMode("fit");
    setMinimized(false);
    setMaximized(false);
    setActiveId(id);
  };

  useEffect(() => {
    if (!activeId) return;
    const frame = requestAnimationFrame(() => headerRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [activeId]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !activeDefinition || minimized) return;

    let frame = 0;
    const updateScale = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = viewport.clientWidth;
        const height = viewport.clientHeight;
        if (width < 1 || height < 1) return;

        const rawScale = Math.min(
          1,
          width / activeDefinition.intrinsicWidth,
          height / activeDefinition.intrinsicHeight,
        );
        const nextScale = Math.round(Math.max(activeDefinition.minFitScale, rawScale) * 1000) / 1000;
        setFitScale((current) => Math.abs(current - nextScale) < 0.002 ? current : nextScale);
      });
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(viewport);
    window.addEventListener("resize", updateScale);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [activeDefinition, activeId, minimized]);

  useEffect(() => {
    const host = windowRef.current;
    if (!host || !activeId || maximized) return;

    const keepOnScreen = () => {
      const rect = host.getBoundingClientRect();
      setPosition((current) => {
        const next = clampPosition(current, { width: rect.width, height: rect.height });
        return positionsMatch(current, next) ? current : next;
      });
    };

    const observer = new ResizeObserver(keepOnScreen);
    observer.observe(host);
    window.addEventListener("resize", keepOnScreen);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", keepOnScreen);
    };
  }, [activeId, maximized]);

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      maximized
      || window.matchMedia("(max-width: 640px)").matches
      || (event.target as HTMLElement).closest("button, a")
    ) return;
    const host = windowRef.current;
    const rect = host?.getBoundingClientRect();
    if (!host || !rect) return;

    const start = { x: rect.left, y: rect.top };
    drag.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: minimized ? 51 : rect.height,
      next: start,
      animationFrame: null,
    };
    host.classList.add("dragging");
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const currentDrag = drag.current;
    if (!currentDrag || currentDrag.pointerId !== event.pointerId) return;

    currentDrag.next = clampPosition({
      x: event.clientX - currentDrag.offsetX,
      y: event.clientY - currentDrag.offsetY,
    }, {
      width: currentDrag.width,
      height: currentDrag.height,
    });

    if (currentDrag.animationFrame !== null) return;
    currentDrag.animationFrame = requestAnimationFrame(() => {
      const latest = drag.current;
      const host = windowRef.current;
      if (!latest || !host) return;

      latest.animationFrame = null;
      host.style.transform = "translate3d("
        + (latest.next.x - latest.originX) + "px, "
        + (latest.next.y - latest.originY) + "px, 0)";
    });
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const currentDrag = drag.current;
    if (currentDrag?.pointerId === event.pointerId) {
      if (currentDrag.animationFrame !== null) {
        cancelAnimationFrame(currentDrag.animationFrame);
      }

      const host = windowRef.current;
      if (host) {
        host.style.setProperty("--widget-left", currentDrag.next.x + "px");
        host.style.setProperty("--widget-top", currentDrag.next.y + "px");
        host.style.removeProperty("transform");
        host.classList.remove("dragging");
      }

      drag.current = null;
      setPosition(currentDrag.next);
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const moveWithKeyboard = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (maximized || (event.target as HTMLElement).closest("button, a")) return;
    const distance = event.shiftKey ? 32 : 12;
    const delta = {
      ArrowLeft: [-distance, 0],
      ArrowRight: [distance, 0],
      ArrowUp: [0, -distance],
      ArrowDown: [0, distance],
    }[event.key];

    if (!delta) return;
    event.preventDefault();

    const rect = windowRef.current?.getBoundingClientRect();
    if (!rect) return;

    setPosition((current) => clampPosition({
      x: current.x + delta[0],
      y: current.y + delta[1],
    }, {
      width: rect.width,
      height: minimized ? 51 : rect.height,
    }));
  };

  const toggleMaximized = () => {
    const host = windowRef.current;
    if (!host) return;

    if (!maximized) {
      const rect = host.getBoundingClientRect();
      restoreGeometry.current = {
        position,
        size: { width: rect.width, height: rect.height },
      };
      setMaximized(true);
      setMinimized(false);
      return;
    }

    const restore = restoreGeometry.current;
    setMaximized(false);
    if (restore) setPosition(clampPosition(restore.position, restore.size));
  };

  if (registered.length === 0) return null;

  const scale = zoomMode === "actual" ? 1 : fitScale;
  const fitPercent = Math.round(fitScale * 100);
  const displayPercent = Math.round(scale * 100);
  const stageWidth = activeDefinition ? activeDefinition.intrinsicWidth * scale : 0;
  const stageHeight = activeDefinition ? activeDefinition.intrinsicHeight * scale : 0;
  const dialogId = active ? "floating-widget-" + active.reference.id : undefined;

  return <>
    <div className="widget-chip-tray" aria-label="Lesson tools">
      <span className="widget-chip-label">Lesson tools</span>
      {registered.map(({ reference, definition }) => definition && (
        <button
          key={reference.id}
          className={activeId === reference.id ? "widget-chip active" : "widget-chip"}
          onClick={(event) => activeId === reference.id
            ? closeWidget()
            : openWidget(reference.id, event.currentTarget)}
          aria-expanded={activeId === reference.id}
          aria-controls={activeId === reference.id ? dialogId : undefined}
          aria-haspopup="dialog"
        >
          <b>{definition.glyph}</b>
          <span>{reference.launchLabel}</span>
          <i aria-hidden="true">?</i>
        </button>
      ))}
    </div>

    {active?.definition && (
      <div
        id={dialogId}
        ref={windowRef}
        className={[
          "floating-widget",
          minimized ? "minimized" : "",
          maximized ? "maximized" : "",
        ].filter(Boolean).join(" ")}
        role="dialog"
        aria-modal="false"
        aria-label={active.reference.launchLabel + " floating widget"}
        style={{
          left: position.x,
          top: position.y,
          "--widget-left": position.x + "px",
          "--widget-top": position.y + "px",
          "--widget-width": requestedSize.width + "px",
          "--widget-height": requestedSize.height + "px",
          "--widget-min-width": active.definition.minWidth + "px",
          "--widget-min-height": active.definition.minHeight + "px",
        } as CSSProperties}
      >
        <div
          ref={headerRef}
          className="floating-widget-head"
          onPointerDown={beginDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={moveWithKeyboard}
          tabIndex={0}
          aria-label="Calculator window. Drag to move, or use arrow keys."
        >
          <span className="widget-drag-handle" aria-hidden="true">?</span>
          <span className="widget-title-mark">{active.definition.glyph}</span>
          <div className="widget-title-copy">
            <strong>{active.reference.launchLabel}</strong>
            <small>Auto-fit ? drag ? resize</small>
          </div>

          <div className="widget-zoom-controls" role="group" aria-label="Calculator zoom">
            <button
              className={zoomMode === "fit" ? "active" : ""}
              onClick={() => setZoomMode("fit")}
              aria-pressed={zoomMode === "fit"}
              title={"Fit calculator to this window at " + fitPercent + " percent"}
            >
              Fit <small>{fitPercent}%</small>
            </button>
            <button
              className={zoomMode === "actual" ? "active" : ""}
              onClick={() => setZoomMode("actual")}
              aria-pressed={zoomMode === "actual"}
              title="Show calculator at its original size with scrolling"
            >
              100%
            </button>
          </div>

          <a
            className="widget-external-link"
            href={active.definition.source}
            target="_blank"
            rel="noreferrer"
            aria-label={"Open " + active.reference.launchLabel + " in a new tab"}
            title="Open in a new tab"
          >
            ?
          </a>
          <button
            className="widget-maximize-control"
            onClick={toggleMaximized}
            aria-label={maximized ? "Restore calculator window" : "Maximize calculator window"}
            aria-pressed={maximized}
            title={maximized ? "Restore window" : "Maximize window"}
          >
            {maximized ? "?" : "?"}
          </button>
          <button
            onClick={() => setMinimized((value) => !value)}
            aria-label={minimized ? "Restore widget" : "Minimize widget"}
            title={minimized ? "Restore" : "Minimize"}
          >
            {minimized ? "?" : "?"}
          </button>
          <button onClick={closeWidget} aria-label="Close widget" title="Close">?</button>
        </div>

        <div className={"floating-widget-body " + (minimized ? "hidden" : "")} aria-hidden={minimized}>
          {!loaded && (
            <div className="widget-loading">
              <span />
              <strong>{"Loading " + active.reference.launchLabel + "?"}</strong>
            </div>
          )}

          <div ref={viewportRef} className="widget-viewport">
            <div
              className="widget-stage-centre"
              style={{
                "--scaled-width": stageWidth + "px",
                "--scaled-height": stageHeight + "px",
              } as CSSProperties}
            >
              <div
                className="widget-scale-stage"
                style={{ width: stageWidth, height: stageHeight }}
              >
                <iframe
                  src={active.definition.source}
                  title={active.definition.description}
                  width={active.definition.intrinsicWidth}
                  height={active.definition.intrinsicHeight}
                  style={{
                    width: active.definition.intrinsicWidth,
                    height: active.definition.intrinsicHeight,
                    transform: "scale(" + scale + ")",
                    transformOrigin: "top left",
                  }}
                  sandbox="allow-scripts"
                  allow="clipboard-write"
                  referrerPolicy="no-referrer"
                  onLoad={() => setLoaded(true)}
                />
              </div>
            </div>
          </div>

          <span className="widget-scale-live" aria-live="polite">
            {active.reference.launchLabel + " at " + displayPercent + " percent"}
          </span>
        </div>
      </div>
    )}
  </>;
}
