import {
  MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS,
  isEmbeddedImageSource,
} from "./image-source";
import type {
  AssetIntent,
  LessonBlock,
  LessonDocument,
  LessonSection,
} from "./lesson-document";
import { isBlockKindAllowedInSection } from "./lesson-section-registry";

export type LessonBlockSection = Extract<
  LessonSection,
  { type: "content" | "practice" | "recap" }
>;

/**
 * A persisted insertion boundary is anchored to neighbouring block identities,
 * not a render-time array index. Either anchor may survive an intervening edit.
 */
export type BlockInsertionBoundary = Readonly<{
  sectionId: string;
  /** The block currently to the right of the insertion point. */
  beforeBlockId?: string;
  /** The block currently to the left of the insertion point. */
  afterBlockId?: string;
}>;

export type BlockMoveDirection = "up" | "down";

export type LessonCompositionFailureCode =
  | "missing-section"
  | "section-rejects-blocks"
  | "missing-block"
  | "block-not-in-section"
  | "invalid-boundary"
  | "duplicate-block-id"
  | "missing-asset"
  | "duplicate-asset-id"
  | "invalid-identity"
  | "embedded-image-budget";

export type LessonCompositionResult<T extends object> =
  | ({ ok: true; document: LessonDocument } & T)
  | {
      ok: false;
      document: LessonDocument;
      code: LessonCompositionFailureCode;
      error: string;
    };

export type DuplicateBlockIdentity = Readonly<{
  blockId: string;
  /** Required only when duplicating an image or video block. */
  assetId?: string;
  /** Optional deterministic replacements; otherwise IDs derive from blockId. */
  interactionIds?: readonly string[];
}>;

function failure<T extends object>(
  document: LessonDocument,
  code: LessonCompositionFailureCode,
  error: string,
): LessonCompositionResult<T> {
  return { ok: false, document, code, error };
}

function isBlockSection(section: LessonSection): section is LessonBlockSection {
  return section.type === "content" || section.type === "practice" || section.type === "recap";
}

