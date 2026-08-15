import {
  type BlockKind,
  type LessonBlock,
  type LessonDocument,
  type LessonSection,
} from "./lesson-document";
import {
  getAllowedBlockKinds,
  sectionAcceptsBlocks,
} from "./lesson-section-registry";

function assertInsertionIndex(index: number, length: number, label: string): void {
  if (!Number.isInteger(index) || index < 0 || index > length) {
    throw new RangeError(`${label} must be a whole number from 0 to ${length}.`);
  }
}

function findSectionIndex(document: LessonDocument, sectionId: string): number {
  const index = document.sections.findIndex((section) => section.id === sectionId);
  if (index < 0) throw new Error(`Section "${sectionId}" does not exist.`);
  return index;
}

function findBlock(document: LessonDocument, blockId: string): LessonBlock {
  const block = document.blocks.find((candidate) => candidate.id === blockId);
  if (!block) throw new Error(`Block "${blockId}" does not exist.`);
  return block;
}

function assertSectionAcceptsBlock(section: LessonSection, block: LessonBlock): void {
  if (!sectionAcceptsBlocks(section.type)) {
    throw new Error(`${section.type} sections cannot contain blocks.`);
  }
  if (!getAllowedBlockKinds(section.type).includes(block.kind as BlockKind)) {
    throw new Error(`${block.kind} blocks are not allowed in ${section.type} sections.`);
  }
}

function copySectionWithBlockIds(
  section: LessonSection,
  blockIds: string[],
): LessonSection {
  return { ...section, blockIds } as LessonSection;
}

/** Adds a persisted section without changing canonical block ownership. */
export function addLessonSection(
  document: LessonDocument,
  section: LessonSection,
  index = document.sections.length,
): LessonDocument {
  if (section.id.trim().length === 0) throw new Error("A stable section id is required.");
  if (document.sections.some((candidate) => candidate.id === section.id)) {
    throw new Error(`Section id "${section.id}" already exists.`);
  }
  assertInsertionIndex(index, document.sections.length, "Section index");
  if (!sectionAcceptsBlocks(section.type) && section.blockIds.length > 0) {
    throw new Error(`${section.type} sections cannot contain blocks.`);
  }

  const existingMembership = new Set(document.sections.flatMap((candidate) => candidate.blockIds));
  const nextMembership = new Set<string>();
  section.blockIds.forEach((blockId) => {
    if (nextMembership.has(blockId)) throw new Error(`Block "${blockId}" appears more than once in the new section.`);
    nextMembership.add(blockId);
    if (existingMembership.has(blockId)) throw new Error(`Block "${blockId}" is already assigned to a section.`);
    assertSectionAcceptsBlock(section, findBlock(document, blockId));
  });

  const sections = document.sections.slice();
  sections.splice(index, 0, copySectionWithBlockIds(section, [...section.blockIds]));
  return { ...document, sections };
}

/** Removes only the section; its canonical blocks remain available and unassigned. */
export function removeLessonSection(
  document: LessonDocument,
  sectionId: string,
): LessonDocument {
  const index = findSectionIndex(document, sectionId);
  return {
    ...document,
    sections: document.sections.filter((_section, candidateIndex) => candidateIndex !== index),
  };
}

export function reorderLessonSection(
  document: LessonDocument,
  sectionId: string,
  toIndex: number,
): LessonDocument {
  const fromIndex = findSectionIndex(document, sectionId);
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= document.sections.length) {
    throw new RangeError(`Section index must be a whole number from 0 to ${Math.max(0, document.sections.length - 1)}.`);
  }
  if (fromIndex === toIndex) return document;
  const sections = document.sections.slice();
  const [section] = sections.splice(fromIndex, 1);
  sections.splice(toIndex, 0, section);
  return { ...document, sections };
}

/**
 * Assigns a block atomically. Existing membership is removed before the block
 * is inserted at its new position, so a block can never be duplicated.
 */
export function assignBlockToSection(
  document: LessonDocument,
  blockId: string,
  sectionId: string,
  index?: number,
): LessonDocument {
  const targetIndex = findSectionIndex(document, sectionId);
  const block = findBlock(document, blockId);
  const target = document.sections[targetIndex];
  assertSectionAcceptsBlock(target, block);

  const targetBlockIds = target.blockIds.filter((candidate) => candidate !== blockId);
  const insertionIndex = index ?? targetBlockIds.length;
  assertInsertionIndex(insertionIndex, targetBlockIds.length, "Block index");
  targetBlockIds.splice(insertionIndex, 0, blockId);

  const sections = document.sections.map((section, sectionIndex) => {
    if (sectionIndex === targetIndex) return copySectionWithBlockIds(section, targetBlockIds);
    if (!section.blockIds.includes(blockId)) return section;
    return copySectionWithBlockIds(section, section.blockIds.filter((candidate) => candidate !== blockId));
  });
  return { ...document, sections };
}

export function unassignBlockFromSections(
  document: LessonDocument,
  blockId: string,
): LessonDocument {
  findBlock(document, blockId);
  let changed = false;
  const sections = document.sections.map((section) => {
    if (!section.blockIds.includes(blockId)) return section;
    changed = true;
    return copySectionWithBlockIds(section, section.blockIds.filter((candidate) => candidate !== blockId));
  });
  return changed ? { ...document, sections } : document;
}

export function reorderSectionBlock(
  document: LessonDocument,
  sectionId: string,
  blockId: string,
  toIndex: number,
): LessonDocument {
  const sectionIndex = findSectionIndex(document, sectionId);
  const section = document.sections[sectionIndex];
  const fromIndex = section.blockIds.indexOf(blockId);
  if (fromIndex < 0) throw new Error(`Block "${blockId}" is not assigned to section "${sectionId}".`);
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= section.blockIds.length) {
    throw new RangeError(`Block index must be a whole number from 0 to ${Math.max(0, section.blockIds.length - 1)}.`);
  }
  if (fromIndex === toIndex) return document;
  const blockIds = section.blockIds.slice();
  const [movedBlockId] = blockIds.splice(fromIndex, 1);
  blockIds.splice(toIndex, 0, movedBlockId);
  const sections = document.sections.slice();
  sections[sectionIndex] = copySectionWithBlockIds(section, blockIds);
  return { ...document, sections };
}
