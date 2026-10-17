const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('js/sets.js', 'utf8');
const gesture = source.slice(source.indexOf("        const expandedPlayer = $('now-player')"), source.indexOf("        $('now-player-backdrop').addEventListener"));

function setup({ scrollTop = 0, height = 844, mobile = true } = {}) {
    const listeners = new Map(), timers = new Map(), captured = new Set(), classes = new Set();
    const style = () => ({ removeProperty(key) { delete this[key]; } });
    const panel = {
        scrollTop, clientHeight: height, style: style(),
        classList: { add: key => classes.add(key), remove: key => classes.delete(key) },
        addEventListener(type, fn, capture) { const key = type + (capture === true ? ':capture' : ''); listeners.set(key, [...(listeners.get(key) || []), fn]); },
        setPointerCapture: id => captured.add(id), hasPointerCapture: id => captured.has(id), releasePointerCapture: id => captured.delete(id)
    };
    const backdrop = { style: style() };
    let time = 0, timerId = 0, closed = 0;
    const context = vm.createContext({
        $: id => id === 'now-player' ? panel : backdrop,
        nowPlayerOpen: true, resetNowPlayerSwipe() {},
        matchMedia: query => ({ matches: query.includes('max-width') && mobile }),
        performance: { now: () => time },
        setTimeout: fn => { timers.set(++timerId, fn); return timerId; },
        clearTimeout: id => timers.delete(id),
        closeNowPlayer: () => { closed++; context.nowPlayerOpen = false; context.resetNowPlayerSwipe(); }
    });
    vm.runInContext(gesture, context);
    function target(kind = 'content') {
        const selectors = {
            content: [], artwork: ['#expanded-skull-toggle', 'button'], handle: ['#now-player-close', 'button'],
            textarea: ['textarea'], canvas: ['canvas'], button: ['button'], link: ['a'], input: ['input'], editable: ['[contenteditable]']
        }[kind];
        return { closest: selector => selector.split(',').some(s => selectors.includes(s.trim())) };
    }
    function dispatch(type, extra = {}) {
        const event = { target: target(), cancelable: true, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...extra };
        for (const fn of listeners.get(type) || []) fn(event);
        return event;
    }
    return {
        panel, captured,
        start(kind = 'content', y = 100) { dispatch('touchstart', { target: target(kind), touches: [{ clientX: 100, clientY: y }] }); },
        move(y, elapsed = 100, x = 100, cancelable = true) { time += elapsed; return dispatch('touchmove', { touches: [{ clientX: x, clientY: y }], cancelable }); },
        end(cancelled = false) { dispatch(cancelled ? 'touchcancel' : 'touchend'); },
        multiTouch() { dispatch('touchstart', { touches: [{}, {}] }); },
        click() { return dispatch('click:capture', { detail: 1, clientX: 100, clientY: 100 }); },
        advance(ms) { time += ms; },
        flush() { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); },
        dispatch, target,
        closed: () => closed
    };
}

test('a short downward drag from artwork minimizes without a playback click', () => {
    const app = setup(); app.start('artwork');
    assert.equal(app.move(172, 400).prevented, true);
    app.end(); assert.equal(app.panel.style.transform, 'translateY(844px)');
    assert.equal(app.click().stopped, true);
    app.flush(); assert.equal(app.closed(), 1);
});

test('a quick flick minimizes, while the same small distance slowly returns', () => {
    const fast = setup(); fast.start('artwork'); fast.move(130, 40); fast.advance(40); fast.end(); fast.flush();
    assert.equal(fast.closed(), 1);
    const slow = setup(); slow.start('artwork'); slow.move(130, 400); slow.end(); slow.flush();
    assert.equal(slow.closed(), 0); assert.equal(slow.panel.style.transform, undefined);
    const paused = setup(); paused.start(); paused.move(130, 40); paused.advance(150); paused.end(); paused.flush();
    assert.equal(paused.closed(), 0);
});

test('the sticky handle can minimize even when the tracklist is scrolled', () => {
    const app = setup({ scrollTop: 350 }); app.start('handle'); app.move(180, 400); app.end(); app.flush();
    assert.equal(app.closed(), 1);
});

test('scrolling inside the tracklist does not move the sheet', () => {
    const app = setup({ scrollTop: 350 }); app.start();
    assert.equal(app.move(240).prevented, undefined); app.end(); app.flush();
    assert.equal(app.closed(), 0); assert.equal(app.panel.style.transform, undefined);
});

test('upward and horizontal gestures remain native, even if direction reverses', () => {
    for (const [y, x] of [[80, 100], [110, 150]]) {
        const app = setup(); app.start(); assert.equal(app.move(y, 100, x).prevented, undefined);
        app.move(220); app.end(); app.flush(); assert.equal(app.closed(), 0);
    }
});

test('text fields, waveforms and other controls retain their gestures', () => {
    for (const kind of ['textarea', 'canvas', 'button', 'link', 'input', 'editable']) {
        const app = setup(); app.start(kind); assert.equal(app.move(240).prevented, undefined);
        app.end(); app.flush(); assert.equal(app.closed(), 0, kind);
    }
});

test('cancelled and multiple-finger gestures never dismiss the player', () => {
    for (const cancel of [app => app.end(true), app => app.multiTouch()]) {
        const app = setup(); app.start('artwork'); app.move(250); cancel(app); app.flush();
        assert.equal(app.closed(), 0); assert.equal(app.panel.style.transform, undefined);
    }
});

test('a drag that reverses upward returns to zero without a negative transform', () => {
    const app = setup(); app.start(); app.move(180); app.move(60);
    assert.equal(app.panel.style.transform, 'translateY(0px)'); app.end(); app.flush(); assert.equal(app.closed(), 0);
});

test('artwork taps are preserved and the next tap after an aborted drag works', () => {
    const app = setup(); app.start('artwork'); app.end(); assert.equal(app.click().stopped, undefined);
    app.start('artwork'); app.move(120, 400); app.end(); assert.equal(app.click().stopped, true);
    app.flush(); app.start('artwork'); app.end(); assert.equal(app.click().stopped, undefined);
});

test('native non-cancelable scrolling and desktop drags do not dismiss', () => {
    const native = setup(); native.start(); native.move(240, 100, 100, false); native.end(); native.flush();
    assert.equal(native.closed(), 0);
    const desktop = setup({ mobile: false }); desktop.start(); desktop.move(240); desktop.end(); desktop.flush();
    assert.equal(desktop.closed(), 0);
});

test('pointer dragging captures the pointer and releases it on cancellation', () => {
    const app = setup();
    app.dispatch('pointerdown', { isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 2, clientX: 100, clientY: 100, target: app.target('handle') });
    app.dispatch('pointermove', { pointerType: 'mouse', pointerId: 2, clientX: 100, clientY: 240 });
    assert.equal(app.captured.has(2), true);
    app.dispatch('pointercancel', { pointerId: 2 }); app.flush();
    assert.equal(app.captured.has(2), false); assert.equal(app.closed(), 0);
});
