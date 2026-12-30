/**
 * Lightweight Wave Function Collapse (WFC) style procedural city tile generator
 * using socket constraints (North/East/South/West road connectivity) to build
 * varied natural expansion neighborhoods without copy-paste grid repetition.
 */

export type WfcTileKind = 'cross' | 'straight_ns' | 'straight_ew' | 'corner_ne' | 'corner_nw' | 'plaza' | 'block';

export interface WfcTileDef {
  kind: WfcTileKind;
  // 1 = road edge, 0 = building/sidewalk edge
  sockets: [number, number, number, number]; // [N, E, S, W]
  weight: number;
}

const TILE_DEFS: WfcTileDef[] = [
  { kind: 'block', sockets: [0, 0, 0, 0], weight: 2.2 },
  { kind: 'plaza', sockets: [0, 0, 0, 0], weight: 0.7 },
  { kind: 'straight_ns', sockets: [1, 0, 1, 0], weight: 1.5 },
  { kind: 'straight_ew', sockets: [0, 1, 0, 1], weight: 1.5 },
  { kind: 'corner_ne', sockets: [1, 1, 0, 0], weight: 1.0 },
  { kind: 'corner_nw', sockets: [1, 0, 0, 1], weight: 1.0 },
  { kind: 'cross', sockets: [1, 1, 1, 1], weight: 0.9 },
];

export interface WfcCellResult {
  gx: number;
  gz: number;
  kind: WfcTileKind;
  variantSeed: number;
}

/**
 * Collapses a (cols x rows) grid deterministically using minimum-entropy
 * selection and socket-compatibility propagation.
 */
export function generateWfcCityGrid(cols: number, rows: number, seed = 4077): WfcCellResult[] {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const count = cols * rows;
  const options: WfcTileDef[][] = Array.from({ length: count }, () => [...TILE_DEFS]);
  const collapsed = new Array<WfcTileDef | null>(count).fill(null);

  const propagate = (startIdx: number) => {
    const stack = [startIdx];
    while (stack.length > 0) {
      const idx = stack.pop()!;
      const cx = idx % cols;
      const cz = Math.floor(idx / cols);
      const validSrc = collapsed[idx] ? [collapsed[idx]!] : options[idx];
      if (validSrc.length === 0) continue;

      const dirs: [number, number, number, number][] = [
        [0, -1, 0, 2], // N -> neighbor S
        [1, 0, 1, 3],  // E -> neighbor W
        [0, 1, 2, 0],  // S -> neighbor N
        [-1, 0, 3, 1], // W -> neighbor E
      ];

      for (const [dx, dz, myEdge, oppEdge] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
        const nIdx = nz * cols + nx;
        if (collapsed[nIdx]) continue;

        const allowed = new Set<number>();
        for (const t of validSrc) allowed.add(t.sockets[myEdge]);

        const prevLen = options[nIdx].length;
        const filtered = options[nIdx].filter((cand) => allowed.has(cand.sockets[oppEdge]));
        if (filtered.length > 0 && filtered.length < prevLen) {
          options[nIdx] = filtered;
          stack.push(nIdx);
        }
      }
    }
  };

  // Seed eastern border cells so streets link naturally back toward downtown road edges
  for (let gz = 0; gz < rows; gz++) {
    const idx = gz * cols + (cols - 1);
    const linkRow = gz === 1 || gz === 2;
    options[idx] = linkRow
      ? TILE_DEFS.filter((t) => t.sockets[1] === 1)
      : TILE_DEFS.filter((t) => t.sockets[1] === 0);
    propagate(idx);
  }

  for (let iter = 0; iter < count; iter++) {
    let bestIdx = -1;
    let bestEnt = 999;
    for (let i = 0; i < count; i++) {
      if (collapsed[i]) continue;
      const ent = options[i].length + rand() * 0.05;
      if (ent < bestEnt) {
        bestEnt = ent;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const pool = options[bestIdx].length > 0 ? options[bestIdx] : [TILE_DEFS[0]];
    const totalW = pool.reduce((acc, t) => acc + t.weight, 0);
    let pick = rand() * totalW;
    let chosen = pool[0];
    for (const cand of pool) {
      pick -= cand.weight;
      if (pick <= 0) {
        chosen = cand;
        break;
      }
    }
    collapsed[bestIdx] = chosen;
    options[bestIdx] = [chosen];
    propagate(bestIdx);
  }

  return collapsed.map((tile, idx) => ({
    gx: idx % cols,
    gz: Math.floor(idx / cols),
    kind: tile ? tile.kind : 'block',
    variantSeed: Math.floor(rand() * 10000),
  }));
}
