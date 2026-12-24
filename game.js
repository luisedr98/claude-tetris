'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#7986cb', // J - indigo
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

// Skins: cada una con su paleta (índices 1-7, igual que COLORS) y su forma de pintar el bloque.
// bg/grid opcionales sobrescriben el fondo del canvas y el color de la cuadrícula.
const SKINS = {
  retro: {
    colors: COLORS,
    block(c, px, py, s, color) {
      c.fillStyle = color;
      c.fillRect(px + 1, py + 1, s - 2, s - 2);
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.fillRect(px + 1, py + 1, s - 2, 4);
    },
  },
  neon: {
    colors: [null, '#00e5ff', '#ffea00', '#d500f9', '#00e676', '#ff1744', '#2979ff', '#ff9100'],
    bg: '#07070e',
    grid: '#16162a',
    block(c, px, py, s, color) {
      c.save();
      c.shadowColor = color;
      c.shadowBlur = s * 0.5;
      c.fillStyle = color;
      c.fillRect(px + 2, py + 2, s - 4, s - 4);
      c.restore();
    },
  },
  pastel: {
    colors: [null, '#9ad0ec', '#fff3b0', '#e0b0ff', '#b8e0b0', '#f7a8a8', '#b0c4de', '#ffd3a5'],
    block(c, px, py, s, color) {
      if (!c.roundRect) { // navegador sin roundRect: rectángulo plano
        c.fillStyle = color;
        c.fillRect(px + 1, py + 1, s - 2, s - 2);
        return;
      }
      const r = Math.max(3, s * 0.22);
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(px + 1, py + 1, s - 2, s - 2, r);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.3)';
      c.beginPath();
      c.roundRect(px + 3, py + 2, s - 6, (s - 2) / 3, r * 0.6);
      c.fill();
    },
  },
  pixel: {
    colors: [null, '#3ab7d8', '#e8c30f', '#a040c0', '#4caf50', '#d84343', '#3f51b5', '#e58f24'],
    block(c, px, py, s, color) {
      c.fillStyle = color;
      c.fillRect(px + 1, py + 1, s - 2, s - 2);
      const u = Math.max(2, Math.floor(s / 10));
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(px + 1, py + 1, s - 2, u);          // borde superior claro
      c.fillRect(px + 1, py + 1, u, s - 2);          // borde izquierdo claro
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(px + 1, py + s - 1 - u, s - 2, u);  // borde inferior oscuro
      c.fillRect(px + s - 1 - u, py + 1, u, s - 2);  // borde derecho oscuro
      c.fillStyle = 'rgba(0,0,0,0.12)';              // textura de puntos
      for (let i = u * 2; i < s - u * 2; i += u * 2)
        for (let j = u * 2; j < s - u * 2; j += u * 2)
          c.fillRect(px + i, py + j, u, u);
    },
  },
};

const LINE_SCORES = [0, 100, 300, 500, 800];

const RECORDS_KEY = 'tetris-records';
const MAX_RECORDS = 5;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const pauseMenu = document.getElementById('pause-menu');
const resumeBtn = document.getElementById('resume-btn');
const menuRestartBtn = document.getElementById('menu-restart-btn');
const toggleControlsBtn = document.getElementById('toggle-controls-btn');
const menuControls = document.getElementById('menu-controls');
const startLevelSelect = document.getElementById('start-level');
const startOverlay = document.getElementById('start-overlay');
const startRecords = document.getElementById('start-records');
const startBtn = document.getElementById('start-btn');
const overlayRecords = document.getElementById('overlay-records');
const nameEntry = document.getElementById('name-entry');
const nameInput = document.getElementById('name-input');
const saveScoreBtn = document.getElementById('save-score-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, skin;
let startLevel = 1, baseLevel = 1;
// Combo: nº de fijados consecutivos que limpian >=1 línea; se reinicia cuando un fijado no limpia nada.
let comboGame, maxComboGame;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    comboGame++;
    if (comboGame > maxComboGame) maxComboGame = comboGame;
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.max(baseLevel, Math.floor(lines / 10) + 1);
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  } else {
    comboGame = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const sk = SKINS[skin];
  context.globalAlpha = alpha ?? 1;
  sk.block(context, x * size, y * size, size, sk.colors[colorIndex]);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = SKINS[skin].grid || getComputedStyle(document.documentElement).getPropertyValue('--grid').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (SKINS[skin].bg) { ctx.fillStyle = SKINS[skin].bg; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (SKINS[skin].bg) { nextCtx.fillStyle = SKINS[skin].bg; nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height); }
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.hidden = false;
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  pauseMenu.hidden = true;
  restartBtn.hidden = false;

  const records = loadRecords();
  if (maxComboGame > records.bestCombo) records.bestCombo = maxComboGame;
  if (lines > records.maxLines) records.maxLines = lines;
  saveRecords(records);

  const last = records.scores[records.scores.length - 1];
  const qualifies = score > 0 && (records.scores.length < MAX_RECORDS || score > last.score);
  if (qualifies) {
    nameEntry.classList.remove('hidden');
    overlayRecords.classList.add('hidden');
    nameInput.value = '';
    nameInput.focus();
  } else {
    nameEntry.classList.add('hidden');
    renderRecords(overlayRecords, -1);
    overlayRecords.classList.remove('hidden');
  }
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (paused) {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.hidden = true;
    restartBtn.hidden = true;
    menuControls.hidden = true;
    toggleControlsBtn.textContent = 'Ver controles';
    pauseMenu.hidden = false;
    overlay.classList.remove('hidden');
  } else {
    overlay.classList.add('hidden');
    if (document.activeElement) document.activeElement.blur(); // evita que Space active un botón del menú al volver
    lastTime = performance.now();
    loop(lastTime);
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (!gameOver) animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  baseLevel = startLevel; // nivel inicial fijado para esta partida
  level = baseLevel;
  paused = false;
  gameOver = false;
  comboGame = 0;
  maxComboGame = 0;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  nameEntry.classList.add('hidden');
  overlayRecords.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT') return; // deja las teclas a los selectores (skin, nivel)
  if (!current) return; // aún en la pantalla de inicio: el juego no ha arrancado
  // No alternar la pausa si el foco está en un control del menú (p.ej. Esc cerrando el selector)
  if ((e.code === 'KeyP' || e.code === 'Escape') && !pauseMenu.contains(document.activeElement)) {
    togglePause();
    return;
  }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

// Menú de pausa
resumeBtn.addEventListener('click', togglePause);
menuRestartBtn.addEventListener('click', () => { init(); menuRestartBtn.blur(); });
toggleControlsBtn.addEventListener('click', () => {
  menuControls.hidden = !menuControls.hidden;
  toggleControlsBtn.textContent = menuControls.hidden ? 'Ver controles' : 'Ocultar controles';
});

try {
  const saved = parseInt(localStorage.getItem('startLevel'), 10);
  if (saved >= 1 && saved <= 15) startLevel = saved;
} catch (e) { /* almacenamiento no disponible */ }

for (let i = 1; i <= 15; i++) {
  const opt = document.createElement('option');
  opt.value = i;
  opt.textContent = i;
  startLevelSelect.appendChild(opt);
}
startLevelSelect.value = startLevel;
startLevelSelect.addEventListener('change', () => {
  startLevel = parseInt(startLevelSelect.value, 10) || 1;
  try { localStorage.setItem('startLevel', startLevel); } catch (e) { /* almacenamiento no disponible */ }
});

// ---- Tabla de records (localStorage) ----
function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (data && Array.isArray(data.scores)) {
      const scores = data.scores
        .filter(e => e && typeof e.score === 'number')
        .map(e => ({ name: String(e.name ?? 'ANÓNIMO'), score: e.score }));
      return { scores, bestCombo: data.bestCombo || 0, maxLines: data.maxLines || 0 };
    }
  } catch (e) { /* almacenamiento no disponible o datos corruptos */ }
  return { scores: [], bestCombo: 0, maxLines: 0 };
}

