import React, { useEffect, useRef } from 'react';
import {
  Zap,
  BarChart3,
  TrendingUp,
  Lightbulb,
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import { ChatMessage, useChat } from '../../context/ChatContext';

/* ------------------------------------------------------------------ */
/* Lightweight markdown renderer (headings, bold, italic, lists, tables) */
/* ------------------------------------------------------------------ */

const renderInline = (text: string): React.ReactNode[] => {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-content-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={i} className="italic text-content-secondary">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

export const MarkdownBlock: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      blocks.push(
        <h3 key={key++} className="text-sm font-bold text-content-primary tracking-tight pt-1">
          {renderInline(heading[2])}
        </h3>
      );
      i++;
      continue;
    }

    // Table
    if (line.trim().startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i]
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      if (head) {
        blocks.push(
          <div key={key++} className="overflow-x-auto rounded-xl border border-border-subtle my-2">
            <table className="w-full text-xs">
              <thead className="bg-surface-secondary text-content-secondary">
                <tr>
                  {head.map((c, ci) => (
                    <th key={ci} className="text-left font-semibold px-3 py-2">
                      {renderInline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((r, ri) => (
                  <tr key={ri} className="border-t border-border-subtle">
                    {r.map((c, ci) => (
                      <td key={ci} className="px-3 py-2 text-content-primary">
                        {renderInline(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Bullet list
    if (/^\s*[-•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={key++} className="space-y-1.5 my-1.5">
          {items.map((it, ii) => (
            <li key={ii} className="flex gap-2">
              <span className="mt-[7px] w-1 h-1 rounded-full bg-primary shrink-0" />
              <span>{renderInline(it)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={key++} className="space-y-1.5 my-1.5">
          {items.map((it, ii) => (
            <li key={ii} className="flex gap-2">
              <span className="text-primary font-semibold w-4 shrink-0 text-right">{ii + 1}.</span>
              <span>{renderInline(it)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={key++} className="leading-relaxed">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-2.5 text-xs sm:text-[13px] leading-relaxed text-content-primary">{blocks}</div>;
};

const THINKING_STEPS = [
  'Reading your question…',
  'Checking your trading data…',
  'Putting the answer together…'
];

export const ChatMessageList: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { messages, isLoading, thinkingStep, sendMessage, retryMessage } = useChat();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  const hasEntries = (o?: Record<string, any>) => !!o && Object.keys(o).length > 0;

  return (
    <div className="flex-1 overflow-y-auto space-y-4 px-1 py-2 sm:px-2" role="log" aria-live="polite">
      {messages.map((msg) =>
        msg.sender === 'user' ? (
          <div key={msg.id} className="flex flex-col items-end gap-1">
            <div className="max-w-[85%] px-4 py-2.5 rounded-2xl rounded-tr-sm bg-primary text-white text-xs sm:text-[13px] leading-relaxed font-medium shadow-sm whitespace-pre-wrap break-words">
              {msg.text}
            </div>
            <span className="text-[10px] text-content-muted px-1.5">{msg.timestamp}</span>
          </div>
        ) : (
          <div key={msg.id} className="flex gap-2.5 sm:gap-3">
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
              <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <div className="flex-1 min-w-0 space-y-3">
              {msg.isError ? (
                <div className="p-3 rounded-xl bg-loss-tint border border-loss-border/40 text-xs text-loss space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Connection Issue</span>
                  </div>
                  <p>{msg.text}</p>
                  {msg.failedQuery && (
                    <button
                      type="button"
                      onClick={() => retryMessage(msg.id)}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-loss-tint hover:bg-loss/20 text-loss font-semibold transition"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <MarkdownBlock text={msg.text} />

                  {hasEntries(msg.observedData) && (
                    <div className="p-3 sm:p-4 rounded-xl bg-surface border border-border-subtle">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary mb-2.5">
                        <BarChart3 className="w-3.5 h-3.5 text-primary" />
                        From your journal
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                        {Object.entries(msg.observedData!).map(([k, v]) => (
                          <div key={k} className="min-w-0">
                            <div className="text-[10px] text-content-muted truncate">{k}</div>
                            <div className="text-xs sm:text-sm font-semibold text-content-primary truncate">
                              {String(v)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.patterns && msg.patterns.length > 0 && (
                    <div className="p-3 sm:p-4 rounded-xl bg-surface border border-border-subtle space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
                        <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
                        Patterns I noticed
                      </div>
                      <ul className="space-y-1 text-xs text-content-secondary leading-relaxed">
                        {msg.patterns.map((p, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="mt-[6px] w-1 h-1 rounded-full bg-amber-500 shrink-0" />
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.recommendations && msg.recommendations.length > 0 && (
                    <div className="p-3 sm:p-4 rounded-xl bg-primary/5 border border-primary/20 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                        <Lightbulb className="w-3.5 h-3.5" />
                        Suggested next steps
                      </div>
                      <ul className="space-y-1 text-xs text-content-secondary leading-relaxed">
                        {msg.recommendations.map((r, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="mt-[6px] w-1 h-1 rounded-full bg-primary shrink-0" />
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.followUps && msg.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.followUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => sendMessage(f)}
                          disabled={isLoading}
                          className="px-2.5 py-1 rounded-full bg-surface-secondary hover:bg-surface border border-border-subtle hover:border-primary/40 text-[11px] text-content-secondary hover:text-content-primary transition disabled:opacity-50 text-left"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              <span className="block text-[10px] text-content-muted">{msg.timestamp}</span>
            </div>
          </div>
        )
      )}

      {isLoading && (
        <div className="flex gap-2.5 sm:gap-3 items-center">
          <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Zap className="w-3.5 h-3.5 animate-pulse" />
          </span>
          <div className="flex items-center gap-2 text-xs text-content-muted">
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
            </span>
            <span>{THINKING_STEPS[thinkingStep]}</span>
          </div>
        </div>
      )}

      <div ref={endRef} />
    </div>
  );
};
