'use strict';

const el = id => document.getElementById(id);
const LANG_KEY = 'face-to-face.language';
const STATE_KEY = 'face-to-face.state';
const SCHEMA_VERSION = 1;
const MAX_STROKES = 240;
const MAX_POINTS_PER_STROKE = 1200;
const MAX_TEXT_LEN = 2000;
const OFFICIAL_URL = 'https://peterkuo.github.io/face-to-face/';

// Global error escape hatch so users never stare at a frozen screen.
function showErrorBanner() {
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
}
window.addEventListener('error', showErrorBanner);
window.addEventListener('unhandledrejection', showErrorBanner);

// Storage helpers strictly use getItem/setItem/removeItem for history.mjs isolation.
function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch { /* ignore quota or private mode */ }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch { /* ignore */ }
}

function defaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    theme: 'light',
    mainMode: 'board',
    boardMode: 'write',
    strokeWidth: 'med',
    wakeLock: false,
    text: '',
    strokes: [],
    srcAspect: 1.5
  };
}

function sanitizeStrokes(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const s of raw.slice(-MAX_STROKES)) {
    if (!s || !Array.isArray(s.pts) || s.pts.length === 0) continue;
    const w = s.w === 'thin' || s.w === 'bold' ? s.w : 'med';
    const pts = [];
    for (const p of s.pts.slice(0, MAX_POINTS_PER_STROKE)) {
      if (!Array.isArray(p) || p.length < 2) continue;
      const x = Number(p[0]);
      const y = Number(p[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        pts.push([Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]);
      }
    }
    if (pts.length > 0) out.push({ w, pts });
  }
  return out;
}

function loadState() {
  const base = defaultState();
  const raw = readStorage(STATE_KEY);
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    if (parsed.theme === 'dark' || parsed.theme === 'light') base.theme = parsed.theme;
    if (parsed.mainMode === 'board' || parsed.mainMode === 'calc') base.mainMode = parsed.mainMode;
    if (parsed.boardMode === 'write' || parsed.boardMode === 'type') base.boardMode = parsed.boardMode;
    if (parsed.strokeWidth === 'thin' || parsed.strokeWidth === 'med' || parsed.strokeWidth === 'bold') {
      base.strokeWidth = parsed.strokeWidth;
    }
    if (typeof parsed.wakeLock === 'boolean') base.wakeLock = parsed.wakeLock;
    if (typeof parsed.text === 'string') base.text = parsed.text.slice(0, MAX_TEXT_LEN);
    if (typeof parsed.srcAspect === 'number' && Number.isFinite(parsed.srcAspect) && parsed.srcAspect > 0.2 && parsed.srcAspect < 8) {
      base.srcAspect = parsed.srcAspect;
    }
    base.strokes = sanitizeStrokes(parsed.strokes);
    return base;
  } catch {
    return base;
  }
}

const state = loadState();
let flipped = false;
let clearUndoBackup = null; // { kind: 'write'|'type', data, srcAspect? }
let calcHistory = [];
let saveTimer = null;
let toastTimer = null;
let toastUndoAction = null;
let wakeSentinel = null;

function persistState(immediate = false) {
  const write = () => {
    saveTimer = null;
    const payload = JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      theme: state.theme,
      mainMode: state.mainMode,
      boardMode: state.boardMode,
      strokeWidth: state.strokeWidth,
      wakeLock: state.wakeLock,
      text: state.text.slice(0, MAX_TEXT_LEN),
      strokes: state.strokes.slice(-MAX_STROKES),
      srcAspect: state.srcAspect
    });
    writeStorage(STATE_KEY, payload);
  };
  if (immediate) {
    if (saveTimer) clearTimeout(saveTimer);
    write();
    return;
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 160);
}

// Language setup
const language = el('language');
const dialog = document.querySelector('dialog');
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
choice ||= matchLanguage(readStorage(LANG_KEY));
if (el('version')) el('version').textContent = RELEASE + ' · Beta';

language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

