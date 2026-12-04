/** Feature flags: a ?name=1 or ?name=0 URL param wins, else the persisted toggle, else the default. No DOM. */

export interface FlagStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const PREFIX = 'doodle-mirror.flag.';

/** Parses "1", "true", "on" as true and "0", "false", "off" as false. Anything else is null. */
export function parseFlagValue(raw: string | null | undefined): boolean | null {
  if (raw === null || raw === undefined) return null;
  const v = raw.trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'on') return true;
  if (v === '0' || v === 'false' || v === 'off') return false;
  return null;
}

/** Reads `name` from a query string such as "?air=1". */
export function flagFromSearch(search: string, name: string): boolean | null {
  return parseFlagValue(new URLSearchParams(search).get(name));
}

function readStored(storage: FlagStorage | null, name: string): boolean | null {
  try {
    return parseFlagValue(storage?.getItem(PREFIX + name));
  } catch {
    return null;
  }
}

/** URL param, then stored toggle, then `fallback`. */
export function resolveFlag(name: string, search: string, storage: FlagStorage | null, fallback: boolean): boolean {
  return flagFromSearch(search, name) ?? readStored(storage, name) ?? fallback;
}

/** Persists a toggle. Storage failures (private mode, quota) are ignored. */
export function persistFlag(name: string, on: boolean, storage: FlagStorage | null): void {
  try {
    storage?.setItem(PREFIX + name, on ? '1' : '0');
  } catch {
    // Not persisting is fine.
  }
}
