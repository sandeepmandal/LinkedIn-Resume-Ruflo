import { config } from 'dotenv';
config();

import fs from 'fs';
import puppeteer from 'puppeteer';

const mdPath = process.argv[2];
if (!mdPath) { console.error('Usage: tsx scripts/md_to_pdf.ts <path/to/resume.md>'); process.exit(1); }

const pdfPath = mdPath.replace(/\.md$/, '.pdf');
const mdContent = fs.readFileSync(mdPath, 'utf-8');

// Simple markdown to HTML converter (handles headings, bold, italic, lists, tables, hr)
function mdToHtml(md: string): string {
  return md
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^\* {3}(.+)$/gm, '<li>$1</li>')
    .replace(/^\*   (.+)$/gm, '<li>$1</li>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)/g, (m) => `<ul>${m}</ul>`)
    .replace(/<\/ul>\s*<ul>/g, '')
    .replace(/^\|(.+)\|$/gm, (row) => {
      const cells = row.split('|').slice(1, -1);
      return '<tr>' + cells.map(c => `<td>${c.trim()}</td>`).join('') + '</tr>';
    })
    .replace(/(<tr>[\s\S]*?<\/tr>)/g, (m) => `<table>${m}</table>`)
    .replace(/<\/table>\s*<table>/g, '')
    .replace(/^---+$/gm, '<hr>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(?!<[hultpr])/gm, '')
    .trim();
}

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  @page { margin: 1.8cm 2cm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; color: #1a1a1a; line-height: 1.45; }
  h1 { font-size: 20pt; color: #1a1a2e; margin: 0 0 4px 0; border-bottom: 2.5px solid #1a1a2e; padding-bottom: 5px; }
  h2 { font-size: 11.5pt; color: #16213e; margin: 14px 0 4px 0; border-bottom: 1px solid #bbb; padding-bottom: 2px; text-transform: uppercase; letter-spacing: 0.8px; }
  h3 { font-size: 10.5pt; color: #0f3460; margin: 10px 0 2px 0; }
  p { margin: 4px 0; }
  ul { margin: 3px 0; padding-left: 16px; }
  li { margin-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 10pt; }
  td { padding: 3px 6px; }
  strong { color: #0f3460; }
  em { color: #555; }
  hr { border: none; border-top: 1px solid #ddd; margin: 8px 0; }
</style>
</head><body>${mdToHtml(mdContent)}</body></html>`;

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'networkidle0' });
await page.pdf({ path: pdfPath, format: 'A4', printBackground: true });
await browser.close();

console.log(`✅ PDF saved to: ${pdfPath}`);
