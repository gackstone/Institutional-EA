import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { MetaHead } from '../components/common/MetaHead';
import { ChatMessageList } from '../components/chat/ChatMessageList';
import { ChatComposer } from '../components/chat/ChatComposer';
import {
  BarChart3,
  BookOpen,
  Brain,
  Clock,
  Globe,
  Plus,
  ShieldCheck,
  Zap,
  TrendingDown,
  Trash2
} from 'lucide-react';

const SUGGESTION_CARDS = [
  {
    icon: BarChart3,
    title: 'Review my performance',
    prompt: 'How did I perform overall across my trading history?'
  },
  {
    icon: TrendingDown,
    title: 'Find my losing patterns',
    prompt: 'What were my most common losing-trade characteristics?'
  },
  {
    icon: Clock,
    title: 'Compare my sessions',
    prompt: 'Show me my performance during London vs New York session.'
  },
  {
    icon: ShieldCheck,
    title: 'Size a trade correctly',
    prompt: 'How do I calculate position size?'
  },
  {
    icon: Globe,
    title: 'Understand market news',
    prompt: 'How do NFP and CPI move the market?'
  },
  {
    icon: Brain,
    title: 'Fix revenge trading',
    prompt: 'How do I stop revenge trading?'
  }
];

const RAIL_SECTIONS: { label: string; icon: React.ElementType; prompts: string[] }[] = [
  {
    label: 'Your journal',
    icon: BookOpen,
    prompts: [
      'How did I perform overall across my trading history?',
      'What were my most common losing-trade characteristics?',
      'Which trades should I manually review to improve discipline?'
    ]
  },
  {
    label: 'Forex knowledge',
    icon: Globe,
    prompts: [
      'What are the trading sessions and best time to trade?',
      'How do central banks affect currencies?',
      'What is support and resistance?',
      'How do I backtest a strategy?'
    ]
  },
  {
    label: 'Risk & mindset',
    icon: ShieldCheck,
    prompts: [
      'What is a good risk-to-reward ratio?',
      'How does drawdown affect recovery?',
      'Tell me about trading psychology'
    ]
  }
];

const greetingForHour = (): string => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
};

export interface AICoachPageProps {
  compact?: boolean;
}