// Safe inline **bold** renderer (zero innerHTML).
function appendFormattedParagraph(container, text) {
  const p = document.createElement('p');
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const strong = document.createElement('strong');
      strong.textContent = part.slice(2, -2);
      p.append(strong);
    } else if (part) {
      p.append(document.createTextNode(part));
    }
  }
  container.append(p);
}

function hideToast() {
  const toast = el('toast');
  if (!toast) return;
  clearTimeout(toastTimer);
  toastUndoAction = null;
  toast.classList.remove('show', 'has-action');
  const undoBtn = el('toastUndo');
  if (undoBtn) undoBtn.hidden = true;
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
}

function showToast(msg, options = {}) {
  const toast = el('toast');
  const textEl = el('toastText');
  const undoBtn = el('toastUndo');
  if (!toast) return;
  clearTimeout(toastTimer);
  const { durationMs = options.onUndo ? 3600 : 1800, onUndo = null } = options;
  if (textEl) textEl.textContent = String(msg ?? '');
  else toast.textContent = String(msg ?? '');
  toastUndoAction = typeof onUndo === 'function' ? onUndo : null;
  if (undoBtn) undoBtn.hidden = !toastUndoAction;
  toast.classList.toggle('has-action', Boolean(toastUndoAction));
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(hideToast, durationMs);
}

if (el('toastUndo')) {
  el('toastUndo').onclick = () => {
    const fn = toastUndoAction;
    hideToast();
    if (fn) fn();
  };
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) appleTitle.setAttribute('content', t.appTitle);

  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key]) node.textContent = t[key];
  }

  el('language').setAttribute('aria-label', t.language);
  el('help').setAttribute('aria-label', t.help);
  el('close').setAttribute('aria-label', t.close);
  el('themeToggle').setAttribute('aria-label', t.themeSwitch);
  el('flipToggle').setAttribute('aria-label', t.flipSides);
  el('clearBtn').setAttribute('aria-label', t.clear);
  el('typeInput').setAttribute('placeholder', t.typePlaceholder);
  el('typeInput').setAttribute('aria-label', t.typeMessage);
  el('drawCanvas').setAttribute('aria-label', t.drawingPad);
  el('kBack').setAttribute('aria-label', t.backspace);
  if (el('calcUndoBtn')) el('calcUndoBtn').setAttribute('aria-label', t.undo);

  const facingPane = document.querySelector('.pane-top');
  const bottomPane = document.querySelector('.pane-bottom');
  if (facingPane) facingPane.setAttribute('aria-label', t.facingView);
  if (bottomPane) bottomPane.setAttribute('aria-label', t.yourInput);
  const hinge = document.querySelector('.hinge');
  if (hinge) hinge.setAttribute('aria-label', t.slateControls);
  const segGroup = document.querySelector('.seg-group');
  if (segGroup) segGroup.setAttribute('aria-label', t.modeGroup);
  const chipGroup = document.querySelector('.chip-group');
  if (chipGroup) chipGroup.setAttribute('aria-label', t.inputMethod);
  const bargainRow = document.querySelector('.bargain-row');
  if (bargainRow) bargainRow.setAttribute('aria-label', t.quickDiscounts);

  // Render R034 formatted guide paragraphs
  const guideBody = el('guideBody');
  if (guideBody) {
    guideBody.replaceChildren();
    for (const k of ['guideP1', 'guideP2', 'guideP3', 'guideP4']) {
      appendFormattedParagraph(guideBody, t[k]);
    }
  }

  // Wake lock button text
  el('prefWakeLock').textContent = state.wakeLock ? t.on : t.off;

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'face-to-face', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  if (choice) writeStorage(LANG_KEY, choice);
  else removeStorage(LANG_KEY);
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

// Error banner buttons
el('errorReload').onclick = () => history.go(0);
el('errorReset').onclick = () => {
  removeStorage(STATE_KEY);
  removeStorage(LANG_KEY);
  history.go(0);
};

// Help dialog & Share (R053: personal real-time tool -> inside Help top)
el('help').onclick = () => {
  if (!dialog.open) dialog.showModal();
};

