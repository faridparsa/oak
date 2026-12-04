/**
 * Unified 1.8px-stroke monochrome SVG icon library for Oak Studio.
 * Consistent stroke weights, viewBox (0 0 24 24), and clean geometry across dock, left panel,
 * inspector, context menus, and context bar.
 */

const svg = (body, size = 14) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  // Navigation & interaction
  selectCursor: svg(`<path d="M5 3l14 9-6.5 1.8L9 20z"/>`, 15),
  panHand: svg(`<path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8l-1.5-1.5a2 2 0 0 0-2.8 2.8l5 5A4 4 0 0 0 9.5 21H15a5 5 0 0 0 5-5v-5a2 2 0 0 0-4 0"/>`, 15),
  focusOpen: svg(`<path d="M9 18l6-6-6-6"/>`, 12),
  previewDot: svg(`<circle cx="12" cy="12" r="4"/>`, 12),
  arrowUp: svg(`<polyline points="18 15 12 9 6 15"/>`, 12),
  arrowDown: svg(`<polyline points="6 9 12 15 18 9"/>`, 12),
  help: svg(`<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.8-2.5 2-2.5 4"/><line x1="12" y1="17" x2="12.01" y2="17"/>`, 14),

  // Row / item actions
  eyeOpen: svg(`<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>`, 13),
  eyeClosed: svg(`<path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="2" y1="2" x2="22" y2="22"/>`, 13),
  lockClosed: svg(`<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`, 12),
  lockOpen: svg(`<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.4-2"/>`, 12),
  edit: svg(`<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>`, 12),
  duplicate: svg(`<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`, 12),
  trash: svg(`<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6"/><path d="M14 11v6"/>`, 12),

  // Acorn & Element types
  container: svg(`<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`, 14),
  nav: svg(`<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="15" y2="18"/>`, 15),
  widget: svg(`<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M17 13v8M13 17h8"/>`, 15),
  sections: svg(`<rect x="3" y="3" width="18" height="6" rx="1.5"/><rect x="3" y="12" width="8" height="9" rx="1.5"/><rect x="13" y="12" width="8" height="9" rx="1.5"/>`, 15),
  text: svg(`<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>`, 15),
  heading: svg(`<path d="M6 4v16"/><path d="M18 4v16"/><path d="M6 12h12"/>`, 13),
  link: svg(`<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`, 13),
  shape: svg(`<rect x="4" y="4" width="16" height="16" rx="2"/>`, 15),
  circle: svg(`<circle cx="12" cy="12" r="8"/>`, 13),
  line: svg(`<line x1="4" y1="12" x2="20" y2="12"/>`, 13),
  svgIcon: svg(`<path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8 5.8 21.3l2.4-7.4L2 9.4h7.6z"/>`, 13),
  image: svg(`<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/>`, 15),
  media: svg(`<rect x="3" y="5" width="18" height="14" rx="2"/><polygon points="10 9 16 12 10 15 10 9"/>`, 13),
  forms: svg(`<rect x="3" y="7" width="18" height="10" rx="2"/><line x1="7" y1="10" x2="7" y2="14"/>`, 15),
  button: svg(`<rect x="3" y="7" width="18" height="10" rx="4"/><line x1="8" y1="12" x2="16" y2="12"/>`, 15),
  table: svg(`<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="9" y1="4" x2="9" y2="20"/><line x1="15" y1="4" x2="15" y2="20"/>`, 15),
  product: svg(`<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>`, 13)
};
