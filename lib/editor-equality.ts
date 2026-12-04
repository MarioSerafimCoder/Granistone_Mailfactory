// Editor values are immutable JSON data. Shared references skip unchanged
// branches, including large local image URLs, without serializing a snapshot.
export function sameEditorValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => sameEditorValue(value, b[i]));
  }
  const first = a as Record<string, unknown>, second = b as Record<string, unknown>;
  const keys = Object.keys(first).filter(key => first[key] !== undefined);
  return keys.length === Object.keys(second).filter(key => second[key] !== undefined).length
    && keys.every(key => sameEditorValue(first[key], second[key]));
}
