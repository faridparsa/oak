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
  "shape", "circle", "line",
  "image", "video", "audio", "iframe",
  "textbox", "email", "password", "number", "textarea", "checkbox", "radio", "select", "date", "range",
  "button", "table", "nav",
  "accordion", "beforeafter", "carousel", "themetoggle", "product"
]);

export const DEFAULT_CONTAINER_LAYOUT = {
  mode: "freeform",
  padding: 12,
  gap: 12,
  alignItems: "stretch",
  justifyContent: "flex-start",
  gridCols: 2
};

export const DEFAULT_CHILD_SIZING = {
  widthMode: "fixed",
  heightMode: "fixed"
};

export const UNIT_MODES = ["px", "%", "cqi", "clamp", "dvh"];

export const EDITABLE_TEXT_TYPES = new Set([
  "heading", "text", "navlink", "button", "textbox", "email", "password",
  "number", "textarea", "quote", "code", "list", "select", "checkbox", "radio", "date",
  "nav", "themetoggle"
]);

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
    select:   { name: "Dropdown",   width: 208, height: 36,  text: "Select option...", radius: 7 },
    date:     { name: "Date Picker",width: 192, height: 36,  placeholder: "YYYY-MM-DD" },
    range:    { name: "Slider",     width: 208, height: 28,  fill: fgColor },
    button:   { name: "Button",     width: 144, height: 40,  text: "Get Started", fill: fgColor, color: "#ffffff", radius: 8 },
    table:       { name: "Table",         width: 320, height: 112, columns: ["Col 1", "Col 2", "Col 3"], rows: [["Cell", "Cell", "Cell"]] },
    nav:         { name: "Navigation",    width: 896, height: 56,  menuId: "nav_main", fill: "#ffffff", color: "#18181b", radius: 8 },
    accordion:   { name: "Accordion",     width: 360, height: 176, fill: "#ffffff", color: "#18181b", radius: 8, items: [{ title: "Frequently Asked Question 1", body: "Add your detailed answer here." }, { title: "Frequently Asked Question 2", body: "Details expand cleanly on click." }] },
    beforeafter: { name: "Before / After",width: 360, height: 220, beforeSrc: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", afterSrc: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=500&auto=format&fit=crop", beforeLabel: "Before", afterLabel: "After", radius: 8 },
    carousel:    { name: "Carousel",      width: 420, height: 240, fill: "#18181b", color: "#ffffff", radius: 10, slides: [{ src: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", title: "Featured Work", caption: "Landscape Series" }, { src: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=500&auto=format&fit=crop", title: "Studio Detail", caption: "2026 Collection" }] },
    themetoggle: { name: "Theme Toggle",  width: 144, height: 40,  text: "Dark Mode", fill: "#27272a", color: "#f4f4f5", radius: 999 },
    product:     { name: "Product Card",  width: 256, height: 320, title: "Signed Art Print", price: 48, currency: "$", variants: ["8×10", "12×16", "18×24"], src: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop", checkoutUrl: "", fill: "#ffffff", color: "#18181b", radius: 10 }
  };
  return templates[type] ? structuredClone(templates[type]) : null;
}
