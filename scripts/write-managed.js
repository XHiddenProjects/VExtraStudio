#!/usr/bin/env node
/* Writes renderer/managed.js from the VEXTRA_SERVER_URL variable. Never fails the build: a value that is empty or is not a public https address
 * (e.g. http://localhost:8787) is skipped with a warning, and the app then lets users type their own server address. */
'use strict';
const fs = require('fs'), path = require('path');
function check(raw) {
  const u = String(raw || '').trim().replace(/\/+$/, '');
  if (!u) return { skip: 'VEXTRA_SERVER_URL is not set – building without a locked server address.' };
  if (/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(u)) return { url: u, local: true };
  if (!/^https:\/\/[^\s"'<>]+$/.test(u)) return { skip: 'VEXTRA_SERVER_URL is “' + u.slice(0, 80) + '”, which is not an https address, so it was ignored. A build for other people needs a public https address (a tunnel or a host); http://localhost only works on your own computer. Change or delete the variable if you want it locked.' };
  let host = ''; try { host = new URL(u).hostname; } catch { return { skip: 'VEXTRA_SERVER_URL is not a valid address, so it was ignored.' }; }
  if (/^(localhost|127\.|0\.0\.0\.0|\[?::1)/.test(host)) return { url: u, local: true };
  return { url: u };
}
module.exports = { check };
if (require.main === module) {
  const r = check(process.env.VEXTRA_SERVER_URL);
  if (r.url) { fs.writeFileSync(path.join('renderer', 'managed.js'), 'window.__VX_MANAGED = ' + JSON.stringify({ serverUrl: r.url }) + ';\n'); console.log((r.local ? '::notice title=Server address is this computer::' : '') + 'Locked server address: ' + new URL(r.url).host + (r.local ? ' – this build only reaches a server on the same computer as the app.' : '')); }
  else console.log('::warning title=Server address not locked::' + r.skip);
}
