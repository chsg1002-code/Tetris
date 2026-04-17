'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// Colors for each tetromino (index 0 = empty)
const COLORS = [
  null,
  '#00f5ff', // I - cyan
  '#f5d800', // O - yellow
  '#a000f0', // T - purple
  '#00d000', // S - green
  '#f00000', // Z - red
  '#0000f0', // J - blue
  '#f0a000', // L - orange
];

// Tetromino shapes (each rotation encoded as array of [row, col] offsets from pivot)
const SHAPES = [
  null,
  // I
  [
    [[0,-1],[0,0],[0,1],[0,2]],
    [[-1,0],[0,0],[1,0],[2,0]],
    [[0,-1],[0,0],[0,1],[0,2]],
    [[-1,0],[0,0],[1,0],[2,0]],
  ],
  // O
  [
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
  ],
  // T
  [
    [[0,-1],[0,0],[0,1],[-1,0]],
    [[-1,0],[0,0],[1,0],[0,1]],
    [[0,-1],[0,0],[0,1],[1,0]],
    [[-1,0],[0,0],[1,0],[0,-1]],
  ],
  // S
  [
    [[0,-1],[0,0],[-1,0],[-1,1]],
    [[-1,0],[0,0],[0,1],[1,1]],
    [[0,-1],[0,0],[-1,0],[-1,1]],
    [[-1,0],[0,0],[0,1],[1,1]],
  ],
  // Z
  [
    [[-1,-1],[-1,0],[0,0],[0,1]],
    [[1,0],[0,0],[0,1],[-1,1]],
    [[-1,-1],[-1,0],[0,0],[0,1]],
    [[1,0],[0,0],[0,1],[-1,1]],
  ],
  // J
  [
    [[0,-1],[0,0],[0,1],[-1,-1]],
    [[-1,0],[0,0],[1,0],[-1,1]],
    [[0,-1],[0,0],[0,1],[1,1]],
    [[-1,0],[0,0],[1,0],[1,-1]],
  ],
  // L
  [
    [[0,-1],[0,0],[0,1],[-1,1]],
    [[-1,0],[0,0],[1,0],[1,1]],
    [[0,-1],[0,0],[0,1],[1,-1]],
    [[-1,0],[0,0],[1,0],[-1,-1]],
  ],
];

// Score for clearing N lines at once
const LINE_SCORES = [0, 100, 300, 500, 800];

// ─── Canvas setup ────────────────────────────────────────────────────────────

const boardCanvas = document.getElementById('board');
const ctx = boardCanvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nCtx = nextCanvas.getContext('2d');

// ─── Game state ──────────────────────────────────────────────────────────────

let board, piece, nextType, score, level, lines, state, dropTimer, lastTime;

