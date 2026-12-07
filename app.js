/* ==========================================================================
   DevToolbox — Локальний набір інструментів розробника
   100% Client-Side Vanilla JavaScript (ES2022) • Zero External Dependencies
   ========================================================================== */

'use strict';

/* --------------------------------------------------------------------------
   Pure Core Utilities (Browser & Node-verifiable)
   -------------------------------------------------------------------------- */

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function getUtf8ByteLength(str) {
  return utf8Encoder.encode(str).byteLength;
}

function formatByteSize(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeHtmlEntities(str) {
  const named = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': '\u00A0',
    '&copy;': '©',
    '&mdash;': '—',
    '&ndash;': '–',
    '&laquo;': '«',
    '&raquo;': '»'
  };
  return String(str).replace(/&#(\d+);|&#x([0-9a-fA-F]+);|&[a-zA-Z0-9]+;/g, (entity, dec, hex) => {
    if (dec !== undefined) {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : entity;
    }
    if (hex !== undefined) {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : entity;
    }
    return Object.prototype.hasOwnProperty.call(named, entity) ? named[entity] : entity;
  });
}

function encodeBase64Utf8(text, urlSafe = false) {
  const bytes = utf8Encoder.encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, sub);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');

  if (!urlSafe) return b64;
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Utf8(encoded) {
  const cleaned = String(encoded).trim().replace(/\s+/g, '');
  if (!cleaned) return '';

  // Normalize Base64URL to standard Base64
  let normalized = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  const mod = normalized.length % 4;
  if (mod === 1) {
    throw new Error('Некоректна довжина рядка Base64.');
  }
  if (mod > 0) {
    normalized += '='.repeat(4 - mod);
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error('Рядок містить недопустимі для Base64 символи.');
  }

  let bytes;
  if (typeof atob === 'function') {
    const binary = atob(normalized);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    bytes = new Uint8Array(Buffer.from(normalized, 'base64'));
  }

  try {
    return utf8Decoder.decode(bytes);
  } catch {
    throw new Error('Декодовані байти не є валідною послідовністю UTF-8.');
  }
}

function sortJsonKeysDeep(value) {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const sorted = {};
    const keys = Object.keys(value).sort((a, b) => a.localeCompare(b));
    for (const key of keys) {
      sorted[key] = sortJsonKeysDeep(value[key]);
    }
    return sorted;
  }
  return value;
}

function analyzeJsonStructure(value) {
  let keysCount = 0;

  function walk(node, depth) {
    if (Array.isArray(node)) {
      if (node.length === 0) return depth + 1;
      let maxChild = depth + 1;
      for (const item of node) {
        const d = walk(item, depth + 1);
        if (d > maxChild) maxChild = d;
      }
      return maxChild;
    }
    if (node !== null && typeof node === 'object') {
      const keys = Object.keys(node);
      keysCount += keys.length;
      if (keys.length === 0) return depth + 1;
      let maxChild = depth + 1;
      for (const k of keys) {
        const d = walk(node[k], depth + 1);
        if (d > maxChild) maxChild = d;
      }
      return maxChild;
    }
    return depth;
  }

  const maxDepth = walk(value, 0);
  return { keysCount, maxDepth };
}

function locateJsonError(rawText, errorObj) {
  const msg = errorObj && errorObj.message ? errorObj.message : 'Синтаксична помилка JSON';
  let position = null;
  let line = null;
  let column = null;

  const posMatch = msg.match(/position\s+(\d+)/i);
  const lineColMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);

  if (posMatch) {
    position = Number.parseInt(posMatch[1], 10);
  } else if (lineColMatch) {
    line = Number.parseInt(lineColMatch[1], 10);
    column = Number.parseInt(lineColMatch[2], 10);
  }

  if (position !== null && (line === null || column === null)) {
    line = 1;
    column = 1;
    const limit = Math.min(position, rawText.length);
    for (let i = 0; i < limit; i++) {
      if (rawText[i] === '\n') {
        line++;
        column = 1;
      } else {
        column++;
      }
    }
  } else if (position === null && line !== null && column !== null) {
    let curLine = 1;
    let idx = 0;
    while (idx < rawText.length && curLine < line) {
      if (rawText[idx] === '\n') curLine++;
      idx++;
    }
    position = idx + (column - 1);
  }

  if (position !== null && line !== null && column !== null) {
    return `Помилка JSON (рядок ${line}, стовпець ${column}, позиція ${position}): ${msg}`;
  }
  return `Помилка JSON: ${msg}`;
}

function parseJwtToken(rawInput) {
  let token = String(rawInput || '').trim();
  if (/^Bearer\s+/i.test(token)) {
    token = token.replace(/^Bearer\s+/i, '').trim();
  }
  if (!token) {
    return { empty: true };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error(`Очікується 3 сегменти (header.payload.signature), отримано: ${parts.length}.`);
  }

  let header;
  let payload;

  try {
    const headerJson = decodeBase64Utf8(parts[0]);
    header = JSON.parse(headerJson);
  } catch (err) {
    throw new Error(`Не вдалося декодувати Header: ${err.message}`);
  }

  try {
    const payloadJson = decodeBase64Utf8(parts[1]);
    payload = JSON.parse(payloadJson);
  } catch (err) {
    throw new Error(`Не вдалося декодувати Payload: ${err.message}`);
  }

  if (!header || typeof header !== 'object' || Array.isArray(header)) {
    throw new Error('Сегмент Header не є JSON-об’єктом.');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Сегмент Payload не є JSON-об’єктом.');
  }

  return {
    empty: false,
    header,
    payload,
    signature: parts[2]
  };
}

function normalizeEpochSeconds(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return val > 1e12 ? Math.floor(val / 1000) : Math.floor(val);
}

function formatRelativeDuration(diffSeconds) {
  const abs = Math.abs(Math.round(diffSeconds));
  if (abs < 60) return `${abs} с`;
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;

  const chunks = [];
  if (days > 0) chunks.push(`${days} дн`);
  if (hours > 0) chunks.push(`${hours} год`);
  if (mins > 0 && chunks.length < 2) chunks.push(`${mins} хв`);
  if (days === 0 && hours === 0 && secs > 0) chunks.push(`${secs} с`);
  return chunks.join(' ');
}

