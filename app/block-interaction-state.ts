import type { LessonBlock } from "./lesson-document";

/**
 * Remove a block and clear every interaction that referenced it.
 *
 * Target cleanup applies to every block kind because interactions are part of
 * the shared BaseBlock contract. Required targets are deliberately left blank
 * instead of deleting the action so an author can see and repair the draft.
 */
export function removeBlockAndClearInteractionTargets(
  blocks: readonly LessonBlock[],
  removedBlockId: string,
): LessonBlock[] {
  return blocks
    .filter((block) => block.id !== removedBlockId)
    .map((block) => {
      if (!block.interactions?.some((interaction) => interaction.targetId === removedBlockId)) {
        return block;
      }

      return {
        ...block,
        interactions: block.interactions.map((interaction) => {
          if (interaction.targetId !== removedBlockId) return interaction;
          const nextInteraction = { ...interaction };
          delete nextInteraction.targetId;
          return nextInteraction;
        }),
      } as LessonBlock;
    });
}