document.addEventListener('keydown', event => {
  const tag = document.activeElement?.tagName;
  const typing = tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT';
  if (event.key === '?' && !event.ctrlKey && !event.metaKey && !typing) {
    if (!dialog.open) {
      event.preventDefault();
      dialog.showModal();
    }
    return;
  }
  if (event.key === 'Escape' && dialog.open) {
    dialog.close();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
    if (!dialog.open) {
      if (state.mainMode === 'board' && state.boardMode === 'write') {
        event.preventDefault();
        performUndo();
      } else if (state.mainMode === 'calc') {
        event.preventDefault();
        calcUndo();
      }
    }
    return;
  }
  if (state.mainMode === 'calc' && !dialog.open && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const k = event.key;
    if (/^[0-9]$/.test(k)) { event.preventDefault(); calcDigit(k); }
    else if (k === '.') { event.preventDefault(); calcDot(); }
    else if (k === '+') { event.preventDefault(); calcOp('+'); }
    else if (k === '-') { event.preventDefault(); calcOp('−'); }
    else if (k === '*') { event.preventDefault(); calcOp('×'); }
    else if (k === '/') { event.preventDefault(); calcOp('÷'); }
    else if (k === '%') { event.preventDefault(); calcPercent(); }
    else if (k === 'Enter' || k === '=') { event.preventDefault(); calcEquals(); }
    else if (k === 'Backspace') { event.preventDefault(); calcBack(); }
    else if (k === 'Delete') { event.preventDefault(); calcClearAll(); }
  }
});

async function shareOfficialUrl() {
  const t = messages[currentLang()];
  const shareUrl = location.protocol === 'file:' ? OFFICIAL_URL : (location.origin + location.pathname);
  try {
    if (navigator.share) {
      await navigator.share({ title: t.appTitle, url: shareUrl });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t.copied);
      return;
    }
  } catch { /* fallback below */ }
  const tmp = document.createElement('textarea');
  tmp.value = shareUrl;
  tmp.setAttribute('readonly', '');
  tmp.style.position = 'fixed';
  tmp.style.opacity = '0';
  document.body.append(tmp);
  tmp.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  tmp.remove();
  showToast(ok ? t.copied : t.shareFailed);
}
el('shareApp').onclick = shareOfficialUrl;

// Theme
function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = state.theme;
  const isDark = state.theme === 'dark';
  el('themeToggle').setAttribute('aria-pressed', String(isDark));
  el('themeIconMoon').toggleAttribute('hidden', isDark);
  el('themeIconSun').toggleAttribute('hidden', !isDark);
  el('prefThemeLight').setAttribute('aria-pressed', String(!isDark));
  el('prefThemeDark').setAttribute('aria-pressed', String(isDark));
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0c0e10' : '#ebe7de');
  renderCanvases();
}

el('themeToggle').onclick = () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  persistState(true);
};
el('prefThemeLight').onclick = () => {
  applyTheme('light');
  persistState(true);
};
el('prefThemeDark').onclick = () => {
  applyTheme('dark');
  persistState(true);
};

// Stroke width preference
function applyStrokeWidth(w) {
  state.strokeWidth = w === 'thin' || w === 'bold' ? w : 'med';
  el('strokeThin').setAttribute('aria-pressed', String(state.strokeWidth === 'thin'));
  el('strokeMed').setAttribute('aria-pressed', String(state.strokeWidth === 'med'));
  el('strokeBold').setAttribute('aria-pressed', String(state.strokeWidth === 'bold'));
}
el('strokeThin').onclick = () => { applyStrokeWidth('thin'); persistState(true); };
el('strokeMed').onclick = () => { applyStrokeWidth('med'); persistState(true); };
el('strokeBold').onclick = () => { applyStrokeWidth('bold'); persistState(true); };

// Optional Screen Wake Lock (strictly NO silent audio)
const wakeRow = el('wakeRow');
const wakeSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator && typeof navigator.wakeLock?.request === 'function';
if (wakeSupported && wakeRow) wakeRow.hidden = false;

