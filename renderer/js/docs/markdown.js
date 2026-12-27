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

  /* ---------- Markdown editor: used for every description box ----------
     Write / Split / Preview with a live preview · grouped toolbar (heading menu, bold…, lists, task list, quote, code, table, link, footnote, sub/sup, undo/redo) ·
     Ctrl+B / I / K / E, Ctrl+Shift+X (strikethrough) and Ctrl+Shift+H (highlight) · Enter continues a list, a quote or a task list · Tab / Shift+Tab indent list lines ·
     pasting a web address over selected text makes a link · a status bar (line, column, words, characters) · a focus (full-window) mode · a syntax cheat-sheet.
     Edits go through the browser's own text insertion so Ctrl+Z always works. The preview is built with node() above (no HTML string is ever parsed). */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const ICON = {
    bullets: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', tasks: 'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M11 6h9M11 13h9M4 19h4M11 19h9', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14',
    block: 'M4 5h16v14H4zM9 10l-2 2 2 2M15 10l2 2-2 2', quote: 'M5 17V11a4 4 0 0 1 4-4M13 17V11a4 4 0 0 1 4-4M5 17h4v-4H5M13 17h4v-4h-4', hr: 'M4 12h16M8 7l4-3 4 3M8 17l4 3 4-3', expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', help: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  };
  const icon = (name) => { const s = document.createElementNS(SVGNS, 'svg'); for (const [k, v] of [['viewBox', '0 0 24 24'], ['width', '16'], ['height', '16'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) s.setAttribute(k, v); const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', ICON[name]); s.append(p); return s; };
  const HELP = [['Heading', '## Title'], ['Bold · italic', '**bold** · *italic*'], ['Strikethrough · highlight', '~~gone~~ · ==marked=='], ['Link', '[text](https://…)'], ['List · numbered', '- item · 1. item'], ['Task list', '- [ ] to do · - [x] done'], ['Quote', '> quote'], ['Code', '`code` · ```block```'], ['Table', '| A | B |  then  | --- | --- |'], ['Footnote', 'text[^1]  then  [^1]: note'], ['Sub · super', 'H~2~O · x^2^'], ['Custom heading id', '### Title {#my-id}'], ['Emoji', ':smile: :rocket:']];
  const KEYS = [['Ctrl+B', 'Bold'], ['Ctrl+I', 'Italic'], ['Ctrl+K', 'Link'], ['Ctrl+E', 'Inline code'], ['Ctrl+Shift+X', 'Strikethrough'], ['Ctrl+Shift+H', 'Highlight'], ['Enter', 'Continue a list'], ['Tab / Shift+Tab', 'Indent a list item'], ['Esc', 'Leave focus mode']];
  function editor(o) {
    o = o || {}; const max = o.max || 8000;
    const mk = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'class') e.className = attrs[k]; else if (k === 'onclick') e.addEventListener('click', attrs[k]); else if (k === 'onchange') e.addEventListener('change', attrs[k]); else if (attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]); } for (const c of kids) if (c != null) e.append(c); return e; };
    const ta = mk('textarea', { class: 'mde-ta', rows: o.rows || 8, placeholder: o.placeholder || 'Write your description. Markdown works: **bold**, lists, [links](https://…), ==highlight==, footnotes and more.', maxlength: max, 'aria-label': o.label || 'Description (Markdown)', spellcheck: 'true' }); ta.value = String(o.value || '');
    const prev = mk('div', { class: 'md mde-prev', 'aria-label': 'Preview' });
    /* ---- editing helpers: every change is an "insertText" so the browser keeps its undo history */
    const edit = (a, b, text, selA, selB) => {
      ta.focus(); ta.setSelectionRange(a, b); let done = false; try { done = document.execCommand('insertText', false, text); } catch { done = false; }
      if (!done || ta.value.slice(a, a + text.length) !== text) { ta.setRangeText(text, a, b, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
      if (selA != null) ta.setSelectionRange(selA, selB == null ? selA : selB);
    };
    const lineStart = (i) => ta.value.lastIndexOf('\n', i - 1) + 1;
    const lineEnd = (i) => { const e = ta.value.indexOf('\n', i); return e < 0 ? ta.value.length : e; };
    const wrap = (l, r, ph) => () => {
      const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, sel = v.slice(a, b);
      if (v.slice(a - l.length, a) === l && v.slice(b, b + r.length) === r && a >= l.length) return edit(a - l.length, b + r.length, sel, a - l.length, a - l.length + sel.length); /* already wrapped: take it off */
      if (sel.length > l.length + r.length && sel.startsWith(l) && sel.endsWith(r)) { const inner = sel.slice(l.length, sel.length - r.length); return edit(a, b, inner, a, a + inner.length); }
      const t = sel || ph; edit(a, b, l + t + r, a + l.length, a + l.length + t.length);
    };
    /* put (or take off) a start-of-line mark on every selected line */
    const lines = (mark, has) => () => {
      const v = ta.value, a = lineStart(ta.selectionStart), b = lineEnd(ta.selectionEnd), blk = v.slice(a, b).split('\n'), all = blk.every((x) => has.test(x) || !x.trim());
      const out = blk.map((x, k) => (all ? x.replace(has, '') : (x.trim() ? (typeof mark === 'function' ? mark(k) : mark) + x.replace(has, '') : x))).join('\n'); edit(a, b, out, a, a + out.length);
    };
    const heading = (n) => { const v = ta.value, a = lineStart(ta.selectionStart), b = lineEnd(ta.selectionEnd), out = v.slice(a, b).split('\n').map((x) => (n ? '#'.repeat(n) + ' ' : '') + x.replace(/^#{1,6}\s+/, '')).join('\n'); edit(a, b, out, a, a + out.length); };
    const link = () => { const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || 'link text'; edit(a, b, '[' + sel + '](https://)', a + sel.length + 3, a + sel.length + 11); };
    const note = () => { const n = (ta.value.match(/\[\^[^\]\s]+\]:/g) || []).length + 1, a = ta.selectionStart, b = ta.selectionEnd, v = ta.value; if (v.length + 24 + String(n).length * 2 > max) return; const end = v.length, add = (v.endsWith('\n') ? '\n' : '\n\n') + '[^' + n + ']: Note text'; edit(end, end, add); edit(a, b, '[^' + n + ']', a + String(n).length + 3); };
    const block = () => { const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b), ls = lineStart(a), pre = a > ls ? '\n' : ''; const t = sel || 'code'; edit(a, b, pre + '```\n' + t + '\n```\n', a + pre.length + 4, a + pre.length + 4 + t.length); };
    const table = () => { const a = ta.selectionStart, ls = lineStart(a), pre = a > ls ? '\n\n' : ta.value.slice(0, a).trim() ? '\n' : ''; const t = '| Column | Column |\n| --- | --- |\n| Cell | Cell |\n'; edit(a, ta.selectionEnd, pre + t, a + pre.length + 2, a + pre.length + 8); };
    const rule = () => { const a = ta.selectionStart, ls = lineStart(a), pre = a > ls ? '\n\n' : '\n'; edit(a, ta.selectionEnd, pre + '---\n\n', a + pre.length + 5); };
    const undo = () => { ta.focus(); try { document.execCommand('undo'); } catch { /* not available */ } }, redo = () => { ta.focus(); try { document.execCommand('redo'); } catch { /* not available */ } };
    const BUL = /^(\s*)[-*+] (?!\[[ xX]\] )/, ORD = /^(\s*)\d+\. /, TSK = /^(\s*)[-*+] \[[ xX]\] /, QUO = /^(\s*)> ?/;
    const bold = wrap('**', '**', 'bold'), italic = wrap('*', '*', 'italic'), strike = wrap('~~', '~~', 'text'), mark = wrap('==', '==', 'highlight'), code = wrap('`', '`', 'code');
    /* toolbar: groups, a thin divider between them */
    const btn = (tip, kids, fn, extra) => mk('button', { type: 'button', class: 'mde-btn' + (extra ? ' ' + extra : ''), title: tip, 'aria-label': tip.replace(/ \(.*\)/, ''), onclick: fn }, ...kids);
    const T = (t, cls) => { const e = mk('span', { class: cls || '' }); e.textContent = t; return e; };
    const sel = mk('select', { class: 'mde-sel', 'aria-label': 'Text style', title: 'Text style', onchange: () => { const v = sel.value; sel.value = ''; if (v !== '') heading(+v); ta.focus(); } },
      ...[['', 'Style'], ['0', 'Paragraph'], ['1', 'Heading 1'], ['2', 'Heading 2'], ['3', 'Heading 3'], ['4', 'Heading 4']].map(([v, l]) => { const op = mk('option', { value: v }); op.textContent = l; return op; }));
    const groups = [
      [sel],
      [btn('Bold (Ctrl+B)', [T('B', 'g-b')], bold), btn('Italic (Ctrl+I)', [T('I', 'g-i')], italic), btn('Strikethrough (Ctrl+Shift+X)', [T('S', 'g-s')], strike), btn('Highlight (Ctrl+Shift+H)', [T('==', 'g-m')], mark)],
      [btn('Bulleted list', [icon('bullets')], lines('- ', BUL)), btn('Numbered list', [T('1.', 'g-n')], lines((k) => (k + 1) + '. ', ORD)), btn('Task list', [icon('tasks')], lines('- [ ] ', TSK)), btn('Quote', [icon('quote')], lines('> ', QUO))],
      [btn('Inline code (Ctrl+E)', [icon('code')], code), btn('Code block', [icon('block')], block), btn('Link (Ctrl+K)', [icon('link')], link), btn('Table', [icon('table')], table), btn('Divider line', [icon('hr')], rule)],
      [btn('Subscript', [T('x'), T('2', 'g-sub')], wrap('~', '~', '2')), btn('Superscript', [T('x'), T('2', 'g-sup')], wrap('^', '^', '2')), btn('Footnote', [T('[^]')], note)],
      [btn('Undo (Ctrl+Z)', [icon('undo')], undo), btn('Redo (Ctrl+Y)', [icon('redo')], redo)],
    ];
    const bar = mk('div', { class: 'mde-bar', role: 'toolbar', 'aria-label': 'Formatting' }, ...groups.map((g) => mk('div', { class: 'mde-grp', role: 'group' }, ...g)));
    /* modes */
    const modes = [['write', 'Write'], ['split', 'Split'], ['preview', 'Preview']], modeBtn = {};
    const tabs = mk('div', { class: 'mde-tabs', role: 'group', 'aria-label': 'View' }, ...modes.map(([k, l]) => (modeBtn[k] = mk('button', { type: 'button', class: 'mde-tab', 'aria-pressed': 'false', onclick: () => setMode(k) }, l))));
    const count = mk('span', { class: 'mde-count' }), pos = mk('span', { class: 'mde-pos' });
    const fullBtn = btn('Focus mode (Esc to leave)', [icon('expand')], () => full(!root.classList.contains('mde-full')), 'mde-tool'), helpBtn = btn('Markdown help', [icon('help')], () => { help.hidden = !help.hidden; helpBtn.setAttribute('aria-pressed', String(!help.hidden)); }, 'mde-tool'); helpBtn.setAttribute('aria-pressed', 'false');
    const help = mk('div', { class: 'mde-help', role: 'region', 'aria-label': 'Markdown help' }); help.hidden = true;
    { const t1 = mk('dl', { class: 'mde-help-l' }); for (const [k, v] of HELP) { t1.append(mk('dt', {}, k), mk('dd', {}, mk('code', {}, v))); } const t2 = mk('dl', { class: 'mde-help-l' }); for (const [k, v] of KEYS) { t2.append(mk('dt', {}, k), mk('dd', {}, v)); } help.append(mk('div', {}, mk('h4', {}, 'Syntax'), t1), mk('div', {}, mk('h4', {}, 'Shortcuts'), t2)); }
    const body = mk('div', { class: 'mde-body' }, ta, prev), status = mk('div', { class: 'mde-status' }, pos, count);
    const root = mk('div', { class: 'mde' }, mk('div', { class: 'mde-top' }, tabs, mk('span', { class: 'mde-sp' }), helpBtn, fullBtn), bar, help, body, status);
    let mode = 'write', timer = 0;
    const draw = () => { prev.replaceChildren(node(String(ta.value).replace(/!\[/g, '[').trim() || '*Nothing to preview yet.*')); };
    const later = () => { if (mode === 'write') return; clearTimeout(timer); timer = setTimeout(draw, 120); };
    function setMode(m) {
      mode = m; root.dataset.mode = m; for (const [k] of modes) modeBtn[k].setAttribute('aria-pressed', String(k === m));
      ta.hidden = m === 'preview'; prev.hidden = m === 'write'; bar.hidden = m === 'preview'; if (m !== 'write') { prev.style.minHeight = m === 'preview' ? Math.max(ta.offsetHeight, 140) + 'px' : ''; draw(); } if (m !== 'preview') ta.focus();
    }
    function full(on) { root.classList.toggle('mde-full', on); fullBtn.setAttribute('aria-pressed', String(on)); document.documentElement.classList.toggle('mde-lock', on); if (on && mode === 'write' && root.clientWidth > 700) setMode('split'); ta.focus(); }
    const upd = () => { const v = ta.value, words = (v.match(/\S+/g) || []).length; count.textContent = words + (words === 1 ? ' word' : ' words') + ' · ' + v.length + ' / ' + max; count.classList.toggle('warn', v.length > max * 0.95); const a = ta.selectionStart, before = v.slice(0, a).split('\n'); pos.textContent = 'Line ' + before.length + ', column ' + (before[before.length - 1].length + 1) + (ta.selectionEnd > a ? ' · ' + (ta.selectionEnd - a) + ' selected' : ''); };
    ta.addEventListener('input', () => { upd(); later(); });
    for (const ev of ['keyup', 'click', 'select', 'focus']) ta.addEventListener(ev, upd);
    ta.addEventListener('scroll', () => { if (mode !== 'split') return; const r = ta.scrollTop / Math.max(1, ta.scrollHeight - ta.clientHeight); prev.scrollTop = r * (prev.scrollHeight - prev.clientHeight); });
    ta.addEventListener('paste', (e) => { const t = (e.clipboardData && e.clipboardData.getData('text') || '').trim(), a = ta.selectionStart, b = ta.selectionEnd; if (a !== b && /^https?:\/\/\S+$/i.test(t)) { e.preventDefault(); const s = ta.value.slice(a, b); edit(a, b, '[' + s + '](' + t + ')', a + s.length + t.length + 4); } });
    ta.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && !e.altKey) { const f = !e.shiftKey ? { b: bold, i: italic, k: link, e: code }[k] : { x: strike, h: mark }[k]; if (f) { e.preventDefault(); f(); return; } }
      if (e.key === 'Escape' && root.classList.contains('mde-full')) { e.preventDefault(); e.stopPropagation(); full(false); return; }
      const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
      if (e.key === 'Enter' && !e.shiftKey && !mod && a === b) { /* keep a list, a task list or a quote going; an empty item ends it */
        const ls = lineStart(a), line = v.slice(ls, a), m = /^(\s*)(?:([-*+])|(\d+)\.)( \[[ xX]\])? (.*)$/.exec(line) || /^(\s*)(>) (.*)$/.exec(line);
        if (m && a >= ls + (m[1] || '').length + 2) {
          const quote = m[2] === '>', rest = quote ? m[3] : m[5];
          if (!rest.trim() && lineEnd(a) === a) { e.preventDefault(); return edit(ls, a, '', ls); }
          e.preventDefault(); const mark = quote ? '> ' : m[3] ? (+m[3] + 1) + '. ' : m[2] + ' ' + (m[4] ? '[ ] ' : ''); return edit(a, b, '\n' + m[1] + mark);
        }
      }
      if (e.key === 'Tab' && !mod && !e.altKey) { /* indent list items and selected lines; elsewhere Tab keeps moving focus, so the keyboard is never trapped */
        const ls = lineStart(a), le = lineEnd(b), blk = v.slice(ls, le), onList = /^(\s*)([-*+]|\d+\.|>) /.test(v.slice(ls, lineEnd(a)));
        if (a !== b && blk.includes('\n') || onList) { e.preventDefault(); const out = blk.split('\n').map((x) => (e.shiftKey ? x.replace(/^( {1,2}|\t)/, '') : '  ' + x)).join('\n'); edit(ls, le, out, e.shiftKey ? Math.max(ls, a - 2) : a + 2, e.shiftKey ? Math.max(ls, b - 2) : b + 2 * blk.split('\n').length - (a === b ? 2 : 0)); }
      }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('mde-full')) { e.preventDefault(); full(false); } });
    setMode(o.mode === 'split' || o.mode === 'preview' ? o.mode : 'write'); upd();
    Object.defineProperty(root, 'value', { get: () => ta.value, set: (v) => { ta.value = String(v == null ? '' : v); upd(); if (mode !== 'write') draw(); }, configurable: true }); root.focus = () => ta.focus();
    return root;
  }

  /* footnote links jump inside the text that holds them (never change the app's own address) */
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[data-fn]'); if (!a) return; e.preventDefault();
    const box = a.closest('.md, .doc-body, article, section, body') || document; const id = a.getAttribute('data-fn');
    const t = box.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id)) || document.getElementById(id); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

  VX.markdown = { editor, node, render, inline, slug, esc };
})();
