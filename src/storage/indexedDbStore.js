import { normalizeOakProject } from "../core/oakFile.js";

export const OAK_DB_NAME = "oak_studio_db";
export const OAK_DB_VERSION = 1;
export const OAK_STORE_NAME = "projects";
export const OAK_ACTIVE_KEY = "active_project";

/**
 * Open the local-first IndexedDB database (accepts optional custom `indexedDB` factory for testing).
 */
export function openOakDatabase(idbFactory = globalThis.indexedDB) {
  if (!idbFactory) {
    return Promise.reject(new Error("IndexedDB is not available in this environment."));
  }
  return new Promise((resolve, reject) => {
    const req = idbFactory.open(OAK_DB_NAME, OAK_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OAK_STORE_NAME)) {
        db.createObjectStore(OAK_STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB."));
  });
}

/**
 * Save the normalized oak project into IndexedDB under `active_project`.
 */
export async function saveProjectToIndexedDB(project, idbFactory = globalThis.indexedDB) {
  const normalized = normalizeOakProject(project);
  const db = await openOakDatabase(idbFactory);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OAK_STORE_NAME, "readwrite");
      const store = tx.objectStore(OAK_STORE_NAME);
      const record = { key: OAK_ACTIVE_KEY, updatedAt: Date.now(), project: normalized };
      const req = store.put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error || new Error("Failed to write project to IndexedDB."));
    });
  } finally {
    db.close();
  }
}

/**
 * Load the last auto-saved oak project from IndexedDB, or `null` if none exists.
 */
export async function loadProjectFromIndexedDB(idbFactory = globalThis.indexedDB) {
  const db = await openOakDatabase(idbFactory);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OAK_STORE_NAME, "readonly");
      const store = tx.objectStore(OAK_STORE_NAME);
      const req = store.get(OAK_ACTIVE_KEY);
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec || !rec.project) {
          resolve(null);
          return;
        }
        resolve(normalizeOakProject(rec.project));
      };
      req.onerror = () => reject(req.error || new Error("Failed to read project from IndexedDB."));
    });
  } finally {
    db.close();
  }
}

/**
 * Remove the stored project from IndexedDB.
 */
export async function clearProjectInIndexedDB(idbFactory = globalThis.indexedDB) {
  const db = await openOakDatabase(idbFactory);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OAK_STORE_NAME, "readwrite");
      const store = tx.objectStore(OAK_STORE_NAME);
      const req = store.delete(OAK_ACTIVE_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Failed to clear project in IndexedDB."));
    });
  } finally {
    db.close();
  }
}

/**
 * Create a debounced auto-saver for continuous edits.
 */
export function createDebouncedAutoSaver(saveFn, delayMs = 400, onStatus = null) {
  let timer = null;
  let lastPromise = Promise.resolve();

  const flush = (project) => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (onStatus) onStatus("saving");
    lastPromise = Promise.resolve()
      .then(() => saveFn(project))
      .then((res) => {
        if (onStatus) onStatus("saved", res);
        return res;
      })
      .catch((err) => {
        if (onStatus) onStatus("error", err);
        throw err;
      });
    return lastPromise;
  };

  const schedule = (project) => {
    if (timer) clearTimeout(timer);
    if (onStatus) onStatus("pending");
    timer = setTimeout(() => {
      timer = null;
      flush(project).catch(() => {});
    }, delayMs);
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return { schedule, flush, cancel };
}
