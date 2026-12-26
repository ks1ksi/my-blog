/**
 * A pixel cross-section of Teheran-ro at Yeoksam: office towers above the
 * street, line 2 below it. Everything becomes paths at build time.
 */
type Rect = readonly [x: number, y: number, w: number, h?: number];
type Mode = "day" | "night";
type Layer = { color: string; d: string; mode?: Mode };

const GROUND = 62;
const toPath = (rects: readonly Rect[]) =>
  rects.map(([x, y, w, h = 1]) => `M${x} ${y}h${w}v${h}h-${w}z`).join("");
const paint = (color: string, rects: readonly Rect[], mode?: Mode): Layer => ({
  color,
  d: toPath(rects),
  mode,
});
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const glyph = (x: number, y: number, rows: string[]): Rect[] =>
  rows.flatMap((row, dy) =>
    [...row].flatMap((cell, dx): Rect[] =>
      cell === "#" ? [[x + dx, y + dy, 1]] : [],
    ),
  );

const sky: Layer[] = [
  paint(
    "sun",
    [
      [45, 9, 8],
      [42, 10, 14],
      [40, 11, 18, 2],
      [39, 13, 20, 2],
      [38, 15, 22, 8],
      [39, 23, 20, 2],
      [40, 25, 18, 2],
      [42, 27, 14],
      [45, 28, 8],
    ],
    "day",
  ),
  paint(
    "lit",
    [
      [35, 19, 12],
      [50, 14, 13],
    ],
    "day",
  ),
  paint(
    "cloud",
    [
      [8, 24, 22, 3],
      [12, 22, 12, 2],
      [66, 14, 18, 2],
      [70, 12, 9, 2],
      [206, 12, 22, 2],
      [211, 10, 11, 2],
    ],
    "day",
  ),
  // Two birds.
  paint(
    "ink",
    [
      [88, 10, 2],
      [90, 11, 1],
      [91, 10, 2],
      [80, 16, 2],
      [82, 17, 1],
      [83, 16, 2],
    ],
    "day",
  ),
  // A crescent and stars.
  paint(
    "lamp",
    [
      [46, 8, 6],
      [43, 9, 5],
      [41, 10, 5, 2],
      [40, 12, 4, 2],
      [39, 14, 4, 7],
      [40, 21, 4, 2],
      [41, 23, 6, 2],
      [43, 25, 12],
      [46, 26, 7],
      [53, 23, 3, 2],
      [20, 14, 1],
      [72, 10, 1],
      [84, 22, 1],
      [150, 8, 1],
      [210, 10, 1],
      [224, 24, 1],
      [28, 30, 1],
      [66, 28, 1],
    ],
    "night",
  ),
];

// x, width, height
const silhouettes = (rows: readonly (readonly [number, number, number])[]) =>
  rows.map(([x, w, h]): Rect => [x, GROUND - h, w, h]);
const distance: Layer[] = [
  paint(
    "far",
    silhouettes([
      [8, 14, 16],
      [20, 12, 24],
      [34, 14, 20],
      [50, 10, 30],
      [62, 14, 26],
      [78, 12, 34],
      [92, 12, 30],
      [134, 14, 38],
      [150, 10, 30],
      [164, 14, 34],
      [202, 12, 30],
      [214, 12, 22],
      [224, 10, 14],
    ]),
  ),
  paint(
    "back",
    silhouettes([
      [12, 10, 13],
      [26, 10, 19],
      [42, 9, 23],
      [56, 10, 21],
      [70, 9, 27],
      [88, 10, 25],
      [130, 9, 29],
      [142, 9, 24],
      [176, 8, 28],
      [200, 8, 24],
      [210, 10, 18],
      [220, 9, 11],
    ]),
  ),
];

/** Offices burn more lights at night. The pattern is fixed, not random. */
const windows = (
  panes: readonly { rect: Rect; seed: number }[],
  glass: string,
): Layer[] => [
  paint(
    glass,
    panes.map(({ rect }) => rect),
  ),
  paint(
    "lit",
    panes.filter(({ seed }) => seed % 7 < 1).map(({ rect }) => rect),
    "day",
  ),
  paint(
    "lit",
    panes.filter(({ seed }) => seed % 7 < 3).map(({ rect }) => rect),
    "night",
  ),
];

