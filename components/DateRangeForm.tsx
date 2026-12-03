import { useState } from 'react';
import { addDays, cmpDate, isValidDate, todayVN } from '../lib/stats';

export type Mien = 'nam' | 'bac';

export interface DateRangeFormProps {
  mien: Mien;
  fromDate: string;
  toDate: string;
  province: string;
  provinces: string[];
  loading: boolean;
  cycle: number;
  onMienChange: (m: Mien) => void;
  onFromChange: (d: string) => void;
  onToChange: (d: string) => void;
  onProvinceChange: (p: string) => void;
  onCalculate: () => void;
  onNextCycle?: () => void;
  formError: string | null;
}

/** "DD-MM-YYYY" → "YYYY-MM-DD" cho <input type="date"> */
function toInputValue(dmy: string): string {
  const [d, m, y] = dmy.split('-');
  return `${y}-${m}-${d}`;
}

/** "YYYY-MM-DD" → "DD-MM-YYYY" */
function fromInputValue(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  return `${d}-${m}-${y}`;
}

export default function DateRangeForm(props: DateRangeFormProps) {
  const {
    mien,
    fromDate,
    toDate,
    province,
    provinces,
    loading,
    cycle,
    onMienChange,
    onFromChange,
    onToChange,
    onProvinceChange,
    onCalculate,
    onNextCycle,
    formError,
  } = props;

  return (
    <div className="card">
      <div className="row">
        <div className="field">
          <label>Miền</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['nam', 'bac'] as Mien[]).map((m) => (
              <button
                key={m}
                type="button"
                className={mien === m ? '' : 'ghost'}
                onClick={() => onMienChange(m)}
                disabled={loading}
              >
                {m === 'nam' ? 'Miền Nam' : 'Miền Bắc'}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="fromDate">Từ ngày</label>
          <input
            type="date"
            id="fromDate"
            value={toInputValue(fromDate)}
            max={toInputValue(toDate)}
            onChange={(e) => e.target.value && onFromChange(fromInputValue(e.target.value))}
          />
        </div>
        <div className="field">
          <label htmlFor="toDate">Đến ngày</label>
          <input
            type="date"
            id="toDate"
            value={toInputValue(toDate)}
            min={toInputValue(fromDate)}
            max={toInputValue(todayVN())}
            onChange={(e) => e.target.value && onToChange(fromInputValue(e.target.value))}
          />
        </div>
        <div className="field">
          <label htmlFor="province">Tỉnh / Đài</label>
          <select id="province" value={province} onChange={(e) => onProvinceChange(e.target.value)}>
            <option value="all">Tất cả</option>
            {provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>&nbsp;</label>
          <button type="button" onClick={onCalculate} disabled={loading}>
            {loading ? 'Đang tính...' : 'Tính toán'}
          </button>
        </div>
        {cycle > 0 && onNextCycle && (
          <div className="field">
            <label>&nbsp;</label>
            <button type="button" className="ghost" onClick={onNextCycle} disabled={loading}>
              ↻ Vòng tiếp theo
            </button>
          </div>
        )}
      </div>
      {formError && (
        <p style={{ color: '#f87171', fontSize: 13, marginBottom: 0 }}>{formError}</p>
      )}
      {cycle > 0 && (
        <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
          Vòng quét #{cycle}: {fromDate} → {toDate} • Bấm{' '}
          <b>↻ Vòng tiếp theo</b> để tải tiếp một vòng cũ hơn vào masterdata
          (đẩy lùi liên tục, không ghi đè ngày cũ).
        </p>
      )}
    </div>
  );
}