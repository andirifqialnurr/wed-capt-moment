export class BackendError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly retryAfter?: number) {
    super(message);
  }
}

export function unavailable() {
  return new BackendError(503, "BACKEND_UNAVAILABLE", "Backend belum tersedia. Foto belum dikirim atau disimpan ke server.", 30);
}
