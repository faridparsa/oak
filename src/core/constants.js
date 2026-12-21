/**
 * Core constants, viewport specifications, and v1.0 HTML element definitions for oak.
 * Note: Crop, Eyedropper, and Freehand Brush are intentionally deferred post-v1.0.
 */

export const OAK_SCHEMA_VERSION = 1;
export const BASE_WIDTH = 960;
export const DEFAULT_VIEW_HEIGHT = 540;
export const GRID_SIZE = 16;

export const VP_ORDER = ["mobile", "normal", "wide", "xwide"];
export const DEFAULT_VIEWPORT = "normal";
export const DEFAULT_RULER_ENABLED = false;

export const VIEWPORTS = {
  mobile: { key: "mobile", label: "Mobile · iPhone", shortLabel: "Mobile", width: 390, screenHeight: 620, device: "iphone", bezelPad: 28 },
  normal: { key: "normal", label: "Normal · iPad", shortLabel: "Normal", width: 960, screenHeight: 540, device: "ipad", bezelPad: 32 },
  wide:   { key: "wide",   label: "Wide · MacBook", shortLabel: "Wide", width: 1280, screenHeight: 600, device: "macbook", bezelPad: 28 },
  xwide:  { key: "xwide",  label: "Extra Wide · iMac", shortLabel: "Extra Wide", width: 1440, screenHeight: 660, device: "imac", bezelPad: 28 }
};

export const ELEMENT_TYPES = new Set([
  "heading", "text", "navlink", "list", "quote", "code",
  "shape", "circle", "line", "svg",
  "image", "video", "audio", "iframe",
  "textbox", "email", "password", "number", "textarea", "checkbox", "radio", "select", "date", "range",
  "button", "table", "nav",
  "accordion", "beforeafter", "carousel", "themetoggle", "product",
  "tabs", "pricing", "testimonials", "countdown", "alert"
]);

export const DEFAULT_CONTAINER_LAYOUT = {
  mode: "freeform",
  padding: 12,
  gap: 12,
  alignItems: "stretch",
  justifyContent: "flex-start",
  gridCols: 2,
  flexWrap: "wrap"
};

export const DEFAULT_PROJECT_TOKENS = {
  primary: "#2563eb",
  secondary: "#64748b",
  surface: "#f8fafc",
  text: "#18181b",
  accent: "#8b5cf6",
  radius: 8,
  headingFont: "Inter",
  bodyFont: "Inter"
};

export const CURATED_GOOGLE_FONTS = [
  "Inter",
  "Space Grotesk",
  "DM Sans",
  "Playfair Display",
  "Lora",
  "JetBrains Mono"
];

export const POSITION_MODES = ["flow", "sticky", "fixed"];
export const ASPECT_RATIOS = ["auto", "1/1", "4/3", "16/9", "4/5"];
export const SEMANTIC_TAGS = ["div", "header", "nav", "main", "section", "article", "aside", "footer", "form"];
export const HEADING_LEVELS = ["h1", "h2", "h3", "h4", "h5", "h6"];
export const JSON_LD_PRESETS = ["", "WebSite", "Organization", "LocalBusiness", "Article", "Product"];