async function syncWakeLock() {
  if (!wakeSupported) return;
  if (!state.wakeLock || document.visibilityState !== 'visible') {
    if (wakeSentinel) {
      try { await wakeSentinel.release(); } catch {}
      wakeSentinel = null;
    }
    return;
  }
  if (wakeSentinel) return;
  try {
    wakeSentinel = await navigator.wakeLock.request('screen');
    wakeSentinel.addEventListener('release', () => { wakeSentinel = null; });
  } catch { /* permission or battery saver denied; stay silent */ }
}

el('prefWakeLock').onclick = () => {
  state.wakeLock = !state.wakeLock;
  el('prefWakeLock').setAttribute('aria-pressed', String(state.wakeLock));
  el('prefWakeLock').textContent = state.wakeLock ? messages[currentLang()].on : messages[currentLang()].off;
  syncWakeLock();
  persistState(true);
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncWakeLock();
});

// Flip sides (180° shell swap)
el('flipToggle').onclick = () => {
  flipped = !flipped;
  el('slateShell').classList.toggle('is-flipped', flipped);
  el('flipToggle').setAttribute('aria-pressed', String(flipped));
};

// Mode switching
function syncModeUI() {
  const isBoard = state.mainMode === 'board';
  const isWrite = state.boardMode === 'write';
  const shell = el('slateShell');
  shell.dataset.mode = state.mainMode;
  shell.dataset.board = state.boardMode;

  el('modeBoard').setAttribute('aria-pressed', String(isBoard));
  el('modeCalc').setAttribute('aria-pressed', String(!isBoard));
  el('subWrite').setAttribute('aria-pressed', String(isWrite));
  el('subType').setAttribute('aria-pressed', String(!isWrite));

  el('bottomBoardView').hidden = !isBoard;
  el('bottomCalcView').hidden = isBoard;

  el('drawWrap').hidden = !isWrite;
  el('typeWrap').hidden = isWrite;

  el('topWriteView').hidden = !(isBoard && isWrite);
  el('topTypeView').hidden = !(isBoard && !isWrite);
  el('topCalcView').hidden = isBoard;
  el('clearBtn').hidden = !isBoard;

  updateUndoButton();
  if (isBoard && isWrite) {
    requestAnimationFrame(() => {
      resizeCanvases();
      renderCanvases();
    });
  } else if (isBoard && !isWrite) {
    requestAnimationFrame(fitMirrorText);
  }
}

el('modeBoard').onclick = () => {
  state.mainMode = 'board';
  syncModeUI();
  persistState(true);
};
el('modeCalc').onclick = () => {
  state.mainMode = 'calc';
  syncModeUI();
  persistState(true);
};
el('subWrite').onclick = () => {
  state.boardMode = 'write';
  syncModeUI();
  persistState(true);
};
el('subType').onclick = () => {
  state.boardMode = 'type';
  syncModeUI();
  persistState(true);
  el('typeInput').focus({ preventScroll: true });
};

// Handwriting Engine (Aspect-preserving vector mirror!)
const drawCanvas = el('drawCanvas');
const mirrorCanvas = el('mirrorCanvas');
const drawCtx = drawCanvas.getContext('2d');
const mirrorCtx = mirrorCanvas.getContext('2d');
let activeStroke = null;
let drawRect = { w: 1, h: 1 };
let mirrorRect = { w: 1, h: 1 };

function strokeRadiusRatio(w) {
  if (w === 'thin') return 0.011;
  if (w === 'bold') return 0.032;
  return 0.019;
}

function sizeCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { w: 0, h: 0 };
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w: rect.width, h: rect.height };
}

function resizeCanvases() {
  const d = sizeCanvas(drawCanvas, drawCtx);
  if (d.w > 0 && d.h > 0) {
    drawRect = d;
    if (state.strokes.length === 0) {
      state.srcAspect = d.w / d.h;
    }
  }
  const m = sizeCanvas(mirrorCanvas, mirrorCtx);
  if (m.w > 0 && m.h > 0) {
    mirrorRect = m;
  }
}

function getAspectBox(boxW, boxH, srcRatio) {
  const dstRatio = boxW / boxH;
  let drawW = boxW, drawH = boxH, offX = 0, offY = 0;
  if (srcRatio > dstRatio) {
    drawH = boxW / srcRatio;
    offY = (boxH - drawH) / 2;
  } else {
    drawW = boxH * srcRatio;
    offX = (boxW - drawW) / 2;
  }
  return { offX, offY, drawW, drawH };
}

