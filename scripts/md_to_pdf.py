#!/usr/bin/env python3
import sys, markdown
from weasyprint import HTML

md_path = sys.argv[1]
pdf_path = md_path.replace('.md', '.pdf')

with open(md_path, 'r') as f:
    md_content = f.read()

html_body = markdown.markdown(md_content, extensions=['tables'])

html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  body {{ font-family: 'Arial', sans-serif; font-size: 11pt; margin: 2cm; color: #1a1a1a; line-height: 1.4; }}
  h1 {{ font-size: 20pt; color: #1a1a2e; margin-bottom: 2px; border-bottom: 2px solid #1a1a2e; padding-bottom: 4px; }}
  h2 {{ font-size: 13pt; color: #16213e; margin-top: 14px; margin-bottom: 4px; border-bottom: 1px solid #ccc; padding-bottom: 2px; text-transform: uppercase; letter-spacing: 0.5px; }}
  h3 {{ font-size: 11pt; color: #0f3460; margin-top: 10px; margin-bottom: 2px; }}
  p {{ margin: 4px 0; }}
  ul {{ margin: 4px 0; padding-left: 18px; }}
  li {{ margin-bottom: 3px; }}
  table {{ width: 100%; border-collapse: collapse; margin: 6px 0; }}
  td, th {{ padding: 4px 8px; font-size: 10pt; }}
  strong {{ color: #0f3460; }}
</style>
</head><body>{html_body}</body></html>"""

HTML(string=html).write_pdf(pdf_path)
print(f"PDF saved to: {pdf_path}")
