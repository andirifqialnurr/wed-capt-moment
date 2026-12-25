"use client";

import { useCallback, useEffect, useState } from "react";
import { getDemoPhotos, type DemoPhoto } from "./demo-store";

export function useDemoAlbum() {
  const [photos, setPhotos] = useState<DemoPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    getDemoPhotos().then(result => { if (active) { setPhotos(result); setError(""); } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Album tidak dapat dimuat."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  useEffect(() => {
    window.addEventListener("demo-album-change", refresh);
    window.addEventListener("focus", refresh);
    return () => { window.removeEventListener("demo-album-change", refresh); window.removeEventListener("focus", refresh); };
  }, [refresh]);
  return { photos, loading, error, refresh };
}
