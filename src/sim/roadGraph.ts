import type { MapPack } from '../data/mapPack';

// A walkable network built from the map pack's roads and paths, with A* routing.
// Coordinates are map metres (x east, y north).

export class RoadGraph {
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  /** CSR adjacency: neighbours of node n are adj[off[n]..off[n+1]). */
  private readonly off: Int32Array;
  private readonly adj: Int32Array;
  private readonly cost: Float32Array;
  /** Undirected edge id for each adjacency entry (both directions share one id). */
  private readonly eid: Int32Array;
  /** End nodes of each undirected edge: [a0, b0, a1, b1, ...]. */
  readonly edgeNodes: Int32Array;
  /** Nodes in the largest connected piece of the network; everything snaps to these. */
  readonly inMain: Uint8Array;
  /** Nodes where roads leave the map: commuters go "away" through these. */
  readonly exits: number[] = [];
  private readonly grid = new Map<number, number[]>();
  private static readonly CELL = 40;

  // A* scratch space, reused between searches.
  private readonly g: Float32Array;
  private readonly from: Int32Array;
  private readonly stamp: Uint32Array;
  private readonly closed: Uint32Array;
  private search = 0;
  private readonly cache = new Map<number, Int32Array>();
  /** A*'s open list: a binary heap of node ids by priority, kept and reused between searches. */
  private heapIds = new Int32Array(1024);
  private heapPr = new Float64Array(1024);

  // The junction graph that A* searches: a street's in-between points (bends, kerb lines) only
  // ever lead on to the next point, so each run of them between two junctions becomes one link.
  // On central London that cuts the network searched from about 190k points to a fraction.
  /** For every node: its chain id if it is an in-between point, else -1. */
  private readonly chainOf: Int32Array;
  /** Its position along that chain. */
  private readonly chainPos: Int32Array;
  /** Chains: nodes (start junction .. end junction) in chainNodes[chainOff[c]..chainOff[c+1]). */
  private readonly chainOff: Int32Array;
  private readonly chainNodes: Int32Array;
  /** Cost from the chain's start to each of its nodes, parallel to chainNodes. */
  private readonly chainCum: Float32Array;
  /** Junction graph CSR (indexed by node id; only junctions have links). */
  private readonly jOff: Int32Array;
  private readonly jAdj: Int32Array;
  private readonly jCost: Float32Array;
  /** Chain behind each link, +1, negated when walked end to start. */
  private readonly jChain: Int32Array;
  private readonly viaChain: Int32Array;

