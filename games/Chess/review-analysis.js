import { legalMoves, playMove, isAttacked } from './server.js';

const VALUES = { P: 100, N: 320, B: 335, R: 500, Q: 900, K: 20000 };
const analysisCache = new Map();
const BOOK_LINES = [
  ['e2e4','e7e5','g1f3','b8c6','f1b5'],
  ['e2e4','e7e5','g1f3','b8c6','f1c4'],
  ['e2e4','c7c5','g1f3','d7d6','d2d4'],
  ['e2e4','c7c5','b1c3'],
  ['e2e4','e7e6','d2d4','d7d5','b1c3'],
  ['e2e4','e7e6','d2d4','d7d5','b1d2'],
  ['e2e4','c7c6','d2d4','d7d5'],
  ['d2d4','d7d5','c2c4','e7e6','b1c3'],
  ['d2d4','d7d5','c2c4','c7c6'],
  ['d2d4','g8f6','c2c4','g7g6','b1c3'],
  ['d2d4','g8f6','c2c4','e7e6'],
  ['c2c4','e7e5','b1c3','g8f6'],
  ['g1f3','d7d5','d2d4'],
  ['e2e4','e7e5','f2f4']
];

const sq = index => String.fromCharCode(97 + (index & 7)) + (8 - (index >> 3));
const moveKey = move => sq(move.from) + sq(move.to) + (move.promotion ? move.promotion.toLowerCase() : '');
const other = color => color === 'w' ? 'b' : 'w';
const BOOK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5c3.2-.8 6.1-.2 9 1.7v12c-2.9-1.9-5.8-2.5-9-1.7zM21 5.5c-3.2-.8-6.1-.2-9 1.7v12c2.9-1.9 5.8-2.5 9-1.7z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
const THUMBS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4V10zm2 0 5-7c1.6 0 2.6 1.1 2 2.8L15 9h4c1.5 0 2.4 1.3 1.9 2.7l-2.3 7A2 2 0 0 1 16.7 20H9z" fill="#fff"/></svg>';

function cacheResult(key, result) {
  if (analysisCache.size > 1800) analysisCache.clear();
  analysisCache.set(key, result);
  return result;
}

function isBook(history, ply) {
  return BOOK_LINES.some(line => line.length > ply && history.slice(0, ply + 1).every((move, i) => moveKey(move) === line[i]));
}

function evaluate(state, side) {
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const piece = state.board[i];
    if (!piece) continue;
    const color = piece[0], type = piece[1], row = i >> 3, col = i & 7;
    const sign = color === side ? 1 : -1;
    let value = VALUES[type] || 0;
    const center = 3.5 - (Math.abs(3.5 - row) + Math.abs(3.5 - col)) / 2;
    if (type === 'P') value += (color === 'w' ? 6 - row : row - 1) * 7;
    if (type === 'N') value += center * 13;
    if (type === 'B') value += center * 7;
    score += sign * value;
    if (type !== 'K' && isAttacked(state, i, other(color))) {
      const defended = isAttacked(state, i, color);
      const risk = value * (defended ? 0.13 : 0.48);
      score -= sign * risk;
    }
  }
  const ownKing = state.board.indexOf(side + 'K'), enemyKing = state.board.indexOf(other(side) + 'K');
  if (ownKing >= 0 && isAttacked(state, ownKing, other(side))) score -= 90;
  if (enemyKing >= 0 && isAttacked(state, enemyKing, side)) score += 90;
  return score;
}

function allLegalMoves(state) {
  const moves = [];
  for (let from = 0; from < 64; from++) {
    if (state.board[from]?.[0] !== state.turn) continue;
    for (const move of legalMoves(state, from)) moves.push({ ...move, from });
  }
  return moves;
}

export function classifyMove(history, positions, ply) {
  const move = history?.[ply], before = positions?.[ply], after = positions?.[ply + 1];
  if (!move || !before || !after) return null;
  if (isBook(history, ply)) return { cls: 'book', icon: BOOK_ICON, title: 'Book' };
  const cacheKey = before.board.join(',') + '|' + before.turn + '|' + JSON.stringify(before.castling) + '|' + before.ep + '|' + moveKey(move);
  if (analysisCache.has(cacheKey)) return analysisCache.get(cacheKey);

  const side = move.color || before.turn;
  const candidates = allLegalMoves(before);
  let best = -Infinity, secondBest = -Infinity;
  for (const candidate of candidates) {
    const next = playMove(before, candidate.from, candidate.to, candidate.promotion || 'Q');
    if (!next) continue;
    const score = evaluate(next, side);
    if (score > best) { secondBest = best; best = score; }
    else if (score > secondBest) secondBest = score;
  }
  if (!Number.isFinite(best)) return cacheResult(cacheKey, { cls: 'best', icon: '★', title: 'Best' });
  const actual = evaluate(after, side);
  const loss = Math.max(0, best - actual);
  if (best >= 300 && loss >= 90) return cacheResult(cacheKey, { cls: 'miss', icon: '×', title: 'Miss' });

  const movedPiece = before.board[move.from];
  const capturedValue = before.board[move.to] ? VALUES[before.board[move.to][1]] || 0 : 0;
  const movedValue = movedPiece ? VALUES[movedPiece[1]] || 0 : 0;
  const enemyKing = after.board.indexOf(other(side) + 'K');
  const givesCheck = enemyKing >= 0 && isAttacked(after, enemyKing, side);
  const movedPieceEnPrise = movedPiece && movedPiece[1] !== 'P' && movedValue >= 300 &&
    isAttacked(after, move.to, other(side)) && !isAttacked(after, move.to, side);
  const competitivePosition = Math.abs(evaluate(before, side)) <= 250;
  if (competitivePosition && loss <= 28 && movedValue > capturedValue && (movedPieceEnPrise || (givesCheck && movedValue >= 500))) {
    return cacheResult(cacheKey, { cls: 'brilliant', icon: '!!', title: 'Brilliant' });
  }
  if (loss > 18 && loss <= 35 && best - secondBest >= 80) return cacheResult(cacheKey, { cls: 'great', icon: '!', title: 'Great' });
  if (loss <= 18) return cacheResult(cacheKey, { cls: 'best', icon: '★', title: 'Best' });
  if (loss <= 45) return cacheResult(cacheKey, { cls: 'excellent', icon: THUMBS_ICON, title: 'Excellent' });
  if (loss <= 95) return cacheResult(cacheKey, { cls: 'good', icon: '✓', title: 'Good' });
  if (loss <= 165) return cacheResult(cacheKey, { cls: 'inaccuracy', icon: '?!', title: 'Inaccuracy' });
  if (loss <= 300) return cacheResult(cacheKey, { cls: 'mistake', icon: '?', title: 'Mistake' });
  return cacheResult(cacheKey, { cls: 'blunder', icon: '??', title: 'Blunder' });
}
