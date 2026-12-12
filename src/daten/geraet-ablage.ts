// Große Entwürfe auf dem Gerät ablegen (Andy 12.12.: „Zwischenspeichern nicht möglich: Speicher voll“).
// Der normale Gerätespeicher (localStorage) fasst am iPhone nur etwa 5 MB. Ein CutUp-Entwurf mit
// mehreren Fotos ist schnell größer. IndexedDB fasst viel mehr. Hier nur: ablegen, holen, löschen.
// Geht IndexedDB nicht (z. B. sehr alter Browser), meldet `ablegen` false.

const DB_NAME = 'abate-ablage';
const FACH = 'entwuerfe';

let offen: Promise<IDBDatabase> | null = null;

function oeffnen(): Promise<IDBDatabase> {
  offen ??= new Promise<IDBDatabase>((fertig, fehler) => {
    if (typeof indexedDB === 'undefined') { fehler(new Error('IndexedDB fehlt')); return; }
    const anfrage = indexedDB.open(DB_NAME, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(FACH);
    anfrage.onsuccess = () => fertig(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error ?? new Error('IndexedDB geht nicht'));
  }).catch((f) => { offen = null; throw f; });
  return offen;
}

function schritt<T>(modus: IDBTransactionMode, tun: (fach: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return oeffnen().then((db) => new Promise<T>((fertig, fehler) => {
    const t = db.transaction(FACH, modus);
    const anfrage = tun(t.objectStore(FACH));
    t.oncomplete = () => fertig(anfrage.result);
    t.onerror = () => fehler(t.error ?? anfrage.error);
    t.onabort = () => fehler(t.error ?? new Error('abgebrochen'));
  }));
}

/** Ablegen. true = geklappt. */
export async function ablegen(schluessel: string, wert: unknown): Promise<boolean> {
  try {
    await schritt('readwrite', (f) => f.put(wert, schluessel));
    return true;
  } catch {
    return false;
  }
}

export async function holen<T>(schluessel: string): Promise<T | null> {
  try {
    return ((await schritt('readonly', (f) => f.get(schluessel))) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function wegwerfen(schluessel: string): Promise<void> {
  try { await schritt('readwrite', (f) => f.delete(schluessel)); } catch { /* egal */ }
}
