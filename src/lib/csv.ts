/** 내역을 엑셀에서 바로 열 수 있는 CSV 로 내려받는다. */

import type { BudgetEntry } from '../types';

function cell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function buildCsv(entries: readonly BudgetEntry[]): string {
  const rows = [['날짜', '구분', '카테고리', '작성자', '금액', '메모'].map(cell).join(',')];
  entries
    .slice()
    .reverse()
    .forEach((entry) => {
      rows.push(
        [
          entry.tx_date,
          entry.tx_type === 'income' ? '수입' : '지출',
          entry.category,
          entry.person,
          entry.tx_type === 'income' ? entry.amount : -entry.amount,
          entry.memo,
        ]
          .map(cell)
          .join(','),
      );
    });
  // BOM 을 붙여야 엑셀이 UTF-8 로 읽는다.
  return `\uFEFF${rows.join('\r\n')}`;
}

export function downloadCsv(entries: readonly BudgetEntry[], period: string): void {
  const blob = new Blob([buildCsv(entries)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `부부가계부_${period}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
