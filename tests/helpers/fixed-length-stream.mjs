// Node equivalent of the Cloudflare stream used by the upload handler.
export class FixedLengthStream extends TransformStream {
    constructor(length) {
        let received = 0;
        super({
            transform(chunk, controller) {
                received += chunk.byteLength;
                if (received > length) throw new Error('Upload exceeded its declared length.');
                controller.enqueue(chunk);
            },
            flush() {
                if (received !== length) throw new Error('Upload ended before its declared length.');
            }
        });
    }
}
