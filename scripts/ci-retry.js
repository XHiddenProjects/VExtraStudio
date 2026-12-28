#!/usr/bin/env node
/* Runs a command again when it fails – for the flaky parts of a CI build (npm/crates/Maven downloads, hdiutil "Resource busy", …).
   Works the same on Linux, macOS and Windows (no bash needed).
   Usage: node scripts/ci-retry.js [--tries 3] [--wait 20] -- <command> [args…]
     --tries N   how many times to try in total (default 3)
     --wait S    seconds to wait after the 1st failure; it grows with every try (S, 2S, 3S …) (default 20)
   Exit code: 0 as soon as one try works, otherwise the exit code of the last try. */
const cp = require('child_process');
const argv = process.argv.slice(2), dash = argv.indexOf('--');
// options are the leading --tries/--wait pairs; everything after "--" (or after the options when there is no "--") is the command
let i = 0; const opts = [];
while (i < argv.length && (argv[i] === '--tries' || argv[i] === '--wait')) { opts.push(argv[i], argv[i + 1]); i += 2; }
const cmd = argv.slice(dash >= 0 && dash >= i ? dash + 1 : i);
const num = (name, def) => { const k = opts.indexOf(name); const v = k >= 0 ? Number(opts[k + 1]) : def; return Number.isFinite(v) && v >= 0 ? v : def; };
const tries = Math.max(1, Math.min(10, Math.floor(num('--tries', 3)))), wait = Math.min(600, num('--wait', 20));
if (!cmd.length) { console.error('usage: node scripts/ci-retry.js [--tries 3] [--wait 20] -- <command> [args…]'); process.exit(2); }
const sleep = (s) => { if (s > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000); };
let code = 1;
for (let n = 1; n <= tries; n++) {
  // a shell is used so "npm" (npm.cmd on Windows) is found; the command comes from the workflow file, never from user input
  const win = process.platform === 'win32', q = (a) => (win && /[\s&|<>^"]/.test(a) ? '"' + a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1') + '"' : a);   /* Windows quoting: backslashes in front of a quote (or at the end) are doubled, then the quote is escaped */
  const r = cp.spawnSync(q(cmd[0]), cmd.slice(1).map(q), { stdio: 'inherit', shell: win });
  code = r.status === null ? 1 : r.status;
  if (code === 0) { if (n > 1) console.log(`::notice title=Worked on try ${n}::“${cmd.join(' ')}” failed before and then worked.`); process.exit(0); }
  if (n < tries) {
    const s = wait * n;
    console.log(`::warning title=Try ${n} of ${tries} failed::“${cmd.join(' ')}” exited with ${code}. Trying again in ${s} seconds.`);
    sleep(s);
  }
}
console.log(`::error title=Failed after ${tries} tries::“${cmd.join(' ')}” exited with ${code}.`);
process.exit(code);