function initBoard() {
  board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function newPiece(type) {
  return {
    type,
    rot: 0,
    row: 1,
    col: Math.floor(COLS / 2),
  };
}

function spawnPiece() {
  piece = newPiece(nextType);
  nextType = randomType();
  if (collides(piece, 0, 0)) {
    state = 'over';
    showOverlay('GAME OVER', `최종 점수: ${score}`);
  }
}

function randomType() {
  return Math.floor(Math.random() * 7) + 1;
}

// ─── Collision ───────────────────────────────────────────────────────────────

function cells(p) {
  return SHAPES[p.type][p.rot].map(([dr, dc]) => [p.row + dr, p.col + dc]);
}

function collides(p, dRow, dCol, dRot = 0) {
  const rot = (p.rot + dRot + 4) % 4;
  const test = { type: p.type, rot, row: p.row + dRow, col: p.col + dCol };
  return cells(test).some(([r, c]) => r < 0 || r >= ROWS || c < 0 || c >= COLS || board[r][c]);
}

// ─── Movement ────────────────────────────────────────────────────────────────

function move(dCol) {
  if (!collides(piece, 0, dCol)) piece.col += dCol;
}

function rotate(dir) {
  const dRot = dir; // +1 or -1
  if (!collides(piece, 0, 0, dRot)) {
    piece.rot = (piece.rot + dRot + 4) % 4;
    return;
  }
  // Wall kick: try shifting ±1, ±2 columns
  for (const kick of [1, -1, 2, -2]) {
    if (!collides(piece, 0, kick, dRot)) {
      piece.col += kick;
      piece.rot = (piece.rot + dRot + 4) % 4;
      return;
    }
  }
}

function softDrop() {
  if (!collides(piece, 1, 0)) {
    piece.row++;
    score += 1;
    updateScore();
  } else {
    lock();
  }
}

function hardDrop() {
  let dropped = 0;
  while (!collides(piece, 1, 0)) {
    piece.row++;
    dropped++;
  }
  score += dropped * 2;
  updateScore();
  lock();
}

function ghostRow() {
  let gr = piece.row;
  while (!collides({ ...piece, row: gr + 1 }, 0, 0)) gr++;
  return gr;
}

function lock() {
  cells(piece).forEach(([r, c]) => { board[r][c] = piece.type; });
  clearLines();
  spawnPiece();
  dropTimer = 0;
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++; // re-check same row index
    }
  }
  if (cleared) {
    lines += cleared;
    score += LINE_SCORES[cleared] * level;
    level = Math.floor(lines / 10) + 1;
    updateScore();
  }
}

// ─── Drop interval ───────────────────────────────────────────────────────────

function dropInterval() {
  // Milliseconds per row drop, decreases with level
  return Math.max(100, 1000 - (level - 1) * 90);
}

// ─── Drawing ─────────────────────────────────────────────────────────────────

function drawBlock(context, r, c, color, alpha = 1) {
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.fillRect(c * BLOCK + 1, r * BLOCK + 1, BLOCK - 2, BLOCK - 2);

  // Highlight
  context.fillStyle = 'rgba(255,255,255,0.25)';
  context.fillRect(c * BLOCK + 1, r * BLOCK + 1, BLOCK - 2, 4);
  context.fillRect(c * BLOCK + 1, r * BLOCK + 1, 4, BLOCK - 2);

  // Shadow edge
  context.fillStyle = 'rgba(0,0,0,0.3)';
  context.fillRect(c * BLOCK + 1, r * BLOCK + BLOCK - 5, BLOCK - 2, 4);
  context.fillRect(c * BLOCK + BLOCK - 5, r * BLOCK + 1, 4, BLOCK - 2);

  context.globalAlpha = 1;
}

function drawBoard() {
  ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);

  // Grid lines
  ctx.strokeStyle = 'rgba(40,40,80,0.5)';
  ctx.lineWidth = 0.5;
  for (let r = 0; r <= ROWS; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * BLOCK); ctx.lineTo(COLS * BLOCK, r * BLOCK); ctx.stroke();
  }
  for (let c = 0; c <= COLS; c++) {
    ctx.beginPath(); ctx.moveTo(c * BLOCK, 0); ctx.lineTo(c * BLOCK, ROWS * BLOCK); ctx.stroke();
  }

  // Locked blocks
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c]) drawBlock(ctx, r, c, COLORS[board[r][c]]);
    }
  }

  if (state !== 'playing') return;

  // Ghost piece
  const gr = ghostRow();
  if (gr !== piece.row) {
    cells({ ...piece, row: gr }).forEach(([r, c]) => drawBlock(ctx, r, c, COLORS[piece.type], 0.2));
  }

  // Active piece
  cells(piece).forEach(([r, c]) => drawBlock(ctx, r, c, COLORS[piece.type]));
}

function drawNext() {
  nCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!nextType) return;

  const shape = SHAPES[nextType][0];
  const minR = Math.min(...shape.map(([r]) => r));
  const maxR = Math.max(...shape.map(([r]) => r));
  const minC = Math.min(...shape.map(([, c]) => c));
  const maxC = Math.max(...shape.map(([, c]) => c));
  const offR = Math.floor((4 - (maxR - minR + 1)) / 2) - minR;
  const offC = Math.floor((4 - (maxC - minC + 1)) / 2) - minC;

  shape.forEach(([r, c]) => drawBlock(nCtx, r + offR, c + offC, COLORS[nextType]));
}