function office(
  x: number,
  w: number,
  h: number,
  tone: "slate" | "mist",
  seed: number,
  penthouse = false,
): Layer[] {
  const top = GROUND - h;
  const panes = range(Math.ceil((h - 7) / 3)).flatMap((row) =>
    range(Math.ceil((w - 4) / 2)).map((col) => ({
      rect: [x + 1 + col * 2, top + 2 + row * 3, 1, 2] as Rect,
      seed: col * 7 + row * 5 + seed * 3 + col * row * 2 + (row % 3) * col,
    })),
  );
  const shade: Rect[] = [[x + w - 2, top + 1, 2, h - 1]];
  if (penthouse) shade.push([x + 2, top - 2, w - 7, 2]);
  return [
    paint(tone, [[x, top, w - 2, h]]),
    paint(`${tone}-shade`, shade),
    ...windows(panes, "window"),
    paint("stone", [[x, GROUND - 3, w, 3]]),
    paint("ink", [[x + Math.floor(w / 2) - 1, GROUND - 2, 2, 2]]),
  ];
}

/** Gangnam Finance Center: the tallest, glass over stone, a falling roofline. */
function financeCenter(): Layer[] {
  const [x, w, top] = [99, 30, 6];
  const roof = (i: number) =>
    top + (i < 12 ? 0 : Math.round((i - 12) ** 1.75 / 22));
  const columns = (from: number, to: number) =>
    range(to - from).map((i): Rect => {
      const y = roof(from + i);
      return [x + from + i, y, 1, GROUND - y];
    });
  const panes = range(16).flatMap((row) =>
    range(12).flatMap((col) => {
      const y = top + 3 + row * 3;
      return y > roof(col * 2 + 1) + 1 && y < GROUND - 7
        ? [
            {
              rect: [x + 1 + col * 2, y, 1, 2] as Rect,
              seed: col * 6 + row * 7 + col * row * 2,
            },
          ]
        : [];
    }),
  );
  return [
    paint("tower", columns(0, w - 5)),
    paint("tower-shade", columns(w - 5, w)),
    ...windows(panes, "fin"),
    paint("tower-shade", [[x + 11, top + 2, 1, GROUND - top - 8]]),
    paint("stone", [[x - 1, GROUND - 7, w + 2, 7]]),
    paint("ink", [
      ...range(6).map((i): Rect => [x + 2 + i * 5, GROUND - 5, 2, 5]),
      [x + 4, top - 4, 1, 4],
    ]),
    paint("signal", [[x + 4, top - 5, 1]]),
  ];
}

/** Centerfield: twin towers behind vertical fins. */
function centerfield(x: number, h: number): Layer[] {
  const top = GROUND - h;
  const w = 14;
  const panes = range(8).flatMap((row) =>
    range(7).map((col) => ({
      rect: [x + 1 + col * 2, top + 3 + row * 4, 1, 2] as Rect,
      seed: col * col * 3 + row * row * 5 + col * row + row + x,
    })),
  );
  return [
    paint("glass", [[x, top, w, h]]),
    paint("glass-shade", [[x + w, top + 2, 3, h - 2]]),
    paint(
      "fin",
      range(7).map((i): Rect => [x + i * 2, top, 1, h - 5]),
    ),
    ...windows(panes, "glass"),
    paint("glass-shade", [
      [x, top + 13, w],
      [x, top + 26, w],
    ]),
    paint("window", [[x, GROUND - 5, w, 5]]),
    paint("ink", [[x + 5, GROUND - 3, 3, 3]]),
  ];
}

const trees = [9, 30, 46, 60, 94, 130, 147, 189, 204, 228];
const street: Layer[] = [
  paint(
    "pine",
    trees.flatMap((x): Rect[] => [
      [x + 1, GROUND - 8, 4, 1],
      [x, GROUND - 7, 6, 4],
      [x + 1, GROUND - 3, 4],
    ]),
  ),
  paint(
    "leaf",
    trees.flatMap((x): Rect[] => [
      [x + 1, GROUND - 7, 3, 2],
      [x + 1, GROUND - 5, 2],
    ]),
  ),
  paint(
    "ink",
    trees.map((x): Rect => [x + 2, GROUND - 2, 2, 2]),
  ),
  paint("walk", [[4, GROUND, 232, 2]]),
  paint("road", [[4, GROUND + 2, 232, 2]]),
  // A blue bus and an orange taxi.
  paint("bus", [
    [66, GROUND - 6, 18, 6],
    [67, GROUND - 7, 16],
  ]),
  paint("signal", [
    [136, GROUND - 2, 11, 3],
    [138, GROUND - 4, 6, 2],
  ]),
  paint("window", [
    ...range(4).map((i): Rect => [68 + i * 4, GROUND - 5, 3, 2]),
    [139, GROUND - 4, 2, 2],
    [142, GROUND - 4, 2, 2],
  ]),
  paint("ink", [
    [68, GROUND, 3, 2],
    [79, GROUND, 3, 2],
    [137, GROUND + 1, 2],
    [144, GROUND + 1, 2],
  ]),
];

