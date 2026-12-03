export interface NumChipProps {
  numbers: string[];
  highlight?: Set<string>;
  color?: 'default' | 'accent' | 'muted';
  compact?: boolean;
}

export default function NumChips(props: NumChipProps) {
  const { numbers, highlight, color = 'default', compact = false } = props;

  if (numbers.length === 0) {
    return <span className="muted">—</span>;
  }

  const className =
    color === 'accent'
      ? 'pill accent'
      : color === 'muted'
        ? 'pill muted'
        : 'pill';

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 2 : 4 }}>
      {numbers.map((n) => (
        <span
          key={n}
          className={className}
          style={
            highlight?.has(n)
              ? { fontWeight: 800, color: 'var(--accent)' }
              : undefined
          }
        >
          {n}
        </span>
      ))}
    </div>
  );
}