  constructor(pack: MapPack) {
    const ids = new Map<string, number>();
    const xs: number[] = [], ys: number[] = [];
    const edges: number[] = [];
    const node = (x: number, y: number) => {
      const k = `${Math.round(x * 2)},${Math.round(y * 2)}`;
      let id = ids.get(k);
      if (id === undefined) { id = xs.length; ids.set(k, id); xs.push(x); ys.push(y); }
      return id;
    };
    for (const r of pack.roads) {
      let prev = -1;
      for (let i = 0; i < r.pts.length; i += 2) {
        const n = node(r.pts[i], r.pts[i + 1]);
        if (prev >= 0 && prev !== n) edges.push(prev, n);
        prev = n;
      }
    }
    const N = xs.length;
    this.xs = Float32Array.from(xs);
    this.ys = Float32Array.from(ys);

    const deg = new Int32Array(N + 1);
    for (let i = 0; i < edges.length; i++) deg[edges[i]]++;
    this.off = new Int32Array(N + 1);
    for (let i = 0; i < N; i++) this.off[i + 1] = this.off[i] + deg[i];
    this.adj = new Int32Array(this.off[N]);
    this.cost = new Float32Array(this.off[N]);
    this.eid = new Int32Array(this.off[N]);
    this.edgeNodes = Int32Array.from(edges);
    const fill = this.off.slice(0, N);
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i], b = edges[i + 1], id = i >> 1;
      const d = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
      this.adj[fill[a]] = b; this.eid[fill[a]] = id; this.cost[fill[a]++] = d;
      this.adj[fill[b]] = a; this.eid[fill[b]] = id; this.cost[fill[b]++] = d;
    }

    // Largest connected component.
    const comp = new Int32Array(N).fill(-1);
    let best = -1, bestSize = 0;
    for (let s = 0, c = 0; s < N; s++) {
      if (comp[s] >= 0) continue;
      const stack = [s]; comp[s] = c; let size = 0;
      while (stack.length) {
        const n = stack.pop()!; size++;
        for (let e = this.off[n]; e < this.off[n + 1]; e++) {
          const m = this.adj[e];
          if (comp[m] < 0) { comp[m] = c; stack.push(m); }
        }
      }
      if (size > bestSize) { bestSize = size; best = c; }
      c++;
    }
    this.inMain = new Uint8Array(N);
    const { halfW, halfH } = pack.bounds;
    for (let n = 0; n < N; n++) {
      if (comp[n] !== best) continue;
      this.inMain[n] = 1;
      const cx = Math.floor(xs[n] / RoadGraph.CELL), cy = Math.floor(ys[n] / RoadGraph.CELL);
      const key = cx * 100003 + cy;
      let cell = this.grid.get(key);
      if (!cell) this.grid.set(key, (cell = []));
      cell.push(n);
      // A road end beyond the map edge is a way out of the patch.
      const outside = Math.abs(xs[n]) > halfW + 5 || Math.abs(ys[n]) > halfH + 5;
      if (outside && this.off[n + 1] - this.off[n] === 1) this.exits.push(n);
    }

    // Chains between junctions (any node that is not a plain two-way in-between point).
    const isJ = new Uint8Array(N);
    for (let n = 0; n < N; n++) isJ[n] = this.off[n + 1] - this.off[n] !== 2 ? 1 : 0;
    this.chainOf = new Int32Array(N).fill(-1);
    this.chainPos = new Int32Array(N);
    const cOff: number[] = [0], cNodes: number[] = [], cCum: number[] = [];
    const seenEdge = new Uint8Array(this.edgeCount);
    const walk = (start: number, e0: number) => {
      const c = cOff.length - 1;
      let prev = start, e = e0, cum = 0;
      cNodes.push(start); cCum.push(0);
      for (;;) {
        seenEdge[this.eid[e]] = 1;
        const n = this.adj[e];
        cum += this.cost[e];
        if (isJ[n] || n === start) { cNodes.push(n); cCum.push(cum); break; }
        this.chainOf[n] = c; this.chainPos[n] = cNodes.length - cOff[c];
        cNodes.push(n); cCum.push(cum);
        // Carry on through the other link of this in-between point.
        const o = this.off[n];
        e = this.adj[o] === prev && this.eid[o] === this.eid[e] ? o + 1 : o;
        prev = n;
      }
      cOff.push(cNodes.length);
    };
    for (let n = 0; n < N; n++) {
      if (!isJ[n]) continue;
      for (let e = this.off[n]; e < this.off[n + 1]; e++) if (!seenEdge[this.eid[e]]) walk(n, e);
    }
    // Rings of in-between points with no junction at all: make one point a junction.
    for (let n = 0; n < N; n++) {
      if (isJ[n] || this.chainOf[n] >= 0) continue;
      isJ[n] = 1;
      for (let e = this.off[n]; e < this.off[n + 1]; e++) if (!seenEdge[this.eid[e]]) walk(n, e);
    }
    this.chainOff = Int32Array.from(cOff);
    this.chainNodes = Int32Array.from(cNodes);
    this.chainCum = Float32Array.from(cCum);
    const C = cOff.length - 1;
    const jdeg = new Int32Array(N + 1);
    for (let c = 0; c < C; c++) { jdeg[cNodes[cOff[c]]]++; jdeg[cNodes[cOff[c + 1] - 1]]++; }
    this.jOff = new Int32Array(N + 1);
    for (let i = 0; i < N; i++) this.jOff[i + 1] = this.jOff[i] + jdeg[i];
    this.jAdj = new Int32Array(this.jOff[N]);
    this.jCost = new Float32Array(this.jOff[N]);
    this.jChain = new Int32Array(this.jOff[N]);
    const jf = this.jOff.slice(0, N);
    for (let c = 0; c < C; c++) {
      const s0 = cNodes[cOff[c]], s1 = cNodes[cOff[c + 1] - 1], len = cCum[cOff[c + 1] - 1];
      this.jAdj[jf[s0]] = s1; this.jCost[jf[s0]] = len; this.jChain[jf[s0]++] = c + 1;
      this.jAdj[jf[s1]] = s0; this.jCost[jf[s1]] = len; this.jChain[jf[s1]++] = -(c + 1);
    }

    this.g = new Float32Array(N);
    this.viaChain = new Int32Array(N);
    this.from = new Int32Array(N);
    this.stamp = new Uint32Array(N);
    this.closed = new Uint32Array(N);
  }

  get size() { return this.xs.length; }
  get edgeCount() { return this.edgeNodes.length >> 1; }

  /** Undirected edge id joining two neighbouring nodes, or -1. */
  edgeBetween(a: number, b: number): number {
    for (let e = this.off[a]; e < this.off[a + 1]; e++) if (this.adj[e] === b) return this.eid[e];
    return -1;
  }

  /** Nearest connected node to a point. */
  nearest(x: number, y: number): number {
    const C = RoadGraph.CELL;
    const cx = Math.floor(x / C), cy = Math.floor(y / C);
    let best = -1, bd = Infinity;
    // Grow square rings of cells until something is found, then check one ring further,
    // since a node in the next ring can be closer than one in a corner of this ring.
    let stopAt = 60;
    for (let r = 0; r <= stopAt; r++) {
      for (let i = cx - r; i <= cx + r; i++) {
        for (let j = cy - r; j <= cy + r; j++) {
          if (Math.max(Math.abs(i - cx), Math.abs(j - cy)) !== r) continue;
          const cell = this.grid.get(i * 100003 + j);
          if (!cell) continue;
          for (const n of cell) {
            const d = (this.xs[n] - x) ** 2 + (this.ys[n] - y) ** 2;
            if (d < bd) { bd = d; best = n; }
          }
        }
      }
      if (best >= 0 && stopAt === 60) stopAt = r + 1;
    }
    return best;
  }

  /**
   * Shortest route between two nodes as a list of node ids (a to b inclusive). Routes are
   * remembered, since most journeys are made again tomorrow; pass remember = false for
   * one-off journeys (a delivery round's next drop) so they do not crowd the others out.
   */
  route(a: number, b: number, remember = true): Int32Array {
    if (a === b) return Int32Array.of(a);
    const N = this.xs.length;
    const fwd = a < b;
    const key = fwd ? a * N + b : b * N + a;
    let path = this.cache.get(key);
    if (!path) {
      path = this.astar(fwd ? a : b, fwd ? b : a);
      if (remember) {
        if (this.cache.size > 200000) this.cache.clear();
        this.cache.set(key, path);
      }
    }
    return fwd ? path : path.slice().reverse();
  }

  /** Routes remembered so far. */
  get cachedRoutes() { return this.cache.size; }

  /** The nodes of chain c from position i to position j (either direction), inclusive. */
  private chainRun(c: number, i: number, j: number, out: number[]) {
    const o = this.chainOff[c];
    if (i <= j) for (let k = i; k <= j; k++) out.push(this.chainNodes[o + k]);
    else for (let k = i; k >= j; k--) out.push(this.chainNodes[o + k]);
  }

  /**
   * Weighted A* over the junction graph. A start or end part way along a chain joins the search
   * at both of that chain's end junctions; the route is then unrolled back into street points.
   */
  private astar(a: number, b: number): Int32Array {
    const s = ++this.search;
    const { xs, ys, g, from, stamp, closed, viaChain, chainOf, chainPos, chainOff, chainCum, chainNodes, jOff, jAdj, jCost, jChain } = this;
    const bx = xs[b], by = ys[b];
    // Weighted A*: leaning on the straight-line distance explores far fewer streets on a big map,
    // at the cost of routes a few percent longer than the very shortest (people do that too).
    const W = 1.6;
    let ids = this.heapIds, pr = this.heapPr, size = 0;
    const push = (n: number, cost: number) => {
      const dx = xs[n] - bx, dy = ys[n] - by;
      const p = cost + W * Math.sqrt(dx * dx + dy * dy);
      if (size === ids.length) {
        const ids2 = new Int32Array(size * 2), pr2 = new Float64Array(size * 2);
        ids2.set(ids); pr2.set(pr);
        this.heapIds = ids = ids2; this.heapPr = pr = pr2;
      }
      let i = size++;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (pr[up] <= p) break;
        ids[i] = ids[up]; pr[i] = pr[up]; i = up;
      }
      ids[i] = n; pr[i] = p;
    };
    const seed = (n: number, cost: number, via: number) => {
      if (stamp[n] === s && g[n] <= cost) return;
      stamp[n] = s; g[n] = cost; from[n] = -1; viaChain[n] = via;
      push(n, cost);
    };
    const ca = chainOf[a], cb = chainOf[b];
    if (ca < 0) seed(a, 0, 0);
    else {
      const o = chainOff[ca], i = chainPos[a], last = chainOff[ca + 1] - o - 1;
      seed(chainNodes[o], chainCum[o + i], -(ca + 1));
      seed(chainNodes[o + last], chainCum[o + last] - chainCum[o + i], ca + 1);
    }
    // Ways to finish: at b itself (a junction), or from either end of the chain b is on.
    let endA = b, extraA = 0, endB = -1, extraB = 0;
    if (cb >= 0) {
      const o = chainOff[cb], last = chainOff[cb + 1] - o - 1;
      endA = chainNodes[o]; extraA = chainCum[o + chainPos[b]];
      endB = chainNodes[o + last]; extraB = chainCum[o + last] - chainCum[o + chainPos[b]];
    }
    // bestEnd: the junction the route finishes through (-2: straight along one chain); bestSide: which end of b's chain.
    let best = Infinity, bestEnd = -1, bestSide = 0;
    if (ca >= 0 && ca === cb) { // same chain: straight along it
      const o = chainOff[ca];
      best = Math.abs(chainCum[o + chainPos[b]] - chainCum[o + chainPos[a]]); bestEnd = -2;
    }
    while (size) {
      if (pr[0] >= best) break;
      // Take the nearest-looking node off the heap.
      const n = ids[0];
      const lastId = ids[--size], lastP = pr[size];
      if (size) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= size) break;
          if (c + 1 < size && pr[c + 1] < pr[c]) c++;
          if (pr[c] >= lastP) break;
          ids[i] = ids[c]; pr[i] = pr[c]; i = c;
        }
        ids[i] = lastId; pr[i] = lastP;
      }
      if (closed[n] === s) continue;
      closed[n] = s;
      const gn = g[n];
      if (n === endA && gn + extraA < best) { best = gn + extraA; bestEnd = n; bestSide = 0; }
      if (n === endB && gn + extraB < best) { best = gn + extraB; bestEnd = n; bestSide = 1; }
      for (let e = jOff[n], end = jOff[n + 1]; e < end; e++) {
        const m = jAdj[e];
        const ng = gn + jCost[e];
        if (stamp[m] !== s || ng < g[m]) {
          stamp[m] = s; g[m] = ng; from[m] = n; viaChain[m] = jChain[e];
          push(m, ng);
        }
      }
    }
    if (bestEnd === -1) return Int32Array.of(a, b); // unreachable: go straight (should not happen in main component)
    const out: number[] = [];
    if (bestEnd === -2) { this.chainRun(ca, chainPos[a], chainPos[b], out); return Int32Array.from(out); }
    // Junctions from the end back to the start, with the chain used to reach each.
    const js: number[] = [];
    for (let n = bestEnd; ; n = from[n]) { js.push(n); if (from[n] === -1) break; }
    js.reverse();
    // From a along its chain to the first junction.
    const first = js[0];
    if (ca >= 0) {
      const v = viaChain[first]; // -(ca+1): reached the chain's start, (ca+1): its end
      const last = chainOff[ca + 1] - chainOff[ca] - 1;
      this.chainRun(ca, chainPos[a], v < 0 ? 0 : last, out);
    } else out.push(a);
    for (let k = 1; k < js.length; k++) {
      const v = viaChain[js[k]], c = Math.abs(v) - 1, last = chainOff[c + 1] - chainOff[c] - 1;
      out.pop();
      if (v > 0) this.chainRun(c, 0, last, out); else this.chainRun(c, last, 0, out);
    }
    if (cb >= 0) {
      const last = chainOff[cb + 1] - chainOff[cb] - 1;
      out.pop();
      this.chainRun(cb, bestSide === 0 ? 0 : last, chainPos[b], out);
    }
    return Int32Array.from(out);
  }
}

/** Binary min-heap of node ids by priority. */
export class MinHeap {
  private ids: number[] = [];
  private pr: number[] = [];
  get size() { return this.ids.length; }
  push(id: number, p: number) {
    const { ids, pr } = this;
    let i = ids.length;
    ids.push(id); pr.push(p);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (pr[up] <= p) break;
      ids[i] = ids[up]; pr[i] = pr[up]; i = up;
    }
    ids[i] = id; pr[i] = p;
  }
  peekPriority() { return this.pr[0]; }
  /** Raw contents, for saving: [id, priority] pairs in heap order. */
  entries(): [number, number][] { return this.ids.map((id, i) => [id, this.pr[i]]); }
  pop(): number {
    const { ids, pr } = this;
    const top = ids[0];
    const lastId = ids.pop()!, lastP = pr.pop()!;
    const n = ids.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && pr[c + 1] < pr[c]) c++;
        if (pr[c] >= lastP) break;
        ids[i] = ids[c]; pr[i] = pr[c]; i = c;
      }
      ids[i] = lastId; pr[i] = lastP;
    }
    return top;
  }
}
