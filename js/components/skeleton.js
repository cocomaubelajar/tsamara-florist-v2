// ============================================================
// SKELETON — Loading placeholders
// ============================================================

export const skeleton = {
  title: () => '<div class="skeleton skeleton-title"></div>',
  card:  () => '<div class="skeleton skeleton-card"></div>',
  line:  (short = false) => `<div class="skeleton skeleton-line${short ? ' short' : ''}"></div>`,
  lines: (count = 3) => Array(count).fill(0).map(() => skeleton.line()).join(''),
  list:  (count = 3) => Array(count).fill(0).map(() => skeleton.card()).join(''),
  dashboard: () => `
    <div class="page-loading">
      ${skeleton.title()}
      ${skeleton.card()}
      ${skeleton.card()}
      ${skeleton.card()}
    </div>
  `
};