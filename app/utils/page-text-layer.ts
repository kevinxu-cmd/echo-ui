export type TextLayerWord = { text: string; x0: number; y0: number; x1: number; y1: number };

export type TextLayer = { width: number; height: number; words: TextLayerWord[] };

export type PlacedWord = {
  text: string;
  left: string;
  top: string;
  fontSize: string;
  scaleX: number;
  breakAfter: boolean;
};

const pct = (value: number, whole: number) => `${(value / (whole || 1)) * 100}%`;

function sameLine(word: TextLayerWord, next: TextLayerWord | undefined): next is TextLayerWord {
  if (!next) return false;
  const middle = (next.y0 + next.y1) / 2;
  return word.y0 <= middle && middle <= word.y1 && next.x0 >= word.x0 - 1;
}

export function placeTextLayer(layer: TextLayer, measure: (text: string) => number): PlacedWord[] {
  return layer.words.map((word, index) => {
    const next = layer.words[index + 1];
    const joined = sameLine(word, next);
    const text = joined ? `${word.text} ` : word.text;
    const right = joined ? Math.max(next.x0, word.x1) : word.x1;
    const height = word.y1 - word.y0;
    const natural = measure(text) * height;
    return {
      text,
      left: pct(word.x0, layer.width),
      top: pct(word.y0, layer.height),
      fontSize: `${(height / (layer.height || 1)) * 100}cqh`,
      scaleX: natural > 0 ? (right - word.x0) / natural : 1,
      breakAfter: !joined && index < layer.words.length - 1,
    };
  });
}
