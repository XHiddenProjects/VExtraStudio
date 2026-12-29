/* Vextra Studio – dialogs, toasts, menus and form helpers. */
(function () {
  const { h, $ } = VX;
  const layers = [];

  function toast(msg, kind = '') {
    const t = h('div', { class: 'toast ' + kind }, msg);
    $('#toasts').append(t);
    setTimeout(() => t.remove(), kind === 'error' ? 7000 : 3400);
    return t;
  }

  function layer(node, { dismissable = true, onClose, align } = {}) {
    const o = h('div', { class: 'overlay' + (align === 'top' ? ' top' : '') }, node);
    const close = (v) => { const i = layers.indexOf(rec); if (i < 0) return; layers.splice(i, 1); o.remove(); onClose && onClose(v); };
    const rec = { o, close, dismissable };
    o.addEventListener('mousedown', (e) => { if (e.target === o && dismissable) close(); });
    layers.push(rec); $('#overlays').append(o);
    return rec;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && layers.length) { const top = layers[layers.length - 1]; if (top.dismissable) { e.stopPropagation(); e.preventDefault(); top.close(); } }
  }, true);

  function modal({ title, body, wide, size, actions, onClose, dismissable = true, className = '' }) {
    let rec;
    const m = h('div', { class: 'modal ' + (wide ? 'wide ' : '') + (size || '') + ' ' + className },
      h('div', { class: 'modal-head' }, h('span', {}, title || ''), h('button', { class: 'btn sm ghost', title: 'Close', onclick: () => rec.close() }, VX.icon('x', 14))),
      h('div', { class: 'modal-body' }, typeof body === 'string' ? h('div', { html: body }) : body),
      actions && actions.length ? h('div', { class: 'modal-foot' }, actions) : null);
    rec = layer(m, { dismissable, onClose });
    return { el: m, close: (v) => rec.close(v) };
  }

  function ask(message, def = '', opts = {}) {
    return new Promise((resolve) => {
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const inp = h('input', { class: 'big', value: def, placeholder: opts.placeholder || message, type: opts.type || 'text' });
      const box = h('div', { class: 'modal small' }, h('div', { class: 'ask-msg' }, message), inp, opts.hint ? h('div', { class: 'ask-hint' }, opts.hint) : null);
      const rec = layer(box, { onClose: () => fin(null), align: 'top' });
      inp.focus(); inp.select();
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = inp.value.trim(); fin(v || null); rec.close(); } });
    });
  }

  function confirm(message, okLabel = 'OK', opts = {}) {
    return new Promise((resolve) => {
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      let rec;
      const ok = h('button', { class: 'btn ' + (opts.danger ? 'danger-fill' : 'primary'), onclick: () => { fin(true); rec.close(); } }, okLabel);
      const box = h('div', { class: 'modal small' },
        h('div', { class: 'confirm-msg' }, opts.title ? h('b', {}, opts.title) : null, typeof message === 'string' ? h('div', {}, message) : message),
        h('div', { class: 'modal-foot' }, h('button', { class: 'btn', onclick: () => { fin(false); rec.close(); } }, 'Cancel'), ok));
      rec = layer(box, { onClose: () => fin(false) });
      ok.focus();
    });
  }

  /** Form dialog. fields: [{key,label,type,value,options,placeholder,hint,required}] → resolves values or null. */
  function form({ title, fields, submit = 'OK', intro, validate, danger }) {
    return new Promise((resolve) => {
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const inputs = {}; let rec;
      /* what a field's onchange(value, api) can do: read / write other fields and ask whether the person edited one by hand */
      const api = { get: (k) => (inputs[k] ? (inputs[k].type === 'checkbox' ? inputs[k].checked : inputs[k].type === 'file' ? inputs[k]._data : inputs[k].value) : undefined), set: (k, v) => { if (!inputs[k]) return; if (inputs[k].type === 'checkbox') inputs[k].checked = !!v; else inputs[k].value = v; }, touched: (k) => !!(inputs[k] && inputs[k].dataset.touched) };
      const err = h('div', { class: 'form-error hidden' });
      const rows = fields.map((f) => {
        let input;
        if (f.type === 'select') { input = h('select', {}, (f.options || []).map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, l); })); input.value = f.value ?? ''; }
        else if (f.type === 'markdown' && VX.markdown && VX.markdown.editor) input = VX.markdown.editor({ rows: f.rows || 6, placeholder: f.placeholder, value: f.value, label: f.label });
        else if (f.type === 'textarea') input = h('textarea', { rows: f.rows || 4, placeholder: f.placeholder || '' }, f.value ?? '');
        else if (f.type === 'checkbox') { input = h('input', { type: 'checkbox' }); input.checked = !!f.value; }
        else if (f.type === 'file') { /* picks an image / file and keeps it as a data: URL in input._data (empty when nothing is chosen) */
          input = h('input', { type: 'file', accept: f.accept || '' }); input._data = ''; input.addEventListener('change', () => { const fl = input.files && input.files[0]; if (!fl) { input._data = ''; return; } if (fl.size > (f.maxBytes || 8 * 1024 * 1024)) { input.value = ''; input._data = ''; err.textContent = f.label + ' is too large'; err.classList.remove('hidden'); return; } const r = new FileReader(); r.onload = () => { input._data = String(r.result || ''); f.onchange && f.onchange(input._data, api); }; r.readAsDataURL(fl); }); }
        else input = h('input', { type: f.type || 'text', value: f.value ?? '', placeholder: f.placeholder || '', autocomplete: f.type === 'password' ? 'off' : undefined });
        inputs[f.key] = input; if (f.type !== 'file') { const ev = f.type === 'select' || f.type === 'checkbox' ? 'change' : 'input'; input.addEventListener(ev, (e) => { if (e.isTrusted) input.dataset.touched = '1'; f.onchange && f.onchange(f.type === 'checkbox' ? input.checked : input.value, api); }); }
        return h('div', { class: 'frow' + (f.type === 'checkbox' ? ' check' : '') }, h('label', {}, f.label), input, f.hint ? h('div', { class: 'hint' }, f.hint) : null);
      });
      const values = () => Object.fromEntries(fields.map((f) => [f.key, f.type === 'checkbox' ? inputs[f.key].checked : f.type === 'file' ? inputs[f.key]._data : f.type === 'number' ? parseFloat(inputs[f.key].value) : inputs[f.key].value]));
      const go = async () => {
        const v = values();
        for (const f of fields) if (f.required && !String(v[f.key] ?? '').trim()) { err.textContent = f.label + ' is required'; err.classList.remove('hidden'); inputs[f.key].focus(); return; }
        if (validate) { const m = await validate(v); if (m) { err.textContent = m; err.classList.remove('hidden'); return; } }
        fin(v); rec.close();
      };
      const body = h('div', { class: 'form' }, intro ? h('p', { class: 'intro' }, intro) : null, rows, err);
      body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); go(); } });
      const m = modal({ title, body, size: 'small', onClose: () => fin(null), actions: [h('button', { class: 'btn', onclick: () => { fin(null); rec.close(); } }, 'Cancel'), h('button', { class: 'btn ' + (danger ? 'danger-fill' : 'primary'), onclick: go }, submit)] });
      rec = { close: m.close };
      const first = Object.values(inputs)[0]; first && first.focus();
    });
  }

  function menu(x, y, items) {
    document.querySelectorAll('.ctx').forEach((n) => n.remove());
    const m = h('div', { class: 'ctx' }, items.map((it) => it === '-' ? h('div', { class: 'ctx-sep' }) : h('div', { class: 'ctx-item' + (it.disabled ? ' disabled' : '') + (it.danger ? ' danger' : ''), onclick: () => { off(); if (!it.disabled) it.run && it.run(); } }, h('span', {}, it.label), it.hint ? h('small', {}, it.hint) : null)));
    document.body.append(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width - 6) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
    function off() { m.remove(); document.removeEventListener('mousedown', away, true); }
    function away(e) { if (!m.contains(e.target)) off(); }
    setTimeout(() => document.addEventListener('mousedown', away, true), 0);
    return off;
  }

  /** A srcdoc page resolves href="#x" against the PARENT address, so clicking one used to load the Vextra front end inside the preview.
   *  This adds a tiny handler: "#" links change only the page's own hash (hashchange still fires for hash routers) and scroll to the target. */
  const HASH_GUARD = `<script data-vextra-hash>document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a||e.defaultPrevented)return;var h=a.getAttribute('href');if(!h||h.charAt(0)!=='#')return;e.preventDefault();var id=h.slice(1);try{id=decodeURIComponent(id)}catch(x){}var t=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);try{if(location.hash!==h)location.hash=h}catch(x){}if(t&&t.scrollIntoView)t.scrollIntoView({behavior:'smooth',block:'start'});else if(!id)scrollTo({top:0,behavior:'smooth'})},true)<\/script>`;
  function guardHash(html) {
    html = String(html == null ? '' : html); if (/data-vextra-hash/.test(html)) return html;
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + HASH_GUARD) : /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i, HASH_GUARD + '</body>') : html + HASH_GUARD;
  }

  /** Preview an HTML string in a sandboxed iframe inside a modal. */
  function preview(html, title) {
    const frame = h('iframe', { class: 'preview-frame', sandbox: 'allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock' });
    frame.srcdoc = guardHash(html); return modal({ title: title || 'Preview', body: frame, wide: true, className: 'flush' });
  }

  /* form building blocks used by the inspectors */
  const field = (label, input, hint) => h('div', { class: 'field' }, h('label', { title: hint || '' }, label), input);
  const sw = (on, fn) => { const b = h('button', { class: 'switch' + (on ? ' on' : ''), onclick: () => { on = !on; b.classList.toggle('on', on); fn(on); } }); return b; };
  const segmented = (opts, val, fn) => { const wrap = h('div', { class: 'seg' }); const draw = () => { wrap.textContent = ''; for (const [v, l, t] of opts) wrap.append(h('button', { class: v === val ? 'on' : '', title: t || '', onclick: () => { val = v; draw(); fn(v); } }, l)); }; draw(); wrap.set = (v) => { if (v !== val) { val = v; draw(); } }; return wrap; };

  VX.ui = { toast, modal, ask, confirm, form, menu, preview, guardHash, layer, field, sw, segmented };
})();
