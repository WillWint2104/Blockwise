"use client";

import type { AuthoringTool } from "./authoring-context-drawer";

const TOOLS: readonly { id: AuthoringTool; label: string; glyph: string; shortcut?: string }[] = [
  { id: "blocks", label: "Add", glyph: "+", shortcut: "/" },
  { id: "design", label: "Design", glyph: "\u25c8" },
  { id: "assets", label: "Assets", glyph: "\u25a7" },
  { id: "interactions", label: "Interact", glyph: "\u25ce" },
  { id: "pages", label: "Pages", glyph: "\u2261", shortcut: "O" },
  { id: "settings", label: "Settings", glyph: "\u2699" },
];

export function AuthoringToolRail({ activeTool, onSelect }: { activeTool: AuthoringTool | null; onSelect: (tool: AuthoringTool) => void }) {
  return <aside className="toolrail authoring-rail" aria-label="Authoring tools">
    {TOOLS.map((tool) => <button key={tool.id} className={activeTool === tool.id ? "tool active" : "tool"} onClick={() => onSelect(tool.id)} aria-pressed={activeTool === tool.id} title={tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label}><span aria-hidden="true">{tool.glyph}</span><strong>{tool.label}</strong>{tool.shortcut && <kbd>{tool.shortcut}</kbd>}</button>)}
    <div className="tool-spacer" />
    <button className="tool"><span aria-hidden="true">?</span><strong>Help</strong></button>
  </aside>;
}
