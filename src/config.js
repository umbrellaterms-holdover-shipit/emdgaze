// Arrays are replaced as a whole; objects merge recursively.
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const safe = k => !['__proto__','constructor','prototype'].includes(k);
export function merge(base, patch) {
  if (!plain(patch)) return patch;
  const result = plain(base) ? {...base} : {};
  for (const [k,v] of Object.entries(patch)) {
    if (safe(k)) result[k] = plain(v) ? merge(result[k],v) : v;
  }
  return result;
}
export function overrides(base, next) {
  const result = {};
  for (const [k,v] of Object.entries(next)) {
    if (!safe(k)) continue;
    if (plain(v) && plain(base[k])) {
      const delta = overrides(base[k],v);
      if (Object.keys(delta).length) result[k] = delta;
    } else if (JSON.stringify(base[k]) !== JSON.stringify(v)) result[k] = v;
  }
  return result;
}
export const STORAGE_KEY = 'emdgaze-overrides-v1';
