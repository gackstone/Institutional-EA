import React, { useRef, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';
import { useChat } from '../../context/ChatContext';

export interface ChatComposerProps {
  placeholder?: string;
  compact?: boolean;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  placeholder = 'Ask about your trades, setups, or forex concepts…',
  compact = false
}) => {
  const { inputText, setInputText, isLoading, sendMessage } = useChat();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, compact ? 120 : 160)}px`;
  }, [inputText, compact]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading && inputText.trim()) {
        sendMessage();
      }
    }
  };

  const handleSend = () => {
    if (!isLoading && inputText.trim()) {
      sendMessage();
    }
  };

  return (
    <div className="w-full shrink-0 pt-2">
      <div className="flex items-end gap-2 bg-surface border border-border-subtle rounded-2xl p-1.5 pl-3 sm:pl-4 shadow-sm focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/30 transition">
        <textarea
          ref={textareaRef}
          rows={1}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Message prompt"
          disabled={isLoading}
          className="flex-1 bg-transparent resize-none text-xs sm:text-sm text-content-primary placeholder-content-muted py-2 focus:outline-none max-h-36 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={isLoading || !inputText.trim()}
          aria-label="Send message"
          title="Send message"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary hover:bg-primary-hover text-white flex items-center justify-center shrink-0 disabled:opacity-30 disabled:cursor-not-allowed transition shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowUp className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
      <p className="text-[10px] text-content-muted text-center mt-1.5 leading-tight">
        ArcadeFx analyzes trading journals &amp; macro fundamentals. Educational, not financial advice.
      </p>
    </div>
  );
};
