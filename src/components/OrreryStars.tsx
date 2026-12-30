const TILE = 700;

/** Always the same scattered places, so the sky never changes between visits. */
const STARS = Array.from({ length: 70 }, (_, index) => {
  const spread = (seed: number) => {
    const value = Math.sin((index + 1) * seed) * 10000;
    return value - Math.floor(value);
  };
  return {
    x: Math.round(4 + spread(12.9898) * (TILE - 8)),
    y: Math.round(4 + spread(78.233) * (TILE - 8)),
    size: spread(37.719) > 0.85 ? 1.3 : 0.8,
    glow: Number((0.25 + spread(93.989) * 0.45).toFixed(2)),
  };
});

/** Still stars behind the Solar System. Only for looks, so nothing reads them out. */
export function OrreryStars() {
  return (
    <svg className="orrery__stars" aria-hidden="true" focusable="false">
      <pattern
        id="orrery-stars"
        width={TILE}
        height={TILE}
        patternUnits="userSpaceOnUse"
      >
        {STARS.map((star) => (
          <circle
            key={`${star.x}-${star.y}`}
            cx={star.x}
            cy={star.y}
            r={star.size}
            opacity={star.glow}
          />
        ))}
      </pattern>
      <rect width="100%" height="100%" fill="url(#orrery-stars)" />
    </svg>
  );
}
