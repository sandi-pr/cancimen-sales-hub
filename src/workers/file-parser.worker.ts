import { parseUploadedFile } from '@/lib/parsers/detect';
import { SourceKind } from '@/lib/types';

self.onmessage = async (
  e: MessageEvent<{ name: string; buffer: ArrayBuffer; overrideKind?: SourceKind }>
) => {
  try {
    const result = await parseUploadedFile(
      { name: e.data.name, buffer: e.data.buffer },
      e.data.overrideKind
    );
    self.postMessage({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca file.';
    self.postMessage({ ok: false, error: message });
  }
};
