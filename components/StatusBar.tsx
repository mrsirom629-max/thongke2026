export interface StatusBarProps {
  progress: { done: number; total: number };
  phase?: string;
}

export default function StatusBar({ progress, phase }: StatusBarProps) {
  const percent = progress.total > 0 ? (progress.done / progress.total) * 100 : 0;

  return (
    <div className="card">
      <p className="muted">
        {phase || 'Đang tải'}
        {progress.total > 0 ? `: ${progress.done}/${progress.total} ngày...` : '...'}
      </p>
      <div className="progress">
        <div
          style={{
            width: `${percent}%`,
          }}
        />
      </div>
    </div>
  );
}