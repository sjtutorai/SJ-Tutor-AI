/**
 * Safe browser storage utilities that prevent QuotaExceededError crashes
 * (including Firestore's b815 internal assertion when localStorage is full).
 */

const MAX_SHARED_CACHE_KEYS = 8;
const MAX_SINGLE_VALUE_CHARS = 350_000; // ~350KB cap per localStorage entry

/**
 * Purges stale Firestore multi-tab coordination keys and oversized temporary caches
 * from localStorage on boot so browser storage never hits the 5MB ceiling.
 */
export function purgeBloatedLocalStorage(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }

  try {
    const keysToRemove: string[] = [];
    const sharedEntries: { key: string; size: number }[] = [];

    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;

      // Remove legacy Firestore multi-tab coordination entries that cause b815 QuotaExceededError
      if (
        key.startsWith('firestore_targets_') ||
        key.startsWith('firestore_clients_') ||
        key.startsWith('firestore_mutations_') ||
        key.startsWith('firestore_sequence_number_') ||
        key.startsWith('firestore_online_state_') ||
        key.startsWith('firestore_primary_lease_')
      ) {
        keysToRemove.push(key);
        continue;
      }

      const raw = window.localStorage.getItem(key) || '';
      if (key.startsWith('sjtutor_shared_')) {
        sharedEntries.push({ key, size: raw.length });
      } else if (
        raw.length > 750_000 &&
        (key.startsWith('sjtutor_autosave_') ||
          key === 'sjtutor_active_chat_state' ||
          key.startsWith('history_'))
      ) {
        // Trim oversized cached history/autosave snapshots while keeping user profile intact
        keysToRemove.push(key);
      }
    }

    for (const key of keysToRemove) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore individual removal errors
      }
    }

    // Keep at most the newest/smallest shared cache items
    if (sharedEntries.length > MAX_SHARED_CACHE_KEYS) {
      sharedEntries.sort((a, b) => b.size - a.size);
      const excess = sharedEntries.slice(0, sharedEntries.length - MAX_SHARED_CACHE_KEYS);
      for (const item of excess) {
        try {
          window.localStorage.removeItem(item.key);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

/**
 * Safely writes to localStorage with automatic eviction of temporary caches on QuotaExceededError.
 */
export function safeLocalStorageSet(key: string, value: string): boolean {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return false;
  }

  // Prevent any single oversized blob (e.g. embedded base64 media) from filling localStorage
  if (value.length > MAX_SINGLE_VALUE_CHARS && !key.startsWith('profile_')) {
    return false;
  }

  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Evict bulky transient caches and retry once
    purgeBloatedLocalStorage();
    try {
      const evictCandidates: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (
          k &&
          (k.startsWith('sjtutor_shared_') ||
            k.startsWith('sjtutor_autosave_') ||
            k.startsWith('firestore_'))
        ) {
          evictCandidates.push(k);
        }
      }
      for (const k of evictCandidates) {
        window.localStorage.removeItem(k);
      }
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}
