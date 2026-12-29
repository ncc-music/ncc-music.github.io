const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('js/instagram-clip.js', 'utf8');
function setup(supports,document) {
    const MediaRecorder = { isTypeSupported:supports };
    const ctx = vm.createContext({window:{MediaRecorder}, document, MediaRecorder, btoa, File:require('node:buffer').File});
    vm.runInContext(source.replace('window.NCCInstagram = {', 'window.NCCInstagram = {time,parseTime,clampStart,clipLength,checkAudio,hasAacTrack,cueState,drawCard,printCover,titleLines,clipHash,canSend,shareVideo,acceptsVideo,directStory,handOffStory,'),ctx);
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
test('the printed poster uses the two NCC inks and keeps transparency', () => {
    const pixels = new Uint8ClampedArray([249,195,21,255, 245,245,245,255, 0,0,0,0]);
    const plate = {drawImage(){},getImageData(){return {data:pixels}},putImageData(){}};
    const {printCover} = setup(null,{createElement:()=>({getContext:()=>plate})});
    printCover({drawImage(){}},{naturalWidth:3,naturalHeight:1});
    assert.deepEqual([...pixels],[157,124,35,255,159,190,122,255,0,0,0,0]);
});
test('promo cover caches its print, keeps the title, animates the spectrum and advances the clock', () => {
    const labels = [], rays = [];
    let images = 0;
    const alignment = [];
    const ctx = new Proxy({drawImage(){images++},
        save(){alignment.push(this.textAlign)},
        restore(){this.textAlign=alignment.pop()},
        fillText(text){
            if (text==='FULL SET') assert.equal(this.textAlign,'left');
            labels.push(text);
        },
        measureText(text){return {width:text.length*30}},getImageData(){return {data:[]}}},
        {get(target,key){return target[key] ?? (()=>{});}});
    const screen = new Proxy({fillText(text){labels.push(text)},lineTo(x){if (x<360) rays.push(x)}},
        {get(target,key){return target[key] ?? (()=>{});}});
    const {drawCard,titleLines} = setup(null,{createElement:()=>({getContext:()=>ctx})});
    const name = 'WICK & FRIENDS / TECHNO SESSION';
    assert.equal(titleLines(ctx,name,540).join(' '),name);
    const paint = drawCard({getContext:()=>screen},{name,peaks:[0,.4,.9]},
        {naturalWidth:640,naturalHeight:640},511,30);
    paint(0,new Uint8Array(512));
    const low = Math.max(...rays);
    paint(.5,new Uint8Array(512).fill(240)); paint(1);
    assert.ok(Math.max(...rays) > low);
    assert.equal(images,2); // Image to ink plate, plate to cached sleeve.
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