const station: Layer[] = [
  paint("soil", [
    [4, 66, 232, 26],
    [8, 92, 224, 4],
    [16, 96, 208, 2],
  ]),
  paint("edge", [[4, 68, 232, 27]]),
  paint("tunnel", [[4, 69, 232, 25]]),
  paint("tile", [
    ...range(12).map((i): Rect => [4 + i * 20, 69, 1, 25]),
    [4, 77, 232],
  ]),
  paint(
    "column",
    [24, 64, 164, 204].map((x): Rect => [x, 69, 4, 25]),
  ),
  paint(
    "lamp",
    [36, 76, 144, 184].map((x): Rect => [x, 69, 12]),
  ),
  // The line 2 roundel and the station name.
  paint("sign", [[96, 69, 48, 10]]),
  paint("line", [
    [100, 70, 6, 8],
    [99, 71, 8, 6],
  ]),
  paint(
    "white",
    glyph(101, 71, ["###.", "...#", "..#.", ".#..", "#...", "####"]),
  ),
  paint("text", [
    ...glyph(114, 70, [
      ".##....#",
      "#..#.###",
      "#..#...#",
      "#..#.###",
      ".##....#",
      ".#######",
      ".......#",
      ".......#",
    ]),
    ...glyph(126, 70, [
      "..#...#.",
      "..#...#.",
      ".#.#..##",
      "#...#.#.",
      "......#.",
      ".######.",
      ".#....#.",
      ".######.",
    ]),
  ]),
];

const cars = range(5).map((i) => 22 + i * 35);
const eachCar = (draw: (x: number) => Rect[]) => cars.flatMap(draw);
const train: Layer[] = [
  paint("train-shade", [
    ...eachCar((x) => [
      [x + 6, 80, 8],
      [x + 20, 80, 8],
      [x + 34, 83, 1, 8],
    ]),
  ]),
  paint("train", [
    ...eachCar((x) => [
      [x, 82, 34, 10],
      [x + 1, 81, 32],
    ]),
    [197, 81, 8, 11],
    [205, 83, 2, 9],
    [207, 86, 1, 6],
  ]),
  // Doors, then the sill.
  paint("train-shade", [
    ...eachCar((x) => [
      [x + 7, 82, 6, 10],
      [x + 21, 82, 6, 10],
      [x, 91, 34],
    ]),
    [197, 91, 11],
  ]),
  paint("train-window", [
    ...eachCar((x) => [
      [x + 2, 83, 4, 4],
      [x + 14, 83, 6, 4],
      [x + 28, 83, 4, 4],
      [x + 8, 83, 1, 4],
      [x + 11, 83, 1, 4],
      [x + 22, 83, 1, 4],
      [x + 25, 83, 1, 4],
    ]),
  ]),
  paint("windshield", [
    [200, 83, 5, 4],
    [205, 84, 1, 3],
  ]),
  paint("line", [...eachCar((x) => [[x, 88, 34, 2]]), [197, 88, 11, 2]]),
  paint("lamp", [[206, 90, 2]]),
  paint("rail", [
    ...eachCar((x) => [
      [x + 3, 92, 7],
      [x + 24, 92, 7],
    ]),
    [198, 92, 6],
  ]),
];

/** The next train waits one lap behind, out of sight. */
export const LAP = 240;
export const TUNNEL = { x: 4, y: 69, width: 232, height: 24 };
export const cityLayers: Layer[] = [
  ...sky,
  ...distance,
  ...office(17, 12, 22, "mist", 1, true),
  ...office(33, 13, 29, "slate", 2),
  ...office(49, 11, 18, "mist", 3, true),
  ...office(63, 13, 34, "mist", 4, true),
  ...office(80, 13, 26, "slate", 5),
  ...financeCenter(),
  ...office(134, 12, 27, "slate", 6, true),
  ...centerfield(150, 41),
  ...centerfield(171, 40),
  ...office(192, 12, 31, "slate", 7, true),
  ...office(207, 12, 21, "mist", 8),
  ...office(221, 9, 14, "slate", 9),
  ...street,
  ...station,
];
export const trainLayers = train;
export const railLayers: Layer[] = [paint("rail", [[4, 93, 232]])];
