import fs from 'node:fs';
import path from 'node:path';
import type { ServerStore } from '../store';

interface SerializedStore extends Omit<ServerStore, 'likesByPost' | 'savesByUser' | 'hiddenByUser'> {
  likesByPost: Record<string, string[]>;
  savesByUser: Record<string, string[]>;
  hiddenByUser: Record<string, string[]>;
}

function serialize(store: ServerStore): SerializedStore {
  return {
    ...store,
    likesByPost: Object.fromEntries(
      Object.entries(store.likesByPost).map(([k, v]) => [k, Array.from(v)]),
    ),
    savesByUser: Object.fromEntries(
      Object.entries(store.savesByUser).map(([k, v]) => [k, Array.from(v)]),
    ),
    hiddenByUser: Object.fromEntries(
      Object.entries(store.hiddenByUser).map(([k, v]) => [k, Array.from(v)]),
    ),
  };
}

function deserialize(raw: SerializedStore): ServerStore {
  return {
    ...raw,
    likesByPost: Object.fromEntries(
      Object.entries(raw.likesByPost ?? {}).map(([k, v]) => [k, new Set(v)]),
    ),
    savesByUser: Object.fromEntries(
      Object.entries(raw.savesByUser ?? {}).map(([k, v]) => [k, new Set(v)]),
    ),
    hiddenByUser: Object.fromEntries(
      Object.entries(raw.hiddenByUser ?? {}).map(([k, v]) => [k, new Set(v)]),
    ),
    muteScopeByUser: raw.muteScopeByUser ?? {},
    savedAudioByUser: raw.savedAudioByUser ?? {},
    creativeRefsByUser: raw.creativeRefsByUser ?? {},
    playbackPrefsByUser: raw.playbackPrefsByUser ?? {},
    postSettingsById: raw.postSettingsById ?? {},
  };
}

export function loadDevStoreFile(filePath: string): ServerStore | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return deserialize(JSON.parse(raw) as SerializedStore);
  } catch {
    return null;
  }
}

export function saveDevStoreFile(filePath: string, store: ServerStore): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(serialize(store), null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}
