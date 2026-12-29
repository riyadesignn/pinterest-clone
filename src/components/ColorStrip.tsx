import { COLORS, type ColorFamily } from '../lib/types';

export function ColorStrip({ value, onChange }: { value: ColorFamily | undefined; onChange: (color: ColorFamily | undefined) => void }) {
  return (
    <div className="color-strip" role="group" aria-label="Browse by colour" data-active={value ? true : undefined}>
      {COLORS.map(({ family, hex, label }) => (
        <button key={family} type="button" aria-pressed={value === family} style={{ backgroundColor: hex }} title={label}
          onClick={() => onChange(value === family ? undefined : family)}>
          <span className={['yellow', 'white', 'pink', 'orange', 'grey'].includes(family) ? 'on-light' : undefined}>{label}</span>
        </button>
      ))}
    </div>
  );
}