// ─── Score display ───────────────────────────────────────────────────────────

function updateScore() {
  document.getElementById('score').textContent = score;
  document.getElementById('level').textContent = level;
  document.getElementById('lines').textContent = lines;
}

// ─── Overlay ─────────────────────────────────────────────────────────────────

function showOverlay(title, sub = '') {
  document.getElementById('overlay-title').textContent = title;
  document.getElementById('overlay-score').textContent = sub;
  document.getElementById('overlay-btn').textContent = title === 'GAME OVER' ? '다시 시작' : '시작';
  document.getElementById('overlay').classList.remove('hidden');
}

function hideOverlay() {
  document.getElementById('overlay').classList.add('hidden');
}

// ─── Game loop ───────────────────────────────────────────────────────────────

function startGame() {
  initBoard();
  score = 0;
  level = 1;
  lines = 0;
  dropTimer = 0;
  lastTime = null;
  nextType = randomType();
  spawnPiece();
  state = 'playing';
  updateScore();
  hideOverlay();
  requestAnimationFrame(loop);
}

function loop(timestamp) {
  if (state === 'over') { drawBoard(); drawNext(); return; }

  const dt = lastTime ? timestamp - lastTime : 0;
  lastTime = timestamp;

  if (state === 'playing') {
    dropTimer += dt;
    if (dropTimer >= dropInterval()) {
      dropTimer = 0;
      if (!collides(piece, 1, 0)) piece.row++;
      else lock();
    }
  }

  drawBoard();
  drawNext();
  requestAnimationFrame(loop);
}

// ─── Input ───────────────────────────────────────────────────────────────────

let softDropping = false;

document.addEventListener('keydown', e => {
  if (state === 'over') return;
  if (e.code === 'KeyP') {
    if (state === 'playing') { state = 'paused'; showOverlay('PAUSED'); }
    else if (state === 'paused') { state = 'playing'; hideOverlay(); lastTime = null; requestAnimationFrame(loop); }
    return;
  }
  if (state !== 'playing') return;

  switch (e.code) {
    case 'ArrowLeft':  e.preventDefault(); move(-1); break;
    case 'ArrowRight': e.preventDefault(); move(1);  break;
    case 'ArrowUp':    e.preventDefault(); rotate(1); break;
    case 'ArrowDown':
      e.preventDefault();
      if (!softDropping) { softDropping = true; softDrop(); }
      break;
    case 'Space':      e.preventDefault(); hardDrop(); break;
    case 'KeyZ':       rotate(-1); break;
  }
});

document.addEventListener('keyup', e => {
  if (e.code === 'ArrowDown') softDropping = false;
});

// Repeat keys for held arrows
const held = {};
let repeatTimer = null;

document.addEventListener('keydown', e => {
  if (!['ArrowLeft','ArrowRight','ArrowDown'].includes(e.code)) return;
  if (held[e.code]) return;
  held[e.code] = true;

  const repeat = () => {
    if (!held[e.code] || state !== 'playing') return;
    if (e.code === 'ArrowLeft')  move(-1);
    if (e.code === 'ArrowRight') move(1);
    if (e.code === 'ArrowDown')  softDrop();
    repeatTimer = setTimeout(repeat, 50);
  };
  repeatTimer = setTimeout(repeat, 170);
});

document.addEventListener('keyup', e => {
  held[e.code] = false;
  clearTimeout(repeatTimer);
});

document.getElementById('overlay-btn').addEventListener('click', startGame);

// ─── Boot ─────────────────────────────────────────────────────────────────────

initBoard();
state = 'idle';
nextType = randomType();
showOverlay('테트리스');
drawBoard();
drawNext();