function isShellRotated180() {
  if (!flipped) return false;
  if (typeof matchMedia === 'function' && matchMedia('(max-height: 520px)').matches) return false;
  return true;
}

function drawStrokeList(ctx, boxW, boxH, srcW, srcH, strokes, color) {
  ctx.clearRect(0, 0, boxW, boxH);
  if (!strokes.length || boxW <= 0 || boxH <= 0) return;

  // Aspect-fit drawing area centered inside target canvas so circles stay circular.
  const { offX, offY, drawW, drawH } = getAspectBox(boxW, boxH, srcW / srcH);
  const baseUnit = Math.min(drawW, drawH);

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    const pts = stroke.pts;
    if (!pts.length) continue;
    const lw = Math.max(2.4, Math.min(18, baseUnit * strokeRadiusRatio(stroke.w)));
    ctx.lineWidth = lw;

    const px = i => offX + pts[i][0] * drawW;
    const py = i => offY + pts[i][1] * drawH;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(px(0), py(0), lw / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    if (pts.length === 2) {
      ctx.lineTo(px(1), py(1));
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (px(i) + px(i + 1)) / 2;
        const my = (py(i) + py(i + 1)) / 2;
        ctx.quadraticCurveTo(px(i), py(i), mx, my);
      }
      ctx.lineTo(px(pts.length - 1), py(pts.length - 1));
    }
    ctx.stroke();
  }
}

function renderCanvases() {
  const empty = state.strokes.length === 0;
  el('drawHint').hidden = !empty;
  el('mirrorWriteHint').hidden = !empty;
  if (state.mainMode !== 'board' || state.boardMode !== 'write') return;
  if (drawRect.w <= 1 || mirrorRect.w <= 1) resizeCanvases();
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#17191b';
  drawStrokeList(drawCtx, drawRect.w, drawRect.h, state.srcAspect, 1, state.strokes, ink);
  drawStrokeList(mirrorCtx, mirrorRect.w, mirrorRect.h, state.srcAspect, 1, state.strokes, ink);
}

function pointerNorm(event) {
  const rect = drawCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return [0, 0];
  let lx = event.clientX - rect.left;
  let ly = event.clientY - rect.top;
  if (isShellRotated180()) {
    lx = rect.width - lx;
    ly = rect.height - ly;
  }
  const box = getAspectBox(rect.width, rect.height, state.srcAspect);
  const x = box.drawW > 0 ? (lx - box.offX) / box.drawW : 0;
  const y = box.drawH > 0 ? (ly - box.offY) / box.drawH : 0;
  return [
    Math.max(0, Math.min(1, Math.round(x * 10000) / 10000)),
    Math.max(0, Math.min(1, Math.round(y * 10000) / 10000))
  ];
}

drawCanvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  event.preventDefault();
  drawCanvas.setPointerCapture(event.pointerId);
  resizeCanvases();
  clearUndoBackup = null;
  const pt = pointerNorm(event);
  activeStroke = { w: state.strokeWidth, pts: [pt] };
  state.strokes.push(activeStroke);
  if (state.strokes.length > MAX_STROKES) state.strokes.shift();
  updateUndoButton();
  renderCanvases();
});

drawCanvas.addEventListener('pointermove', event => {
  if (!activeStroke) return;
  event.preventDefault();
  const pt = pointerNorm(event);
  const last = activeStroke.pts[activeStroke.pts.length - 1];
  if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= 0.004) {
    if (activeStroke.pts.length < MAX_POINTS_PER_STROKE) {
      activeStroke.pts.push(pt);
      renderCanvases();
    }
  }
});

function finishStroke(event) {
  if (!activeStroke) return;
  if (event && drawCanvas.hasPointerCapture?.(event.pointerId)) {
    try { drawCanvas.releasePointerCapture(event.pointerId); } catch {}
  }
  activeStroke = null;
  persistState();
}
drawCanvas.addEventListener('pointerup', finishStroke);
drawCanvas.addEventListener('pointercancel', finishStroke);

