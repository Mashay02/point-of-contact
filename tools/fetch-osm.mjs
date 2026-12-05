// Downloads one map area from OpenStreetMap (via the Overpass API) into data/raw/<pack>.json.
// This is a one-off developer step: the game itself never talks to OSM's servers.
// Usage: node tools/fetch-osm.mjs [packId]
import { mkdir, writeFile } from 'node:fs/promises';
import { PACKS } from './packs.mjs';

const id = process.argv[2] ?? 'london-angel';
const pack = PACKS[id];
if (!pack) throw new Error(`Unknown pack "${id}". Known: ${Object.keys(PACKS).join(', ')}`);

const query = (bb) => `
[out:json][timeout:180];
(
  way["building"](${bb});
  relation["building"](${bb});
  way["highway"](${bb});
  way["leisure"~"park|garden|playground|pitch"](${bb});
  way["landuse"~"grass|recreation_ground"](${bb});
  way["natural"="water"](${bb});
  way["waterway"~"canal|river"](${bb});
  node["amenity"](${bb});
  node["shop"](${bb});
  way["amenity"](${bb});
  way["shop"](${bb});
);
out geom;
`;

const url = 'https://overpass-api.de/api/interpreter';
const [S, W, N, E] = pack.bbox;
const [tx, ty] = pack.tiles ?? [1, 1];
const byKey = new Map();
for (let j = 0; j < ty; j++) {
  for (let i = 0; i < tx; i++) {
    const s = S + ((N - S) * j) / ty, n = S + ((N - S) * (j + 1)) / ty;
    const w = W + ((E - W) * i) / tx, e = W + ((E - W) * (i + 1)) / tx;
    const bb = `${s},${w},${n},${e}`;
    for (let attempt = 1; ; attempt++) {
      console.log(`Fetching ${id} tile ${j * tx + i + 1}/${tx * ty} (${bb})${attempt > 1 ? `, attempt ${attempt}` : ''}…`);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'point-of-contact-dev/0.1' },
        body: 'data=' + encodeURIComponent(query(bb)),
      });
      if (res.ok) {
        const json = await res.json();
        // Ways crossing tile edges appear in both tiles: keep one copy.
        for (const el of json.elements) byKey.set(`${el.type}/${el.id}`, el);
        break;
      }
      if (attempt >= 4) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
      await new Promise((r) => setTimeout(r, 15000 * attempt)); // be polite to the public server
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}
await mkdir('data/raw', { recursive: true });
const elements = [...byKey.values()];
await writeFile(`data/raw/${id}.json`, JSON.stringify({ elements }));
console.log(`Saved data/raw/${id}.json with ${elements.length} elements.`);
