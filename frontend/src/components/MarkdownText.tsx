import React from 'react';

/**
 * Removes raw markdown markers for clean single-line list previews.
 */
export function stripMarkdownPreview(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, '[code snippet]')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const INLINE_RE = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\*[^*\s][^*\n]*?\*)/g;

function renderInline(text: string): React.ReactNode[] {
  return text.split(INLINE_RE).map((part, idx) => {
    if (/^(\*\*|__).+\1$/.test(part)) {
      return (
        <strong key={idx} className="font-semibold text-[#0F1728]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (/^`.+`$/.test(part)) {
      return (
        <code
          key={idx}
          className="font-mono-num text-[0.88em] bg-[#EDF1F6] border border-[#E2E7EF] text-[#1B49A8] px-1.5 py-0.5 rounded-[5px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\*[^*].*\*$/.test(part)) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Clean lightweight markdown renderer inspired by inspiration/markdown-content.tsx & fs3.css .markdown-body.
 * Handles headings, numbered circles, bullet lists, paragraphs, inline bold/code, and fenced code blocks.
 */
export const MarkdownText: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const blocks = content.split(/(```[\s\S]*?```)/g).filter((b) => b.length > 0);

  return (
    <div className={`space-y-2.5 text-[14.5px] leading-[1.6] text-[#0F1728] ${className}`}>
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '').trim();
          return (
            <pre
              key={bIdx}
              className="bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] p-3 font-mono-num text-[12px] text-[#0F1728] overflow-x-auto leading-relaxed"
            >
              <code>{inner}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        const nodes: React.ReactNode[] = [];
        let listBuffer: { type: 'ol' | 'ul'; items: string[] } | null = null;

        const flushList = (keySuffix: string) => {
          if (!listBuffer) return;
          if (listBuffer.type === 'ol') {
            nodes.push(
              <ol key={`ol-${bIdx}-${keySuffix}`} className="space-y-2 pt-0.5">
                {listBuffer.items.map((item, idx) => (
                  <li
                    key={idx}
                    className="grid grid-cols-[24px_1fr] gap-2.5 items-start"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#EAF0FC] border border-[#C6D6F5] text-[#1B49A8] text-[12px] font-semibold grid place-items-center mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{renderInline(item)}</span>
                  </li>
                ))}
              </ol>
            );
          } else {
            nodes.push(
              <ul
                key={`ul-${bIdx}-${keySuffix}`}
                className="list-disc pl-5 space-y-1 text-[#0F1728]"
              >
                {listBuffer.items.map((item, idx) => (
                  <li key={idx}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          }
          listBuffer = null;
        };

        lines.forEach((rawLine, lIdx) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(String(lIdx));
            return;
          }

          const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
          if (headingMatch) {
            flushList(String(lIdx));
            nodes.push(
              <div
                key={`h-${bIdx}-${lIdx}`}
                className="font-semibold text-[14.5px] text-[#0F1728] pt-1"
              >
                {renderInline(headingMatch[2])}
              </div>
            );
            return;
          }

          const olMatch = line.match(/^\d+\.\s+(.+)$/);
          if (olMatch) {
            if (listBuffer && listBuffer.type !== 'ol') flushList(String(lIdx));
            if (!listBuffer) listBuffer = { type: 'ol', items: [] };
            listBuffer.items.push(olMatch[1]);
            return;
          }

          const ulMatch = line.match(/^[-*]\s+(.+)$/);
          if (ulMatch) {
            if (listBuffer && listBuffer.type !== 'ul') flushList(String(lIdx));
            if (!listBuffer) listBuffer = { type: 'ul', items: [] };
            listBuffer.items.push(ulMatch[1]);
            return;
          }

          flushList(String(lIdx));
          nodes.push(
            <p key={`p-${bIdx}-${lIdx}`} className="leading-[1.6]">
              {renderInline(line)}
            </p>
          );
        });

        flushList('end');
        return <React.Fragment key={bIdx}>{nodes}</React.Fragment>;
      })}
    </div>
  );
};
