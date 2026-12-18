// Renders docs/technical-notes.md to public/technical-notes.pdf, which the server then serves.
// Run with `make notes`.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { marked } from 'marked';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '../..');
const source = resolve(root, 'docs/technical-notes.md');
const styles = resolve(root, 'docs/notes.css');
const output = resolve(root, 'public/technical-notes.pdf');

const markdown = await readFile(source, 'utf8');
const title = /^# (.+)$/m.exec(markdown)?.[1] ?? 'Technical notes';
const body = await marked.parse(markdown);
const css = await readFile(styles, 'utf8');
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}</style></head><body>${body}</body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(html);
  await page.pdf({ path: output, preferCSSPageSize: true, printBackground: true });
} finally {
  await browser.close();
}
console.log(`Wrote ${output}`);
