/** The drawing proxy only reads our own card storage and never serves a runnable SVG. No network. */
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET } from '../src/app/api/proxy-svg/route';

const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
const fetched: { url: string; redirect?: string }[] = [];
let reply = () => new Response(svg);
global.fetch = async (input, init) => { fetched.push({ url: String(input), redirect: init?.redirect }); return reply(); };
const proxy = (url?: string) => GET(new NextRequest(`https://example.test/api/proxy-svg/${url === undefined ? '' : `?url=${encodeURIComponent(url)}`}`));

async function main() {
  for (const url of [
    'https://store.celeprime.com/birthday.svg',
    'https://store.celeprime.com/cards/2026/12/24/87eb6575-cc3c-432c-b657-01de1af67bad.svg',
    'https://STORE.celeprime.com:443/thank-you_2.svg',
  ]) {
    fetched.length = 0;
    const response = await proxy(url);
    assert.equal(response.status, 200, url);
    assert.equal(await response.text(), svg);
    assert.deepEqual(fetched, [{ url: new URL(url).href, redirect: 'manual' }]);
    assert.equal(response.headers.get('content-type'), 'image/svg+xml');
    assert.equal(response.headers.get('content-security-policy'), "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }

  // Credentials, query and fragment never reach storage.
  fetched.length = 0;
  assert.equal((await proxy('https://user:pass@store.celeprime.com/birthday.svg?x=1#y')).status, 200);
  assert.equal(fetched[0].url, 'https://store.celeprime.com/birthday.svg');

  fetched.length = 0;
  for (const url of [
    undefined, '', 'birthday.svg', '/birthday.svg', '//store.celeprime.com/birthday.svg',
    'http://store.celeprime.com/birthday.svg',
    'https://store.celeprime.com:8443/birthday.svg',
    'https://evil.example/birthday.svg',
    'https://celeprime.com/birthday.svg',
    'https://other.celeprime.com/birthday.svg',
    'https://store.celeprime.com.evil.example/birthday.svg',
    'https://evilstore.celeprime.com/birthday.svg',
    'https://store.celeprime.com@evil.example/birthday.svg',
    'https://evil.example/https://store.celeprime.com/birthday.svg',
    'https://tempfile.aiquickdraw.com/images/a.svg',
    'http://localhost:3000/a.svg', 'http://127.0.0.1/a.svg', 'https://[::1]/a.svg', 'http://169.254.169.254/latest/meta-data/a.svg',
    'file:///etc/passwd.svg', 'data:image/svg+xml,<svg/>', 'javascript:alert(1)//.svg',
    'https://store.celeprime.com/', 'https://store.celeprime.com/images/a.png', 'https://store.celeprime.com/a.html?x=.svg',
    'https://store.celeprime.com/cdn-cgi/image/width=1/https://evil.example/a.svg',
    'https://store.celeprime.com/cdn-cgi/a.svg', 'https://store.celeprime.com/CDN-CGI/a.svg',
    'https://store.celeprime.com//cdn-cgi/a.svg', 'https://store.celeprime.com/%63dn-cgi/a.svg',
    'https://store.celeprime.com/cards/../cdn-cgi/a.svg',
  ]) {
    assert.equal((await proxy(url)).status, 400, String(url));
  }
  assert.deepEqual(fetched, [], 'A refused URL is never requested');

  for (const [upstream, status] of [[301, 502], [302, 502], [307, 502], [404, 404], [503, 503]]) {
    fetched.length = 0;
    reply = () => new Response(upstream < 400 ? null : svg, { status: upstream, headers: { Location: 'https://evil.example/a.svg' } });
    const response = await proxy('https://store.celeprime.com/birthday.svg');
    assert.equal(response.status, status);
    assert.equal(response.headers.get('location'), null);
    assert.match(response.headers.get('content-type')!, /application\/json/);
    assert.equal(fetched.length, 1, 'A redirect is not followed');
  }
  console.log('Drawing proxy checks passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
