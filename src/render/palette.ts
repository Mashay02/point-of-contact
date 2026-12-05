// The 3D scene's colours: Ryan's dark city, lifted from near-black navy to a deep blue-grey
// so the streets, water and parks read apart, with the red trails still the brightest thing
// on screen. Every colour the map and the dots use lives here.
export const PALETTE = {
  background: 0x131b27,
  ground: 0x161f2c,
  roadMajor: 0x2a3546,
  roadStreet: 0x232d3c,
  roadService: 0x1e2734,
  roadPath: 0x1c2531,
  park: 0x1d3a2e,
  water: 0x134a57,
  buildingTop: 0x4a5c7a,
  buildingSide: 0x232d3e,
  buildingEdge: 0x5b6e90,
  /** How dark wall bottoms get (1 = not at all). */
  wallFoot: 0.5,

  infection: 0xff4d3d,
  infectionCore: 0xff6a4d,
  heading: 0xffb03d,

  // People
  moving: 0xd3ddec,
  inside: 0x7b8aa4,
  carrier: 0xff4d3d,
  carrierInside: 0xe0392b,
  ill: 0xff9a3d,
  /** Found by tracers and isolating: the vaccine blue. */
  isolated: 0x3d8bff,
  /** Ring round the selected person. */
  selected: 0xffffff,
} as const;
