function analyzeFLAC(track, signal, onProgress = () => {}) {
    return new Promise((resolve, reject) => {
        const worker = new Worker('/js/waveform-worker.js?v=20260919');
        let timeout;
        const cleanup = () => { worker.terminate(); clearTimeout(timeout); signal?.removeEventListener('abort', abort); };
        const abort = () => { cleanup(); reject(new DOMException('Aborted', 'AbortError')); };
        const refreshTimeout = () => { clearTimeout(timeout); timeout = setTimeout(() => { cleanup(); reject(new Error('Audio analysis timed out')); }, 120000); };
        worker.onmessage = ({data}) => {
            refreshTimeout();
            if (data.error) { cleanup(); reject(new Error(data.error)); }
            else if (data.peaks) { cleanup(); resolve(data.peaks); }
            else onProgress(data.progress);
        };
        worker.onerror = () => { cleanup(); reject(new Error('Audio analysis unavailable')); };
        if (signal?.aborted) { abort(); return; }
        signal?.addEventListener('abort', abort, {once:true}); refreshTimeout();
        worker.postMessage({url:track.waveformUrl || track.url,size:track.size});
    });
}

// Read long PCM exports in small blocks instead of decoding an entire DJ set into RAM.
async function analyzeWAV(file, signal, onProgress) {
    const view = async (offset, length) => new DataView(await file.slice(offset, offset + length).arrayBuffer());
    const tag = data => String.fromCharCode(...new Uint8Array(data.buffer, 0, 4));
    let width, encoding, extendedSize;
    for (let offset = 12; offset + 8 <= file.size;) {
        signal.throwIfAborted();
        const chunk = await view(offset, 8);
        const name = tag(chunk), length = chunk.getUint32(4, true);
        offset += 8;
        if (name === 'ds64' && length >= 16) extendedSize = Number((await view(offset, 16)).getBigUint64(8, true));
        if (name === 'fmt ' && length >= 16) {
            const fmt = await view(offset, Math.min(40, length));
            encoding = fmt.getUint16(0, true);
            if (encoding === 65534 && length >= 40) encoding = fmt.getUint16(24, true);
            width = fmt.getUint16(14, true) / 8;
        }
        if (name === 'data') {
            const size = length === 0xffffffff ? extendedSize : length;
            if (!size || offset + size > file.size) throw new Error('El archivo WAV está incompleto.');
            if (!(encoding === 1 && [1, 2, 3, 4].includes(width) || encoding === 3 && width === 4)) return null;
            const peaks = Array(1400).fill(0);
            const blockSize = width * 262144;
            for (let start = 0; start < size; start += blockSize) {
                signal.throwIfAborted();
                const data = await view(offset + start, Math.min(blockSize, size - start));
                for (let i = 0; i + width <= data.byteLength; i += width) {
                    const sample = encoding === 3 ? data.getFloat32(i, true)
                        : width === 1 ? data.getUint8(i) - 128
                        : width === 2 ? data.getInt16(i, true)
                        : width === 3 ? data.getInt16(i + 1, true) * 256 + data.getUint8(i)
                        : data.getInt32(i, true);
                    const index = Math.floor((start + i) * peaks.length / size);
                    if (Math.abs(sample) > peaks[index]) peaks[index] = Math.abs(sample);
                }
                onProgress(Math.floor(100 * (start + data.byteLength) / size));
            }
            const max = Math.max(...peaks) || 1;
            return peaks.map(peak => Math.round(peak / max * 10000) / 10000);
        }
        offset += length + length % 2;
    }
    throw new Error('No se encontró audio en el WAV.');
}
