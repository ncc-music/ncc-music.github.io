// A page load counts once; navigating between hash sections does not reload this script.
function visitSource() {
    if (!document.referrer) return 'direct';
    try {
        const referrer = new URL(document.referrer);
        const host = referrer.hostname;
        if (host === location.hostname) return /^\/manifesto\/?$/.test(referrer.pathname) ? 'manifesto' : 'internal';
        if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
        if (/(^|\.)facebook\.com$/.test(host)) return 'facebook';
        if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'youtube';
        if (/(^|\.)soundcloud\.com$/.test(host)) return 'soundcloud';
        if (/(^|\.)google\.[a-z.]+$/.test(host)) return 'google';
        if (/(^|\.)(wa\.me|whatsapp\.com)$/.test(host)) return 'whatsapp';
        if (/(^|\.)(t\.me|telegram\.org)$/.test(host)) return 'telegram';
    } catch {}
    return 'other';
}
async function loadVisitCount() {
    const counter = document.getElementById('visit-count');
    const wrapper = document.getElementById('visit-counter');
    if (!counter || !wrapper) return;
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const hostedPreview = location.hostname.endsWith('.chatgpt.site');
    const endpoint = local ? '/visits' : hostedPreview ? '/api/visits' : 'https://rapid-silence-8ef7.nc-music-87a.workers.dev/visits';
    const excluded = hostedPreview || await globalThis.NCCSets?.excludeTraffic?.();
    const query = excluded || typeof clientMode !== 'function' ? '' :
        `?mode=${clientMode()}&source=${visitSource()}` + (performance.getEntriesByType?.('navigation')[0]?.type === 'reload' ? '&nav=reload' : '');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const response = await fetch(endpoint + query, {
            method: excluded ? 'GET' : 'POST',
            cache: 'no-store', credentials: 'omit', referrerPolicy: 'origin', signal: controller.signal
        });
        if (!response.ok) throw new Error('Counter unavailable');
        const data = await response.json();
        if (!Number.isSafeInteger(data.count) || data.count < 0) throw new Error('Invalid count');
        counter.textContent = String(data.count).padStart(6, '0');
        wrapper.setAttribute('aria-label', data.count + ' visitas' + (local ? ' en esta vista previa' : ''));
        wrapper.title = local
            ? 'Visitas de esta vista previa, separadas del sitio público.'
            : 'Las cargas desde una misma IP se agrupan hasta que pasan 30 minutos sin otra carga.';
    } catch {
        counter.textContent = '—';
        wrapper.setAttribute('aria-label', 'Contador de visitas no disponible');
        wrapper.title = 'El contador de visitas no está disponible en este momento.';
    } finally { clearTimeout(timeout); }
}
document.addEventListener('DOMContentLoaded', loadVisitCount, { once: true });
