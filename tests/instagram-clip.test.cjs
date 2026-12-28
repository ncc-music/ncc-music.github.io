const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('js/instagram-clip.js', 'utf8');
function setup(supports) {
    const MediaRecorder = { isTypeSupported:supports };
    const ctx = vm.createContext({window:{MediaRecorder}, MediaRecorder});
    vm.runInContext(source.replace('window.NCCInstagram = {', 'window.NCCInstagram = {time,parseTime,clampStart,clipLength,checkAudio,hasAacTrack,motionCard,'),ctx);
    return ctx.window.NCCInstagram;
}
test('clip intervals stay inside the track, including sets longer than an hour', () => {
    const {time,parseTime,clampStart} = setup();
    assert.equal(parseTime('1:14:02'),4442);
    assert.equal(parseTime('74:02'),4442);
    assert.equal(parseTime('00:60'),null);
    assert.equal(parseTime('-2'),null);
    assert.equal(time(4442),'01:14:02');
    assert.equal(clampStart(4442,4458.5),4438);
    assert.equal(clampStart(7,36),7);
    assert.equal(clampStart(-3,36),0);
    assert.equal(clampStart(3,20),0);
});
test('MP4 export prefers H.264 and AAC and never relabels WebM', () => {
    assert.match(setup(()=>true).recordingType(),/^video\/mp4;codecs=avc1.*mp4a/);
    assert.equal(setup(type=>type==='video/mp4').recordingType(),'video/mp4');
    assert.match(setup(type=>type.includes('vp8')).recordingType(),/^video\/webm/);
    assert.equal(setup(()=>false).recordingType(),'');
});
test('AAC must be in the MP4 sample description, not arbitrary frame data', () => {
    const {hasAacTrack} = setup(()=>true);
    function box(type, data) {
        const b = Buffer.alloc(8+data.length);
        b.writeUInt32BE(b.length); b.write(type,4); data.copy(b,8);
        return b;
    }
    const track = ['stsd','stbl','minf','mdia','trak','moov'].reduce(
        (data,type)=>box(type,data), Buffer.concat([Buffer.alloc(8),box('mp4a',Buffer.alloc(28))]));
    assert.ok(hasAacTrack(track.buffer));
    assert.equal(hasAacTrack(box('mdat',track).buffer),false);
    assert.equal(hasAacTrack(track.buffer.slice(0,-1)),false);
});
test('animated clips draw valid frames and restore the canvas state', () => {
    const {motionCard} = setup(()=>true);
    let depth = 0;
    const ctx = new Proxy({save(){depth++},restore(){depth--},createLinearGradient(){return {addColorStop(){}}}},
        {get(target,key){return target[key] || ((...args) => {
            for(const value of args) if(typeof value==='number') assert.ok(Number.isFinite(value));
        })}});
    for (const style of ['techno','industrial','anime']) {
        const paint = motionCard({getContext:()=>ctx},{name:'CARDÚ TEST'},null,44,style);
        paint(0);
        paint(.5,.8,new Uint8Array(512));
        paint(1);
        assert.equal(depth,0);
    }
});
test('stories and reels bound start and length without requiring 20 seconds', () => {
    const {clipLength,clampStart} = setup(()=>true);
    assert.equal(clipLength(NaN,7200,'story'),20);
    assert.equal(clipLength(15,7200,'story'),15);
    assert.equal(clipLength(61,7200,'story'),60);
    assert.equal(clipLength(95,7200,'reel'),95);
    assert.equal(clipLength(9999,7200,'reel'),1200);
    assert.equal(clipLength(0,7200,'story'),3);
    assert.equal(clipLength(20,2.8,'reel'),0);
    assert.equal(clipLength(20,15.9,'reel'),15);
    assert.equal(clampStart(7200,7200.1,90),7110);
    assert.equal(clampStart(35,36,3),33);
});
test('MP4 audio check skips media payloads for long exports', async () => {
    const {checkAudio} = setup(()=>true);
    const atom = (type,data) => {
        const header = Buffer.alloc(8);
        header.writeUInt32BE(8+data.length); header.write(type,4);
        return Buffer.concat([header,data]);
    };
    const track = ['stsd','stbl','minf','mdia','trak','moov'].reduce(
        (data,type)=>atom(type,data),Buffer.concat([Buffer.alloc(8),atom('mp4a',Buffer.alloc(28))]));
    const media = atom('mdat', Buffer.alloc(65536));
    assert.equal(await checkAudio(new Blob([media,track])),true);
    assert.equal(await checkAudio(new Blob([media])),false);
});
