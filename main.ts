// A Kociemba two-phase Rubik's cube solver (Node 22, standard library only).
//
// Reads /input/<id>/cube.txt (54 facelets, Kociemba order U R F D L B, faces read row by row
// from outside the cube) and writes a half-turn-metric solution to /output/<id>/solution.txt.
// The search is bounded by node counts, never by the clock, so two runs answer byte for byte
// the same: the grader executes every entry twice and compares.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------------------------------------------------------------- cubie model
// corners URF UFL ULB UBR DFR DLF DBL DRB; edges UR UF UL UB DR DF DL DB FR FL BL BR
type Cubie = { cp: number[]; co: number[]; ep: number[]; eo: number[] };

const solvedCube = (): Cubie => ({
  cp: [0, 1, 2, 3, 4, 5, 6, 7],
  co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
});

// The six quarter face turns: where each cubie comes from, and the orientation it adds.
const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

function multiply(a: Cubie, b: Cubie): Cubie {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[i] = a.cp[b.cp[i]];
    co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[i] = a.ep[b.ep[i]];
    eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
  }
  return { cp, co, ep, eo };
}

const MOVE_NAMES: string[] = [];
const MOVES: Cubie[] = [];
for (let f = 0; f < 6; f++) {
  let cur: Cubie = BASIC[f];
  for (let k = 1; k <= 3; k++) {
    MOVES.push(cur);
    MOVE_NAMES.push('URFDLB'[f] + (k === 1 ? '' : k === 2 ? '2' : "'"));
    if (k < 3) cur = multiply(cur, BASIC[f]);
  }
}

