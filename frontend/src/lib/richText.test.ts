import { describe, expect, it } from 'vitest';
import { isRichReply, parseInline, parseRichBlocks } from './richText';

describe('richText parser', () => {
  it('detects rich replies while keeping short spoken answers plain', () => {
    expect(isRichReply('Good morning, sir.')).toBe(false);
    expect(isRichReply('Here is the code:\n```ts\nconst x = 1;\n```')).toBe(true);
    expect(isRichReply('- Step 1\n- Step 2')).toBe(true);
    expect(isRichReply('| Key | Value |\n| --- | --- |\n| CPU | 12% |')).toBe(true);
  });

  it('parses fenced code, headings, lists, tables, and inline tokens', () => {
    const sample = [
      '## Summary',
      'Use `npm test` with **strict** checks.',
      '- First item',
      '- Second item',
      '```python',
      'print("vanakkam")',
      '```',
      '| Mode | FPS |',
      '| --- | --- |',
      '| Balanced | 40 |',
    ].join('\n');

    const blocks = parseRichBlocks(sample);
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'list', 'code', 'table']);
    expect(blocks[3]).toEqual({ kind: 'code', lang: 'python', code: 'print("vanakkam")' });
    expect(parseInline('Run `build` in **fast** *mode*')).toEqual([
      { kind: 'text', value: 'Run ' },
      { kind: 'code', value: 'build' },
      { kind: 'text', value: ' in ' },
      { kind: 'bold', value: 'fast' },
      { kind: 'text', value: ' ' },
      { kind: 'italic', value: 'mode' },
    ]);
  });
});
