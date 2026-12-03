/** Gợi ý cải tiến dựa trên dữ liệu đã đối chiếu. */
export function evolutionAdvice(entries: EvoEntry[]): string[] {  const done = entries.filter((e) => e.status === 'done' && e.meanHits !== null);
  const tips: string[] = [];
  if (done.length === 0) {
    tips.push('Chưa có bản ghi nào được đối chiếu — hãy chạy backtest vài kỳ để bắt đầu vòng lặp.');
    return tips;
  }
  const mh = avg(done.map((e) => e.meanHits!));
  const dev = Math.abs(mh - BASELINE_MEAN_HITS);
  if (dev < 0.15) {
    tips.push(
      `Hits TB ${mh.toFixed(2)} đang bám sát kỳ vọng ngẫu nhiên 0.65 (lệch ${dev.toFixed(2)}) — ` +
        'đây chính là "tiệm cận" của bài toán ngẫu nhiên: không cấu hình nào vượt qua được một cách bền vững.',
    );
  } else if (mh > BASELINE_MEAN_HITS) {
    tips.push(
      `Hits TB ${mh.toFixed(2)} đang cao hơn kỳ vọng ngẫu nhiên — nhưng với ${done.length} mẫu, ` +
        'hãy coi chừng nhiễu mẫu; cần thêm dữ liệu trước khi kết luận.',
    );
  }
  const aggs = aggregateByConfig(entries);
  if (aggs.length > 1) {
    const best = aggs[0];
    tips.push(
      `Theo objective (tổng điểm + λ·bao phủ), cấu hình tốt nhất hiện tại là ${best.sig} ` +
        `(objective TB ${best.meanObjective.toFixed(2)}, bao phủ TB ${best.meanCoverage.toFixed(1)}). ` +
        'Hãy ưu tiên dùng cấu hình này cho các gợi ý tiếp theo.',
    );
  }
  const covs = done.map((e) => e.coverage);
  const avgCov = avg(covs);
  const maxCov = Math.max(...covs);
  if (avgCov < maxCov - 1) {
    tips.push(
      `Độ bao phủ TB ${avgCov.toFixed(1)} còn dưới mức tốt nhất ${maxCov} — thử tăng λ lên 1 ` +
        'để solver ưu tiên đa dạng hóa danh mục vé.',
    );
  }
  return tips;
}