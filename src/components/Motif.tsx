// Generated tilework: a small set of glazed shapes laid out from a seed.
// Used where the app has no photos to show yet.
const GLAZES = ['#ffffff', '#2540d8', '#8fb4ff', '#ffc42e', '#14204a'];
const SHAPES = [
  'M0 10A10 10 0 0 1 10 0V10Z',
  'M0 0H10L0 10Z',
  'M5 0A5 5 0 0 1 5 10A5 5 0 0 1 5 0Z',
  'M0 0A10 10 0 0 0 10 10V0Z',
  'M0 5L5 0L10 5L5 10Z',
  'M0 0H10V5A5 5 0 0 1 0 5Z',
];

export function Motif({ columns, rows, seed = 7 }: { columns: number; rows: number; seed?: number }) {
  let state = seed * 9301 + 49297;
  const next = (max: number) => {
    state = (state * 9301 + 49297) % 233280;
    return Math.floor((state / 233280) * max);
  };
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const ground = next(GLAZES.length);
    const glaze = (ground + 1 + next(GLAZES.length - 1)) % GLAZES.length;
    return { index, ground, glaze, shape: SHAPES[next(SHAPES.length)], turn: next(4) * 90 };
  });
  return (
    <svg className="motif" viewBox={`0 0 ${columns * 10.6 - 0.6} ${rows * 10.6 - 0.6}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {cells.map(({ index, ground, glaze, shape, turn }) => (
        <g key={index} transform={`translate(${(index % columns) * 10.6} ${Math.floor(index / columns) * 10.6})`}>
          <rect width="10" height="10" fill={GLAZES[ground]} />
          <path d={shape} fill={GLAZES[glaze]} transform={`rotate(${turn} 5 5)`} />
        </g>
      ))}
    </svg>
  );
}
