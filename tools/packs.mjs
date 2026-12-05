// Map packs the tools know how to build. bbox = [south, west, north, east].
export const PACKS = {
  'london-angel': {
    name: 'Angel, Islington',
    region: 'London',
    // About 1.1 km x 1.3 km around Angel: terraces, shops, pubs, schools, the canal.
    bbox: [51.5285, -0.1135, 51.5390, -0.0950],
  },
  'london-central': {
    name: 'Central London',
    region: 'London',
    // Roughly zone 1: Kensington to Whitechapel, King's Cross to Elephant & Castle (about 9.7 x 5.6 km).
    bbox: [51.485, -0.205, 51.535, -0.065],
    // Downloaded in tiles: one request this size times out.
    tiles: [4, 3],
    // Simulated people. Real zone 1 has far more; this keeps the game smooth.
    people: 20000,
  },
};
