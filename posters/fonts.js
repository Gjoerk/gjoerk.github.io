// Fonts from Google Fonts. All of them have an open licence that allows selling prints.
const list = (text) => text.trim().split("\n").map((row) => {
  const [name, kind, weights, italic] = row.trim().split("|");
  return { name, kind, weights: weights.split(",").map(Number), italic: Boolean(italic) };
});

export const FONTS = list(`
  Inter Tight|Modern|300,400,500,600,700,800|i
  Geist|Modern|300,400,500,600,700,800
  Host Grotesk|Modern|300,400,500,600,700,800|i
  Funnel Display|Modern|300,400,500,600,700,800
  Instrument Sans|Modern|400,500,600,700|i
  Bricolage Grotesque|Modern|300,400,600,800
  Schibsted Grotesk|Modern|400,500,600,700,800|i
  Space Grotesk|Modern|300,400,500,600,700
  Familjen Grotesk|Modern|400,500,600,700|i
  Archivo|Modern|400,500,600,700,800,900|i
  Darker Grotesque|Modern|400,500,700,900
  Red Hat Display|Modern|400,500,700,900|i
  Syne|Wide|400,600,700,800
  Unbounded|Wide|300,400,600,800
  Boldonse|Wide|400
  Dela Gothic One|Wide|400
  Michroma|Wide|400
  Krona One|Wide|400
  Syncopate|Wide|400,700
  Anton|Tall|400
  Bebas Neue|Tall|400
  League Gothic|Tall|400
  Antonio|Tall|300,400,600,700
  Big Shoulders Display|Tall|400,600,800,900
  Saira Extra Condensed|Tall|300,400,600,800
  Six Caps|Tall|400
  Instrument Serif|Serif|400|i
  DM Serif Display|Serif|400|i
  Playfair Display|Serif|400,600,700,900|i
  Bodoni Moda|Serif|400,600,800|i
  Young Serif|Serif|400
  Gloock|Serif|400
  Abril Fatface|Serif|400
  Fraunces|Serif|300,400,600,800|i
  Newsreader|Serif|300,400,600,800|i
  Cormorant Garamond|Serif|400,500,600,700|i
  Cinzel Decorative|Display|400,700,900
  Climate Crisis|Display|400
  Tektur|Display|400,600,800
  Monoton|Display|400
  Rubik Glitch|Display|400
  UnifrakturCook|Display|700
  Pinyon Script|Display|400
  Caveat|Display|400,600,700
  Geist Mono|Mono|300,400,500,700
  Space Mono|Mono|400,700|i
  JetBrains Mono|Mono|300,400,600,800|i
  Doto|Mono|400,600,900
  VT323|Mono|400
`);
export const fontOf = (name) => FONTS.find((font) => font.name === name) || FONTS[0];
export const weightOf = (font, wanted) => font.weights.reduce((best, weight) => (Math.abs(weight - wanted) < Math.abs(best - wanted) ? weight : best));

const sheets = new Map();
function sheet(font) {
  if (!sheets.has(font.name)) sheets.set(font.name, new Promise((resolve) => {
    const styles = font.italic ? `ital,wght@${[0, 1].flatMap((i) => font.weights.map((weight) => `${i},${weight}`)).join(";")}` : `wght@${font.weights.join(";")}`;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${font.name.replaceAll(" ", "+")}:${styles}&display=swap`;
    link.onload = link.onerror = resolve;
    document.head.append(link);
  }));
  return sheets.get(font.name);
}

const ready = new Set();
const keyOf = (layer) => [layer.font, layer.weight, layer.italic, [...new Set(layer.text)].sort().join("")].join("|");
export const isReady = (layer) => ready.has(keyOf(layer));
export async function load(layer) {
  const key = keyOf(layer);
  if (ready.has(key)) return;
  await sheet(fontOf(layer.font));
  await document.fonts.load(`${layer.italic ? "italic " : ""}${layer.weight} 40px "${layer.font}"`, (layer.text + layer.text.toUpperCase()) || "a").catch(() => {});
  ready.add(key);
}
export const preview = (name) => load({ font: name, weight: weightOf(fontOf(name), 500), italic: false, text: name });
