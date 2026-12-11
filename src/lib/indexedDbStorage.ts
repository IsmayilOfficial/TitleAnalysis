import { DatasetEntry } from '../types/analysis';

const DB_NAME = 'titleanalysis_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'datasets';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function loadCustomDatasetsFromIdb(): Promise<DatasetEntry[] | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result)
          ? (req.result as DatasetEntry[])
          : [];
        items.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
        resolve(items.map((item) => ({ ...item, storageBackend: 'indexeddb' })));
      };
      req.onerror = () =>
        reject(req.error ?? new Error('Failed to read IndexedDB store.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveDatasetToIdb(entry: DatasetEntry): Promise<boolean> {
  if (entry.isBuiltIn) return true;
  try {
    const db = await openDatabase();
    const sanitized: DatasetEntry = {
      ...entry,
      storageBackend: 'indexeddb',
      rawCsvPreview: entry.rawCsvPreview
        ? {
            ...entry.rawCsvPreview,
            rows: entry.rawCsvPreview.rows.slice(0, 25),
          }
        : undefined,
    };

    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(sanitized);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to persist dataset in IndexedDB.'));
      };
    });
  } catch {
    return false;
  }
}

export async function removeDatasetFromIdb(id: string): Promise<boolean> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete dataset from IndexedDB.'));
      };
    });
  } catch {
    return false;
  }
}

export async function clearAllDatasetsFromIdb(): Promise<boolean> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to clear IndexedDB store.'));
      };
    });
  } catch {
    return false;
  }
}