// ---------------------------------------------------------------- facelets
const FACES = 'URFDLB';
const fi = (face: string, n: number) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fi('U', 9), fi('R', 1), fi('F', 3)], [fi('U', 7), fi('F', 1), fi('L', 3)],
  [fi('U', 1), fi('L', 1), fi('B', 3)], [fi('U', 3), fi('B', 1), fi('R', 3)],
  [fi('D', 3), fi('F', 9), fi('R', 7)], [fi('D', 1), fi('L', 9), fi('F', 7)],
  [fi('D', 7), fi('B', 9), fi('L', 7)], [fi('D', 9), fi('R', 9), fi('B', 7)],
];
const EDGE_FACELET = [
  [fi('U', 6), fi('R', 2)], [fi('U', 8), fi('F', 2)], [fi('U', 4), fi('L', 2)], [fi('U', 2), fi('B', 2)],
  [fi('D', 6), fi('R', 8)], [fi('D', 2), fi('F', 8)], [fi('D', 4), fi('L', 8)], [fi('D', 8), fi('B', 8)],
  [fi('F', 6), fi('R', 4)], [fi('F', 4), fi('L', 6)], [fi('B', 6), fi('L', 4)], [fi('B', 4), fi('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

function parseFacelets(s: string): Cubie {
  const c = solvedCube();
  for (let i = 0; i < 8; i++) {
    const col = CORNER_FACELET[i].map((p) => s[p]);
    let ori = 0;
    for (let k = 0; k < 3; k++) if (col[k] === 'U' || col[k] === 'D') ori = k;
    const name = col[ori] + col[(ori + 1) % 3] + col[(ori + 2) % 3];
    const idx = CORNER_COLOR.indexOf(name);
    if (idx < 0) throw new Error(`bad corner ${name} at ${i}`);
    c.cp[i] = idx;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const col = EDGE_FACELET[i].map((p) => s[p]);
    const a = EDGE_COLOR.indexOf(col[0] + col[1]);
    if (a >= 0) { c.ep[i] = a; c.eo[i] = 0; continue; }
    const b = EDGE_COLOR.indexOf(col[1] + col[0]);
    if (b < 0) throw new Error(`bad edge ${col.join('')} at ${i}`);
    c.ep[i] = b; c.eo[i] = 1;
  }
  return c;
}

// ---------------------------------------------------------------- coordinates
const twistOf = (c: Cubie) => { let t = 0; for (let i = 6; i >= 0; i--) t = t * 3 + c.co[i]; return t; };
const flipOf = (c: Cubie) => { let f = 0; for (let i = 10; i >= 0; i--) f = f * 2 + c.eo[i]; return f; };

function permRank(perm: number[], n: number): number {
  let idx = 0;
  for (let i = 0; i < n - 1; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (perm[j] < perm[i]) smaller++;
    idx = idx * (n - i) + smaller;
  }
  return idx;
}

const SLICE_EDGES = [8, 9, 10, 11];
function nCr(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  let v = 1;
  for (let i = 0; i < r; i++) v = (v * (n - i)) / (i + 1);
  return Math.round(v);
}
function comboRank(pos: number[]): number {
  let r = 0, prev = -1;
  for (let k = 0; k < 4; k++) {
    for (let p = prev + 1; p < pos[k]; p++) r += nCr(11 - p, 3 - k);
    prev = pos[k];
  }
  return r;
}
const sliceOf = (c: Cubie) => {
  const pos: number[] = [];
  for (let i = 0; i < 12; i++) if (SLICE_EDGES.includes(c.ep[i])) pos.push(i);
  return comboRank(pos);
};
const cornerPermOf = (c: Cubie) => permRank(c.cp, 8);
const udEdgePermOf = (c: Cubie) => permRank(c.ep.slice(0, 8), 8);
const slicePermOf = (c: Cubie) => permRank(c.ep.slice(8, 12).map((e) => e - 8), 4);

// ---------------------------------------------------------------- tables
function representatives(key: (c: Cubie) => number, size: number, moves: number[], allowPartial = false): Cubie[] {
  const reps: (Cubie | null)[] = new Array(size).fill(null);
  const start = solvedCube();
  const first = key(start);
  reps[first] = start;
  let frontier: Cubie[] = [start];
  let found = 1;
  while (frontier.length) {
    const next: Cubie[] = [];
    for (const c of frontier) {
      for (const m of moves) {
        const d = multiply(c, MOVES[m]);
        const k = key(d);
        if (reps[k] === null) { reps[k] = d; next.push(d); found++; }
      }
    }
    frontier = next;
  }
  if (!allowPartial && found !== size) throw new Error(`coordinate covers ${found} of ${size}`);
  return reps as Cubie[];
}

function moveTable(reps: Cubie[], moves: number[], key: (c: Cubie) => number): Int32Array {
  const t = new Int32Array(reps.length * moves.length).fill(-1);
  for (let i = 0; i < reps.length; i++) {
    const rep = reps[i];
    if (!rep) continue; // a value no phase-2 sequence reaches, so the search never stands on it
    for (let m = 0; m < moves.length; m++) t[i * moves.length + m] = key(multiply(rep, MOVES[moves[m]]));
  }
  return t;
}

function prune2(rows: number, cols: number, rowMove: Int32Array, colMove: Int32Array, nm: number, start: number): Uint8Array {
  const table = new Uint8Array(rows * cols).fill(255);
  const q = new Int32Array(rows * cols);
  let head = 0, tail = 0;
  table[start] = 0; q[tail++] = start;
  while (head < tail) {
    const cur = q[head++];
    const r = (cur / cols) | 0, c = cur % cols, d = table[cur];
    for (let m = 0; m < nm; m++) {
      const nr = rowMove[r * nm + m], nc = colMove[c * nm + m];
      if (nr < 0 || nc < 0) continue; // a value no phase-2 sequence reaches
      const next = nr * cols + nc;
      if (table[next] === 255) { table[next] = d + 1; q[tail++] = next; }
    }
  }
  return table;
}

const ALL18 = Array.from({ length: 18 }, (_, i) => i);
// U D, R L, F B are opposite pairs: a move and its opposite commute.
const OPPOSITE = [3, 4, 5, 0, 1, 2, 6];
// Phase 2 keeps the corners oriented, the edges oriented and the slice edges in the slice, so
// only U, D at any amount and the four half turns of R, F, L and B are legal: MOVE indices below.
const PHASE2 = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16]; // U U2 U' D D2 D' R2 F2 L2 B2
const NM2 = PHASE2.length;

const twistMove = moveTable(representatives(twistOf, 2187, ALL18), ALL18, twistOf);
const flipMove = moveTable(representatives(flipOf, 2048, ALL18), ALL18, flipOf);
const sliceMove = moveTable(representatives(sliceOf, 495, ALL18), ALL18, sliceOf);
const cpMove = moveTable(representatives(cornerPermOf, 40320, PHASE2), PHASE2, cornerPermOf);
const epMove = moveTable(representatives(udEdgePermOf, 40320, PHASE2), PHASE2, udEdgePermOf);
const spMove = moveTable(representatives(slicePermOf, 24, PHASE2, true), PHASE2, slicePermOf);

const SLICE_SOLVED = sliceOf(solvedCube());
const pruneTwSlice = prune2(2187, 495, twistMove, sliceMove, 18, 0 * 495 + SLICE_SOLVED);
const pruneFlSlice = prune2(2048, 495, flipMove, sliceMove, 18, 0 * 495 + SLICE_SOLVED);
const pruneCpSlice = prune2(40320, 24, cpMove, spMove, NM2, 0 * 24 + 0);
const pruneEpSlice = prune2(40320, 24, epMove, spMove, NM2, 0 * 24 + 0);

// ---------------------------------------------------------------- search
let nodes = 0;
let nodeCap = 0;
class Cutoff extends Error {}

// The shortest phase-2 answer for one state, searched to maxLen: the first depth that answers is
// the shortest, so the walk below is an iterative deepening over the phase-2 length alone.
function phase2Exact(c: Cubie, maxLen: number): number[] | null {
  const cp0 = cornerPermOf(c), ep0 = udEdgePermOf(c), sp0 = slicePermOf(c);
  const h0 = Math.max(pruneCpSlice[cp0 * 24 + sp0], pruneEpSlice[ep0 * 24 + sp0]);
  const out: number[] = [];
  for (let limit = h0; limit <= maxLen; limit++) {
    const dfs = (cp: number, ep: number, sp: number, depth: number, lastFace: number): boolean => {
      if (++nodes > nodeCap) throw new Cutoff('cap');
      const h = Math.max(pruneCpSlice[cp * 24 + sp], pruneEpSlice[ep * 24 + sp]);
      if (h === 0) return true;
      if (h > limit - depth) return false;
      for (let m = 0; m < NM2; m++) {
        const mv = PHASE2[m];
        const f = (mv / 3) | 0;
        if (f === lastFace) continue;
        if (OPPOSITE[lastFace] === f && f < lastFace) continue;
        const ncp = cpMove[cp * NM2 + m], nep = epMove[ep * NM2 + m], nsp = spMove[sp * NM2 + m];
        if (ncp < 0 || nep < 0 || nsp < 0) continue;
        out.push(mv);
        if (dfs(ncp, nep, nsp, depth + 1, f)) return true;
        out.pop();
      }
      return false;
    };
    out.length = 0;
    try {
      if (dfs(cp0, ep0, sp0, 0, -1)) return out.slice();
    } catch (e) { if (!(e instanceof Cutoff)) throw e; return null; }
  }
  return null;
}

// Two-phase: walk the phase-1 tree to a fixed depth at a time, and at every state inside the
// phase-1 group solve phase 2 exactly, keeping the shortest answer found overall. Deeper phase-1
// paths are only explored while they can still beat the best answer.
// The first phase-1 leaf at exactly this depth, so one answer can always be produced cheaply:
// no instance may be left unanswered, since an unanswered one ranks below every scored entry.
function firstG1(cube: Cubie, d1: number): { path: number[]; cube: Cubie } | null {
  const path: number[] = [];
  const dfs = (c: Cubie, tw: number, fl: number, sl: number, depth: number, lastFace: number): Cubie | null => {
    const h = Math.max(pruneTwSlice[tw * 495 + sl], pruneFlSlice[fl * 495 + sl]);
    if (h === 0 && depth === d1) return c;
    if (depth === d1 || h > d1 - depth) return null;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (f === lastFace) continue;
      if (OPPOSITE[lastFace] === f && f < lastFace) continue;
      path.push(m);
      const hit = dfs(
        multiply(c, MOVES[m]),
        twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m],
        depth + 1, f,
      );
      if (hit) return hit;
      path.pop();
    }
    return null;
  };
  const hit = dfs(cube, twistOf(cube), flipOf(cube), sliceOf(cube), 0, -1);
  return hit ? { path: path.slice(), cube: hit } : null;
}