// Type mirroring with crisp auto-fit font sizing
const typeInput = el('typeInput');
const mirrorText = el('mirrorText');
typeInput.value = state.text;

function fitMirrorText() {
  mirrorText.textContent = state.text;
  const box = el('topTypeView');
  if (box.hidden) return;
  const cs = getComputedStyle(box);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const maxH = Math.max(24, box.clientHeight - padY - 4);
  const maxW = Math.max(40, box.clientWidth - padX);
  if (!state.text.trim()) {
    mirrorText.classList.remove('is-scrollable');
    mirrorText.style.fontSize = '1.1rem';
    mirrorText.style.opacity = '0.45';
    mirrorText.textContent = '180°';
    return;
  }
  mirrorText.classList.remove('is-scrollable');
  mirrorText.style.opacity = '1';
  mirrorText.style.width = '100%';
  let lo = 14;
  let hi = Math.min(120, Math.round(maxH * 0.72));
  let best = lo;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    mirrorText.style.fontSize = mid + 'px';
    if (mirrorText.scrollHeight <= maxH && mirrorText.scrollWidth <= maxW + 1) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  mirrorText.style.fontSize = best + 'px';
  mirrorText.classList.toggle('is-scrollable', mirrorText.scrollHeight > maxH + 1);
}

typeInput.addEventListener('input', () => {
  if (typeInput.value.length > MAX_TEXT_LEN) {
    typeInput.value = typeInput.value.slice(0, MAX_TEXT_LEN);
  }
  clearUndoBackup = null;
  state.text = typeInput.value;
  updateUndoButton();
  fitMirrorText();
  persistState();
});

// Undo & Clear
function updateUndoButton() {
  const canUndo =
    (state.boardMode === 'write' && (state.strokes.length > 0 || clearUndoBackup?.kind === 'write')) ||
    (state.boardMode === 'type' && clearUndoBackup?.kind === 'type');
  el('undoBtn').disabled = !canUndo;
}

function performUndo() {
  if (state.mainMode !== 'board') return;
  if (state.boardMode === 'write') {
    if (state.strokes.length === 0 && clearUndoBackup?.kind === 'write') {
      state.strokes = clearUndoBackup.data;
      if (clearUndoBackup.srcAspect) state.srcAspect = clearUndoBackup.srcAspect;
      clearUndoBackup = null;
    } else if (state.strokes.length > 0) {
      state.strokes.pop();
    }
    renderCanvases();
    updateUndoButton();
    persistState(true);
    return;
  }
  if (state.boardMode === 'type' && clearUndoBackup?.kind === 'type') {
    state.text = clearUndoBackup.data;
    typeInput.value = state.text;
    clearUndoBackup = null;
    fitMirrorText();
    updateUndoButton();
    persistState(true);
  }
}
el('undoBtn').onclick = performUndo;

el('clearBtn').onclick = () => {
  const t = messages[currentLang()];
  if (state.mainMode === 'calc') {
    calcClearAll();
    return;
  }
  if (state.boardMode === 'write') {
    if (state.strokes.length > 0) {
      clearUndoBackup = { kind: 'write', data: state.strokes.slice(), srcAspect: state.srcAspect };
      state.strokes = [];
      renderCanvases();
      updateUndoButton();
      persistState(true);
      showToast(t.cleared, { onUndo: performUndo });
    }
    return;
  }
  if (state.text.length > 0) {
    clearUndoBackup = { kind: 'type', data: state.text };
    state.text = '';
    typeInput.value = '';
    fitMirrorText();
    updateUndoButton();
    persistState(true);
    showToast(t.cleared, { onUndo: performUndo });
  }
};

// Calculator & Bargaining Engine
let calc = {
  entry: '0',
  acc: null,
  op: null,
  expr: '',
  resetNext: false,
  error: false
};

function cleanNumber(n) {
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 1e10) / 1e10;
  if (Math.abs(rounded) >= 1e13) return rounded;
  return rounded === 0 ? 0 : rounded;
}

