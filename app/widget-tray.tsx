"use client";

import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type { LessonWidgetReference } from "./lesson-document";
import { getWidgetDefinition } from "./widget-registry";

type Position = { x: number; y: number };
type DragState = { pointerId: number; offsetX: number; offsetY: number };

export function WidgetTray({ widgets }: { widgets: LessonWidgetReference[] }) {
  const registered = widgets.map((reference) => ({ reference, definition: getWidgetDefinition(reference.registryKey) })).filter((item) => item.definition !== undefined);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [position, setPosition] = useState<Position>({ x: 150, y: 96 });
  const drag = useRef<DragState | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const active = registered.find((item) => item.reference.id === activeId);

  const openWidget = (id: string) => {
    const item = registered.find((candidate) => candidate.reference.id === id);
    if (!item?.definition) return;
    const width = Math.min(item.definition.defaultWidth, window.innerWidth - 32);
    const height = Math.min(item.definition.defaultHeight, window.innerHeight - 32);
    setPosition({ x: Math.max(16, Math.round((window.innerWidth - width) / 2)), y: Math.max(16, Math.round((window.innerHeight - height) / 2)) });
    setLoaded(false);
    setMinimized(false);
    setActiveId(id);
  };

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a")) return;
    const rect = windowRef.current?.getBoundingClientRect();
    if (!rect) return;
    drag.current = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    const rect = windowRef.current?.getBoundingClientRect();
    const width = rect?.width ?? 500;
    const height = minimized ? 52 : rect?.height ?? 500;
    setPosition({
      x: Math.max(8, Math.min(window.innerWidth - width - 8, event.clientX - drag.current.offsetX)),
      y: Math.max(8, Math.min(window.innerHeight - height - 8, event.clientY - drag.current.offsetY)),
    });
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const moveWithKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const distance = event.shiftKey ? 32 : 12;
    const delta = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0], ArrowUp: [0, -distance], ArrowDown: [0, distance] }[event.key];
    if (!delta) return;
    event.preventDefault();
    setPosition((current) => ({ x: Math.max(8, current.x + delta[0]), y: Math.max(8, current.y + delta[1]) }));
  };

  if (registered.length === 0) return null;

  return <>
    <div className="widget-chip-tray" aria-label="Lesson tools">
      <span className="widget-chip-label">Lesson tools</span>
      {registered.map(({ reference, definition }) => definition && <button key={reference.id} className={activeId === reference.id ? "widget-chip active" : "widget-chip"} onClick={() => activeId === reference.id ? setActiveId(null) : openWidget(reference.id)} aria-expanded={activeId === reference.id}><b>{definition.glyph}</b><span>{reference.launchLabel}</span><i>{"\u2197"}</i></button>)}
    </div>
    {active?.definition && <div
      ref={windowRef}
      className={`floating-widget ${minimized ? "minimized" : ""}`}
      role="dialog"
      aria-label={`${active.reference.launchLabel} floating widget`}
      style={{
        left: position.x,
        top: position.y,
        "--widget-width": `${active.definition.defaultWidth}px`,
        "--widget-height": `${active.definition.defaultHeight}px`,
        "--widget-min-width": `${active.definition.minWidth}px`,
        "--widget-min-height": `${active.definition.minHeight}px`,
      } as CSSProperties}
    >
      <div className="floating-widget-head" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={moveWithKeyboard} tabIndex={0} aria-label="Drag widget window or use arrow keys to move">
        <span className="widget-drag-handle" aria-hidden="true">{"\u283f"}</span>
        <span className="widget-title-mark">{active.definition.glyph}</span>
        <div><strong>{active.reference.launchLabel}</strong><small>Local Blockwise widget {"\u00b7"} draggable and resizable</small></div>
        <a href={active.definition.source} target="_blank" rel="noreferrer" aria-label="Open calculator in a new tab">{"\u2197"}</a>
        <button onClick={() => setMinimized((value) => !value)} aria-label={minimized ? "Restore widget" : "Minimize widget"}>{minimized ? "\u25a1" : "\u2212"}</button>
        <button onClick={() => setActiveId(null)} aria-label="Close widget">{"\u00d7"}</button>
      </div>
      <div className={`floating-widget-body ${minimized ? "hidden" : ""}`} aria-hidden={minimized}>
        {!loaded && <div className="widget-loading"><span /><strong>Loading your calculator...</strong></div>}
        <iframe
          src={active.definition.source}
          title={active.definition.description}
          sandbox="allow-scripts"
          allow="clipboard-write"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
        />
      </div>
    </div>}
  </>;
}
