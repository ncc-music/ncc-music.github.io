const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('js/instagram-clip.js', 'utf8');
function setup(supports) {
    const MediaRecorder = { isTypeSupported:supports };
    const ctx = vm.createContext({window:{MediaRecorder}, MediaRecorder});
    vm.runInContext(source.replace('window.NCCInstagram = {', 'window.NCCInstagram = {time,parseTime,clampStart,'),ctx);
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
