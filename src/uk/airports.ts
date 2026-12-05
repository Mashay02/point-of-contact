// The UK's airports and the domestic routes between them, for the head-to-head map. People
// who fly carry it from one airport's catchment to the airport where they land, and it
// starts there. Positions are the airports' own; passengers are rough yearly figures for each
// route, both ways together, rounded from the CAA's pre-2020 domestic route tables (in
// thousands). They set how many flights a day each route has, not exact timetables.

export interface Airport { code: string; name: string; lat: number; lon: number }

export const AIRPORTS: Airport[] = [
  { code: 'LHR', name: 'Heathrow', lat: 51.470, lon: -0.454 },
  { code: 'LGW', name: 'Gatwick', lat: 51.153, lon: -0.182 },
  { code: 'STN', name: 'Stansted', lat: 51.885, lon: 0.235 },
  { code: 'LTN', name: 'Luton', lat: 51.875, lon: -0.368 },
  { code: 'LCY', name: 'London City', lat: 51.505, lon: 0.055 },
  { code: 'MAN', name: 'Manchester', lat: 53.354, lon: -2.275 },
  { code: 'BHX', name: 'Birmingham', lat: 52.454, lon: -1.748 },
  { code: 'BRS', name: 'Bristol', lat: 51.383, lon: -2.719 },
  { code: 'EDI', name: 'Edinburgh', lat: 55.950, lon: -3.373 },
  { code: 'GLA', name: 'Glasgow', lat: 55.872, lon: -4.433 },
  { code: 'ABZ', name: 'Aberdeen', lat: 57.202, lon: -2.198 },
  { code: 'INV', name: 'Inverness', lat: 57.542, lon: -4.048 },
  { code: 'BFS', name: 'Belfast International', lat: 54.658, lon: -6.216 },
  { code: 'BHD', name: 'Belfast City', lat: 54.618, lon: -5.873 },
  { code: 'LDY', name: 'City of Derry', lat: 55.043, lon: -7.161 },
  { code: 'NCL', name: 'Newcastle', lat: 55.037, lon: -1.692 },
  { code: 'LPL', name: 'Liverpool', lat: 53.334, lon: -2.850 },
  { code: 'EMA', name: 'East Midlands', lat: 52.831, lon: -1.328 },
  { code: 'LBA', name: 'Leeds Bradford', lat: 53.866, lon: -1.661 },
  { code: 'SOU', name: 'Southampton', lat: 50.950, lon: -1.357 },
  { code: 'EXT', name: 'Exeter', lat: 50.734, lon: -3.414 },
  { code: 'CWL', name: 'Cardiff', lat: 51.397, lon: -3.343 },
  { code: 'NQY', name: 'Newquay', lat: 50.441, lon: -5.006 },
  { code: 'NWI', name: 'Norwich', lat: 52.676, lon: 1.283 },
  { code: 'DND', name: 'Dundee', lat: 56.452, lon: -3.026 },
  { code: 'SYY', name: 'Stornoway', lat: 58.216, lon: -6.331 },
  { code: 'KOI', name: 'Kirkwall', lat: 58.958, lon: -2.905 },
  { code: 'LSI', name: 'Sumburgh', lat: 59.879, lon: -1.296 },
];

