// UI: reads the forms, saves to localStorage, draws the sheet.
const {
  DAY_FIELDS, emptySheet, formatTime, formatDate, sortByTime, parseScenes,
  encodeSheet, decodeSheet, cleanSheet, sheetToText,
} = window.CallSheet;

const KEY = 'call-sheet-v1';
const $ = (selector) => document.querySelector(selector);

let draft = load();          // the sheet being edited on this device
let shared = null;           // a sheet opened from a link (read-only)
let view = 'day';
let toastTimer;

function load() {
  try {
    return cleanSheet(JSON.parse(localStorage.getItem(KEY))) || emptySheet();
  } catch {
    return emptySheet();
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    toast('Could not save in this browser. Share the link to keep a copy.');
  }
}

function toast(message) {
  $('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 3500);
}

// Build elements with textContent, so typed text is never run as HTML.
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, label, onClick) {
  const b = el('button', text);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

function link(text, href) {
  const a = el('a', text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

// Scenes and cast behave the same way; only these details differ.
const FORMS = {
  scenes: {
    form: $('#scene-form'), list: $('#scene-list'), count: $('#scene-count'),
    heading: 'Add a scene', add: 'Add scene', empty: 'No scenes yet.',
    title: (s) => `Scene ${s.number}`, detail: (s) => s.description,
  },
  cast: {
    form: $('#cast-form'), list: $('#cast-list'), count: $('#cast-count'),
    heading: 'Add a cast member', add: 'Add cast member', empty: 'No cast yet.',
    title: (c) => c.name, detail: (c) => c.character,
  },
};
const editing = { scenes: null, cast: null }; // the item being edited

function resetForm(type) {
  const { form, heading, add } = FORMS[type];
  editing[type] = null;
  form.reset();
  form.querySelector('h2').textContent = heading;
  form.querySelector('.primary').textContent = add;
  form.querySelector('.cancel').hidden = true;
}

function startEdit(type, item) {
  const { form, title } = FORMS[type];
  editing[type] = item;
  for (const [name, value] of Object.entries(item)) form.elements[name].value = value;
  form.querySelector('h2').textContent = `Editing ${title(item)}`;
  form.querySelector('.primary').textContent = 'Save changes';
  form.querySelector('.cancel').hidden = false;
  form.scrollIntoView({ behavior: 'smooth' });
  form.querySelector('input').focus({ preventScroll: true });
}

function drawList(type) {
  const { list, count, title, detail, empty } = FORMS[type];
  const fallback = type === 'cast' ? draft.callTime : '';
  const rows = sortByTime(draft[type], fallback).map((item) => {
    const text = el('div', '', 'what');
    text.append(el('strong', title(item)), el('span', detail(item)));
    const li = el('li', '', 'row-card');
    li.append(
      el('time', formatTime(item.time || fallback) || 'TBC'),
      text,
      button('Edit', `Edit ${title(item)}`, () => startEdit(type, item)),
      button('✕', `Remove ${title(item)}`, () => {
        if (!confirm(`Remove ${title(item)}?`)) return;
        draft[type].splice(draft[type].indexOf(item), 1);
        resetForm(type);
        save();
        render();
      }),
    );
    return li;
  });
  list.replaceChildren(...(rows.length ? rows : [el('li', empty, 'empty')]));
  count.textContent = draft[type].length || '';
}

function sheetSection(title, items, toRow) {
  const section = el('section');
  section.append(el('h3', title));
  if (!items.length) {
    section.append(el('p', 'Nothing added yet.', 'hint'));
    return section;
  }
  const list = el('ol', '', 'timeline');
  items.forEach((item) => {
    const [time, main, sub] = toRow(item);
    const text = el('div', '', 'what');
    text.append(el('strong', main), el('span', sub));
    const li = el('li');
    li.append(el('time', time), text);
    list.append(li);
  });
  section.append(list);
  return section;
}

function drawSheet(sheet) {
  const head = el('div', '', 'sheet-head');
  if (sheet.title) head.append(el('p', sheet.title, 'production'));
  head.append(el('h2', formatDate(sheet.date) || 'Date to be confirmed'));

  const call = el('div', '', 'call');
  call.append(el('span', 'General call'), el('strong', formatTime(sheet.callTime) || 'TBC'));

  const place = el('div', '', 'info');
  place.append(el('h3', 'Location'), el('p', sheet.location || 'To be confirmed'));
  if (sheet.location) {
    const map = link('Open in Maps',
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sheet.location)}`);
    map.className = 'no-print';
    place.append(map);
  }

  const parts = [
    head, call, place,
    sheetSection('Scenes', sortByTime(sheet.scenes),
      (s) => [formatTime(s.time), `Scene ${s.number}`, s.description]),
    sheetSection('Cast', sortByTime(sheet.cast, sheet.callTime),
      (c) => [formatTime(c.time || sheet.callTime) || 'TBC', c.name, c.character]),
  ];

  if (sheet.notes) {
    const notes = el('div', '', 'info');
    notes.append(el('h3', 'Notes'), el('p', sheet.notes));
    parts.push(notes);
  }
  if (sheet.contactName || sheet.contactPhone) {
    const contact = el('div', '', 'info');
    contact.append(el('h3', 'Contact'), el('p', sheet.contactName));
    if (sheet.contactPhone) {
      const phone = el('a', sheet.contactPhone);
      phone.href = `tel:${sheet.contactPhone.replace(/[^\d+]/g, '')}`;
      contact.append(phone);
    }
    parts.push(contact);
  }
  $('#output').replaceChildren(...parts);
}

function render() {
  const current = shared ? 'sheet' : view;
  for (const id of ['day', 'scenes', 'cast', 'sheet']) $(`#${id}`).hidden = id !== current;
  $('#tabs').hidden = Boolean(shared);
  $('#copy-edit').hidden = !shared;
  $('#notice').textContent = shared
    ? 'Shared call sheet. Ask the sender for a new link if plans change.' : '';
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.setAttribute('aria-current', String(b.dataset.view === current)));
  drawList('scenes');
  drawList('cast');
  drawSheet(shared || draft);
}

function go(next) {
  view = next;
  render();
  window.scrollTo(0, 0);
}

function readHash() {
  const code = location.hash.startsWith('#s=') ? location.hash.slice(3) : '';
  shared = code ? decodeSheet(code) : null;
  if (code && !shared) toast('This share link is incomplete or broken. Ask for it again.');
  render();
}

// Replace the whole draft and refresh the day form.
function setDraft(sheet) {
  draft = sheet;
  for (const name of DAY_FIELDS) $('#day-form').elements[name].value = draft[name];
  resetForm('scenes');
  resetForm('cast');
  $('#paste').value = '';
  $('#import-result').textContent = '';
  save();
}

const hasContent = () =>
  draft.scenes.length || draft.cast.length || DAY_FIELDS.some((k) => draft[k]);

async function copy(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    prompt('Copy this:', text);
  }
}

for (const name of DAY_FIELDS) {
  const input = $('#day-form').elements[name];
  input.value = draft[name];
  input.addEventListener('input', () => {
    draft[name] = input.value;
    save();
    render();
  });
}
$('#day-form').addEventListener('submit', (e) => e.preventDefault());

for (const [type, { form, title }] of Object.entries(FORMS)) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const item = Object.fromEntries(
      [...new FormData(form)].map(([k, v]) => [k, v.trim()]));
    // "required" lets spaces through, so check again after trimming.
    const blank = [...form.querySelectorAll('[required]')].find((i) => !item[i.name]);
    if (blank) {
      blank.value = '';
      form.reportValidity();
      return;
    }
    const index = draft[type].indexOf(editing[type]);
    if (index === -1) draft[type].push(item);
    else draft[type][index] = item;
    toast(`${title(item)} saved.`);
    resetForm(type);
    save();
    render();
  });
  form.querySelector('.cancel').addEventListener('click', () => resetForm(type));
}