function hasStableId(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function countEmbeddedImageSourceChars(document: LessonDocument): number {
  const sectionChars = document.sections.reduce((total, section) => {
    if (section.type === "title" && isEmbeddedImageSource(section.presentation.cover?.url)) {
      return total + section.presentation.cover.url.length;
    }
    if (section.type === "outcomes" && isEmbeddedImageSource(section.presentation.image?.url)) {
      return total + section.presentation.image.url.length;
    }
    return total;
  }, 0);

  return document.assets.reduce(
    (total, asset) => total + (
      asset.kind === "image" && isEmbeddedImageSource(asset.url)
        ? asset.url.length
        : 0
    ),
    sectionChars,
  );
}

export function resolveBlockInsertionBoundary(
  document: LessonDocument,
  boundary: BlockInsertionBoundary,
): LessonCompositionResult<{ section: LessonBlockSection; index: number }> {
  const section = document.sections.find((candidate) => candidate.id === boundary.sectionId);
  if (!section) {
    return failure(document, "missing-section", `Section "${boundary.sectionId}" does not exist.`);
  }
  if (!isBlockSection(section)) {
    return failure(document, "section-rejects-blocks", `${section.type} sections cannot contain blocks.`);
  }

  const suppliedBefore = boundary.beforeBlockId !== undefined;
  const suppliedAfter = boundary.afterBlockId !== undefined;
  if (
    (suppliedBefore && !hasStableId(boundary.beforeBlockId))
    || (suppliedAfter && !hasStableId(boundary.afterBlockId))
  ) {
    return failure(document, "invalid-boundary", "Insertion boundary block IDs must not be blank.");
  }

  // The right-hand anchor has priority. If it was deleted while the library
  // was open, the surviving left-hand anchor still preserves the boundary.
  const beforeIndex = hasStableId(boundary.beforeBlockId)
    ? section.blockIds.indexOf(boundary.beforeBlockId)
    : -1;
  if (beforeIndex >= 0) return { ok: true, document, section, index: beforeIndex };

  const afterIndex = hasStableId(boundary.afterBlockId)
    ? section.blockIds.indexOf(boundary.afterBlockId)
    : -1;
  if (afterIndex >= 0) return { ok: true, document, section, index: afterIndex + 1 };

  if (suppliedBefore || suppliedAfter) {
    return failure(
      document,
      "invalid-boundary",
      "The blocks that defined this insertion point are no longer in the selected section.",
    );
  }

  return { ok: true, document, section, index: section.blockIds.length };
}

function validateNewAssets(
  document: LessonDocument,
  assets: readonly AssetIntent[],
): LessonCompositionResult<{ assetsById: Map<string, AssetIntent> }> {
  const assetsById = new Map(document.assets.map((asset) => [asset.id, asset]));
  for (const asset of assets) {
    if (!hasStableId(asset.id)) {
      return failure(document, "invalid-identity", "Every inserted asset needs a stable ID.");
    }
    if (assetsById.has(asset.id)) {
      return failure(document, "duplicate-asset-id", `Asset ID "${asset.id}" already exists.`);
    }
    assetsById.set(asset.id, asset);
  }
  return { ok: true, document, assetsById };
}

export function insertBlocksAtBoundary(
  document: LessonDocument,
  boundary: BlockInsertionBoundary,
  blocks: readonly LessonBlock[],
  assets: readonly AssetIntent[] = [],
): LessonCompositionResult<{
  insertedBlockIds: string[];
  boundary: BlockInsertionBoundary;
}> {
  const resolved = resolveBlockInsertionBoundary(document, boundary);
  if (!resolved.ok) return resolved;

  const assetValidation = validateNewAssets(document, assets);
  if (!assetValidation.ok) return assetValidation;

  const existingBlockIds = new Set(document.blocks.map((block) => block.id));
  const insertedBlockIds: string[] = [];
  for (const block of blocks) {
    if (!hasStableId(block.id)) {
      return failure(document, "invalid-identity", "Every inserted block needs a stable ID.");
    }
    if (existingBlockIds.has(block.id)) {
      return failure(document, "duplicate-block-id", `Block ID "${block.id}" already exists.`);
    }
    if (!isBlockKindAllowedInSection(resolved.section.type, block.kind)) {
      return failure(
        document,
        "section-rejects-blocks",
        `${block.kind} blocks are not allowed in ${resolved.section.type} sections.`,
      );
    }
    if (block.kind === "image" || block.kind === "video") {
      const asset = assetValidation.assetsById.get(block.assetId);
      if (!asset || asset.kind !== block.kind) {
        return failure(
          document,
          "missing-asset",
          `${block.kind} block "${block.id}" needs a matching ${block.kind} asset.`,
        );
      }
    }
    existingBlockIds.add(block.id);
    insertedBlockIds.push(block.id);
  }

  if (!insertedBlockIds.length && !assets.length) {
    return { ok: true, document, insertedBlockIds, boundary };
  }

  const nextBlockIds = resolved.section.blockIds.slice();
  nextBlockIds.splice(resolved.index, 0, ...insertedBlockIds);
  const nextDocument: LessonDocument = {
    ...document,
    assets: [...document.assets, ...assets],
    blocks: [...document.blocks, ...blocks],
    sections: document.sections.map((section) => section.id === resolved.section.id
      ? { ...section, blockIds: nextBlockIds } as LessonSection
      : section),
  };

  const previousEmbeddedChars = countEmbeddedImageSourceChars(document);
  const nextEmbeddedChars = countEmbeddedImageSourceChars(nextDocument);
  if (
    nextEmbeddedChars > previousEmbeddedChars
    && nextEmbeddedChars > MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS
  ) {
    return failure(
      document,
      "embedded-image-budget",
      "Duplicating this image would exceed the lesson's portable-image budget.",
    );
  }

  const nextBoundary = insertedBlockIds.length
    ? { sectionId: resolved.section.id, afterBlockId: insertedBlockIds.at(-1) }
    : boundary;
  return {
    ok: true,
    document: nextDocument,
    insertedBlockIds,
    boundary: nextBoundary,
  };
}

export function duplicateBlockAfter(
  document: LessonDocument,
  sectionId: string,
  sourceBlockId: string,
  identity: DuplicateBlockIdentity,
): LessonCompositionResult<{
  duplicatedBlockId: string;
  duplicatedAssetId?: string;
}> {
  const section = document.sections.find((candidate) => candidate.id === sectionId);
  if (!section) return failure(document, "missing-section", `Section "${sectionId}" does not exist.`);
  if (!isBlockSection(section)) {
    return failure(document, "section-rejects-blocks", `${section.type} sections cannot contain blocks.`);
  }
  if (!section.blockIds.includes(sourceBlockId)) {
    return failure(
      document,
      "block-not-in-section",
      `Block "${sourceBlockId}" is not assigned to section "${sectionId}".`,
    );
  }
  const source = document.blocks.find((block) => block.id === sourceBlockId);
  if (!source) return failure(document, "missing-block", `Block "${sourceBlockId}" does not exist.`);
  if (!hasStableId(identity.blockId) || identity.blockId === sourceBlockId) {
    return failure(document, "invalid-identity", "The duplicate needs a new stable block ID.");
  }

  const sourceInteractions = source.interactions ?? [];
  if (
    identity.interactionIds !== undefined
    && identity.interactionIds.length !== sourceInteractions.length
  ) {
    return failure(
      document,
      "invalid-identity",
      "Supply exactly one interaction ID for each interaction on the duplicated block.",
    );
  }
  const interactionIds = sourceInteractions.map((_interaction, index) =>
    identity.interactionIds?.[index] ?? `${identity.blockId}-interaction-${index + 1}`);
  if (
    interactionIds.some((id) => !hasStableId(id))
    || new Set(interactionIds).size !== interactionIds.length
  ) {
    return failure(document, "invalid-identity", "Duplicated interaction IDs must be non-blank and unique.");
  }

  const duplicate = structuredClone(source) as LessonBlock;
  duplicate.id = identity.blockId;
  if (source.interactions) {
    duplicate.interactions = source.interactions.map((interaction, index) => ({
      ...structuredClone(interaction),
      id: interactionIds[index],
      ...(interaction.targetId === source.id ? { targetId: identity.blockId } : {}),
    }));
  }

  let duplicatedAsset: AssetIntent | undefined;
  if (source.kind === "image" || source.kind === "video") {
    if (!hasStableId(identity.assetId)) {
      return failure(document, "invalid-identity", `Duplicating a ${source.kind} block requires a new asset ID.`);
    }
    const sourceAsset = document.assets.find((asset) => asset.id === source.assetId);
    if (!sourceAsset || sourceAsset.kind !== source.kind) {
      return failure(
        document,
        "missing-asset",
        `${source.kind} block "${source.id}" does not have a matching source asset.`,
      );
    }
    duplicatedAsset = { ...structuredClone(sourceAsset), id: identity.assetId };
    (duplicate as Extract<LessonBlock, { kind: "image" | "video" }>).assetId = identity.assetId;
  } else if (identity.assetId !== undefined) {
    return failure(document, "invalid-identity", "Only image and video duplicates can receive a new asset ID.");
  }

  const inserted = insertBlocksAtBoundary(
    document,
    { sectionId, afterBlockId: sourceBlockId },
    [duplicate],
    duplicatedAsset ? [duplicatedAsset] : [],
  );
  if (!inserted.ok) return inserted;
  return {
    ok: true,
    document: inserted.document,
    duplicatedBlockId: identity.blockId,
    ...(duplicatedAsset ? { duplicatedAssetId: duplicatedAsset.id } : {}),
  };
}

export function removeBlocksFromLesson(
  document: LessonDocument,
  blockIds: readonly string[],
): LessonCompositionResult<{ removedBlockIds: string[] }> {
  const requestedIds = new Set(blockIds.filter(hasStableId));
  if (!requestedIds.size) return { ok: true, document, removedBlockIds: [] };

  const removedBlocks = document.blocks.filter((block) => requestedIds.has(block.id));
  const removedBlockIds = removedBlocks.map((block) => block.id);
  const originalRetainedBlocks = document.blocks.filter((block) => !requestedIds.has(block.id));
  const retainedBlocks = originalRetainedBlocks
    .map((block) => {
      if (!block.interactions?.some((interaction) =>
        hasStableId(interaction.targetId) && requestedIds.has(interaction.targetId))) {
        return block;
      }
      return {
        ...block,
        interactions: block.interactions.map((interaction) => {
          if (!hasStableId(interaction.targetId) || !requestedIds.has(interaction.targetId)) {
            return interaction;
          }
          const nextInteraction = { ...interaction };
          delete nextInteraction.targetId;
          return nextInteraction;
        }),
      } as LessonBlock;
    });

  const removedReferencedAssetIds = new Set(removedBlocks.flatMap((block) =>
    block.kind === "image" || block.kind === "video" ? [block.assetId] : []));
  const retainedReferencedAssetIds = new Set(retainedBlocks.flatMap((block) =>
    block.kind === "image" || block.kind === "video" ? [block.assetId] : []));
  const assets = document.assets.filter((asset) =>
    !removedReferencedAssetIds.has(asset.id) || retainedReferencedAssetIds.has(asset.id));
  const sections = document.sections.map((section) => {
    if (!section.blockIds.some((blockId) => requestedIds.has(blockId))) return section;
    return {
      ...section,
      blockIds: section.blockIds.filter((blockId) => !requestedIds.has(blockId)),
    } as LessonSection;
  });

  const changed = removedBlocks.length > 0
    || assets.length !== document.assets.length
    || sections.some((section, index) => section !== document.sections[index])
    || retainedBlocks.some((block, index) => block !== originalRetainedBlocks[index]);
  if (!changed) return { ok: true, document, removedBlockIds };
  return {
    ok: true,
    document: { ...document, assets, blocks: retainedBlocks, sections },
    removedBlockIds,
  };
}

export function removeSectionContents(
  document: LessonDocument,
  sectionId: string,
): LessonCompositionResult<{ removedBlockIds: string[] }> {
  const section = document.sections.find((candidate) => candidate.id === sectionId);
  if (!section) return failure(document, "missing-section", `Section "${sectionId}" does not exist.`);
  return removeBlocksFromLesson(document, section.blockIds);
}

export function moveBlockByDirection(
  document: LessonDocument,
  sectionId: string,
  blockId: string,
  direction: BlockMoveDirection,
): LessonCompositionResult<{ moved: boolean; index: number }> {
  const sectionIndex = document.sections.findIndex((section) => section.id === sectionId);
  if (sectionIndex < 0) {
    return failure(document, "missing-section", `Section "${sectionId}" does not exist.`);
  }
  const section = document.sections[sectionIndex];
  if (!isBlockSection(section)) {
    return failure(document, "section-rejects-blocks", `${section.type} sections cannot contain blocks.`);
  }
  const currentIndex = section.blockIds.indexOf(blockId);
  if (currentIndex < 0) {
    return failure(
      document,
      "block-not-in-section",
      `Block "${blockId}" is not assigned to section "${sectionId}".`,
    );
  }
  const requestedIndex = currentIndex + (direction === "up" ? -1 : 1);
  const nextIndex = Math.max(0, Math.min(section.blockIds.length - 1, requestedIndex));
  if (nextIndex === currentIndex) {
    return { ok: true, document, moved: false, index: currentIndex };
  }

  const nextBlockIds = section.blockIds.slice();
  const [movedBlockId] = nextBlockIds.splice(currentIndex, 1);
  nextBlockIds.splice(nextIndex, 0, movedBlockId);
  const sections = document.sections.slice();
  sections[sectionIndex] = { ...section, blockIds: nextBlockIds };
  return {
    ok: true,
    document: { ...document, sections },
    moved: true,
    index: nextIndex,
  };
}
