/* Vextra Studio – small, safe Markdown renderer used by the docs and the Markdown preview. */
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const slug = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const safeUrl = (u) => (/^\s*(javascript|data|vbscript):/i.test(u) && !/^\s*data:image\//i.test(u) ? '#' : u);

  const EMOJI = {}; 'smile 😄|grin 😁|joy 😂|laughing 😆|wink 😉|blush 😊|heart_eyes 😍|sunglasses 😎|thinking 🤔|neutral_face 😐|cry 😢|sob 😭|angry 😠|scream 😱|sleeping 😴|tada 🎉|confetti_ball 🎊|party 🥳|+1 👍|thumbsup 👍|-1 👎|thumbsdown 👎|clap 👏|wave 👋|pray 🙏|muscle 💪|ok_hand 👌|point_right 👉|eyes 👀|heart ❤️|broken_heart 💔|star ⭐|sparkles ✨|fire 🔥|zap ⚡|boom 💥|rocket 🚀|bulb 💡|warning ⚠️|x ❌|white_check_mark ✅|heavy_check_mark ✔️|question ❓|exclamation ❗|info ℹ️|lock 🔒|key 🔑|bell 🔔|bug 🐛|gear ⚙️|wrench 🔧|hammer 🔨|package 📦|memo 📝|book 📖|books 📚|bookmark 🔖|link 🔗|paperclip 📎|pushpin 📌|calendar 📅|clock 🕒|hourglass ⏳|mag 🔍|chart_with_upwards_trend 📈|computer 💻|iphone 📱|video_game 🎮|joystick 🕹️|game_die 🎲|trophy 🏆|medal 🏅|crown 👑|gem 💎|art 🎨|musical_note 🎵|notes 🎶|microphone 🎤|headphones 🎧|guitar 🎸|camera 📷|movie_camera 🎥|globe_with_meridians 🌐|earth_africa 🌍|sunny ☀️|cloud ☁️|rainbow 🌈|snowflake ❄️|droplet 💧|seedling 🌱|tree 🌳|cat 🐱|dog 🐶|fox 🦊|unicorn 🦄|robot 🤖|ghost 👻|skull 💀|alien 👾|pizza 🍕|coffee ☕|cake 🍰|apple 🍎|sword ⚔️|shield 🛡️|bomb 💣|dart 🎯|flag 🏁|checkered_flag 🏁|house 🏠|car 🚗|airplane ✈️|ship 🚢|arrow_right ➡️|arrow_left ⬅️|arrow_up ⬆️|arrow_down ⬇️|100 💯|hundred 💯|poop 💩|zzz 💤'.split('|').forEach((p) => { const k = p.indexOf(' '); EMOJI[p.slice(0, k)] = p.slice(k + 1); });
  /* run fn on the text between tags only, so attributes (links, ids) are never touched */
  const textOnly = (t, fn) => t.split(/(<[^>]+>)/).map((x, k, a) => (k % 2 || /^https?:/.test(x) && /^<a /.test(a[k - 1] || '') ? x : fn(x))).join('');
  const extras = (t) => textOnly(t, (x) => x
    .replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '<mark>$1</mark>')
    .replace(/(^|[^~])~([^~\s/]+)~(?!~)/g, '$1<sub>$2</sub>')
    .replace(/\^([^^\s]+)\^/g, '<sup>$1</sup>')
    .replace(/:([a-z0-9_+-]+):/g, (m, n) => (Object.prototype.hasOwnProperty.call(EMOJI, n) ? EMOJI[n] : m)));
  const cleanId = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  let FN = null; /* footnote context of the render() call in progress: { defs, order } */
  function inline(t) {
    const codes = []; t = t.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    t = esc(t);
    /* footnote reference [^note] */
    if (FN) t = t.replace(/\[\^([^\]\s]+)\]/g, (m, k) => { if (!Object.prototype.hasOwnProperty.call(FN.defs, k)) return m; let n = FN.order.indexOf(k) + 1; if (!n) n = FN.order.push(k); const id = cleanId(k) || String(n); return `<sup class="fnref"><a href="#fn-${id}" id="fnref-${id}" data-fn="fn-${id}">${n}</a></sup>`; });
    /* ![video: caption](docs/clips/x.webm) – a short silent demo clip (only local .webm / .mp4 files) */
    t = t.replace(/!\[video(\+sound)?:\s*([^\]]*)\]\(([^)\s]+\.(?:webm|mp4))\)/g, (m, snd, a, u) => `<figure class="doc-clip"><video src="${esc(safeUrl(u.replace(/&amp;/g, '&')))}" controls loop${snd ? '' : ' muted'} playsinline preload="metadata" aria-label="${a.replace(/"/g, '&quot;')}">${/\.webm$/.test(u) ? `<track kind="captions" srclang="en" label="Steps (text)" src="${esc(safeUrl(u.replace(/&amp;/g, '&').replace(/\.webm$/, '.vtt')))}">` : ''}</video></figure>`);
    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => `<img alt="${a}" src="${esc(safeUrl(u.replace(/&amp;/g, '&')))}">`);
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, a, u) => { u = u.replace(/&amp;/g, '&'); if (/^#[A-Za-z][\w-]*$/.test(u)) return `<a href="${esc(u)}" data-fn="${esc(u.slice(1))}">${a}</a>`; return /^(doc|docs):/.test(u) ? `<a href="#" data-doc="${esc(u.replace(/^docs?:/, ''))}">${a}</a>` : `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${a}</a>`; });
    t = t.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    t = t.replace(/__([^_]+)__/g, '<strong>$1</strong>').replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
    t = extras(t);
    t = t.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + esc(codes[+i]) + '</code>');
    return t;
  }
  /** splits a table row on `|`; `\|` is a literal pipe and `\\` a literal backslash */
  function splitRow(line) {
    const t = line.trim().replace(/^\|/, ''); const cells = []; let cur = '';
    for (let k = 0; k < t.length; k++) { const ch = t[k]; if (ch === '\\' && (t[k + 1] === '|' || t[k + 1] === '\\')) { cur += t[++k]; } else if (ch === '|') { cells.push(cur.trim()); cur = ''; } else cur += ch; }
    if (cur.trim() !== '' || !cells.length) cells.push(cur.trim());
    return cells;
  }
  function render(md, opts = {}) {
    let src = String(md || '').replace(/\r/g, ''); const top = !opts.fn; const fn = opts.fn || { defs: {}, order: [] }; const prevFN = FN; FN = fn;
    if (top && /\[\^[^\]\s]+\]:/.test(src)) { /* [^note]: text (indented lines continue it) – collected outside code fences */
      const keep = []; let fence = null; const raw = src.split('\n');
      for (let k = 0; k < raw.length; k++) {
        const fm = /^\s{0,3}(```+|~~~+)/.exec(raw[k]); if (fm) { if (!fence) fence = fm[1][0]; else if (fm[1][0] === fence) fence = null; keep.push(raw[k]); continue; }
        const d = !fence && /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(raw[k]);
        if (d) { let text = d[2]; while (k + 1 < raw.length && /^( {2,}|\t)\S/.test(raw[k + 1])) text += ' ' + raw[++k].trim(); fn.defs[d[1]] = text; } else keep.push(raw[k]);
      }
      src = keep.join('\n');
    }
    const lines = src.split('\n'); const out = []; let i = 0; const seen = opts.seen || new Set();
    const isTable = (k) => lines[k] && lines[k].includes('|') && lines[k + 1] && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[k + 1]);
    while (i < lines.length) {
      const l = lines[i];
      if (/^\s{0,3}(```|~~~)/.test(l)) { const fm = /^(\s{0,3})(```+|~~~+)\s*(.*)$/.exec(l); const fence = fm[2]; const ind = fm[1].length; const lang = fm[3].trim().replace(/^[{.]/, '').split(/[\s{,:=]/)[0]; const buf = []; i++; while (i < lines.length && !new RegExp('^\\s{0,3}' + fence[0] + '{' + fence.length + ',}\\s*$').test(lines[i])) buf.push(lines[i++].replace(new RegExp('^\\s{0,' + ind + '}'), '')); i++; out.push(VX.codeBlock && !opts.plain ? VX.codeBlock(buf.join('\n'), lang) : `<pre data-lang="${esc(lang)}"><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
      const hm = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l); if (hm) { const n = hm[1].length; const cm = /\s*\{#([A-Za-z][A-Za-z0-9_-]*)\}$/.exec(hm[2]); const text = cm ? hm[2].slice(0, cm.index) : hm[2]; let id = (cm && !seen.has(cm[1]) ? cm[1] : slug(text)) || 'section', k = 2; const base = id; while (seen.has(id)) id = base + '-' + k++; seen.add(id); out.push(`<h${n} id="${id}">${inline(text)}</h${n}>`); i++; continue; }
      if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${render(buf.join('\n'), { seen, plain: opts.plain, fn })}</blockquote>`); continue; }
      if (isTable(i)) { const row = splitRow;const head = row(lines[i]); i += 2; const body = []; while (i < lines.length && lines[i].includes('|') && lines[i].trim()) body.push(row(lines[i++])); out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); continue; }
      if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
        const items = []; const ordered = /^\s*\d+\./.test(l);
        while (i < lines.length && (/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) || (/^\s+\S/.test(lines[i]) && items.length))) {
          const m = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(lines[i]);
          if (m) items.push({ indent: m[1].length, text: m[3] }); else items[items.length - 1].text += ' ' + lines[i].trim(); i++;
        }
        const build = (arr, from, indent) => { let html = ''; let k = from; while (k < arr.length && arr[k].indent >= indent) { if (arr[k].indent > indent) { const sub = build(arr, k, arr[k].indent); html = html.replace(/<\/li>$/, sub.html + '</li>'); k = sub.next; continue; } { const tk = /^\[( |x|X)\]\s+(.*)$/.exec(arr[k].text); html += tk ? `<li class="task"><input type="checkbox" disabled${tk[1] === ' ' ? '' : ' checked'}> ${inline(tk[2])}</li>` : `<li>${inline(arr[k].text)}</li>`; } k++; } return { html: `${html ? '' : ''}${html}`, next: k }; };
        const base = items[0].indent; const tag = ordered ? 'ol' : 'ul'; let html = ''; let k = 0;
        while (k < items.length) { if (items[k].indent > base) { const sub = build(items, k, items[k].indent); html = html.replace(/<\/li>$/, `<${tag}>${sub.html}</${tag}></li>`); k = sub.next; } else { const tk = /^\[( |x|X)\]\s+(.*)$/.exec(items[k].text); html += tk ? `<li class="task"><input type="checkbox" disabled${tk[1] === ' ' ? '' : ' checked'}> ${inline(tk[2])}</li>` : `<li>${inline(items[k].text)}</li>`; k++; } }
        out.push(`<${tag}>${html}</${tag}>`); continue;
      }
      const isDef = (k) => lines[k + 1] !== undefined && /^ {0,3}:\s+\S/.test(lines[k + 1]) && lines[k].trim() && !/^(#{1,6}\s|```|~~~|>|\s*([-*+]|\d+\.)\s)/.test(lines[k]) && !/^ {0,3}:\s/.test(lines[k]);
      if (isDef(i) && !isTable(i)) {
        let html = '';
        while (i < lines.length) {
          if (!isDef(i)) { if (!lines[i].trim() && lines[i + 1] !== undefined && isDef(i + 1)) { i++; continue; } break; }
          html += `<dt>${inline(lines[i].trim())}</dt>`; i++;
          while (i < lines.length && /^ {0,3}:\s+\S/.test(lines[i])) { html += `<dd>${inline(lines[i].replace(/^ {0,3}:\s+/, '').trim())}</dd>`; i++; }
        }
        out.push(`<dl>${html}</dl>`); continue;
      }
      if (!l.trim()) { i++; continue; }
      const buf = [l]; i++; while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~|>|\s*([-*+]|\d+\.)\s)/.test(lines[i]) && !isTable(i)) buf.push(lines[i++]);
      out.push(`<p>${buf.map((x, k) => inline(x.replace(/\s*\\$/, '')) + (k < buf.length - 1 && (/ {2,}$/.test(x) || /\\$/.test(x)) ? '<br>' : (k < buf.length - 1 ? ' ' : ''))).join('')}</p>`);
    }
    if (top && fn.order.length) {
      const items = fn.order.map((k) => { const id = cleanId(k) || String(fn.order.indexOf(k) + 1); return `<li id="fn-${id}">${inline(fn.defs[k])} <a href="#fnref-${id}" class="fn-back" data-fn="fnref-${id}" aria-label="Back to the text">↩</a></li>`; });
      out.push(`<section class="footnotes"><hr><ol>${items.join('')}</ol></section>`);
    }
    FN = prevFN;
    return out.join('\n');
  }

  /* render() as real DOM nodes: the HTML is parsed in an inert document and only allow-listed tags / attributes are copied over, so text written by other people or by the AI
     can never bring scripts, event handlers or javascript: links into the page (no innerHTML on the live page). */
  const OK_TAGS = new Set('p h1 h2 h3 h4 h5 h6 ul ol li a strong b em i s code pre blockquote hr br table thead tbody tr th td img figure video track input mark sub sup dl dt dd section span div button'.split(' '));
  const OK_ATTR = new Set('class id href src alt title data-doc data-fn data-lang type checked disabled controls loop muted playsinline preload aria-label kind srclang label target rel'.split(' '));
  const okUrl = (u) => { u = String(u).trim(); return /^(https?:|mailto:|#)/i.test(u) || /^data:image\/(png|jpe?g|gif|webp);/i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u); }; /* web, mail, in-page or relative links only */
  const VOID = new Set(['hr', 'br', 'img', 'input', 'track']);
  const unent = (t) => t.replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]));
  /* A tiny reader for the tags render() writes (well-formed, text already escaped). Nodes are created one by one; no HTML string is ever handed to the browser's parser. */
  function node(md, opts) {
    const html = render(md, opts), root = document.createDocumentFragment(), stack = [{ tag: '', el: root }];
    const top = () => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].el) return stack[k].el; return root; };
    const re = /<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z][a-z0-9-]*(?:="[^"]*")?)*)\s*\/?>|[^<]+|</g; let m;
    while ((m = re.exec(html))) {
      if (!m[2]) { top().appendChild(document.createTextNode(unent(m[0]))); continue; }
      const tag = m[2].toLowerCase();
      if (m[1]) { for (let k = stack.length - 1; k > 0; k--) if (stack[k].tag === tag) { stack.length = k; break; } continue; }
      let el = null;
      if (OK_TAGS.has(tag)) {
        el = document.createElement(tag);
        const ar = /([a-z][a-z0-9-]*)(?:="([^"]*)")?/g; let am;
        while ((am = ar.exec(m[3]))) {
          const k = am[1].toLowerCase(), v = unent(am[2] || '');
          if (k === 'style') { if (/^--lnw:\d{1,3}ch$/.test(v.trim())) el.setAttribute('style', v.trim()); continue; }
          if (!OK_ATTR.has(k)) continue;
          if ((k === 'href' || k === 'src') && !okUrl(v)) continue;
          el.setAttribute(k, v);
        }
        if (tag === 'a' && el.getAttribute('target') === '_blank') el.setAttribute('rel', 'noopener noreferrer');
        if (tag === 'input') { el.setAttribute('type', 'checkbox'); el.setAttribute('disabled', ''); }
        top().appendChild(el);
      }
      if (!VOID.has(tag)) stack.push({ tag, el });
    }
    return root;
  }

  /* ---------- Markdown editor: toolbar + Write / Preview, used for every description box ---------- */
  function editor(o) {
    o = o || {}; const max = o.max || 8000;
    const mk = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'class') e.className = attrs[k]; else if (k === 'onclick') e.addEventListener('click', attrs[k]); else if (attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]); } for (const c of kids) if (c != null) e.append(c); return e; };
    const ta = mk('textarea', { rows: o.rows || 6, placeholder: o.placeholder || 'Write your description. Markdown works: **bold**, lists, [links](https://…), ==highlight==, footnotes and more.', maxlength: max, 'aria-label': o.label || 'Description (Markdown)', spellcheck: 'true' }); ta.value = String(o.value || '');
    const prev = mk('div', { class: 'md mde-prev' }); prev.hidden = true; const count = mk('span', { class: 'mde-count' });
    const upd = () => { count.textContent = ta.value.length + ' / ' + max; };
    const put = (text, a, b) => { ta.focus(); ta.setRangeText(text, a, b, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); };
    const wrap = (l, r, ph) => () => { const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || ph; put(l + sel + r, a, b); ta.setSelectionRange(a + l.length, a + l.length + sel.length); };
    const lines = (pre) => () => { const a = ta.selectionStart, b = ta.selectionEnd, st = ta.value.lastIndexOf('\n', a - 1) + 1, blk = ta.value.slice(st, b), out = blk.split('\n').map((x, k) => (typeof pre === 'function' ? pre(k) : pre) + x).join('\n'); put(out, st, b); };
    const link = () => { const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || 'link text'; put('[' + sel + '](https://)', a, b); const u = a + sel.length + 3; ta.setSelectionRange(u, u + 8); };
    const note = () => { const n = (ta.value.match(/\[\^\d+\]:/g) || []).length + 1, a = ta.selectionStart; put('[^' + n + ']', a, ta.selectionEnd); const end = ta.value.length; ta.setRangeText('\n\n[^' + n + ']: Note text', end, end, 'preserve'); ta.dispatchEvent(new Event('input', { bubbles: true })); };
    const tools = [['B', 'Bold (Ctrl+B)', wrap('**', '**', 'bold'), 'font-weight:800'], ['I', 'Italic (Ctrl+I)', wrap('*', '*', 'italic'), 'font-style:italic'], ['S', 'Strikethrough', wrap('~~', '~~', 'text'), 'text-decoration:line-through'], ['H', 'Heading', lines('### '), ''], ['❝', 'Quote', lines('> '), ''], ['•', 'Bulleted list', lines('- '), ''], ['1.', 'Numbered list', lines((k) => (k + 1) + '. '), ''], ['</>', 'Code', wrap('`', '`', 'code'), 'font-family:monospace'], ['==', 'Highlight', wrap('==', '==', 'text'), ''], ['x₂', 'Subscript', wrap('~', '~', '2'), ''], ['x²', 'Superscript', wrap('^', '^', '2'), ''], ['🔗', 'Link (Ctrl+K)', link, ''], ['[^]', 'Footnote', note, '']];
    const bar = mk('div', { class: 'mde-bar', role: 'toolbar', 'aria-label': 'Formatting' }, ...tools.map(([t, tip, fn, st]) => mk('button', { type: 'button', class: 'mde-btn', title: tip, 'aria-label': tip.replace(/ \(.*\)/, ''), style: st, onclick: fn }, t)));
    const tab = (label, on) => mk('button', { type: 'button', class: 'mde-tab', 'aria-pressed': on ? 'true' : 'false', onclick: () => show(label === 'Preview') }, label);
    const tw = tab('Write', true), tp = tab('Preview', false);
    const show = (p) => { prev.hidden = !p; ta.hidden = p; bar.hidden = p; tw.setAttribute('aria-pressed', p ? 'false' : 'true'); tp.setAttribute('aria-pressed', p ? 'true' : 'false'); if (p) { prev.style.minHeight = ta.offsetHeight + 'px'; prev.replaceChildren(node(String(ta.value).replace(/!\[/g, '[').trim() || '*Nothing to preview yet.*')); } else ta.focus(); };
    ta.addEventListener('input', upd); ta.addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(); const f = k === 'b' ? tools[0][2] : k === 'i' ? tools[1][2] : k === 'k' ? link : null; if (f) { e.preventDefault(); f(); } });
    const el = mk('div', { class: 'mde' }, mk('div', { class: 'mde-top' }, mk('div', { class: 'mde-tabs' }, tw, tp), count), bar, ta, prev); upd();
    Object.defineProperty(el, 'value', { get: () => ta.value, set: (v) => { ta.value = String(v == null ? '' : v); upd(); }, configurable: true }); el.focus = () => ta.focus();
    return el;
  }

  /* footnote links jump inside the text that holds them (never change the app's own address) */
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[data-fn]'); if (!a) return; e.preventDefault();
    const box = a.closest('.md, .doc-body, article, section, body') || document; const id = a.getAttribute('data-fn');
    const t = box.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id)) || document.getElementById(id); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

  VX.markdown = { editor, node, render, inline, slug, esc };
})();
