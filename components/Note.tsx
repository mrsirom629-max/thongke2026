export interface NoteProps {
  children: React.ReactNode;
  variant?: 'info' | 'warning' | 'tip';
}

export default function Note({ children, variant = 'info' }: NoteProps) {
  const bg =
    variant === 'warning'
      ? 'var(--warning-bg)'
      : variant === 'tip'
        ? 'var(--tip-bg)'
        : 'var(--note-bg)';
  const border =
    variant === 'warning'
      ? 'var(--warning-border)'
      : variant === 'tip'
        ? 'var(--tip-border)'
        : 'var(--note-border)';

  return (
    <div
      className="note"
      style={{
        backgroundColor: bg,
        borderLeft: `4px solid ${border}`,
        padding: '12px 16px',
        borderRadius: '0 4px 4px 0',
        fontSize: 14,
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  );
}