function solve(cube: Cubie): string {
  let bestPath: number[] | null = null;
  let bestLen = 27; // the longest a solution is allowed to be here
  nodes = 0;
  nodeCap = 8_000_000;
  const path1: number[] = [];

  // First, one sure answer of any length: a phase-1 leaf, then the shortest phase 2 under 18 moves.
  for (let d1 = 0; d1 <= 12; d1++) {
    const leaf = firstG1(cube, d1);
    if (!leaf) continue;
    const sub = phase2Exact(leaf.cube, 18);
    if (sub) { bestLen = d1 + sub.length; bestPath = [...leaf.path, ...sub]; break; }
  }
  nodes = 0;

  for (let d1 = 0; d1 <= 11 && d1 < bestLen - 1; d1++) {
    const walk = (c: Cubie, tw: number, fl: number, sl: number, depth: number, lastFace: number): void => {
      if (++nodes > nodeCap) throw new Cutoff('cap');
      const h = Math.max(pruneTwSlice[tw * 495 + sl], pruneFlSlice[fl * 495 + sl]);
      if (h === 0 && depth === d1) {
        const room = Math.min(18, bestLen - d1 - 1);
        if (room >= 0) {
          const sub = phase2Exact(c, room);
          if (sub && d1 + sub.length < bestLen) {
            bestLen = d1 + sub.length;
            bestPath = [...path1, ...sub];
          }
        }
        return;
      }
      if (depth === d1 || h > d1 - depth) return;
      for (let m = 0; m < 18; m++) {
        const f = (m / 3) | 0;
        if (f === lastFace) continue;
        // two opposite faces commute, so only one of their two orders is searched
        if (OPPOSITE[lastFace] === f && f < lastFace) continue;
        path1.push(m);
        walk(
          multiply(c, MOVES[m]),
          twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m],
          depth + 1, f,
        );
        path1.pop();
      }
    };
    try {
      walk(cube, twistOf(cube), flipOf(cube), sliceOf(cube), 0, -1);
    } catch (e) {
      if (!(e instanceof Cutoff)) throw e;
      break;
    }
  }
  return bestPath ? bestPath.map((m) => MOVE_NAMES[m]).join(' ') : '';
}

// ---------------------------------------------------------------- main
const ids = readdirSync(INPUT).sort();

for (const id of ids) {
  const text = readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim();
  const cube = parseFacelets(text);
  const answer = solve(cube);
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), answer + '\n');
  console.error(`${id}: ${answer ? answer.split(' ').length : 0} moves`);
}