$('#import').addEventListener('click', () => {
  const { scenes, skipped } = parseScenes($('#paste').value);
  draft.scenes.push(...scenes);
  save();
  render();
  $('#paste').value = skipped.join('\n');
  $('#import-result').textContent = `Added ${scenes.length} scene(s).` +
    (skipped.length ? ` ${skipped.length} line(s) left in the box need a number, description and time.` : '');
});

document.querySelectorAll('#tabs button').forEach((b) =>
  b.addEventListener('click', () => go(b.dataset.view)));
document.querySelectorAll('[data-go]').forEach((b) =>
  b.addEventListener('click', () => go(b.dataset.go)));

$('#share').addEventListener('click', async () => {
  const url = `${location.href.split('#')[0]}#s=${encodeSheet(shared || draft)}`;
  if (!navigator.share) return copy(url, 'Link copied.');
  try {
    await navigator.share({ title: 'Call sheet', url });
  } catch (error) {
    if (error.name !== 'AbortError') copy(url, 'Link copied.');
  }
});

$('#copy-text').addEventListener('click', () =>
  copy(sheetToText(shared || draft), 'Text copied. Paste it into WhatsApp.'));

$('#print').addEventListener('click', () => window.print());

$('#copy-edit').addEventListener('click', () => {
  if (hasContent() && !confirm('Replace the sheet saved on this device with this one?')) return;
  setDraft(shared);
  shared = null;
  history.replaceState(null, '', location.pathname + location.search);
  go('day');
});

$('#sample').addEventListener('click', () => {
  if (hasContent() && !confirm('Replace your sheet with sample data?')) return;
  const tomorrow = new Date(Date.now() + 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  setDraft({
    title: 'Sample: Madurai Nights',
    date: `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`,
    location: 'Meenakshi Amman Temple, Madurai',
    callTime: '06:00',
    contactName: 'Assistant director',
    contactPhone: '',
    notes: 'Carry ID. Breakfast is served on set.',
    scenes: [
      { number: '3', description: 'Rooftop confrontation', time: '16:30' },
      { number: '1', description: 'Market chase', time: '07:30' },
      { number: '2', description: 'Tea shop conversation', time: '11:00' },
    ],
    cast: [
      { name: 'Priya', character: 'Meena', time: '09:00' },
      { name: 'Arun', character: 'Kathir', time: '' },
      { name: 'Ravi', character: 'Inspector Selvam', time: '15:30' },
    ],
  });
  go('sheet');
});

$('#clear').addEventListener('click', () => {
  if (!confirm('Clear everything?')) return;
  setDraft(emptySheet());
  render();
});

window.addEventListener('hashchange', readHash);
readHash();