export const SVG_ICON_PRESETS = {
  sparkle: {
    label: "Star / Sparkle",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8 5.8 21.3l2.4-7.4L2 9.4h7.6z"/></svg>`
  },
  arrowRight: {
    label: "Arrow Right",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`
  },
  checkCircle: {
    label: "Check Circle",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>`
  },
  bolt: {
    label: "Lightning Bolt",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
  },
  shield: {
    label: "Shield",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z"/></svg>`
  },
  heart: {
    label: "Heart",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></svg>`
  },
  mail: {
    label: "Mail",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>`
  },
  globe: {
    label: "Globe",
    markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`
  }
};

export const DEFAULT_CHILD_SIZING = {
  widthMode: "fixed",
  heightMode: "fixed"
};

export const DEFAULT_PAGE_BACKGROUND = {
  color: "#ffffff",
  gradientEnabled: false,
  gradientDir: "135deg",
  gradientStart: "#f8fafc",
  gradientEnd: "#e0e7ff",
  image: "",
  size: "cover",
  position: "50% 50%",
  repeat: "no-repeat",
  overlayColor: "#000000",
  overlayOpacity: 0
};

export const DEFAULT_PAGE_TYPOGRAPHY = {
  fontFamily: "",
  fontSize: 16,
  color: "#18181b",
  headingColor: "#09090b",
  linkColor: "#2563eb"
};

export const UNIT_MODES = ["px", "%", "cqi", "clamp", "dvh"];

export const EDITABLE_TEXT_TYPES = new Set([
  "heading", "text", "navlink", "button", "textbox", "email", "password",
  "number", "textarea", "quote", "code", "list", "select", "checkbox", "radio", "date",
  "nav", "themetoggle", "accordion", "product"
]);

export const COMPOSITE_EDITABLE_TYPES = new Set([
  "nav", "accordion", "beforeafter", "carousel", "product",
  "tabs", "pricing", "testimonials", "countdown", "alert"
]);

export const WIDGET_ROLE_LABELS = {
  "": "Standard Container",
  nav: "Navigation",
  accordion: "Accordion",
  beforeafter: "Before / After Slider",
  carousel: "Carousel",
  product: "Product Card",
  tabs: "Tabs",
  pricing: "Pricing Cards",
  testimonials: "Testimonials",
  countdown: "Countdown Timer",
  alert: "Alert Banner"
};

export const WIDGET_ROLE_GUIDE = {
  nav: "Navigation bar holding Brand, Nav Links, CTA button, and optional Dark Mode toggle.",
  accordion: "Expandable FAQ container. Each child container group renders as a collapsible <details> item (first heading = title, rest = body).",
  beforeafter: "Comparison slider containing two nested groups: Before (image + label) and After (image + label).",
  carousel: "Slide showcase. Each nested Slide Container holds an image, heading, and caption text.",
  product: "Commerce card holding Image, Title heading, Price text, Dropdown (select) variants, and Add to Bag button.",
  tabs: "Tabbed panel. Each nested Tab Container's first heading/text becomes the tab button and remaining children form the tab body.",
  pricing: "Pricing grid. Each nested Tier Container holds a heading, price text, feature list, and CTA button.",
  testimonials: "Social proof grid. Each nested Testimonial Container holds avatar image, quote, author heading, and rating text.",
  countdown: "Live countdown timer targeting Widget Target Date. Holds 4 nested unit containers (Days, Hours, Minutes, Seconds).",
  alert: "Dismissible notification banner containing badge, heading, body text, and a close button (onClickAction: dismiss-parent)."
};

export const REPETITIVE_WIDGET_ADD_LABELS = {
  carousel: "+ Add Slide",
  accordion: "+ Add Item",
  tabs: "+ Add Tab",
  pricing: "+ Add Tier",
  testimonials: "+ Add Testimonial"
};

export const BUTTON_ON_CLICK_ACTIONS = ["none", "navigate", "toggle-theme", "submit-form", "dismiss-parent", "toggle-modal"];

export const BUTTON_VARIANTS = ["solid", "outline", "ghost", "pill", "icon", "submit"];

export const TABLE_THEMES = ["minimal", "striped", "accent", "dark", "bordered"];

export function getButtonVariantOverrides(variant = "solid", fgColor = "#2563eb") {
  const presets = {
    solid:   { name: "Primary Button", buttonVariant: "solid",   text: "Get Started", fill: fgColor,       color: "#ffffff", radius: 8,   borderWidth: 0, icon: "" },
    outline: { name: "Outline Button", buttonVariant: "outline", text: "Learn More",  fill: fgColor,       color: fgColor,   radius: 8,   borderWidth: 2, icon: "" },
    ghost:   { name: "Ghost Button",   buttonVariant: "ghost",   text: "Skip Step",   fill: "transparent", color: fgColor,   radius: 8,   borderWidth: 0, icon: "" },
    pill:    { name: "Pill CTA",       buttonVariant: "pill",    text: "Join Free",   fill: fgColor,       color: "#ffffff", radius: 999, borderWidth: 0, icon: "" },
    icon:    { name: "Icon Button",    buttonVariant: "icon",    text: "Explore",     fill: fgColor,       color: "#ffffff", radius: 8,   borderWidth: 0, icon: "✦" },
    submit:  { name: "Submit Button",  buttonVariant: "submit",  text: "Submit Form", fill: fgColor,       color: "#ffffff", radius: 8,   borderWidth: 0, icon: "" }
  };
  return presets[variant] || presets.solid;
}

export function buildTableData(rowCount = 2, colCount = 3) {
  const cols = Math.max(1, Math.min(8, Number(colCount) || 3));
  const dataRows = Math.max(1, Math.min(8, (Number(rowCount) || 2) - 1));
  const columns = Array.from({ length: cols }, (_, c) => `Header ${c + 1}`);
  const rows = Array.from({ length: dataRows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => `Row ${r + 1}.${c + 1}`)
  );
  const width = Math.min(640, Math.max(224, cols * 96));
  const height = Math.min(480, Math.max(88, (dataRows + 1) * 38));
  return { columns, rows, width, height };
}

export const PLACEHOLDER_INPUT_TYPES = new Set([
  "textbox", "email", "password", "number", "textarea", "date"
]);

export const TEXT_PROP_TYPES = new Set([
  "heading", "text", "button", "navlink", "quote", "code", "list", "select", "checkbox", "radio"
]);

export const MEDIA_SRC_TYPES = new Set(["video", "audio", "iframe", "image"]);

export const FILL_PROP_TYPES = new Set(["shape", "circle", "button", "quote", "range", "line"]);

export function getDefaultElementTemplate(type, fgColor = "#2563eb") {
  const templates = {
    heading:  { name: "Heading",    width: 288, height: 48,  text: "Main Heading", fontSize: 28, fontWeight: "700", color: fgColor },
    text:     { name: "Paragraph",  width: 240, height: 40,  text: "Paragraph text", fontSize: 16, fontWeight: "400", color: "#18181b" },
    navlink:  { name: "Link",       width: 96,  height: 24,  text: "About", fontSize: 15, fontWeight: "500", color: fgColor },
    list:     { name: "List",       width: 224, height: 72,  text: "Item 1\nItem 2\nItem 3", fontSize: 14, color: "#18181b" },
    quote:    { name: "Quote",      width: 272, height: 56,  text: "Design is how it works.", fontSize: 16, fill: fgColor, color: "#334155" },
    code:     { name: "Code",       width: 272, height: 64,  text: "console.log('hello oak');", fontSize: 12, radius: 6 },
    shape:    { name: "Div Box",    width: 176, height: 64,  fill: fgColor, stroke: "#94a3b8", radius: 8 },
    circle:   { name: "Circle",     width: 96,  height: 96,  fill: fgColor, stroke: "#3b82f6" },
    line:     { name: "Divider",    width: 320, height: 4,   fill: "#cbd5e1" },
    svg:      { name: "Icon SVG",   width: 48,  height: 48,  svgPreset: "sparkle", svgMarkup: SVG_ICON_PRESETS.sparkle.markup, color: fgColor },
    image:       { name: "Image",         width: 240, height: 160, src: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", alt: "Artwork image", objectFit: "cover", objectPosition: "50% 50%", onClickAction: "none", caption: "", radius: 12, brightness: 100, contrast: 100, saturate: 100, shadow: true },
    video:    { name: "Video",      width: 320, height: 180, src: "", radius: 8 },
    audio:    { name: "Audio",      width: 272, height: 48,  src: "", radius: 8 },
    iframe:   { name: "Embed",      width: 320, height: 200, src: "", radius: 6 },
    textbox:  { name: "Text Input", width: 224, height: 36,  placeholder: "Enter text..." },
    email:    { name: "Email Input",width: 240, height: 36,  placeholder: "you@example.com" },
    password: { name: "Password",   width: 224, height: 36,  placeholder: "Password" },
    number:   { name: "Number",     width: 144, height: 36,  placeholder: "0" },
    textarea: { name: "Textarea",   width: 272, height: 96,  placeholder: "Write a message..." },
    checkbox: { name: "Checkbox",   width: 160, height: 28,  text: "Check me", fontSize: 13, color: "#18181b" },
    radio:    { name: "Radio",      width: 160, height: 28,  text: "Option A", fontSize: 13, color: "#18181b" },
    select:   { name: "Dropdown",   width: 208, height: 36,  text: "Select option...", options: ["Option A", "Option B", "Option C"], radius: 7 },
    date:     { name: "Date Picker",width: 192, height: 36,  placeholder: "YYYY-MM-DD" },
    range:    { name: "Slider",     width: 208, height: 28,  fill: fgColor },
    button:      { name: "Button",        width: 144, height: 40,  text: "Get Started", fill: fgColor, color: "#ffffff", radius: 8, buttonVariant: "solid", icon: "", onClickAction: "none" },
    table:       { name: "Table",         width: 320, height: 112, columns: ["Col 1", "Col 2", "Col 3"], rows: [["Cell", "Cell", "Cell"]], tableTheme: "minimal" },
    nav:         { name: "Navigation",    width: 896, height: 56,  menuId: "nav_main", fill: "#ffffff", color: "#18181b", radius: 8 },
    accordion:   { name: "Accordion",     width: 360, height: 196, fill: "#ffffff", color: "#18181b", radius: 8, items: [{ title: "Frequently Asked Question 1", body: "Add your detailed answer here." }, { title: "Frequently Asked Question 2", body: "Details expand cleanly on click." }] },
    beforeafter: { name: "Before / After",width: 360, height: 220, beforeSrc: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", afterSrc: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=500&auto=format&fit=crop", beforeLabel: "Before", afterLabel: "After", radius: 8 },
    carousel:    { name: "Carousel",      width: 420, height: 240, fill: "#18181b", color: "#ffffff", radius: 10, slides: [{ src: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", title: "Featured Work", caption: "Landscape Series" }, { src: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=500&auto=format&fit=crop", title: "Studio Detail", caption: "2026 Collection" }] },
    themetoggle: { name: "Theme Toggle",  width: 144, height: 40,  text: "Dark Mode", fill: "#27272a", color: "#f4f4f5", radius: 999 },
    product:     { name: "Product Card",  width: 272, height: 344, title: "Signed Art Print", price: 48, currency: "$", variants: ["8×10", "12×16", "18×24"], src: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", checkoutUrl: "", fill: "#ffffff", color: "#18181b", radius: 10 },
    tabs:        { name: "Tabs Panel",    width: 440, height: 210, fill: "#ffffff", color: "#18181b", radius: 10 },
    pricing:     { name: "Pricing Cards", width: 680, height: 300, fill: "transparent", color: "#18181b", radius: 12 },
    testimonials:{ name: "Testimonials",  width: 580, height: 240, fill: "transparent", color: "#18181b", radius: 12 },
    countdown:   { name: "Countdown",     width: 440, height: 124, fill: "#0f172a", color: "#ffffff", radius: 12 },
    alert:       { name: "Alert Banner",  width: 520, height: 76,  fill: "#eff6ff", color: "#1e3a8a", radius: 10 }
  };
  return templates[type] ? structuredClone(templates[type]) : null;
}
