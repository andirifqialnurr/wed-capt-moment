export type DemoPhoto = {
  id: string;
  blob: Blob;
  name: string;
  source: "camera" | "twibbon";
  createdAt: string;
  width: number;
  height: number;
};

type StoredPhoto = Omit<DemoPhoto, "blob"> & { blob: Blob | ArrayBuffer; blobType?: string };

const DB_NAME = "ivory-garden-demo-v1";
const STORE = "photos";
export const PHOTO_LIMIT = 7;

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error("Penyimpanan browser tidak tersedia. Coba browser lain."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Penyimpanan lokal tidak bisa dibuka. Izinkan penyimpanan browser."));
    request.onblocked = () => reject(new Error("Tutup tab demo lain, lalu coba kembali."));
  });
}

export async function getDemoPhotos(): Promise<DemoPhoto[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    tx.oncomplete = () => {
      db.close();
      const photos = (request.result as StoredPhoto[]).map(({ blob, blobType, ...photo }) => ({
        ...photo, blob: blob instanceof Blob ? blob : new Blob([blob], { type: blobType || "image/jpeg" }),
      }));
      resolve(photos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    };
    tx.onerror = () => { db.close(); reject(new Error("Album lokal gagal dibaca. Coba kembali.")); };
  });
}

export async function saveDemoPhotos(photos: DemoPhoto[]) {
  const stored = await Promise.all(photos.map(async photo => ({
    ...photo, blob: await photo.blob.arrayBuffer(), blobType: photo.blob.type,
  })));
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    let full = false;
    const count = store.count();
    // Keep count and writes in one transaction so two tabs cannot claim the same slots.
    count.onsuccess = () => {
      if (count.result + stored.length > PHOTO_LIMIT) { full = true; tx.abort(); return; }
      stored.forEach((photo) => store.add(photo));
    };
    tx.oncomplete = () => { db.close(); window.dispatchEvent(new Event("demo-album-change")); resolve(); };
    tx.onabort = () => { db.close(); reject(new Error(full ? "Kuota demo 7 foto sudah terpakai atau tidak cukup untuk pilihan ini." : "Foto belum tersimpan. Penyimpanan browser mungkin penuh.")); };
    tx.onerror = () => {};
  });
}

export async function resetDemoPhotos() {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => { db.close(); window.dispatchEvent(new Event("demo-album-change")); resolve(); };
    tx.onerror = () => { db.close(); reject(new Error("Album demo belum berhasil direset.")); };
  });
}
