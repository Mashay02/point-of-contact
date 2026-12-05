// Downloads the big water shapes for a map pack into data/raw/<pack>.water.json: rivers and
// lakes that OpenStreetMap stores as multipolygon relations (the Thames, the Serpentine,
// docks), which the main download does not include. Each relation comes with the full
// geometry of its member ways; build-mappack.mjs joins them into outlines and cuts them
// to the map.
// Usage: node tools/fetch-water.mjs [packId]
import { mkdir, writeFile } from 'node:fs/promises';
import { PACKS } from './packs.mjs';

const id = process.argv[2] ?? 'london-central';
const pack = PACKS[id];
if (!pack) throw new Error(`Unknown pack "${id}"`);
const [s, w, n, e] = pack.bbox;
const bb = `${s},${w},${n},${e}`;
const query = `
[out:json][timeout:300];
(
  relation["natural"="water"](${bb});
  relation["waterway"="riverbank"](${bb});
  relation["water"](${bb});
);
out geom;
`;

let res;
for (let attempt = 1; ; attempt++) {
  console.log(`Fetching water relations for ${id}${attempt > 1 ? ` (attempt ${attempt})` : ''}…`);
  res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'point-of-contact-dev/0.1' },
    body: 'data=' + encodeURIComponent(query),
  });
  if (res.ok) break;
  // The public server asks busy clients to back off and retry, doubling the wait each time.
  if (attempt >= 6 || ![429, 502, 503, 504].includes(res.status)) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
  const wait = 10000 * 2 ** (attempt - 1);
  console.log(`  server busy (${res.status}), waiting ${wait / 1000} s`);
  await new Promise((r) => setTimeout(r, wait));
}
const json = await res.json();
await mkdir('data/raw', { recursive: true });
await writeFile(`data/raw/${id}.water.json`, JSON.stringify(json));
const names = json.elements.map((r) => r.tags?.name).filter(Boolean);
console.log(`Saved ${json.elements.length} water relations: ${[...new Set(names)].slice(0, 12).join(', ')}`);