function saveRecords(data) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(data)); } catch (e) { /* almacenamiento no disponible */ }
}

function resetRecords() {
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* almacenamiento no disponible */ }
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function renderRecords(container, highlightIndex) {
  const records = loadRecords();
  const rows = [];
  for (let i = 0; i < MAX_RECORDS; i++) {
    const r = records.scores[i];
    const cls = 'record-row' + (i === highlightIndex ? ' highlight' : '') + (r ? '' : ' empty');
    const name = r ? escapeHtml(r.name) : '—';
    const pts = r ? r.score.toLocaleString() : '—';
    rows.push(`<li class="${cls}"><span class="record-rank">${i + 1}</span><span class="record-name">${name}</span><span class="record-score">${pts}</span></li>`);
  }
  container.innerHTML =
    `<p class="records-title">MEJORES PUNTUACIONES</p>` +
    `<ol class="records-list">${rows.join('')}</ol>` +
    `<p class="records-stats">Mejor combo: ${records.bestCombo} · Líneas máx.: ${records.maxLines}</p>` +
    `<button class="reset-records" type="button">Resetear records</button>`;
  container.querySelector('.reset-records').onclick = () => {
    resetRecords();
    renderRecords(container, -1);
  };
}

function submitScore() {
  const records = loadRecords();
  const entry = { name: (nameInput.value.trim() || 'ANÓNIMO').slice(0, 12), score };
  records.scores.push(entry);
  records.scores.sort((a, b) => b.score - a.score);
  records.scores = records.scores.slice(0, MAX_RECORDS);
  saveRecords(records);
  nameEntry.classList.add('hidden');
  renderRecords(overlayRecords, records.scores.indexOf(entry));
  overlayRecords.classList.remove('hidden');
}

function showStartScreen() {
  renderRecords(startRecords, -1);
  startOverlay.classList.remove('hidden');
}

saveScoreBtn.addEventListener('click', submitScore);
nameInput.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'NumpadEnter') submitScore(); });
startBtn.addEventListener('click', () => {
  startOverlay.classList.add('hidden');
  init();
});

// Tema claro/oscuro
const themeToggle = document.getElementById('theme-toggle');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', theme === 'light');
  try { localStorage.setItem('theme', theme); } catch (e) { /* almacenamiento no disponible */ }
  if (current) draw(); // repinta la cuadrícula (también estando en pausa)
}

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space active el botón durante la partida
});

themeToggle.setAttribute('aria-checked', document.documentElement.dataset.theme === 'light');
// Skins visuales (independiente del tema claro/oscuro)
const skinSelect = document.getElementById('skin-select');

try { skin = localStorage.getItem('skin'); } catch (e) { /* almacenamiento no disponible */ }
if (!SKINS[skin]) skin = 'retro';
skinSelect.value = skin;

skinSelect.addEventListener('change', () => {
  skin = SKINS[skinSelect.value] ? skinSelect.value : 'retro';
  try { localStorage.setItem('skin', skin); } catch (e) { /* almacenamiento no disponible */ }
  if (current) { draw(); drawNext(); } // repinta al instante si hay partida en curso
  skinSelect.blur(); // devuelve el foco al juego
});

showStartScreen();
