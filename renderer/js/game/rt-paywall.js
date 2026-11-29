/* Vextra game runtime – paywall. Configured in the editor (More ▸ 💰 Paywall), stored in settings.paywall, shipped in every export
 * (HTML, publish, store packages).  A buyer unlocks the game with a LICENSE KEY: "VXL1.<payload>.<signature>", signed by the seller's
 * private key (which never leaves the seller's computer) and checked here with the public key from the game's settings (WebCrypto ECDSA P-256).
 * Honest scope: a game runs on the player's device, so a determined person can always edit the file. The paywall stops casual sharing and
 * makes a purchase flow possible; it is not copy protection. Sites can do better: locked pages are really encrypted (see sitegen.js). */
(function () {
  'use strict';
  const V = (window.VXRT = window.VXRT || {});
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64u = {
    enc: (buf) => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec: (t) => { const s = atob(String(t).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(t).length + 3) % 4)); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  };
  const PREFIX = 'VXL1.';
  const subtle = () => (window.crypto && window.crypto.subtle) || null;
  const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
  const safeUrl = (u) => { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
  const store = {
    get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } }
  };

  /** checks a license key against the public key. → { ok, payload?, reason? } */
  async function verify(key, jwk, gameId) {
    try {
      const k = String(key || '').trim().replace(/\s+/g, '');
      if (!k.startsWith(PREFIX)) return { ok: false, reason: 'That is not a Vextra license key (it starts with VXL1.).' };
      const parts = k.slice(PREFIX.length).split('.'); if (parts.length !== 2) return { ok: false, reason: 'The key is incomplete – copy all of it.' };
      if (!jwk || typeof jwk !== 'object') return { ok: false, reason: 'This game has no signing key set up.' };
      const sub = subtle(); if (!sub) return { ok: false, reason: 'Checking keys needs a secure page (https://) – this page cannot do it.' };
      const pub = await sub.importKey('jwk', jwk, ECDSA, false, ['verify']);
      const good = await sub.verify(SIGN, pub, b64u.dec(parts[1]), b64u.dec(parts[0]));
      if (!good) return { ok: false, reason: 'This key is not valid for this game.' };
      const payload = JSON.parse(dec.decode(b64u.dec(parts[0])));
      if (!payload || payload.g !== gameId) return { ok: false, reason: 'This key belongs to another game.' };
      if (payload.e && Date.now() > payload.e) return { ok: false, reason: 'This key has expired.' };
      return { ok: true, payload };
    } catch { return { ok: false, reason: 'This key could not be read.' }; }
  }
  /** seller side (editor): a new signing key pair as JWKs */
  async function makePair() {
    const sub = subtle(); if (!sub) throw new Error('Key generation needs a secure context.');
    const p = await sub.generateKey(ECDSA, true, ['sign', 'verify']);
    return { publicKey: await sub.exportKey('jwk', p.publicKey), privateKey: await sub.exportKey('jwk', p.privateKey) };
  }
  /** seller side: sign a license key. payload: { g: gameId, n: buyer label, t: issued ms, e?: expiry ms } */
  async function sign(privJwk, payload) {
    const sub = subtle(); if (!sub) throw new Error('Signing needs a secure context.');
    const priv = await sub.importKey('jwk', privJwk, ECDSA, false, ['sign']);
    const body = enc.encode(JSON.stringify(payload));
    return PREFIX + b64u.enc(body) + '.' + b64u.enc(await sub.sign(SIGN, priv, body));
  }

  const cfgOf = (g) => { const c = (g && g.settings && g.settings.paywall) || null; return c && c.enabled ? c : null; };
  const keyName = (g) => 'vx-license:' + String((g.settings && g.settings.id) || 'game');
  const isUnlocked = (g) => { const c = cfgOf(g); return !c || !!(g.paywall && g.paywall.unlocked); };
  const setUnlocked = (g, v) => { if (!g.paywall) g.paywall = {}; g.paywall.unlocked = !!v; g.vars.licensed = v ? 1 : 0; if (v) { removeOverlay(g); if (g.paywall.holdPause) { g.paywall.holdPause = false; g.paused = false; g.emit('pause', false); } g.emit('paywall:unlock', true); } };

  function removeOverlay(g) { const o = g.paywall && g.paywall.el; if (o && o.parentNode) o.parentNode.removeChild(o); if (g.paywall) g.paywall.el = null; }
  function el(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; }

  /** shows the purchase window over the game. onDone(true) when unlocked. */
  function show(g, onDone, opt) {
    const c = (opt && opt.cfg) || cfgOf(g); if (!c) { if (onDone) onDone(true); return; }
    if (g.paywall && g.paywall.el) return;
    if (!g.paywall) g.paywall = {};
    const host = g.container || document.body;
    const wrap = el('div', 'position:absolute;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(8,10,16,.86);backdrop-filter:blur(4px);padding:16px;box-sizing:border-box;pointer-events:auto;font-family:system-ui,sans-serif;user-select:text;-webkit-user-select:text;touch-action:auto');
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', String(c.title || 'Unlock the full game'));
    ['keydown', 'keyup', 'keypress'].forEach((t) => wrap.addEventListener(t, (e) => e.stopPropagation()));
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((t) => wrap.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
    const card = el('div', 'width:min(420px,100%);max-height:100%;overflow:auto;background:#161a25;color:#e8ecf4;border:1px solid #2b3246;border-radius:16px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.5);box-sizing:border-box');
    card.append(el('div', 'font-size:20px;font-weight:700;margin-bottom:6px', String(c.title || 'Unlock the full game')));
    if (c.price) card.append(el('div', 'display:inline-block;background:#2a3350;border-radius:999px;padding:3px 12px;font-size:13px;margin:2px 0 10px', String(c.price)));
    card.append(el('div', 'opacity:.85;line-height:1.5;font-size:14px;margin-bottom:14px;white-space:pre-wrap', String(c.message || 'Buy once to keep playing.')));
    const err = el('div', 'color:#ff8f8f;font-size:13px;min-height:18px;margin:6px 0');
    err.setAttribute('role', 'alert');
    const btnCss = 'width:100%;padding:11px 14px;border-radius:10px;border:0;font-size:15px;font-weight:600;cursor:pointer;margin-top:8px;color:#fff;background:#5b8cff';
    const finish = () => { setUnlocked(g, true); if (onDone) onDone(true); };
    const prov = c.provider === 'store' ? 'store' : 'link';
    if (prov === 'link') {
      const url = safeUrl(c.buyUrl);
      const buy = el('button', btnCss, String(c.buyText || 'Buy now')); buy.type = 'button';
      buy.onclick = () => { if (!url) { err.textContent = 'The seller has not added a purchase link yet.'; return; } window.open(url, '_blank', 'noopener,noreferrer'); };
      card.append(buy);
    } else {
      const buy = el('button', btnCss, String(c.buyText || 'Buy in the store')); buy.type = 'button';
      buy.onclick = async () => {
        const S = window.VXStore; if (!S || !S.purchase) { err.textContent = 'Store purchases are available in the version installed from the app store.'; return; }
        buy.disabled = true; try { if (await S.purchase(String(c.productId || ''))) { store.set(keyName(g), 'STORE:' + c.productId); finish(); return; } err.textContent = 'The purchase was not completed.'; } catch (e) { err.textContent = String(e && e.message || 'The purchase failed.'); } buy.disabled = false;
      };
      card.append(buy);
      const rest = el('button', btnCss + ';background:#2a3350', 'Restore purchase'); rest.type = 'button';
      rest.onclick = async () => { const S = window.VXStore; if (!S || !S.restore) { err.textContent = 'Restoring works in the version installed from the app store.'; return; } try { if (await S.restore(String(c.productId || ''))) { store.set(keyName(g), 'STORE:' + c.productId); finish(); } else err.textContent = 'No earlier purchase was found.'; } catch (e) { err.textContent = String(e && e.message || 'Could not restore.'); } };
      card.append(rest);
    }
    if (prov === 'link' || c.allowKey) {
      card.append(el('div', 'margin-top:16px;font-size:13px;opacity:.8', 'Already bought? Paste your license key:'));
      const input = el('input', 'width:100%;margin-top:6px;padding:10px;border-radius:8px;border:1px solid #2b3246;background:#0e121b;color:#e8ecf4;font:13px ui-monospace,Consolas,monospace;box-sizing:border-box');
      input.type = 'text'; input.placeholder = 'VXL1.…'; input.setAttribute('aria-label', 'License key'); input.autocomplete = 'off'; input.spellcheck = false;
      const go = el('button', btnCss + ';background:#2f9e6b', 'Unlock'); go.type = 'button';
      go.onclick = async () => { err.textContent = ''; go.disabled = true; const r = await verify(input.value, c.publicKey, String(g.settings.id || 'game')); go.disabled = false; if (r.ok) { store.set(keyName(g), input.value.trim()); finish(); } else err.textContent = r.reason; };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.onclick(); });
      card.append(input, go);
    }
    card.append(err);
    if (opt && opt.preview) { const x = el('button', 'margin-top:6px;background:none;border:0;color:#9db1ff;cursor:pointer;font-size:13px', 'Close preview'); x.type = 'button'; x.onclick = () => { removeOverlay(g); }; card.append(x); }
    wrap.append(card); host.append(wrap); g.paywall.el = wrap;
    const first = wrap.querySelector('input,button'); if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch { /* ignore */ } }
  }

  /** called when a game starts: restores a saved license, then enforces the chosen mode */
  V.initPaywall = function (g) {
    const c = cfgOf(g); g.vars.licensed = c ? 0 : 1; if (!c) return;
    g.paywall = { unlocked: false, el: null };
    if (g.opts && (g.opts.host || g.opts.channel)) { g.paywall.unlocked = true; g.vars.licensed = 1; return; } /* the editor's preview is never locked (use 💰 Paywall ▸ Preview the window) */
    const mode = c.mode === 'preview' || c.mode === 'block' ? c.mode : 'whole';
    const lock = () => { if (mode === 'whole') { g.paywall.holdPause = true; g.paused = true; } show(g, null); };
    (async () => {
      const saved = store.get(keyName(g));
      if (saved.startsWith('STORE:')) { const S = window.VXStore; try { if (!S || !S.owned || await S.owned(saved.slice(6))) { setUnlocked(g, true); return; } } catch { /* fall through */ } }
      else if (saved) { const r = await verify(saved, c.publicKey, String(g.settings.id || 'game')); if (r.ok) { setUnlocked(g, true); return; } store.del(keyName(g)); }
      if (mode === 'whole') lock();
      else if (mode === 'preview') {
        const secs = Math.max(5, +c.previewSeconds || 120);
        const t = setInterval(() => { if (!g.running) return clearInterval(t); if (isUnlocked(g)) return clearInterval(t); if (g.time >= secs) { clearInterval(t); g.paywall.holdPause = true; g.paused = true; show(g, null); } }, 500);
      }
    })();
    g.on('pause', (p) => { if (!p && g.paywall && g.paywall.holdPause && !g.paywall.unlocked) g.paused = true; });
  };
  V.paywall = { verify, makePair, sign, show, isUnlocked, PREFIX, b64u, safeUrl };
})();
