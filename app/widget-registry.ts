export type WidgetDefinition = {
  key: string;
  label: string;
  glyph: string;
  description: string;
  source: string;
  intrinsicWidth: number;
  intrinsicHeight: number;
  minFitScale: number;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
};

export const WIDGET_REGISTRY = {
  calculator: {
    key: "calculator",
    label: "Calculator",
    glyph: "123",
    description: "Homegrown Learning mathematics calculator",
    source: "./widgets/calculator.html",
    intrinsicWidth: 520,
    intrinsicHeight: 800,
    minFitScale: 0.5,
    defaultWidth: 320,
    defaultHeight: 540,
    minWidth: 280,
    minHeight: 420,
  },
} as const satisfies Record<string, WidgetDefinition>;

export type RegisteredWidgetKey = keyof typeof WIDGET_REGISTRY;

export function getWidgetDefinition(key: string): WidgetDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(WIDGET_REGISTRY, key)
    ? WIDGET_REGISTRY[key as RegisteredWidgetKey]
    : undefined;
}
