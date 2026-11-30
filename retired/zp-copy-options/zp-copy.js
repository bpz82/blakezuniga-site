// t564u preview-only: renders a copy option into #zp-copy when ?copy=1|2|3 is present. No deps. Fails soft (console.warn).
const slot = document.getElementById('zp-copy');
const want = +new URLSearchParams(location.search).get('copy');
let cur = 0;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
// fact markers -> flagged span (dotted amber underline + small "check" marker)
function rich(parent, str) {
  let last = 0;
  for (const m of str.matchAll(/\{\{fact:([^}]+)\}\}/g)) {
    if (m.index > last) parent.append(str.slice(last, m.index));
    const f = el('span', 'zp-fact', m[1]);
    f.title = "Needs Blake's read-back";
    f.append(el('sup', 'zp-fact-mark', 'check'));
    parent.append(f);
    last = m.index + m[0].length;
  }
  if (last < str.length) parent.append(str.slice(last));
  return parent;
}
function render(data, n) {
  const o = data.options.find((x) => x.id === n);
  if (!o) throw new Error('no option ' + n);
  const box = el('div', 'zp-copy-live');
  box.append(el('h2', 'zp-copy-title', o.headline));
  box.append(rich(el('p', 'zp-copy-lead'), o.lead));
  box.append(el('h3', 'zp-copy-sub', o.getTitle));
  const ul = el('ul', 'zp-copy-list');
  for (const b of o.bullets) ul.append(rich(el('li'), b));
  box.append(ul, el('h3', 'zp-copy-sub', o.plansTitle));
  const plans = el('div', 'zp-plans');
  for (const p of data.plans) {
    const card = el('div', 'zp-plan');
    card.append(el('h4', 'zp-plan-title', p.name), el('p', 'zp-plan-price', p.price), el('p', 'zp-plan-cadence', p.cadence));
    const b = el('button', 'zp-plan-join', 'Join');
    b.type = 'button';
    b.disabled = true;
    b.setAttribute('aria-disabled', 'true');
    b.dataset.plan = p.id;
    card.append(b);
    plans.append(card);
  }
  box.append(plans, el('p', 'zp-pay-note', data.paymentsNote));
  slot.replaceChildren(box);
  slot.classList.add('zp-copy-on');
  slot.setAttribute('aria-label', 'Zuniga Philosophy copy');
}
function switcher(data, go) {
  const bar = el('div', 'zp-review');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Copy option preview');
  for (const o of data.options) {
    const b = el('button', 'zp-review-btn', 'Option ' + o.id);
    b.type = 'button';
    b.dataset.opt = o.id;
    b.addEventListener('click', () => go(o.id));
    bar.append(b);
  }
  document.body.append(bar);
  return () => bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.opt === cur)));
}
async function start() {
  const res = await fetch(new URL('copy-options.json', import.meta.url));
  if (!res.ok) throw new Error('copy-options.json ' + res.status);
  const data = await res.json();
  render(data, want); // throws before any UI is added if the option is missing
  let mark = () => {};
  const go = (n) => {
    cur = n;
    render(data, n);
    mark();
    const u = new URL(location.href);
    u.searchParams.set('copy', n);
    history.replaceState(null, '', u);
  };
  mark = switcher(data, go);
  cur = want;
  mark();
}
if (slot && want >= 1 && want <= 3) {
  const run = () => start().catch((e) => console.warn('zp-copy:', e));
  if (document.readyState === 'complete') run(); else addEventListener('load', run, { once: true });
}
