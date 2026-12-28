/**
 * Lightweight, zero-dependency Markdown & Code block parser for Holographic Answer Cards.
 * Produces structured AST blocks so React renders safely with zero dangerouslySetInnerHTML.
 */

export type InlinePart =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'italic'; value: string }
  | { kind: 'code'; value: string };

export type RichBlock =
  | { kind: 'heading'; level: number; parts: InlinePart[] }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'list'; ordered: boolean; items: InlinePart[][] }
  | { kind: 'table'; headers: InlinePart[][]; rows: InlinePart[][][] }
  | { kind: 'paragraph'; parts: InlinePart[] };

/** True when a reply benefits from the Holographic Rich Answer Card rather than a single headline. */
export function isRichReply(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/```[\s\S]*?```/.test(t)) return true;
  if (/(?:^|\n)\s*(?:[-*•]|\d+\.)\s+\S/.test(t)) return true;
  if (/(?:^|\n)\s*#{1,3}\s+\S/.test(t)) return true;
  if (/(?:^|\n)\|.+\|\n\|[-:| ]+\|/.test(t)) return true;
  if (/\*\*[^*]+\*\*/.test(t) && t.length > 90) return true;
  return t.length > 220;
}

export function parseInline(text: string): InlinePart[] {
  const out: InlinePart[] = [];
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ kind: 'text', value: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith('`')) out.push({ kind: 'code', value: tok.slice(1, -1) });
    else if (tok.startsWith('**')) out.push({ kind: 'bold', value: tok.slice(2, -2) });
    else out.push({ kind: 'italic', value: tok.slice(1, -1) });
    last = m.index + tok.length;
  }
  if (last < text.length) out.push({ kind: 'text', value: text.slice(last) });
  return out.length ? out : [{ kind: 'text', value: text }];
}

const splitTableRow = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

export function parseRichBlocks(raw: string): RichBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: RichBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fence = trimmed.match(/^```([a-zA-Z0-9_+-]*)/);
    if (fence) {
      const lang = fence[1] || 'code';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing ```
      blocks.push({ kind: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Heading
    const head = trimmed.match(/^(#{1,3})\s+(.+)/);
    if (head) {
      blocks.push({ kind: 'heading', level: head[1].length, parts: parseInline(head[2].trim()) });
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(trimmed).map(parseInline);
      i += 2;
      const rows: InlinePart[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]).map(parseInline));
        i++;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // Unordered or ordered list
    const listMatch = trimmed.match(/^([-*•]|\d+\.)\s+(.+)/);
    if (listMatch) {
      const ordered = /^\d+\./.test(listMatch[1]);
      const items: InlinePart[][] = [];
      while (i < lines.length) {
        const lm = lines[i].trim().match(ordered ? /^\d+\.\s+(.+)/ : /^[-*•]\s+(.+)/);
        if (!lm) break;
        items.push(parseInline(lm[1].trim()));
        i++;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const para: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (!t || /^```/.test(t) || /^#{1,3}\s+/.test(t) || /^([-*•]|\d+\.)\s+/.test(t) || t.startsWith('|')) break;
      para.push(t);
      i++;
    }
    if (para.length) blocks.push({ kind: 'paragraph', parts: parseInline(para.join(' ')) });
  }

  return blocks;
}
