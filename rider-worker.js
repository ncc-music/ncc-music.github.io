// Serve the public rider from the GitHub Pages-backed canonical site.
// Only the rider document is exposed; no access to other site routes or data.
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    if (!['/', '/index.html', '/rider/'].includes(url.pathname)) return new Response('Not found', { status: 404 });
    const upstream = await fetch('https://ncc.ar/rider/', { method: request.method, redirect: 'follow' });
    return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: { 'Content-Type': upstream.headers.get('Content-Type') || 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
  }
};
