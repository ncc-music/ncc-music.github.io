// Local-only multipart storage for the Mac preview. Nothing is forwarded to R2.
import { mkdtempSync, rmSync, createReadStream } from 'node:fs';
import { open, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function previewAudio(entries, media) {
    const dir = mkdtempSync(join(tmpdir(), 'ncc-preview-'));
    process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
    const uploads = new Map();
    for (const entry of entries) entry.version = crypto.randomUUID();
    return {
        async head(key) { return entries.find(entry => entry.key === key); },
        async createMultipartUpload(key, options) {
            const uploadId = crypto.randomUUID(), path = join(dir, uploadId);
            const parts = new Map();
            const upload = {
                uploadId, key,
                async uploadPart(partNumber, bytes) {
                    const etag = crypto.randomUUID();
                    const file = await open(path + '-' + partNumber, 'w');
                    try { await file.writeFile(bytes); } finally { await file.close(); }
                    parts.set(partNumber, etag);
                    return { partNumber, etag };
                },
                async abort() {
                    uploads.delete(uploadId);
                    for (const number of parts.keys()) await rm(path + '-' + number, { force: true });
                },
                async complete(list) {
                    const file = await open(path, 'w');
                    try {
                        for (const { partNumber, etag } of list) {
                            if (parts.get(partNumber) !== etag) throw new Error('Invalid part');
                            for await (const bytes of createReadStream(path + '-' + partNumber)) await file.writeFile(bytes);
                        }
                    } finally { await file.close(); }
                    const index = entries.findIndex(entry => entry.key === key);
                    const entry = { key, ...options, size: (await stat(path)).size, uploaded: new Date(), version: uploadId };
                    entries[index] = entry;
                    const old = media.get(key);
                    media.set(key, { path, type: options.httpMetadata.contentType, size: entry.size });
                    if (old?.path) await rm(old.path, { force: true });
                    await upload.abort();
                    return entry;
                }
            };
            uploads.set(uploadId, upload);
            return upload;
        },
        resumeMultipartUpload(key, id) {
            const upload = uploads.get(id);
            if (!upload || upload.key !== key) throw new Error('Unknown upload');
            return upload;
        }
    };
}
export function servePreviewAudio(item, request, response) {
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
    const start = Number(range?.[1] || 0), end = Math.min(Number(range?.[2] || item.size - 1), item.size - 1);
    if (start > end) { response.writeHead(416); response.end(); return; }
    response.writeHead(range ? 206 : 200, {
        'Content-Type': item.type, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
        ...(range ? { 'Content-Range': `bytes ${start}-${end}/${item.size}` } : {})
    });
    createReadStream(item.path, { start, end }).pipe(response);
}
