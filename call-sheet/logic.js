// Pure functions: no DOM here, so they can be tested with Node.
(function (root) {
  const DAY_FIELDS = ['title', 'date', 'location', 'callTime', 'contactName', 'contactPhone', 'notes'];
  const emptySheet = () => ({
    ...Object.fromEntries(DAY_FIELDS.map((k) => [k, ''])), scenes: [], cast: [],
  });

  // "14:05" -> "2:05 PM"
  function formatTime(hhmm) {
    if (!hhmm) return '';
    const [h, m] = hhmm.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }

  // "2026-12-14" -> "Monday, 14 December 2026". Noon avoids time zone date shifts.
  function formatDate(iso) {
    const day = new Date(`${iso}T12:00`);
    if (!iso || Number.isNaN(day.getTime())) return '';
    return day.toLocaleDateString('en-IN',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  // Returns a new array, earliest first. Items without a time use `fallback`.
  function sortByTime(items, fallback = '') {
    const key = (item) => item.time || fallback || '99:99';
    const label = (item) => String(item.number || item.name || '');
    return [...items].sort((a, b) =>
      key(a).localeCompare(key(b)) ||
      label(a).localeCompare(label(b), undefined, { numeric: true }));
  }

  // Matches "9:30", "14:00", "9 am", "9.30pm"
  const TIME = /\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b\.?|\b(\d{1,2}):(\d{2})\b/gi;

  function toHHMM(match) {
    const [, h12, m12, ap, h24, m24] = match;
    let h = Number(ap ? h12 : h24);
    const m = Number((ap ? m12 : m24) || 0);
    if (ap) {
      if (h < 1 || h > 12) return '';
      h = (h % 12) + (ap.toLowerCase() === 'p' ? 12 : 0);
    }
    if (h > 23 || m > 59) return '';
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // One scene per line, e.g. "Scene 4 - Rooftop argument - 4:30 PM"
  function parseScenes(text) {
    const scenes = [];
    const skipped = [];
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const head = line.match(/^(?:(?:scene|sc)\b\.?\s*)?#?(\d+[a-z]?)(?![\w:]|\.\d)/i);
      const rest = head ? line.slice(head[0].length) : '';
      const match = [...rest.matchAll(TIME)].pop();
      const time = match ? toHHMM(match) : '';
      const description = time
        ? (rest.slice(0, match.index) + ' ' + rest.slice(match.index + match[0].length))
            .replace(/\s+/g, ' ')
            .replace(/^[\s|,;:.)\-–—]+|[\s|,;:(@\-–—]+$/g, '')
        : '';
      if (head && time && description) scenes.push({ number: head[1], description, time });
      else skipped.push(line);
    }
    return { scenes, skipped };
  }

  // The share link carries the whole sheet, so no server is needed.
  function encodeSheet(sheet) {
    const bytes = new TextEncoder().encode(JSON.stringify(sheet));
    const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // Never trust data from a link or storage: keep only known string fields.
  function cleanSheet(data) {
    if (!data || typeof data !== 'object') return null;
    const str = (v) => (typeof v === 'string' ? v : '');
    const list = (v, keys) => (Array.isArray(v) ? v : [])
      .filter((item) => item && typeof item === 'object')
      .map((item) => Object.fromEntries(keys.map((k) => [k, str(item[k])])));
    return {
      ...Object.fromEntries(DAY_FIELDS.map((k) => [k, str(data[k])])),
      scenes: list(data.scenes, ['number', 'description', 'time']),
      cast: list(data.cast, ['name', 'character', 'time']),
    };
  }

  function decodeSheet(code) {
    try {
      const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      return cleanSheet(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
      return null;
    }
  }

  // Plain-text version for WhatsApp or SMS.
  function sheetToText(sheet) {
    const lines = [
      `CALL SHEET${sheet.title ? `: ${sheet.title}` : ''}`,
      formatDate(sheet.date) || 'Date to be confirmed',
      `Location: ${sheet.location || 'to be confirmed'}`,
      `General call: ${formatTime(sheet.callTime) || 'TBC'}`,
    ];
    if (sheet.scenes.length) {
      lines.push('', 'SCENES', ...sortByTime(sheet.scenes)
        .map((s) => `${formatTime(s.time)} - Sc ${s.number}: ${s.description}`));
    }
    if (sheet.cast.length) {
      lines.push('', 'CAST', ...sortByTime(sheet.cast, sheet.callTime)
        .map((c) => `${formatTime(c.time || sheet.callTime) || 'TBC'} - ${c.name} (${c.character})`));
    }
    if (sheet.notes) lines.push('', `Notes: ${sheet.notes}`);
    const contact = [sheet.contactName, sheet.contactPhone].filter(Boolean).join(' ');
    if (contact) lines.push('', `Contact: ${contact}`);
    return lines.join('\n');
  }

  const api = { DAY_FIELDS, formatDate, sheetToText, emptySheet, formatTime, sortByTime, parseScenes, encodeSheet, decodeSheet, cleanSheet };
  if (typeof module !== 'undefined') module.exports = api;
  else root.CallSheet = api;
})(this);
