import { useState } from 'react';
import { Check, Copy, Maximize2, Share2, Volume2 } from 'lucide-react';
import { parseRichBlocks, type InlinePart } from '../lib/richText';

function Inline({ parts }: { parts: InlinePart[] }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.kind === 'bold') return <strong key={i}>{p.value}</strong>;
        if (p.kind === 'italic') return <em key={i}>{p.value}</em>;
        if (p.kind === 'code') return <code key={i} className="ph-ic">{p.value}</code>;
        return <span key={i}>{p.value}</span>;
      })}
    </>
  );
}

/**
 * Holographic glassmorphic answer card for rich Markdown, code snippets, lists & tables.
 */
export function RichAnswerCard({
  text,
  compact = false,
  onSpeak,
  onExpand,
}: {
  text: string;
  compact?: boolean;
  onSpeak?: (text: string) => void;
  onExpand?: () => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const blocks = parseRichBlocks(text);

  const copyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1400);
    }).catch(() => undefined);
  };

  const shareText = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      void navigator.share({ title: 'Ultron Mobile', text }).catch(() => copyText('share', text));
    } else {
      copyText('share', text);
    }
  };

  return (
    <article className={`ph-rcard ${compact ? 'ph-rcard-in' : ''}`} aria-label="AI answer card">
      <div className="ph-rcard-body">
        {blocks.map((b, idx) => {
          if (b.kind === 'heading') {
            return (
              <h4 key={idx} className={`ph-rh ph-rh-${b.level}`}>
                <Inline parts={b.parts} />
              </h4>
            );
          }
          if (b.kind === 'code') {
            const k = `code-${idx}`;
            return (
              <div key={idx} className="ph-code">
                <div className="ph-code-head">
                  <span>{b.lang}</span>
                  <button type="button" onClick={() => copyText(k, b.code)} aria-label="Copy code">
                    {copiedKey === k ? <><Check size={12} aria-hidden /> Copied</> : <><Copy size={12} aria-hidden /> Copy code</>}
                  </button>
                </div>
                <pre><code>{b.code}</code></pre>
              </div>
            );
          }
          if (b.kind === 'list') {
            const Tag = b.ordered ? 'ol' : 'ul';
            return (
              <Tag key={idx} className="ph-rlist">
                {b.items.map((it, j) => (
                  <li key={j}><Inline parts={it} /></li>
                ))}
              </Tag>
            );
          }
          if (b.kind === 'table') {
            return (
              <div key={idx} className="ph-rtbl-wrap">
                <table className="ph-rtbl">
                  <thead>
                    <tr>{b.headers.map((h, j) => <th key={j}><Inline parts={h} /></th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri}>{r.map((cell, ci) => <td key={ci}><Inline parts={cell} /></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          return (
            <p key={idx} className="ph-rp">
              <Inline parts={b.parts} />
            </p>
          );
        })}
      </div>

      {!compact && (
        <footer className="ph-rcard-acts">
          <button type="button" onClick={() => copyText('all', text)}>
            {copiedKey === 'all' ? <><Check size={13} aria-hidden /> Copied</> : <><Copy size={13} aria-hidden /> Copy</>}
          </button>
          {onSpeak && (
            <button type="button" onClick={() => onSpeak(text)}>
              <Volume2 size={13} aria-hidden /> Read Aloud
            </button>
          )}
          <button type="button" onClick={shareText}>
            {copiedKey === 'share' ? <><Check size={13} aria-hidden /> Copied</> : <><Share2 size={13} aria-hidden /> Share</>}
          </button>
          {onExpand && (
            <button type="button" onClick={onExpand} aria-label="Open full chat">
              <Maximize2 size={13} aria-hidden /> Chat
            </button>
          )}
        </footer>
      )}
    </article>
  );
}
