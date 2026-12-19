/** A small pixel illustration. Repeated details become paths at build time. */
const repeat = (count: number, draw: (index: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join("");
const block = (x: number, y: number, w: number, h = 1) =>
  `M${x} ${y}h${w}v${h}h-${w}z`;

// x, y, floors, columns. Building sides face away from the sun.
const blocks = [
  [19, 52, 4, 2],
  [28, 47, 6, 2],
  [40, 49, 5, 2],
  [54, 51, 4, 3],
  [69, 46, 6, 2],
  [77, 48, 5, 3],
  [89, 53, 4, 2],
  [102, 44, 6, 2],
  [111, 40, 8, 3],
  [121, 47, 6, 2],
  [138, 51, 4, 2],
  [146, 50, 4, 3],
  [159, 53, 3, 2],
  [177, 48, 5, 3],
  [188, 42, 7, 2],
  [201, 50, 4, 3],
  [212, 48, 5, 2],
];
const windows = (lit: boolean) =>
  blocks
    .map(([x, y, rows, cols], i) =>
      repeat(rows, (row) =>
        repeat(cols, (col) =>
          (x * row + col * 7 + row * 11 + i) % 5 < 2 === lit
            ? block(x + 1 + 2 * col, y + 2 + row * 2, 1)
            : "",
        ),
      ),
    )
    .join("");
const cars = (draw: (x: number) => string) =>
  repeat(4, (i) => draw(80 + 21 * i));
const arches = (draw: (x: number) => string) =>
  repeat(6, (i) => draw(24 + i * 32));

const night = {
  cloud: "#232f44",
  glow: "#ffe2a0",
  mist: "#223557",
  ridge: "#2c476d",
  tower: "#90b0df",
  distant: "#355a8a",
  wall: "#2c4770",
  shade: "#192d4d",
  lit: "#fac479",
  glass: "#4a6fa0",
  bank: "#233b62",
  leaf: "#367778",
  pine: "#265563",
  water: "#234b79",
  sunlight: "#f9c789",
  ripple: "#4c87bf",
  metal: "#7297cc",
  steel: "#1a3152",
  ink: "#0c1e3a",
  signal: "#ff9a5b",
  train: "#91aed5",
  "train-window": "#ffe7a5",
} as const;

type Layer = {
  color: keyof typeof night | "sun";
  d: string;
  mode?: "day" | "night";
};

const skyline: Layer[] = [
  // A pale sky with a low sun, or a crescent and stars.
  {
    color: "sun",
    mode: "day",
    d: "M66 11h10v1h3v2h3v2h2v3h2v3h1v10h-1v3h-2v3h-2v2h-3v2h-3v1H66v-1h-3v-2h-3v-2h-2v-3h-2v-3h-1V22h1v-3h2v-3h2v-2h3v-2h3z",
  },
  {
    color: "sunlight",
    mode: "day",
    d: "M55 30h14v1H55zm0 4h8v1h-8zm21-15h12v1H76z",
  },
  {
    color: "ink",
    mode: "day",
    d: "M98 19h2v1h2v1h1v-1h2v-1h2v1h-2v1h-1v1h-1v1h-2v-2h-1v-1h-2zm11-7h2v1h2v1h1v-1h1v-1h2v1h-2v2h-3v-1h-1v-1h-2zm10 13h2v1h2v-1h2v1h-1v1h-2v1h-1v-2h-2z",
  },
  {
    color: "glow",
    mode: "night",
    d: "M66 10h9v1h3v1h-6v1h-3v2h-2v3h-1v8h1v3h2v2h2v1h3v1h7v-1h3v-2h2v-2h1v4h-1v3h-2v2h-2v2h-3v2h-3v1H66v-1h-3v-2h-3v-2h-2v-3h-2v-3h-1V21h1v-3h2v-3h2v-2h3v-2h3z",
  },
  {
    color: "glow",
    mode: "night",
    d: "M97 14h1v2h2v1h-2v2h-1v-2h-2v-1h2zm-68 5h1v1h1v1h-1v1h-1v-1h-1v-1h1zm104-7h1v1h1v1h-1v1h-1v-1h-1v-1h1zm50 13h1v2h2v1h-2v2h-1v-2h-2v-1h2zM113 7h1v1h-1zM42 33h1v1h-1zM201 9h1v1h-1zM211 30h1v1h-1zM118 21h1v1h-1zM77 20h1v1h-1zM50 12h1v1h-1z",
  },
  {
    color: "cloud",
    d: "M9 34h9v-2h5v-3h4v-2h9v1h4v2h3v2h7v2h10v1H9zm32 4h14v1H41zm42-10h8v-2h4v-1h8v1h3v2h6v1H83zm95-9h10v-2h4v-3h6v-1h7v2h3v3h7v1h9v1h-46zm32 4h8v1h-8zm-79-2h13v1h-13z",
  },
  // Mountain ridges and the observation tower.
  {
    color: "mist",
    d: "M4 61h9v-4h6v-2h9v-3h8v-3h6v-2h4v-3h6v-2h4v2h3v1h4v2h5v-3h5v-3h5v-2h4v-2h5v-3h6v2h4v3h6v3h5v2h5v-2h6v-2h7v-2h5v-3h6v-2h3v2h4v2h8v2h6v3h6v2h8v-2h7v-3h7v-3h4v-2h5v-2h5v3h3v2h4v2h6v3h4v2h5v4h8v5h5v12H4z",
  },
  {
    color: "ridge",
    d: "M8 62v-5h9v-3h5v-2h3v-2h6v-3h5v-3h6v-2h4v2h5v2h3v2h6v2h8v2h19v2h13v3h13v-3h14v-3h7v-2h7v-3h6v-2h4v-3h5v-2h4v-2h7v2h4v2h5v3h6v2h6v3h7v2h5v-2h5v-3h5v-1h3v2h5v2h5v3h8v3h7v10H8z",
  },
  {
    color: "tower",
    d: "M162 5h1v9h1v4h2v1h-7v-1h2v-4h1zm-4 15h9v5h-1v2h-2v11h2v2h-8v-2h3V27h-2v-2h-1z",
  },
  {
    color: "metal",
    d: "M159 21h6v2h-6zm2 6h1v11h-1zm-3 8h1v4h-1zm10-4h1v9h-1z",
  },
  {
    color: "signal",
    d: "M162 4h1v2h-1zm0 5h1v2h-1zm-5 10h11v1h-11zm2 6h7v1h-7z",
  },
  // Layers of apartment and office windows above the river bank.
  {
    color: "distant",
    d: "M12 65V55h12v-2h11V44h6v10h6V40h8v2h2v17h6V48h11v6h8v-8h3v-3h5v5h4v12h5V47h8v7h6V35h1v-3h1v5h3v9h7v-4h5v7h4v-5h4v8h9v-5h2v-3h2v10h8v-9h5v5h7v-5h8v5h6v-7h10v10h4V37h5v6h3v11h4v-5h11v6h9v10z",
  },
  {
    color: "wall",
    d: blocks
      .map(([x, y, , cols]) => block(x, y, cols * 2 + 1, 65 - y))
      .join(""),
  },
  {
    color: "shade",
    d: blocks
      .map(([x, y, , cols]) => block(x + cols * 2 + 1, y + 1, 2, 64 - y))
      .join(""),
  },
  { color: "glass", d: windows(false) },
  { color: "lit", d: windows(true) },
  {
    color: "bank",
    d: "M12 65v-5h22v-2h2v-2h7v2h2v2h11v-4h6v-2h4v6h6v-2h5v4h5v-3h6v1h8v-3h12v3h12v-2h6v-2h5v4h10v-1h13v-2h11v2h6v-4h5v-3h6v2h3v3h4v4h10v-3h9v-3h6v4h12v6z",
  },
  // Reflections. The outer contour is stepped like the skyline.
  {
    color: "water",
    d: "M4 65h232v12h-8v4h-15v3h-18v2h-11v2h-28v-2h-12v3h-19v2h-22v-2H80v-2H63v-1H45v-3H22v-4H8z",
  },
  {
    color: "ripple",
    d: "M11 67h218v2H11zm20 6h21v1H31zm13 9h15v1H44zm36-5h29v1H80zm-9 7h13v1H71zm37 3h21v1h-21zm40-14h42v1h-42zm-18 7h19v1h-19zm34 3h20v1h-20zm27-5h21v1h-21zm-78 14h8v1h-8zm-20-2h8v1h-8zm61-1h18v1h-18z",
  },
  {
    color: "sunlight",
    d: "M50 68h36v1H50zm-9 4h19v1H41zm20 2h23v1H61zm-7 3h19v1H54zm14 2h15v1H68zm-12 2h11v1H56zm6 3h13v1H62zm8 4h8v1h-8zm34-6h12v1h-12zm12 2h16v1h-16zm41-7h9v1h-9z",
  },
  // Concrete piers and steel spans.
  {
    color: "ripple",
    d: arches(
      (x) => block(x - 2, 76, 13) + block(x, 78, 7) + block(x - 1, 80, 4),
    ),
  },
  {
    color: "steel",
    d: arches(
      (x) => `M${x} 64h32v5h-3v-1h-3v-1h-3v-1h-14v1h-3v1h-3v2h-3v6h-4z`,
    ),
  },
  {
    color: "metal",
    d: arches((x) => block(x, 68, 2, 7) + block(x - 1, 75, 6)),
  },
  { color: "ink", d: arches((x) => block(x - 1, 69, 6) + block(x - 1, 76, 6)) },
  { color: "ink", d: "M6 62h228v3H6z" },
  { color: "metal", d: "M9 63h222v1H9z" },
];

const train: Layer[] = [
  {
    color: "steel",
    d: cars(
      (x) => block(x, 55, 20, 7) + block(x + 4, 54, 4) + block(x + 13, 54, 4),
    ),
  },
  { color: "train", d: cars((x) => block(x, 56, 20, 5)) },
  { color: "signal", d: "M80 59h83v2H80z" },
  {
    color: "train-window",
    d: cars((x) => repeat(5, (i) => block(x + 1 + i * 4, 57, 2, 2))),
  },
  {
    color: "ink",
    d: cars(
      (x) =>
        block(x + 20, 56, 1, 6) + block(x + 1, 61, 3) + block(x + 16, 61, 3),
    ),
  },
];

const trees: Layer[] = [
  {
    color: "leaf",
    d: "M0 70v-4h6v-4h4v-7h3v-3h5v2h3v5h5v2h4v5h6v-2h4v-4h6v3h3v5h4v4h5v3H9v-2H4v-3zm182 5v-4h6v-4h3v-4h3v-2h5v3h3v2h6v-6h5v-4h4v-3h6v2h3v3h2v4h5v4h3v3h4v4h-8v3z",
  },
  {
    color: "pine",
    d: "M4 72v-3h6v-5h4v-4h4v4h4v4h6v-1h4v4h4v-2h5v-3h5v4h2v2h5v3h8v2H28v-1H12v-2H9v-2zm176 5v-2h8v-3h5v-3h2v-2h3v2h6v2h5v-4h4v-4h4v-4h4v3h3v4h4v-1h3v5h5v3h-5v3h-9v2z",
  },
  {
    color: "ink",
    d: "M11 75h21v-1h13v2h16v2H19v-1h-8zm165 2h14v-2h22v-2h18v3h-6v3h-48z",
  },
  {
    color: "signal",
    d: "M13 60h3v2h-3zm5-3h2v3h-2zm22 11h2v1h-2zm180-12h3v2h-3zm-13 14h4v2h-4zm-13-3h2v2h-2z",
  },
];

// Both renderers use the same paint order. Only the homepage moves the train.
export const riverGroups = [
  { name: "skyline", layers: skyline },
  { name: "train", layers: train },
  { name: "trees", layers: trees },
];

export function layerColor(color: Layer["color"], fixed = false) {
  if (color === "sun") return "#ffa469";
  return fixed ? night[color] : `var(--${color}, ${night[color]})`;
}

export function nightRiverSvg() {
  const paths = riverGroups
    .flatMap(({ layers }) => layers)
    .filter((layer) => layer.mode !== "day")
    .map(({ color, d }) => `<path fill="${layerColor(color, true)}" d="${d}"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="196" viewBox="0 0 240 98" shape-rendering="crispEdges">${paths}</svg>`;
}
