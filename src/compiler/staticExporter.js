import { compileProject, getPageFilename } from "./index.js";
import { escapeHtml } from "../ui/renderElement.js";

export { getPageFilename };

/**
 * Package compiled static multi-page HTML, layered CSS (`styles.css`),
 * progressive-enhancement runtime (`oak.js`), bundled `assets/`, `sitemap.xml`,
 * and `robots.txt` into file entries for ZIP export.
 */
export function compileProjectToStaticFiles(project) {
  const { pages, css, js, assets } = compileProject(project);
  const files = [];

  for (const page of pages) {
    files.push({ path: page.filename, content: page.html });
  }

  files.push({ path: "styles.css", content: css });
  files.push({ path: "oak.js", content: js });

  const sitemapUrls = pages
    .map(p => `  <url><loc>/${escapeHtml(p.filename)}</loc></url>`)
    .join("\n");
  files.push({
    path: "sitemap.xml",
    content: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls}\n</urlset>\n`
  });

  files.push({
    path: "robots.txt",
    content: "User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n"
  });

  for (const asset of assets) {
    files.push({ path: asset.path, content: asset.content });
  }

  return files;
}