function evaluateJwtTimeStatus(payload, nowSec = Math.floor(Date.now() / 1000)) {
  const exp = normalizeEpochSeconds(payload.exp);
  const nbf = normalizeEpochSeconds(payload.nbf);

  if (nbf !== null && nowSec < nbf) {
    return {
      status: 'pending',
      badge: 'Ще не активний (nbf)',
      relative: `активується через ${formatRelativeDuration(nbf - nowSec)}`
    };
  }

  if (exp !== null) {
    if (nowSec >= exp) {
      return {
        status: 'expired',
        badge: 'Прострочений',
        relative: `закінчився ${formatRelativeDuration(nowSec - exp)} тому`
      };
    }
    return {
      status: 'valid',
      badge: 'Дійсний',
      relative: `дійсний ще ${formatRelativeDuration(exp - nowSec)}`
    };
  }

  return {
    status: 'noexp',
    badge: 'Дійсний (без exp)',
    relative: 'термін дії не обмежено полем exp'
  };
}

function createSampleJwt(expired = false) {
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: 'HS256',
    typ: 'JWT',
    kid: 'ua-workstation-2026'
  };
  const payload = {
    sub: 'usr_9482041',
    name: 'Олена Коваленко',
    role: 'principal_engineer',
    org: 'DevToolbox Local',
    scopes: ['repo:read', 'deploy:pages', 'secrets:audit'],
    iat: expired ? now - 7200 : now - 120,
    nbf: expired ? now - 7200 : now - 120,
    exp: expired ? now - 1800 : now + 3600
  };
  const h = encodeBase64Utf8(JSON.stringify(header), true);
  const p = encodeBase64Utf8(JSON.stringify(payload), true);
  const demoSig = 'SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  return `${h}.${p}.${demoSig}`;
}

function cryptoRandomInt(maxExclusive) {
  if (maxExclusive <= 0 || maxExclusive > 0x100000000) {
    throw new RangeError('maxExclusive out of bounds');
  }
  const cryptoObj = globalThis.crypto;
  const arr = new Uint32Array(1);
  const limit = 0x100000000 - (0x100000000 % maxExclusive);
  let value;
  do {
    cryptoObj.getRandomValues(arr);
    value = arr[0];
  } while (value >= limit);
  return value % maxExclusive;
}