/** [from, to, thousands of passengers a year, both ways]. */
export const ROUTES: [string, string, number][] = [
  ['LHR', 'EDI', 1250], ['LHR', 'GLA', 900], ['LHR', 'ABZ', 500], ['LHR', 'BHD', 700], ['LHR', 'MAN', 550], ['LHR', 'NCL', 400], ['LHR', 'INV', 150],
  ['LGW', 'EDI', 600], ['LGW', 'GLA', 500], ['LGW', 'BFS', 800], ['LGW', 'INV', 150], ['LGW', 'NQY', 100], ['LGW', 'ABZ', 100],
  ['STN', 'EDI', 600], ['STN', 'GLA', 400], ['STN', 'BFS', 350], ['STN', 'ABZ', 100],
  ['LTN', 'EDI', 500], ['LTN', 'GLA', 450], ['LTN', 'BFS', 550], ['LTN', 'INV', 100], ['LTN', 'ABZ', 100],
  ['LCY', 'EDI', 350], ['LCY', 'GLA', 100], ['LCY', 'BHD', 100], ['LCY', 'DND', 20],
  ['BRS', 'EDI', 400], ['BRS', 'GLA', 350], ['BRS', 'BFS', 400], ['BRS', 'NCL', 100], ['BRS', 'INV', 80], ['BRS', 'ABZ', 50],
  ['BHX', 'EDI', 350], ['BHX', 'GLA', 200], ['BHX', 'BHD', 200], ['BHX', 'ABZ', 100],
  ['MAN', 'ABZ', 150], ['MAN', 'BHD', 200], ['MAN', 'EDI', 50], ['MAN', 'GLA', 50], ['MAN', 'SOU', 100], ['MAN', 'NQY', 50],
  ['LPL', 'BFS', 400], ['LPL', 'LDY', 30],
  ['NCL', 'BFS', 150], ['NCL', 'ABZ', 50], ['NCL', 'SOU', 100],
  ['SOU', 'EDI', 200], ['SOU', 'GLA', 150], ['SOU', 'BHD', 200],
  ['EMA', 'EDI', 100], ['EMA', 'BFS', 150], ['EMA', 'GLA', 50],
  ['LBA', 'BFS', 100],
  ['EXT', 'EDI', 100], ['EXT', 'GLA', 80], ['EXT', 'BHD', 80], ['EXT', 'NCL', 50], ['EXT', 'MAN', 50],
  ['CWL', 'EDI', 50], ['CWL', 'GLA', 50], ['CWL', 'BFS', 50],
  ['NWI', 'ABZ', 50], ['NWI', 'EDI', 30],
  ['BFS', 'EDI', 250], ['BFS', 'GLA', 100], ['BHD', 'EDI', 150], ['BHD', 'GLA', 100], ['BHD', 'ABZ', 30], ['LDY', 'GLA', 20], ['LDY', 'EDI', 20],
  ['ABZ', 'LSI', 200], ['ABZ', 'KOI', 100], ['EDI', 'KOI', 50], ['EDI', 'LSI', 50], ['GLA', 'SYY', 100], ['INV', 'SYY', 50],
  ['GLA', 'KOI', 50], ['INV', 'KOI', 50], ['INV', 'LSI', 30],
];

/** The map's kilometres (as tools/uk/build-uk.mjs projects them). */
export const kmOf = (lat: number, lon: number): [number, number] => [(lon + 3) * 111.32 * Math.cos((54.5 * Math.PI) / 180), (lat - 54.5) * 110.57];

export interface Route {
  a: number; b: number;
  /** Flights a day each way, and seats on each. */
  perDay: number; seats: number;
  /** Hours in the air. */
  hours: number;
  /** Departure times (hours into the day), the same each way. */
  times: number[];
}

/** The routes with their schedules: flights between 6am and 10pm, evenly spread. */
export function routes(): Route[] {
  const at = new Map(AIRPORTS.map((a, i) => [a.code, i]));
  return ROUTES.map(([from, to, k]) => {
    const a = at.get(from)!, b = at.get(to)!;
    const [ax, ay] = kmOf(AIRPORTS[a].lat, AIRPORTS[a].lon), [bx, by] = kmOf(AIRPORTS[b].lat, AIRPORTS[b].lon);
    const each = (k * 1000) / 365 / 2; // passengers a day each way
    const perDay = Math.max(1, Math.round(each / 120));
    // Offset each route a little so they don't all leave on the hour.
    const off = ((a * 7 + b * 13) % 10) / 10;
    const times = Array.from({ length: perDay }, (_, n) => 6 + ((n + 0.5) * 16) / perDay + off * (16 / perDay) * 0.5 - (16 / perDay) * 0.25);
    return { a, b, perDay, seats: Math.round(each / perDay), hours: 0.55 + Math.hypot(bx - ax, by - ay) / 720, times };
  });
}
