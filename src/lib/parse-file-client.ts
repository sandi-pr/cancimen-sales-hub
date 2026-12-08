'use client';

import { parseUploadedFile } from './parsers/detect';
import { ParseResultPreview, SourceKind } from './types';

export async function parseFileInBrowser(
  file: File,
  overrideKind?: SourceKind
): Promise<ParseResultPreview> {
  const buffer = await file.arrayBuffer();

  if (typeof Worker !== 'undefined') {
    try {
      return await new Promise<ParseResultPreview>((resolve, reject) => {
        const worker = new Worker(
          new URL('../workers/file-parser.worker.ts', import.meta.url)
        );
        worker.onmessage = (
          ev: MessageEvent<{ ok: true; result: ParseResultPreview } | { ok: false; error: string }>
        ) => {
          worker.terminate();
          if (ev.data.ok) {
            resolve(ev.data.result);
          } else {
            reject(new Error(ev.data.error));
          }
        };
        worker.onerror = (err) => {
          worker.terminate();
          reject(new Error(err.message || 'Worker gagal dijalankan.'));
        };
        worker.postMessage({ name: file.name, buffer, overrideKind }, [buffer]);
      });
    } catch {
      // Fallback to main thread if worker bundling fails in dev
      const freshBuffer = await file.arrayBuffer();
      return parseUploadedFile({ name: file.name, buffer: freshBuffer }, overrideKind);
    }
  }

  return parseUploadedFile({ name: file.name, buffer }, overrideKind);
}