function formatNumberStr(raw) {
  if (raw === '—') return '—';
  const neg = raw.startsWith('-');
  const abs = neg ? raw.slice(1) : raw;
  if (abs.includes('e') || abs.includes('E')) return raw;
  const [intPart, fracPart] = abs.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '−' : '') + formattedInt + (fracPart !== undefined ? '.' + fracPart : '');
}

function numberToEntry(n) {
  const clean = cleanNumber(n);
  if (clean === null) return '—';
  if (Math.abs(clean) >= 1e12) return clean.toExponential(4).replace(/\.?0+e/, 'e');
  return String(clean);
}

function compute(a, b, op) {
  switch (op) {
    case '+': return cleanNumber(a + b);
    case '−': return cleanNumber(a - b);
    case '×': return cleanNumber(a * b);
    case '÷': return b === 0 ? null : cleanNumber(a / b);
    default: return cleanNumber(b);
  }
}

function pushCalcUndo() {
  calcHistory.push({ ...calc });
  if (calcHistory.length > 30) calcHistory.shift();
}

function updateCalcUndoBtn() {
  const btn = el('calcUndoBtn');
  if (btn) btn.disabled = calcHistory.length === 0;
}

function calcUndo() {
  if (!calcHistory.length) return;
  calc = calcHistory.pop();
  renderCalc();
}

function renderCalc() {
  const shown = formatNumberStr(calc.entry);
  el('calcValue').textContent = shown;
  el('mirrorCalcValue').textContent = shown;
  el('calcExpr').textContent = calc.expr;
  el('mirrorCalcExpr').textContent = calc.expr;
  updateCalcUndoBtn();
}

function calcDigit(d) {
  if (calc.error || calc.resetNext) {
    calc.entry = d;
    calc.resetNext = false;
    calc.error = false;
    if (!calc.op) calc.expr = '';
  } else if (calc.entry === '0') {
    calc.entry = d;
  } else if (calc.entry.replace('-', '').replace('.', '').length < 12) {
    calc.entry += d;
  }
  renderCalc();
}

function calcDot() {
  if (calc.error || calc.resetNext) {
    calc.entry = '0.';
    calc.resetNext = false;
    calc.error = false;
    if (!calc.op) calc.expr = '';
  } else if (!calc.entry.includes('.')) {
    calc.entry += '.';
  }
  renderCalc();
}

function calcBack() {
  if (calc.error) {
    calcClearAll();
    return;
  }
  if (calc.resetNext) return;
  if (calc.entry.length <= 1 || (calc.entry.length === 2 && calc.entry.startsWith('-'))) {
    calc.entry = '0';
  } else {
    calc.entry = calc.entry.slice(0, -1);
  }
  renderCalc();
}

function calcClearAll() {
  const hasVal = calc.entry !== '0' || calc.acc !== null || calc.op !== null || calc.expr !== '' || calc.error;
  if (hasVal) {
    pushCalcUndo();
    calc = { entry: '0', acc: null, op: null, expr: '', resetNext: false, error: false };
    renderCalc();
    showToast(messages[currentLang()].cleared, { onUndo: calcUndo });
    return;
  }
  calc = { entry: '0', acc: null, op: null, expr: '', resetNext: false, error: false };
  renderCalc();
}

function calcOp(op) {
  if (calc.error) {
    calcClearAll();
    return;
  }
  pushCalcUndo();
  const current = Number(calc.entry);
  if (calc.acc !== null && calc.op && !calc.resetNext) {
    const res = compute(calc.acc, current, calc.op);
    if (res === null) {
      calc.entry = '—';
      calc.expr = '';
      calc.acc = null;
      calc.op = null;
      calc.error = true;
      renderCalc();
      return;
    }
    calc.acc = res;
    calc.entry = numberToEntry(res);
  } else {
    calc.acc = current;
  }
  calc.op = op;
  calc.expr = formatNumberStr(numberToEntry(calc.acc)) + ' ' + op;
  calc.resetNext = true;
  renderCalc();
}

