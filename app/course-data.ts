export type Kind = "text" | "callout" | "image" | "question";
export type Block = { id: number; kind: Kind; title: string; body: string };
export type Lesson = { title: string; status: "ready" | "draft" };
export type Section = { title: string; lessons: Lesson[] };

export const sections: Section[] = [
  { title: "Foundations", lessons: [
    { title: "Welcome", status: "ready" },
    { title: "What is a relationship?", status: "ready" },
    { title: "Reading a graph", status: "ready" },
  ]},
  { title: "Linear relationships", lessons: [
    { title: "Gradient and change", status: "ready" },
    { title: "Writing an equation", status: "draft" },
    { title: "Practice", status: "draft" },
  ]},
  { title: "Check your learning", lessons: [
    { title: "Knowledge check", status: "draft" },
    { title: "Reflection", status: "draft" },
  ]},
];

export const lessons = sections.flatMap((section) => section.lessons);

export const starterBlocks: Block[] = [
  { id: 1, kind: "text", title: "Understanding linear relationships", body: "A linear relationship describes how one quantity changes at a constant rate in relation to another." },
  { id: 2, kind: "callout", title: "Key idea", body: "The gradient tells us how steep a line is. Click the note icon in learner mode to bring this idea into focus." },
  { id: 3, kind: "question", title: "Quick check", body: "A line passes through (1, 3) and (4, 9). What is its gradient?" },
];
