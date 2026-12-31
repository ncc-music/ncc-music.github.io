const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('js/instagram-clip.js', 'utf8');
function setup(supports,document) {
    const MediaRecorder = { isTypeSupported:supports };
    const ctx = vm.createContext({window:{MediaRecorder}, document, MediaRecorder, btoa, File:require('node:buffer').File});
    vm.runInContext(source.replace('window.NCCInstagram = {', 'window.NCCInstagram = {time,parseTime,clampStart,clipLength,checkAudio,hasAacTrack,cueState,cueDecision,nextClipSource,drawCard,printCover,titleLines,clipHash,canSend,shareVideo,acceptsVideo,directStory,handOffStory,'),ctx);
    return ctx.window.NCCInstagram;
}
test('Instagram checks video sharing without opening a picker or offering a link instead', () => {
    const {acceptsVideo} = setup();
    const nav = {share() { assert.fail('not a user share'); },
        canShare({files}) { return files.length === 1 && files[0].type === 'video/mp4'; }};
    assert.ok(acceptsVideo(nav,'video/mp4;codecs=avc1'));
    assert.ok(!acceptsVideo(nav,'video/webm'));
    assert.ok(!acceptsVideo({},'video/mp4'));
    nav.canShare = () => false;
    assert.ok(!acceptsVideo(nav,'video/mp4'));
    nav.canShare = () => { throw Error('denied'); };
    assert.ok(!acceptsVideo(nav,'video/mp4'));
});
test('native Instagram accepts only short MP4 stories and transfers the exact file before opening', async () => {
    const {directStory,handOffStory} = setup();
    const parts = [];
    const bridge = {async postMessage(msg) { parts.push(msg); return true; }};
    const eligible = (...args) => directStory(...args);
    assert.ok(eligible(bridge,'Instagram','story',20,'video/mp4;codecs=avc1'));
    assert.ok(!eligible(undefined,'Instagram','story',20,'video/mp4'));
    assert.ok(!eligible(bridge,'Instagram / Facebook','story',20,'video/mp4'));
    assert.ok(!eligible(bridge,'Instagram','reel',15,'video/mp4'));
    assert.ok(!eligible(bridge,'Instagram','story',21,'video/mp4'));
    assert.ok(!eligible(bridge,'Instagram','story',20,'video/webm'));
    const bytes = Buffer.alloc(500123,0x89);
    bytes[500122] = 3;
    const clip = new Blob([bytes],{type:'video/mp4'});
    assert.equal(await handOffStory(bridge,clip,()=>true),true);
    assert.deepEqual(parts.map(m=>m.offset),[0,384*1024,undefined]);
    assert.deepEqual(Buffer.concat(parts.slice(0,-1).map(m=>Buffer.from(m.data,'base64'))),bytes);
    assert.equal(parts.at(-1).open,true);
    assert.equal(parts.at(-1).size,clip.size);
    parts.length = 0;
    assert.equal(await handOffStory(bridge,clip,()=>false),false);
    assert.equal(parts.length,0);
    assert.equal(await handOffStory({postMessage:()=>false},clip,()=>true),false);
});
test('Instagram shares only the file on a user click, with no silent download on cancel', async () => {
    const {canSend,shareVideo} = setup();
    const video = {name:'ncc.mp4',type:'video/mp4'};
    const calls = [];
    const nav = {share(data) { calls.push(data); }};
    const pending = shareVideo(nav,video);
    assert.equal(calls.length,1);
    assert.deepEqual(Object.keys(calls[0]),['files']);
    assert.equal(calls[0].files[0],video);
    assert.equal(await pending,'sent');
    assert.equal(canSend({},video),false);
    nav.canShare = () => false;
    assert.equal(await shareVideo(nav,video),'unsupported');
    assert.equal(calls.length,1);
    nav.canShare = () => true;
    nav.share = () => { throw {name:'AbortError'}; };
    assert.equal(await shareVideo(nav,video),'cancelled');
    nav.share = () => { throw {name:'NotAllowedError'}; };
    assert.equal(await shareVideo(nav,video),'failed');
});
test('phone handoff restores clip selection and rejects malformed lengths', () => {
    const {clipHash,readClip} = setup();
    const clip = readClip(clipHash('wick-friends','story',511,30));
    assert.equal(clip.slug,'wick-friends');
    assert.equal(clip.start,511);
    assert.equal(clip.seconds,30);
    assert.equal(clip.format,'story');
    assert.equal(clip.ink,'ncc');
    assert.equal(readClip('#ig=story,0,20,set,heat').ink,'mustard');
    assert.equal(readClip('#ig=story,0,20,set,ice').ink,'ncc');
    for (const ink of ['ncc','mustard']) {
        const reel = readClip(clipHash('set,ñ','reel',511,60,ink));
        assert.equal(reel.ink,ink);
        assert.equal(reel.slug,'set,ñ');
        assert.equal(reel.seconds,60);
    }
    assert.equal(readClip('#ig=story,0,15,set').seconds,15);
    for (const hash of ['#ig=story,-1,30,set','#ig=story,0,61,set','#ig=story,0,0,set','#ig=reel,0,61,set','#ig=reel,0,14,set','#ig=story,0,14,set','#ig=reel,0,15,set,unknown','#ig=story,5,30,%ZZ','#sets']) {
        assert.equal(readClip(hash),null);
    }
});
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
test('08:31 waits for metadata, retries ignored seeks and only starts at the cue', () => {
    const {cueState,parseTime} = setup();
    const start = parseTime('08:31');
    const media = {readyState:0,currentTime:0,seeking:false};
    assert.equal(cueState(media,start),'wait');
    media.readyState = 1;
    assert.equal(cueState(media,start),'seek');
    media.seeking = true; media.currentTime = start;
    assert.equal(cueState(media,start),'wait');
    media.seeking = false; media.readyState = 4; media.currentTime = 0;
    assert.equal(cueState(media,start),'seek');
    media.currentTime = start - .7;
    assert.equal(cueState(media,start),'preroll');
    media.currentTime = start + .02;
    assert.equal(cueState(media,start),'ready');
    media.currentTime = start + 1;
    assert.equal(cueState(media,start),'seek');
});
test('the original cover keeps its colours and aspect ratio', () => {
    const {printCover} = setup(null);
    const poster = {naturalWidth:1000,naturalHeight:500};
    let draw;
    printCover({drawImage(...args){draw=args}},poster);
    assert.deepEqual(draw,[poster,110,347,500,250]);
});
test('promo cover caches the artwork, keeps the title, and advances the clock', () => {
    const labels = [], progress = [];
    let images = 0;
    const ctx = new Proxy({drawImage(){images++},
        fillText(text){labels.push(text)},
        measureText(text){return {width:text.length*30}}},
        {get(target,key){return target[key] ?? (()=>{});}});
    const screen = new Proxy({fillText(text){labels.push(text)},
        fillRect(x,y,w,h){if(h===100) progress.push(x)}},
        {get(target,key){return target[key] ?? (()=>{});}});
    const {drawCard,titleLines} = setup(null,{createElement:()=>({getContext:()=>ctx})});
    const name = 'WICK & FRIENDS / TECHNO SESSION';
    assert.equal(titleLines(ctx,name,540).join(' '),name);
    const paint = drawCard({getContext:()=>screen},{name,peaks:[0,.4,.9]},
        {naturalWidth:640,naturalHeight:640},511,30);
    paint(0,new Uint8Array(512));
    paint(.5,new Uint8Array(512).fill(240)); paint(1);
    assert.deepEqual(progress,[60,358,656]);
    assert.equal(images,1); // The original artwork is drawn once onto the static card.
    assert.ok(labels.includes('NCC.AR') && labels.includes('CARDÚ') && labels.includes('FULL SET'));
    assert.deepEqual(labels.slice(-6),['08:31','09:01','08:46','09:01','09:01','09:01']);
});
test('stories and reels bound start and length without requiring 20 seconds', () => {
    const {clipLength,clampStart} = setup(()=>true);
    assert.equal(clipLength(NaN,7200,'story'),20);
    assert.equal(clipLength(15,7200,'story'),15);
    assert.equal(clipLength(61,7200,'story'),60);
    assert.equal(clipLength(95,7200,'reel'),60);
    assert.equal(clipLength(9999,7200,'reel'),60);
    assert.equal(clipLength(0,7200,'story'),15);
    assert.equal(clipLength(20,14.9,'reel'),0);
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

test('all six editorial layouts preserve cover artwork, titles and clip-link selections', () => {
    const layouts = ['cover','noir','signal','archive','paper','club'];
    for (const layout of layouts) {
        const text = [], images = [];
        const layer = new Proxy({
            measureText(value) { return { width: value.length * 24 }; },
            fillText(value) { text.push(value); },
            drawImage(...args) { images.push(args); }
        }, { get(target,key) { return target[key] ?? (()=>{}); } });
        const screen = new Proxy({ fillText(value) { text.push(value); } },
            { get(target,key) { return target[key] ?? (()=>{}); } });
        const {drawCard,clipHash,readClip} = setup(null,{ createElement:()=>({ getContext:()=>layer }) });
        const name = 'RAW CUT / INDUSTRIAL TECHNO SESSION';
        const cover = { naturalWidth:640,naturalHeight:640 };
        const paint = drawCard({getContext:()=>screen},{name,duration:1200,peaks:[.1,.7,.4]},cover,240,20,'ncc',layout);
        paint(.5);
        assert.equal(images.length,1,layout);
        assert.equal(images[0][0],cover);
        assert.ok(text.includes('CARDÚ')&&text.includes('NCC.AR')&&text.includes('FULL SET'),layout);
        assert.ok(text.join(' ').includes(name),layout);
        assert.ok(text.includes('04:10')&&text.includes('04:20'),layout);
        assert.equal(readClip(clipHash('raw-cut','reel',240,20,'mustard',layout)).layout,layout);
    }
});


test('long FLAC seeks are allowed to settle rather than consuming retries immediately', () => {
    const {cueDecision} = setup();
    const media = {readyState:1,currentTime:0,seeking:false};
    const run = {tries:0,lastSeekAt:null,sourceSince:1000};
    assert.equal(cueDecision(media,511,1000,run),'seek');
    run.lastSeekAt=1000; run.tries=1;
    assert.equal(cueDecision(media,511,1080,run),'wait');
    assert.equal(cueDecision(media,511,2500,run),'wait');
    media.seeking=true;
    assert.equal(cueDecision(media,511,15000,run),'wait');
    assert.equal(cueDecision(media,511,21000,run),'retry');
    media.seeking=false; media.readyState=4;
    media.currentTime=510.9;
    assert.equal(cueDecision(media,511,25000,run),'preroll');
    media.currentTime=511.1;
    assert.equal(cueDecision(media,511,26000,run),'ready');
    media.currentTime=0; run.tries=4;
    assert.equal(cueDecision(media,511,26000,run),'retry');
});
test('source fallbacks are reusable in subsequent clip attempts', () => {
    const {nextClipSource} = setup();
    const urls=['r2','proxy'];
    assert.equal(nextClipSource(urls,new Set([0]),0).index,1);
    assert.equal(nextClipSource(urls,new Set([0,1]),0).index,0);
    assert.equal(nextClipSource(urls,new Set([0,1]),0).reload,true);
    assert.equal(nextClipSource(urls,new Set([0,1]),1),null);
    // A new clip attempt while using the fallback can try the original source again.
    assert.equal(nextClipSource(urls,new Set([1]),0).index,0);
    assert.equal(nextClipSource(['r2'],new Set([0]),0).reload,true);
});
