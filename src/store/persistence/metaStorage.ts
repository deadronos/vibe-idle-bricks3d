import { createJSONStorage } from 'zustand/middleware';
import { STORAGE_KEY } from '../constants';
import { isDefaultPersisted } from './validators';

const parseSnapshot = (snapshot: string | null) => {
  if (snapshot === null) return undefined;

  try {
    return JSON.parse(snapshot);
  } catch {
    return undefined;
  }
};

/**
 * Checks if there is existing saved game data in local storage.
 *
 * @param {Pick<Storage, 'getItem'>} [storage=localStorage] - The storage provider to check.
 * @returns {boolean} True if valid save data exists.
 */
export const hasExistingStorage = (storage: Pick<Storage, 'getItem'> = localStorage): boolean => {
  try {
    const stored = storage.getItem(STORAGE_KEY);
    if (!stored) return false;
    const parsed = JSON.parse(stored);
    const state = parsed?.state ?? parsed;
    return state && typeof state === 'object' && 'ballCount' in state;
  } catch {
    return false;
  }
};

/**
 * Creates a custom storage engine for Zustand persistence.
 * Implements a "meta" storage mechanism to preserve progress through soft resets.
 *
 * @template T - The type of state being stored.
 * @returns {StateStorage} The storage engine compatible with Zustand.
 */
export const createMetaStorage = <T>() =>
  createJSONStorage<T>(() => ({
    getItem: (name) => {
      const raw = localStorage.getItem(name);
      const meta = localStorage.getItem(name + ':meta');
      const parsedRaw = parseSnapshot(raw);

      // If we have a meta snapshot (meaningful progress) and the primary
      // snapshot is missing or default (e.g. due to test reset), prefer meta.
      if (parsedRaw !== undefined) {
        if (!meta) return raw;

        const parsedMeta = parseSnapshot(meta);

        if (parsedMeta !== undefined) {
          const rawState = parsedRaw?.state ?? parsedRaw;
          const metaState = parsedMeta?.state ?? parsedMeta;

          if (isDefaultPersisted(rawState) && !isDefaultPersisted(metaState)) {
            return meta;
          }
        }

        return raw;
      }

      return parseSnapshot(meta) !== undefined ? meta : null;
    },
    setItem: (name, value) => {
      localStorage.setItem(name, value);
      try {
        const parsed = JSON.parse(value);
        const state = parsed?.state ?? parsed;

        // If this snapshot represents meaningful progress, save it to a
        // companion meta key. This persists through "soft resets" (like
        // those in tests) where the main key might be overwritten with
        // default state.
        if (!isDefaultPersisted(state)) {
          localStorage.setItem(name + ':meta', value);
        }
      } catch {
        // Ignore errors
      }
    },
    removeItem: (name) => {
      localStorage.removeItem(name);
      localStorage.removeItem(name + ':meta');
    },
  }));
