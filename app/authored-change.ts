function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value)
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

/**
 * Applies the delta authored against a render snapshot to the latest entity.
 * Unchanged snapshot fields keep newer async/concurrent values, while explicit
 * removals and nested edits still behave exactly as the author requested.
 */
export function mergeAuthoredChange<T extends object>(
  current: T,
  previous: T,
  updated: T,
): T {
  const currentRecord = current as Record<string, unknown>;
  const previousRecord = previous as Record<string, unknown>;
  const updatedRecord = updated as Record<string, unknown>;
  const keys = new Set([...Object.keys(previousRecord), ...Object.keys(updatedRecord)]);
  let nextRecord: Record<string, unknown> | undefined;

  for (const key of keys) {
    const previousHasKey = Object.hasOwn(previousRecord, key);
    const updatedHasKey = Object.hasOwn(updatedRecord, key);
    const previousValue = previousRecord[key];
    const updatedValue = updatedRecord[key];
    if (previousHasKey === updatedHasKey && Object.is(previousValue, updatedValue)) continue;

    nextRecord ??= { ...currentRecord };
    if (!updatedHasKey) {
      delete nextRecord[key];
      continue;
    }
    const currentValue = currentRecord[key];
    nextRecord[key] = isPlainRecord(currentValue)
      && isPlainRecord(previousValue)
      && isPlainRecord(updatedValue)
      ? mergeAuthoredChange(currentValue, previousValue, updatedValue)
      : updatedValue;
  }

  return (nextRecord ?? currentRecord) as T;
}