export const AICoachPage: React.FC<AICoachPageProps> = ({ compact = false }) => {
  const { user } = useAuth();
  const firstName = user?.first_name || '';
  const { messages, isLoading, sendMessage, clearConversation } = useChat();
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  const isEmpty = messages.length === 0;
  const greeting = useMemo(() => greetingForHour(), []);

  const handleConfirmClear = () => {
    clearConversation();
    setShowClearConfirm(false);
  };

  if (compact) {
    return (
      <div className="w-full h-full flex flex-col min-h-0 animate-in fade-in duration-200">
        {isEmpty ? (
          <div className="flex-1 flex flex-col justify-center space-y-4 px-2 py-4">
            <div className="text-center space-y-1">
              <div className="w-10 h-10 mx-auto rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-2">
                <Zap className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-content-primary">How can I help you today?</h4>
              <p className="text-xs text-content-muted">
                Ask questions about your trading stats, currency pairs, or risk strategy.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-content-muted uppercase tracking-wider block font-bold">
                Suggested Prompts:
              </span>
              <div className="space-y-1">
                {SUGGESTION_CARDS.slice(0, 4).map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => sendMessage(s.prompt)}
                    className="w-full text-left p-2 rounded-xl bg-surface-secondary hover:bg-surface border border-border-subtle hover:border-primary/40 text-xs text-content-secondary hover:text-content-primary flex items-center gap-2 transition"
                  >
                    <s.icon className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">{s.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <ChatMessageList compact={true} />
        )}
        <ChatComposer compact={true} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto flex gap-6 lg:gap-8 min-h-[calc(100dvh-9rem)] animate-in fade-in duration-300">
      <MetaHead
        title="ArcadeFx AI Trading Coach — Intelligent Journal Analysis & Forex Knowledge"
        description="Interact with the ArcadeFx AI Trading Coach. Grounded in your MetaTrader 5 execution data, journal analytics, and deep forex knowledge."
      />

      {/* Desktop Side Rail */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 space-y-5 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => clearConversation()}
            disabled={isLoading}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border border-border-subtle bg-surface hover:bg-surface-secondary text-xs font-bold text-content-primary transition shadow-xs disabled:opacity-50"
          >
            <Plus className="w-4 h-4 text-primary" />
            <span>New Chat</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              aria-label="Clear chat history"
              title="Clear chat history"
              className="p-2.5 rounded-2xl border border-border-subtle bg-surface hover:bg-loss-tint text-content-muted hover:text-loss transition shadow-xs"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {showClearConfirm && (
          <div className="p-3 bg-surface-secondary border border-border rounded-xl text-xs space-y-2 animate-in fade-in duration-150">
            <span className="text-content-primary font-medium block">Clear conversation history?</span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleConfirmClear}
                className="px-2.5 py-1 rounded-md bg-rose-500 hover:bg-rose-600 text-white font-bold text-[11px]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-2.5 py-1 rounded-md border border-border text-content-muted hover:text-content-primary text-[11px]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {RAIL_SECTIONS.map((section) => (
          <div key={section.label} className="space-y-1.5">
            <div className="flex items-center gap-2 px-2 text-xs font-semibold text-content-muted">
              <section.icon className="w-3.5 h-3.5 text-primary" />
              <span>{section.label}</span>
            </div>
            {section.prompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                disabled={isLoading}
                className="w-full text-left text-xs leading-snug text-content-secondary hover:text-content-primary hover:bg-surface-secondary rounded-xl px-3 py-2 transition disabled:opacity-50"
              >
                {p}
              </button>
            ))}
          </div>
        ))}
      </aside>

      {/* Main Conversation Column */}
      <section className="flex-1 min-w-0 flex flex-col h-[calc(100dvh-9rem)]">
        {isEmpty ? (
          <div className="flex-1 flex flex-col justify-center py-6 overflow-y-auto">
            <div className="max-w-3xl w-full mx-auto space-y-6 sm:space-y-8 px-2 sm:px-4">
              {/* Greeting */}
              <div className="space-y-2 sm:space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <Zap className="w-5 h-5" />
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-content-primary">
                  {greeting}
                  {firstName ? `, ${firstName}` : ''}
                </h1>
                <p className="text-sm sm:text-base text-content-secondary">
                  What would you like to explore in your trading today?
                </p>
              </div>

              {/* Suggestion Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {SUGGESTION_CARDS.map((card, idx) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => sendMessage(card.prompt)}
                    className={`group text-left p-3.5 sm:p-4 rounded-2xl bg-surface border border-border-subtle hover:border-primary/40 hover:bg-surface-secondary transition items-start gap-3 ${
                      idx >= 4 ? 'hidden lg:flex' : 'flex'
                    }`}
                  >
                    <span className="p-2 rounded-xl bg-primary/10 text-primary shrink-0 mt-0.5">
                      <card.icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs sm:text-sm font-semibold text-content-primary">
                        {card.title}
                      </span>
                      <span className="block text-xs text-content-secondary mt-0.5 leading-snug">
                        {card.prompt}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              <ChatComposer />
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 max-w-3xl w-full mx-auto px-2 sm:px-4">
            {/* Header with Clear button on mobile/tablet */}
            <div className="flex items-center justify-between py-2 border-b border-border-subtle shrink-0">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 rounded-full bg-profit animate-pulse" />
                <span className="text-xs font-bold text-content-primary">ArcadeFx AI Assistant</span>
              </div>
              <button
                type="button"
                onClick={() => clearConversation()}
                disabled={isLoading}
                className="text-xs text-content-muted hover:text-loss flex items-center space-x-1 p-1 rounded-lg transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear chat</span>
              </button>
            </div>

            <ChatMessageList />
            <ChatComposer />
          </div>
        )}
      </section>
    </div>
  );
};

export default AICoachPage;