function calcEquals() {
  if (calc.error || calc.acc === null || !calc.op) return;
  pushCalcUndo();
  const b = Number(calc.entry);
  const res = compute(calc.acc, b, calc.op);
  const leftStr = formatNumberStr(numberToEntry(calc.acc));
  const rightStr = formatNumberStr(numberToEntry(b));
  if (res === null) {
    calc.entry = '—';
    calc.expr = leftStr + ' ' + calc.op + ' ' + rightStr;
    calc.error = true;
  } else {
    calc.entry = numberToEntry(res);
    calc.expr = leftStr + ' ' + calc.op + ' ' + rightStr + ' =';
  }
  calc.acc = null;
  calc.op = null;
  calc.resetNext = true;
  renderCalc();
}

function calcPercent() {
  if (calc.error) return;
  pushCalcUndo();
  const n = Number(calc.entry);
  const res = (calc.acc !== null && (calc.op === '+' || calc.op === '−'))
    ? cleanNumber(calc.acc * (n / 100))
    : cleanNumber(n / 100);
  calc.entry = numberToEntry(res);
  calc.resetNext = true;
  renderCalc();
}

function applyBargainFactor(label, fn) {
  if (calc.error) return;
  pushCalcUndo();
  let orig = Number(calc.entry);
  if (calc.acc !== null && calc.op && !calc.resetNext) {
    const settled = compute(calc.acc, orig, calc.op);
    if (settled === null) {
      calc.entry = '—';
      calc.expr = '';
      calc.acc = null;
      calc.op = null;
      calc.error = true;
      renderCalc();
      return;
    }
    orig = settled;
  }
  if (!Number.isFinite(orig)) return;
  const next = cleanNumber(fn(orig));
  if (next === null) return;
  calc.expr = formatNumberStr(numberToEntry(orig)) + ' ' + label;
  calc.entry = numberToEntry(next);
  calc.acc = null;
  calc.op = null;
  calc.resetNext = true;
  renderCalc();
}

for (const [id, digit] of [
  ['k0', '0'], ['k1', '1'], ['k2', '2'], ['k3', '3'], ['k4', '4'],
  ['k5', '5'], ['k6', '6'], ['k7', '7'], ['k8', '8'], ['k9', '9']
]) {
  el(id).onclick = () => calcDigit(digit);
}
el('kDot').onclick = calcDot;
el('kBack').onclick = calcBack;
el('kClear').onclick = calcClearAll;
el('kPercent').onclick = calcPercent;
el('kAdd').onclick = () => calcOp('+');
el('kSub').onclick = () => calcOp('−');
el('kMul').onclick = () => calcOp('×');
el('kDiv').onclick = () => calcOp('÷');
el('kEq').onclick = calcEquals;

el('disc10').onclick = () => applyBargainFactor('−10%', n => n * 0.9);
el('disc20').onclick = () => applyBargainFactor('−20%', n => n * 0.8);
el('disc30').onclick = () => applyBargainFactor('−30%', n => n * 0.7);
el('halfBtn').onclick = () => applyBargainFactor('÷2', n => n / 2);
if (el('calcUndoBtn')) el('calcUndoBtn').onclick = calcUndo;

// Update guard for site.js (do not auto-reload while user has written notes or nonzero calc)
function hasActiveContent() {
  return state.strokes.length > 0 || state.text.trim().length > 0 || (calc.entry !== '0' && !calc.error);
}
window.hasActiveContent = hasActiveContent;

// Resize observer for crisp canvases and auto-fitting mirrored text
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => {
    if (state.mainMode === 'board' && state.boardMode === 'write') {
      resizeCanvases();
      renderCanvases();
    } else if (state.mainMode === 'board' && state.boardMode === 'type') {
      fitMirrorText();
    }
  });
  ro.observe(el('slateShell'));
}
window.addEventListener('resize', () => {
  if (state.mainMode === 'board' && state.boardMode === 'write') {
    resizeCanvases();
    renderCanvases();
  } else if (state.mainMode === 'board' && state.boardMode === 'type') {
    fitMirrorText();
  }
});

// Boot
translate();
applyTheme(state.theme);
applyStrokeWidth(state.strokeWidth);
renderCalc();
syncModeUI();
fitMirrorText();
syncWakeLock();