function generateUuidV4() {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

/* --------------------------------------------------------------------------
   Browser UI Controller
   -------------------------------------------------------------------------- */

function initDevToolboxApp() {
  const VALID_TOOLS = ['json', 'jwt', 'password', 'regex', 'encode', 'crypto'];

  /* --- Toast Notification Helper --- */
  const toastRegion = document.getElementById('toast-region');

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.dataset.type = type;
    toast.textContent = message;
    toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, 2400);
  }

  async function copyToClipboard(text, label = 'Скопійовано в буфер обміну') {
    if (!text) {
      showToast('Немає даних для копіювання', 'error');
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      showToast(label, 'success');
    } catch {
      showToast('Не вдалося скопіювати в буфер обміну', 'error');
    }
  }

  /* --- Theme Toggle (Obsidian Dark & Clean Daylight) --- */
  const themeToggleBtn = document.getElementById('theme-toggle');
  const themeToggleLabel = document.getElementById('theme-toggle-label');
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    const normalized = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', normalized);
    themeToggleLabel.textContent = normalized === 'dark' ? 'Світла тема' : 'Темна тема';
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', normalized === 'dark' ? '#16191d' : '#f0f3f6');
    }
    try {
      localStorage.setItem('devtoolbox-theme', normalized);
    } catch {
      // Ignore storage restrictions
    }
  }

  const savedTheme = (() => {
    try {
      return localStorage.getItem('devtoolbox-theme');
    } catch {
      return null;
    }
  })();
  applyTheme(savedTheme || 'dark');

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  /* --- Mobile Drawer & Sidebar Navigation + Hash Routing --- */
  const mobileMenuBtn = document.getElementById('mobile-menu-toggle');
  const sidebarNav = document.getElementById('sidebar-nav');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const toolFilterInput = document.getElementById('tool-filter');
  const toolFilterEmpty = document.getElementById('tool-filter-empty');
  const toolNavList = document.getElementById('tool-nav-list');
  const navLinks = Array.from(toolNavList.querySelectorAll('.tool-nav-item'));
  const panels = {
    json: document.getElementById('panel-json'),
    jwt: document.getElementById('panel-jwt'),
    password: document.getElementById('panel-password'),
    regex: document.getElementById('panel-regex'),
    encode: document.getElementById('panel-encode'),
    crypto: document.getElementById('panel-crypto')
  };

  function closeMobileDrawer() {
    sidebarNav.classList.remove('is-open');
    sidebarBackdrop.hidden = true;
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleMobileDrawer() {
    const isOpen = sidebarNav.classList.toggle('is-open');
    sidebarBackdrop.hidden = !isOpen;
    mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
  }

  mobileMenuBtn.addEventListener('click', toggleMobileDrawer);
  sidebarBackdrop.addEventListener('click', closeMobileDrawer);

  function activateToolFromHash() {
    const rawHash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
    const targetTool = VALID_TOOLS.includes(rawHash) ? rawHash : 'json';

    for (const link of navLinks) {
      const isMatch = link.dataset.tool === targetTool;
      link.classList.toggle('active', isMatch);
      if (isMatch) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }

    for (const key of VALID_TOOLS) {
      const panel = panels[key];
      const active = key === targetTool;
      panel.hidden = !active;
      panel.classList.toggle('active', active);
    }

    closeMobileDrawer();
  }

  window.addEventListener('hashchange', activateToolFromHash);
  activateToolFromHash();

  /* --- Sidebar Quick Filter & Global Keyboard Shortcuts --- */
  toolFilterInput.addEventListener('input', () => {
    const query = toolFilterInput.value.trim().toLowerCase();
    let visibleCount = 0;

    for (const link of navLinks) {
      const haystack = `${link.textContent} ${link.dataset.keywords || ''}`.toLowerCase();
      const matched = !query || haystack.includes(query);
      link.parentElement.hidden = !matched;
      if (matched) visibleCount++;
    }
    toolFilterEmpty.hidden = visibleCount > 0;
  });

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement ? document.activeElement.tagName : '';
    const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeMobileDrawer();
      if (document.activeElement === toolFilterInput && toolFilterInput.value) {
        toolFilterInput.value = '';
        toolFilterInput.dispatchEvent(new Event('input'));
      }
      return;
    }

    if (!isEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '/') {
        e.preventDefault();
        toolFilterInput.focus();
        return;
      }
      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= 6) {
        window.location.hash = `#${VALID_TOOLS[num - 1]}`;
      }
    }
  });

  /* ========================================================================
     1. JSON Formatter & Validator
     ======================================================================== */
  const jsonInput = document.getElementById('json-input');
  const jsonOutput = document.getElementById('json-output');
  const jsonIndentSelect = document.getElementById('json-indent-select');
  const jsonSortKeys = document.getElementById('json-sort-keys');
  const jsonFormatBtn = document.getElementById('json-format-btn');
  const jsonMinifyBtn = document.getElementById('json-minify-btn');
  const jsonCopyBtn = document.getElementById('json-copy-btn');
  const jsonDownloadBtn = document.getElementById('json-download-btn');
  const jsonSampleBtn = document.getElementById('json-sample-btn');
  const jsonClearBtn = document.getElementById('json-clear-btn');
  const jsonStatusBanner = document.getElementById('json-status-banner');
  const jsonStatusText = document.getElementById('json-status-text');
  const jsonStatKeys = document.getElementById('json-stat-keys');
  const jsonStatDepth = document.getElementById('json-stat-depth');
  const jsonStatSize = document.getElementById('json-stat-size');
  const jsonInputLines = document.getElementById('json-input-lines');
  const jsonOutputMeta = document.getElementById('json-output-meta');

  let jsonMode = 'format'; // 'format' | 'minify'

  function getJsonIndentValue() {
    const val = jsonIndentSelect.value;
    if (val === 'tab') return '\t';
    return Number.parseInt(val, 10) || 2;
  }

  function processJson(mode = jsonMode) {
    jsonMode = mode;
    const raw = jsonInput.value;
    const lineCount = raw ? raw.split('\n').length : 1;
    jsonInputLines.textContent = `Рядків: ${lineCount}`;

    if (!raw.trim()) {
      jsonOutput.value = '';
      jsonStatusBanner.dataset.state = 'neutral';
      jsonStatusText.textContent = 'Очікування JSON даних...';
      jsonStatKeys.textContent = '0';
      jsonStatDepth.textContent = '0';
      jsonStatSize.textContent = '0 Б';
      jsonOutputMeta.textContent = 'Готово до обробки';
      return;
    }

    const inputBytes = getUtf8ByteLength(raw);
    jsonStatSize.textContent = formatByteSize(inputBytes);

    try {
      let parsed = JSON.parse(raw);
      const { keysCount, maxDepth } = analyzeJsonStructure(parsed);
      if (jsonSortKeys.checked) {
        parsed = sortJsonKeysDeep(parsed);
      }

      const formatted = mode === 'minify'
        ? JSON.stringify(parsed)
        : JSON.stringify(parsed, null, getJsonIndentValue());

      jsonOutput.value = formatted;
      const outBytes = getUtf8ByteLength(formatted);

      jsonStatusBanner.dataset.state = 'valid';
      jsonStatusText.textContent = mode === 'minify'
        ? 'Валідний JSON • Мініфіковано успішно'
        : 'Валідний JSON • Відформатовано успішно';
      jsonStatKeys.textContent = String(keysCount);
      jsonStatDepth.textContent = String(maxDepth);
      jsonOutputMeta.textContent = `Вихід: ${formatByteSize(outBytes)}`;
    } catch (err) {
      jsonOutput.value = '';
      jsonStatusBanner.dataset.state = 'error';
      jsonStatusText.textContent = locateJsonError(raw, err);
      jsonStatKeys.textContent = '—';
      jsonStatDepth.textContent = '—';
      jsonOutputMeta.textContent = 'Виявлено синтаксичну помилку';
    }
  }

  jsonInput.addEventListener('input', () => processJson(jsonMode));
  jsonIndentSelect.addEventListener('change', () => processJson('format'));
  jsonSortKeys.addEventListener('change', () => processJson(jsonMode));
  jsonFormatBtn.addEventListener('click', () => processJson('format'));
  jsonMinifyBtn.addEventListener('click', () => processJson('minify'));

  jsonCopyBtn.addEventListener('click', () => {
    copyToClipboard(jsonOutput.value, 'JSON скопійовано в буфер обміну');
  });

  jsonDownloadBtn.addEventListener('click', () => {
    if (!jsonOutput.value) {
      showToast('Спочатку введіть валідний JSON для завантаження', 'error');
      return;
    }
    const blob = new Blob([jsonOutput.value], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'devtoolbox-data.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Файл devtoolbox-data.json збережено');
  });

  jsonSampleBtn.addEventListener('click', () => {
    const sample = {
      project: 'DevToolbox',
      description: 'Набір локальних інструментів розробника',
      version: '1.0.0',
      offlineFirst: true,
      security: {
        telemetry: false,
        networkCalls: 0,
        engines: ['Web Crypto API', 'TextEncoder', 'RegExp']
      },
      modules: [
        { id: 'json', title: 'JSON Форматер', active: true },
        { id: 'jwt', title: 'JWT Декодер', active: true },
        { id: 'crypto', title: 'UUID v4 & SHA Хеші', active: true }
      ]
    };
    jsonInput.value = JSON.stringify(sample);
    processJson('format');
  });

  jsonClearBtn.addEventListener('click', () => {
    jsonInput.value = '';
    processJson('format');
    jsonInput.focus();
  });

  /* ========================================================================
     2. JWT Decoder
     ======================================================================== */
  const jwtInput = document.getElementById('jwt-input');
  const jwtStatusBadge = document.getElementById('jwt-status-badge');
  const jwtRelativeTime = document.getElementById('jwt-relative-time');
  const jwtHeaderOutput = document.getElementById('jwt-header-output');
  const jwtPayloadOutput = document.getElementById('jwt-payload-output');
  const jwtClaimsList = document.getElementById('jwt-claims-list');
  const jwtAlgMeta = document.getElementById('jwt-alg-meta');
  const jwtSampleValidBtn = document.getElementById('jwt-sample-valid-btn');
  const jwtSampleExpiredBtn = document.getElementById('jwt-sample-expired-btn');
  const jwtClearBtn = document.getElementById('jwt-clear-btn');
  const jwtCopyHeaderBtn = document.getElementById('jwt-copy-header-btn');
  const jwtCopyPayloadBtn = document.getElementById('jwt-copy-payload-btn');

  let activeJwtParsed = null;

  function formatTimestampUk(epochSec) {
    const date = new Date(epochSec * 1000);
    return date.toLocaleString('uk-UA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function refreshJwtLiveBadge() {
    if (!activeJwtParsed) return;
    const statusInfo = evaluateJwtTimeStatus(activeJwtParsed.payload);
    jwtStatusBadge.dataset.status = statusInfo.status;
    jwtStatusBadge.textContent = statusInfo.badge;
    jwtRelativeTime.textContent = statusInfo.relative;
  }

  function renderJwtClaims(parsed) {
    const { header, payload, signature } = parsed;
    const timeClaims = [
      { key: 'iat', label: 'Видано (iat)' },
      { key: 'nbf', label: 'Активний з (nbf)' },
      { key: 'exp', label: 'Дійсний до (exp)' },
      { key: 'auth_time', label: 'Час автентифікації (auth_time)' }
    ];

    const cards = [];
    const nowSec = Math.floor(Date.now() / 1000);

    for (const item of timeClaims) {
      if (Object.prototype.hasOwnProperty.call(payload, item.key)) {
        const sec = normalizeEpochSeconds(payload[item.key]);
        if (sec !== null) {
          const diff = sec - nowSec;
          const rel = diff >= 0
            ? `через ${formatRelativeDuration(diff)}`
            : `${formatRelativeDuration(diff)} тому`;
          cards.push(`
            <div class="claim-item">
              <div class="claim-key">${escapeHtml(item.label)}</div>
              <div class="claim-val">${escapeHtml(formatTimestampUk(sec))}</div>
              <div class="claim-sub">${sec} • ${escapeHtml(rel)}</div>
            </div>
          `);
        }
      }
    }

    cards.push(`
      <div class="claim-item">
        <div class="claim-key">Підпис (${escapeHtml(String(header.alg || 'невідомий alg'))})</div>
        <div class="claim-val">${signature ? escapeHtml(signature) : '(порожній сегмент підпису)'}</div>
        <div class="claim-sub">${signature ? `${signature.length} симв. Base64URL` : 'Незахищений токен'}</div>
      </div>
    `);

    jwtClaimsList.innerHTML = cards.join('');
    jwtAlgMeta.textContent = `Алгоритм: ${header.alg || '—'} • Тип: ${header.typ || 'JWT'}`;
  }

  function processJwtInput() {
    const raw = jwtInput.value;
    try {
      const result = parseJwtToken(raw);
      if (result.empty) {
        activeJwtParsed = null;
        jwtStatusBadge.dataset.status = 'empty';
        jwtStatusBadge.textContent = 'Токен не введено';
        jwtRelativeTime.textContent = '';
        jwtHeaderOutput.textContent = '{}';
        jwtPayloadOutput.textContent = '{}';
        jwtAlgMeta.textContent = 'Підпис не перевіряється без секретного ключа';
        jwtClaimsList.innerHTML = '<p class="muted-note">Вставте або згенеруйте тестовий JWT, щоб переглянути розшифровку <code>iat</code>, <code>nbf</code>, <code>exp</code> та сегмента підпису.</p>';
        return;
      }

      activeJwtParsed = result;
      jwtHeaderOutput.textContent = JSON.stringify(result.header, null, 2);
      jwtPayloadOutput.textContent = JSON.stringify(result.payload, null, 2);
      refreshJwtLiveBadge();
      renderJwtClaims(result);
    } catch (err) {
      activeJwtParsed = null;
      jwtStatusBadge.dataset.status = 'invalid';
      jwtStatusBadge.textContent = 'Некоректний формат';
      jwtRelativeTime.textContent = err.message;
      jwtHeaderOutput.textContent = '{}';
      jwtPayloadOutput.textContent = '{}';
      jwtClaimsList.innerHTML = `<p class="muted-note">${escapeHtml(err.message)}</p>`;
    }
  }

  jwtInput.addEventListener('input', processJwtInput);
  jwtSampleValidBtn.addEventListener('click', () => {
    jwtInput.value = createSampleJwt(false);
    processJwtInput();
  });
  jwtSampleExpiredBtn.addEventListener('click', () => {
    jwtInput.value = createSampleJwt(true);
    processJwtInput();
  });
  jwtClearBtn.addEventListener('click', () => {
    jwtInput.value = '';
    processJwtInput();
    jwtInput.focus();
  });
  jwtCopyHeaderBtn.addEventListener('click', () => {
    copyToClipboard(jwtHeaderOutput.textContent, 'JWT Header скопійовано');
  });
  jwtCopyPayloadBtn.addEventListener('click', () => {
    copyToClipboard(jwtPayloadOutput.textContent, 'JWT Payload скопійовано');
  });

  window.setInterval(() => {
    if (activeJwtParsed && !panels.jwt.hidden) {
      refreshJwtLiveBadge();
    }
  }, 1000);

  /* ========================================================================
     3. Cryptographic Password Generator
     ======================================================================== */
  const pwLengthRange = document.getElementById('pw-length-range');
  const pwLengthNumber = document.getElementById('pw-length-number');
  const pwCountRange = document.getElementById('pw-count-range');
  const pwCountDisplay = document.getElementById('pw-count-display');
  const pwUpper = document.getElementById('pw-upper');
  const pwLower = document.getElementById('pw-lower');
  const pwDigits = document.getElementById('pw-digits');
  const pwSymbols = document.getElementById('pw-symbols');
  const pwExcludeAmbiguous = document.getElementById('pw-exclude-ambiguous');
  const pwPoolSize = document.getElementById('pw-pool-size');
  const pwEntropyBits = document.getElementById('pw-entropy-bits');
  const pwStrengthLabel = document.getElementById('pw-strength-label');
  const pwStrengthMeter = document.getElementById('pw-strength-meter');
  const pwResultsList = document.getElementById('pw-results-list');
  const pwGenerateBtn = document.getElementById('pw-generate-btn');
  const pwCopyAllBtn = document.getElementById('pw-copy-all-btn');

  const CHARSETS = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digits: '0123456789',
    symbols: '!@#$%^&*+-=?_~'
  };
  const AMBIGUOUS_RE = /[0O1lI]/g;

  let currentPasswords = [];

  function getActiveCharsetGroups() {
    const groups = [];
    const filterFn = (s) => (pwExcludeAmbiguous.checked ? s.replace(AMBIGUOUS_RE, '') : s);

    if (pwUpper.checked) groups.push(filterFn(CHARSETS.upper));
    if (pwLower.checked) groups.push(filterFn(CHARSETS.lower));
    if (pwDigits.checked) groups.push(filterFn(CHARSETS.digits));
    if (pwSymbols.checked) groups.push(filterFn(CHARSETS.symbols));

    return groups.filter((g) => g.length > 0);
  }

  function generateSinglePassword(length, groups, fullPool) {
    const chars = [];
    // Guarantee at least one symbol from each enabled group when length permits
    if (length >= groups.length) {
      for (const grp of groups) {
        chars.push(grp[cryptoRandomInt(grp.length)]);
      }
    }
    while (chars.length < length) {
      chars.push(fullPool[cryptoRandomInt(fullPool.length)]);
    }
    // Cryptographic Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }
    return chars.join('');
  }

  function updateEntropyDisplay(length, poolLength) {
    const bits = poolLength > 1 ? Math.round(length * Math.log2(poolLength)) : 0;
    pwEntropyBits.textContent = `${bits} біт`;
    pwPoolSize.textContent = `Пул: ${poolLength} симв.`;

    let level = 1;
    let label = 'Слабкий';
    if (bits >= 105) {
      level = 4;
      label = 'Криптостійкий';
    } else if (bits >= 78) {
      level = 3;
      label = 'Надійний';
    } else if (bits >= 52) {
      level = 2;
      label = 'Середній';
    }

    pwStrengthMeter.dataset.level = String(level);
    pwStrengthLabel.textContent = label;
  }

  function generatePasswordBatch(changedCheckbox = null) {
    let groups = getActiveCharsetGroups();
    if (groups.length === 0) {
      if (changedCheckbox) {
        changedCheckbox.checked = true;
        showToast('Має бути обраний щонайменше один набір символів', 'error');
      } else {
        pwLower.checked = true;
      }
      groups = getActiveCharsetGroups();
    }

    const uniqueChars = Array.from(new Set(groups.join('').split(''))).join('');
    const length = Math.min(64, Math.max(8, Number.parseInt(pwLengthRange.value, 10) || 20));
    const count = Math.min(10, Math.max(1, Number.parseInt(pwCountRange.value, 10) || 5));

    pwLengthRange.value = String(length);
    pwLengthNumber.value = String(length);
    pwCountDisplay.textContent = String(count);

    updateEntropyDisplay(length, uniqueChars.length);

    currentPasswords = [];
    pwResultsList.innerHTML = '';

    for (let i = 0; i < count; i++) {
      const pwd = generateSinglePassword(length, groups, uniqueChars);
      currentPasswords.push(pwd);

      const li = document.createElement('li');
      li.className = 'password-item';

      const idxSpan = document.createElement('span');
      idxSpan.className = 'password-index';
      idxSpan.textContent = String(i + 1).padStart(2, '0');

      const valCode = document.createElement('code');
      valCode.className = 'password-value';
      valCode.textContent = pwd;
      valCode.title = 'Натисніть, щоб скопіювати пароль';
      valCode.addEventListener('click', () => copyToClipboard(pwd, `Пароль #${i + 1} скопійовано`));

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-xs btn-ghost';
      copyBtn.textContent = 'Копіювати';
      copyBtn.addEventListener('click', () => copyToClipboard(pwd, `Пароль #${i + 1} скопійовано`));

      li.append(idxSpan, valCode, copyBtn);
      pwResultsList.appendChild(li);
    }
  }

  pwLengthRange.addEventListener('input', () => {
    pwLengthNumber.value = pwLengthRange.value;
    generatePasswordBatch();
  });

  pwLengthNumber.addEventListener('change', () => {
    const clamped = Math.min(64, Math.max(8, Number.parseInt(pwLengthNumber.value, 10) || 20));
    pwLengthNumber.value = String(clamped);
    pwLengthRange.value = String(clamped);
    generatePasswordBatch();
  });

  pwCountRange.addEventListener('input', () => generatePasswordBatch());

  for (const cb of [pwUpper, pwLower, pwDigits, pwSymbols, pwExcludeAmbiguous]) {
    cb.addEventListener('change', () => generatePasswordBatch(cb));
  }

  pwGenerateBtn.addEventListener('click', () => generatePasswordBatch());
  pwCopyAllBtn.addEventListener('click', () => {
    copyToClipboard(currentPasswords.join('\n'), `Скопійовано паролів: ${currentPasswords.length}`);
  });

  generatePasswordBatch();

  /* ========================================================================
     4. Regex Tester
     ======================================================================== */
  const regexPatternInput = document.getElementById('regex-pattern');
  const regexFlagsPreview = document.getElementById('regex-flags-preview');
  const regexFlagG = document.getElementById('regex-flag-g');
  const regexFlagI = document.getElementById('regex-flag-i');
  const regexFlagM = document.getElementById('regex-flag-m');
  const regexFlagS = document.getElementById('regex-flag-s');
  const regexFlagU = document.getElementById('regex-flag-u');
  const regexStatusBanner = document.getElementById('regex-status-banner');
  const regexStatusText = document.getElementById('regex-status-text');
  const regexMatchCount = document.getElementById('regex-match-count');
  const regexTestInput = document.getElementById('regex-test-input');
  const regexTextLength = document.getElementById('regex-text-length');
  const regexHighlightView = document.getElementById('regex-highlight-view');
  const regexGroupsSummary = document.getElementById('regex-groups-summary');
  const regexMatchesList = document.getElementById('regex-matches-list');
  const regexClearBtn = document.getElementById('regex-clear-btn');
  const regexPresetBtns = Array.from(document.querySelectorAll('[data-regex-preset]'));

  const REGEX_PRESETS = {
    email: {
      pattern: '\\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\\.[A-Za-z]{2,})\\b',
      flags: ['g', 'm'],
      sample: 'Контакти команди:\n• lead.dev@devtoolbox.ua\n• security+audit@kyiv-cloud.com.ua\n• некоректний_адрес@localhost\n• support@opensource.org'
    },
    url: {
      pattern: 'https?:\\/\\/([a-zA-Z0-9.-]+)(:[0-9]{2,5})?(\\/[^\\s]*)?',
      flags: ['g', 'i'],
      sample: 'Документація: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto\nЛокальний стенд: http://localhost:8080/api/v1/health\nРепозиторій: https://github.com/gloriangaves-create/dev-toolbox'
    },
    ipv4: {
      pattern: '\\b((?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)){3})\\b',
      flags: ['g'],
      sample: 'Вузли кластера:\n10.24.0.12 (primary)\n192.168.1.254 (gateway)\n999.18.0.1 (невалідний октет)\n127.0.0.1 (loopback)'
    },
    isoDate: {
      pattern: '\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])(?:T(?<time>[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:Z|[+-]\\d{2}:\\d{2})?)?\\b',
      flags: ['g'],
      sample: 'Журнал релізів:\n2026-03-15 — старт розробки\n2026-12-07T23:21:19Z — публікація v1.0\n2026-15-99 — помилкова дата'
    },
    uaPhone: {
      pattern: '(?:\\+380|0)\\s?\\(?(?<operator>\\d{2})\\)?[\\s-]?(?<part1>\\d{3})[\\s-]?(?<part2>\\d{2})[\\s-]?(?<part3>\\d{2})\\b',
      flags: ['g', 'm'],
      sample: 'Телефони служби підтримки:\n+380 (67) 542-19-80\n+380501234567\n093 771-04-22\n+48 22 100 20 30 (міжнародний)'
    },
    hexColor: {
      pattern: '#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b',
      flags: ['g', 'i'],
      sample: 'Палітра робочої станції:\nObsidian: #16191d\nWarm Amber: #f5a623\nMint Teal: #23c49e\nShort: #fff, Alpha: #16191dff'
    }
  };

  function getSelectedRegexFlags() {
    let f = '';
    if (regexFlagG.checked) f += 'g';
    if (regexFlagI.checked) f += 'i';
    if (regexFlagM.checked) f += 'm';
    if (regexFlagS.checked) f += 's';
    if (regexFlagU.checked) f += 'u';
    return f;
  }

  function evaluateRegex() {
    const pattern = regexPatternInput.value;
    const flags = getSelectedRegexFlags();
    const text = regexTestInput.value;

    regexFlagsPreview.textContent = flags;
    regexTextLength.textContent = `${text.length} симв.`;

    if (!pattern) {
      regexStatusBanner.dataset.state = 'neutral';
      regexStatusText.textContent = 'Введіть шаблон регулярного виразу';
      regexMatchCount.textContent = 'Збігів: 0';
      regexHighlightView.innerHTML = escapeHtml(text) || '<span class="muted-note">Попередній перегляд тексту зі збігами...</span>';
      regexGroupsSummary.textContent = 'Немає активних збігів';
      regexMatchesList.innerHTML = '<p class="muted-note">Збіги та групи захоплення відображатимуться тут.</p>';
      return;
    }

    let regex;
    try {
      regex = new RegExp(pattern, flags);
    } catch (err) {
      regexStatusBanner.dataset.state = 'error';
      regexStatusText.textContent = `Помилка синтаксису RegExp: ${err.message}`;
      regexMatchCount.textContent = 'Помилка';
      regexHighlightView.innerHTML = escapeHtml(text);
      regexGroupsSummary.textContent = 'Невалідний вираз';
      regexMatchesList.innerHTML = `<p class="muted-note">${escapeHtml(err.message)}</p>`;
      return;
    }

    const matches = [];
    const MAX_MATCHES = 400;

    if (flags.includes('g')) {
      let m;
      while ((m = regex.exec(text)) !== null) {
        matches.push(m);
        if (matches.length >= MAX_MATCHES) break;
        if (m[0].length === 0) {
          const cp = text.codePointAt(regex.lastIndex);
          regex.lastIndex += cp && cp > 0xFFFF ? 2 : 1;
          if (regex.lastIndex > text.length) break;
        }
      }
    } else {
      const m = regex.exec(text);
      if (m) matches.push(m);
    }

    regexStatusBanner.dataset.state = matches.length > 0 ? 'valid' : 'info';
    regexStatusText.textContent = matches.length > 0
      ? `Вираз скомпільовано успішно (/${pattern}/${flags})`
      : 'Збігів у тестовому тексті не знайдено';
    regexMatchCount.textContent = matches.length >= MAX_MATCHES
      ? `Збігів: ${matches.length}+ (показано перші ${MAX_MATCHES})`
      : `Збігів: ${matches.length}`;

    // Build highlighted HTML safely
    if (matches.length === 0) {
      regexHighlightView.innerHTML = escapeHtml(text) || '<span class="muted-note">Тестовий текст порожній</span>';
      regexGroupsSummary.textContent = 'Немає активних збігів';
      regexMatchesList.innerHTML = '<p class="muted-note">Жодного збігу не знайдено.</p>';
      return;
    }

    let html = '';
    let cursor = 0;
    let totalCaptures = 0;

    matches.forEach((m, idx) => {
      const start = m.index;
      const end = start + m[0].length;
      if (start >= cursor) {
        html += escapeHtml(text.slice(cursor, start));
        const markClass = idx % 2 === 0 ? 'regex-mark' : 'regex-mark regex-mark-alt';
        const displayMatch = m[0].length > 0 ? escapeHtml(m[0]) : '▏';
        html += `<mark class="${markClass}" title="Збіг #${idx + 1} [${start}..${end}]">${displayMatch}</mark>`;
        cursor = end;
      }
      totalCaptures += Math.max(0, m.length - 1);
    });
    html += escapeHtml(text.slice(cursor));
    regexHighlightView.innerHTML = html;

    regexGroupsSummary.textContent = `Збігів: ${matches.length} • Захоплених груп: ${totalCaptures}`;

    const rowsHtml = matches.map((m, idx) => {
      const start = m.index;
      const end = start + m[0].length;
      const groupPills = [];

      for (let g = 1; g < m.length; g++) {
        const gVal = m[g] === undefined ? 'undefined' : `"${m[g]}"`;
        groupPills.push(`<span class="group-pill">$${g}: ${escapeHtml(gVal)}</span>`);
      }

      if (m.groups) {
        for (const [gName, gVal] of Object.entries(m.groups)) {
          const formattedVal = gVal === undefined ? 'undefined' : `"${gVal}"`;
          groupPills.push(`<span class="group-pill">${escapeHtml(gName)}: ${escapeHtml(formattedVal)}</span>`);
        }
      }

      const groupsSection = groupPills.length > 0
        ? `<div class="match-groups">${groupPills.join('')}</div>`
        : '';

      return `
        <div class="match-row">
          <span class="match-idx">#${idx + 1}</span>
          <span class="match-pos">[${start}..${end}] (${m[0].length} симв.)</span>
          <code class="match-val">${m[0].length > 0 ? escapeHtml(m[0]) : '(порожній збіг)'}</code>
          ${groupsSection}
        </div>
      `;
    }).join('');

    regexMatchesList.innerHTML = `<div class="matches-grid">${rowsHtml}</div>`;
  }

  regexPatternInput.addEventListener('input', evaluateRegex);
  regexTestInput.addEventListener('input', evaluateRegex);
  for (const flagCb of [regexFlagG, regexFlagI, regexFlagM, regexFlagS, regexFlagU]) {
    flagCb.addEventListener('change', evaluateRegex);
  }

  for (const btn of regexPresetBtns) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.regexPreset;
      const preset = REGEX_PRESETS[key];
      if (!preset) return;

      for (const b of regexPresetBtns) b.classList.toggle('active', b === btn);

      regexPatternInput.value = preset.pattern;
      regexFlagG.checked = preset.flags.includes('g');
      regexFlagI.checked = preset.flags.includes('i');
      regexFlagM.checked = preset.flags.includes('m');
      regexFlagS.checked = preset.flags.includes('s');
      regexFlagU.checked = preset.flags.includes('u');
      regexTestInput.value = preset.sample;
      evaluateRegex();
    });
  }

  regexClearBtn.addEventListener('click', () => {
    for (const b of regexPresetBtns) b.classList.remove('active');
    regexPatternInput.value = '';
    regexTestInput.value = '';
    evaluateRegex();
    regexPatternInput.focus();
  });

  evaluateRegex();

  /* ========================================================================
     5. Base64 / URL / HTML Encoder & Decoder
     ======================================================================== */
  const encodeTabBase64 = document.getElementById('encode-tab-base64');
  const encodeTabUrl = document.getElementById('encode-tab-url');
  const encodeTabHtml = document.getElementById('encode-tab-html');
  const encodeTabs = [encodeTabBase64, encodeTabUrl, encodeTabHtml];
  const encodeUrlSafeWrap = document.getElementById('encode-url-safe-wrap');
  const encodeBase64UrlSafe = document.getElementById('encode-base64-urlsafe');
  const encodeRunBtn = document.getElementById('encode-run-btn');
  const decodeRunBtn = document.getElementById('decode-run-btn');
  const encodeSwapBtn = document.getElementById('encode-swap-btn');
  const encodeCopyBtn = document.getElementById('encode-copy-btn');
  const encodeSampleBtn = document.getElementById('encode-sample-btn');
  const encodeClearBtn = document.getElementById('encode-clear-btn');
  const encodeStatusBanner = document.getElementById('encode-status-banner');
  const encodeStatusText = document.getElementById('encode-status-text');
  const encodeByteStats = document.getElementById('encode-byte-stats');
  const encodeInput = document.getElementById('encode-input');
  const encodeOutput = document.getElementById('encode-output');
  const encodeInputMeta = document.getElementById('encode-input-meta');
  const encodeOutputMeta = document.getElementById('encode-output-meta');

  let encodeFormat = 'base64'; // 'base64' | 'url' | 'html'
  let encodeDirection = 'encode'; // 'encode' | 'decode'

  const FORMAT_DESCRIPTIONS = {
    base64: 'Base64 (UTF-8 безпечний для кирилиці та емодзі)',
    url: 'URL Component (encodeURIComponent / decodeURIComponent)',
    html: 'HTML-сутності (екранування тегів та символів)'
  };

  function runCodec(direction = encodeDirection) {
    encodeDirection = direction;
    const raw = encodeInput.value;
    const inBytes = getUtf8ByteLength(raw);

    if (!raw) {
      encodeOutput.value = '';
      encodeStatusBanner.dataset.state = 'neutral';
      encodeStatusText.textContent = `Режим: ${FORMAT_DESCRIPTIONS[encodeFormat]}`;
      encodeByteStats.textContent = 'Вхід: 0 Б • Вихід: 0 Б';
      encodeInputMeta.textContent = 'UTF-8';
      encodeOutputMeta.textContent = 'Очікування';
      return;
    }

    try {
      let result = '';
      if (encodeFormat === 'base64') {
        result = direction === 'encode'
          ? encodeBase64Utf8(raw, encodeBase64UrlSafe.checked)
          : decodeBase64Utf8(raw);
      } else if (encodeFormat === 'url') {
        result = direction === 'encode'
          ? encodeURIComponent(raw)
          : decodeURIComponent(raw.replace(/\+/g, '%20'));
      } else if (encodeFormat === 'html') {
        result = direction === 'encode'
          ? escapeHtml(raw)
          : unescapeHtmlEntities(raw);
      }

      encodeOutput.value = result;
      const outBytes = getUtf8ByteLength(result);

      encodeStatusBanner.dataset.state = 'valid';
      const actionLabel = direction === 'encode' ? 'Закодовано' : 'Декодовано';
      encodeStatusText.textContent = `${actionLabel} • ${FORMAT_DESCRIPTIONS[encodeFormat]}`;
      encodeByteStats.textContent = `Вхід: ${formatByteSize(inBytes)} • Вихід: ${formatByteSize(outBytes)}`;
      encodeInputMeta.textContent = `${raw.length} симв.`;
      encodeOutputMeta.textContent = `${result.length} симв.`;
    } catch (err) {
      encodeOutput.value = '';
      encodeStatusBanner.dataset.state = 'error';
      encodeStatusText.textContent = `Помилка декодування (${encodeFormat.toUpperCase()}): ${err.message}`;
      encodeByteStats.textContent = `Вхід: ${formatByteSize(inBytes)} • Вихід: 0 Б`;
      encodeOutputMeta.textContent = 'Помилка';
    }
  }

  for (const tab of encodeTabs) {
    tab.addEventListener('click', () => {
      encodeFormat = tab.dataset.encodeFormat;
      for (const t of encodeTabs) {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      }
      encodeUrlSafeWrap.hidden = encodeFormat !== 'base64';
      runCodec(encodeDirection);
    });
  }

  encodeBase64UrlSafe.addEventListener('change', () => runCodec(encodeDirection));
  encodeInput.addEventListener('input', () => runCodec(encodeDirection));
  encodeRunBtn.addEventListener('click', () => runCodec('encode'));
  decodeRunBtn.addEventListener('click', () => runCodec('decode'));

  encodeSwapBtn.addEventListener('click', () => {
    if (!encodeOutput.value) return;
    encodeInput.value = encodeOutput.value;
    const flipped = encodeDirection === 'encode' ? 'decode' : 'encode';
    runCodec(flipped);
  });

  encodeCopyBtn.addEventListener('click', () => {
    copyToClipboard(encodeOutput.value, 'Результат перетворення скопійовано');
  });

  encodeSampleBtn.addEventListener('click', () => {
    if (encodeFormat === 'base64') {
      encodeInput.value = 'Привіт, світе! DevToolbox — 100% локальна обробка UTF-8 та кирилиці.';
    } else if (encodeFormat === 'url') {
      encodeInput.value = 'https://example.ua/search?запит=інструменти розробника&lang=uk&tag=#json';
    } else {
      encodeInput.value = '<section class="card" data-lang="uk">Привіт & "Ласкаво просимо" до DevToolbox!</section>';
    }
    runCodec('encode');
  });

  encodeClearBtn.addEventListener('click', () => {
    encodeInput.value = '';
    runCodec('encode');
    encodeInput.focus();
  });

  /* ========================================================================
     6. UUID v4 & Hash Generator (Web Crypto)
     ======================================================================== */
  const uuidCountInput = document.getElementById('uuid-count');
  const uuidUppercase = document.getElementById('uuid-uppercase');
  const uuidHyphens = document.getElementById('uuid-hyphens');
  const uuidOutput = document.getElementById('uuid-output');
  const uuidGenerateBtn = document.getElementById('uuid-generate-btn');
  const uuidCopyBtn = document.getElementById('uuid-copy-btn');

  const hashInput = document.getElementById('hash-input');
  const hashUppercase = document.getElementById('hash-uppercase');
  const hashInputBytes = document.getElementById('hash-input-bytes');
  const hashSampleBtn = document.getElementById('hash-sample-btn');
  const hashClearBtn = document.getElementById('hash-clear-btn');

  const hashOutputs = {
    sha1: document.getElementById('hash-out-sha1'),
    sha256: document.getElementById('hash-out-sha256'),
    sha384: document.getElementById('hash-out-sha384'),
    sha512: document.getElementById('hash-out-sha512')
  };

  const hashCopyBtns = {
    sha1: document.getElementById('copy-hash-sha1'),
    sha256: document.getElementById('copy-hash-sha256'),
    sha384: document.getElementById('copy-hash-sha384'),
    sha512: document.getElementById('copy-hash-sha512')
  };

  let rawUuids = [];

  function renderUuids() {
    const formatted = rawUuids.map((u) => {
      let val = uuidHyphens.checked ? u : u.replace(/-/g, '');
      return uuidUppercase.checked ? val.toUpperCase() : val.toLowerCase();
    });
    uuidOutput.value = formatted.join('\n');
  }

  function generateUuidBatch() {
    const count = Math.min(50, Math.max(1, Number.parseInt(uuidCountInput.value, 10) || 8));
    uuidCountInput.value = String(count);
    rawUuids = [];
    for (let i = 0; i < count; i++) {
      rawUuids.push(generateUuidV4());
    }
    renderUuids();
  }

  uuidGenerateBtn.addEventListener('click', generateUuidBatch);
  uuidCountInput.addEventListener('change', generateUuidBatch);
  uuidUppercase.addEventListener('change', renderUuids);
  uuidHyphens.addEventListener('change', renderUuids);
  uuidCopyBtn.addEventListener('click', () => {
    copyToClipboard(uuidOutput.value, `Скопійовано UUID: ${rawUuids.length}`);
  });

  generateUuidBatch();

  /* --- Web Crypto SHA Digest --- */
  let hashJobId = 0;
  const lastDigests = { sha1: '', sha256: '', sha384: '', sha512: '' };

  function formatDigestCase(hex) {
    if (!hex) return '—';
    return hashUppercase.checked ? hex.toUpperCase() : hex.toLowerCase();
  }

  function refreshDigestCase() {
    for (const key of Object.keys(hashOutputs)) {
      hashOutputs[key].textContent = formatDigestCase(lastDigests[key]);
    }
  }

  async function computeAllHashes() {
    const text = hashInput.value;
    const bytes = utf8Encoder.encode(text);
    hashInputBytes.textContent = `Розмір: ${formatByteSize(bytes.byteLength)} (UTF-8)`;

    if (!text) {
      for (const key of Object.keys(lastDigests)) {
        lastDigests[key] = '';
        hashOutputs[key].textContent = '—';
      }
      return;
    }

    if (!window.crypto || !window.crypto.subtle) {
      for (const key of Object.keys(hashOutputs)) {
        hashOutputs[key].textContent = 'Web Crypto Subtle API потребує безпечного контексту (HTTPS або localhost).';
      }
      return;
    }

    const currentJob = ++hashJobId;
    const algos = [
      { key: 'sha1', name: 'SHA-1' },
      { key: 'sha256', name: 'SHA-256' },
      { key: 'sha384', name: 'SHA-384' },
      { key: 'sha512', name: 'SHA-512' }
    ];

    try {
      const buffers = await Promise.all(
        algos.map((a) => window.crypto.subtle.digest(a.name, bytes))
      );
      if (currentJob !== hashJobId) return;

      algos.forEach((a, idx) => {
        const arr = new Uint8Array(buffers[idx]);
        const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
        lastDigests[a.key] = hex;
        hashOutputs[a.key].textContent = formatDigestCase(hex);
      });
    } catch {
      if (currentJob !== hashJobId) return;
      showToast('Помилка обчислення хешу через Web Crypto API', 'error');
    }
  }

  hashInput.addEventListener('input', computeAllHashes);
  hashUppercase.addEventListener('change', refreshDigestCase);

  hashSampleBtn.addEventListener('click', () => {
    hashInput.value = 'DevToolbox — локальна криптографія через Web Crypto API';
    computeAllHashes();
  });

  hashClearBtn.addEventListener('click', () => {
    hashInput.value = '';
    computeAllHashes();
    hashInput.focus();
  });

  for (const [key, btn] of Object.entries(hashCopyBtns)) {
    btn.addEventListener('click', () => {
      const val = lastDigests[key] ? formatDigestCase(lastDigests[key]) : '';
      copyToClipboard(val, `Хеш ${key.toUpperCase()} скопійовано`);
    });
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDevToolboxApp);
  } else {
    initDevToolboxApp();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    encodeBase64Utf8,
    decodeBase64Utf8,
    escapeHtml,
    unescapeHtmlEntities,
    sortJsonKeysDeep,
    analyzeJsonStructure,
    locateJsonError,
    parseJwtToken,
    evaluateJwtTimeStatus,
    createSampleJwt,
    generateUuidV4
  };
}
