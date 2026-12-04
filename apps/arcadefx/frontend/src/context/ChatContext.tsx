import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAccounts } from './AccountContext';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'coach';
  text: string;
  timestamp: string;
  observedData?: Record<string, any>;
  calculatedStats?: Record<string, any>;
  patterns?: string[];
  recommendations?: string[];
  followUps?: string[];
  isError?: boolean;
  failedQuery?: string;
}

export interface ChatContextType {
  messages: ChatMessage[];
  inputText: string;
  setInputText: (text: string) => void;
  isLoading: boolean;
  thinkingStep: number;
  isFloatingOpen: boolean;
  setIsFloatingOpen: (open: boolean) => void;
  toggleFloating: () => void;
  sendMessage: (textToSend?: string) => Promise<void>;
  retryMessage: (failedMessageId: string) => Promise<void>;
  clearConversation: () => void;
}

const STORAGE_KEY = 'arcadefx_ai_chat_history_v1';
const THINKING_STEPS = [
  'Reading your question…',
  'Checking your trading data…',
  'Putting the answer together…'
];

const nowLabel = (): string => {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { selectedAccountId } = useAccounts();
  const { user } = useAuth();

  // Load persisted history from localStorage safely
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to parse saved chat history:', e);
    }
    return [];
  });

  const [inputText, setInputText] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [thinkingStep, setThinkingStep] = useState<number>(0);
  const [isFloatingOpen, setIsFloatingOpen] = useState<boolean>(false);

  // Sync messages to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {
      console.warn('Failed to persist chat messages:', e);
    }
  }, [messages]);

  // Rotate thinking status text while waiting
  useEffect(() => {
    if (!isLoading) {
      setThinkingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setThinkingStep((prev) => (prev + 1) % THINKING_STEPS.length);
    }, 1400);
    return () => clearInterval(timer);
  }, [isLoading]);

  const toggleFloating = useCallback(() => {
    setIsFloatingOpen((prev) => !prev);
  }, []);

  const sendMessage = useCallback(
    async (textToSend?: string) => {
      const query = (textToSend ?? inputText).trim();
      if (!query || isLoading) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'user',
        text: query,
        timestamp: nowLabel()
      };

      setMessages((prev) => [...prev, userMsg]);
      if (!textToSend) {
        setInputText('');
      }
      setIsLoading(true);

      try {
        const res: any = await api.askAICoach(query, selectedAccountId, user?.first_name);
        const coachMsg: ChatMessage = {
          id: `coach-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sender: 'coach',
          text: res?.answer || "I've analyzed your question, but could not produce a response.",
          observedData: res?.observedData,
          calculatedStats: res?.calculatedStats,
          patterns: res?.patterns,
          recommendations: res?.recommendations,
          followUps: res?.followUps,
          timestamp: nowLabel()
        };
        setMessages((prev) => [...prev, coachMsg]);
      } catch (err: any) {
        const errorMsg: ChatMessage = {
          id: `coach-err-${Date.now()}`,
          sender: 'coach',
          text: `I couldn't process that just now: ${err?.message || 'unknown error'}. Please try again.`,
          timestamp: nowLabel(),
          isError: true,
          failedQuery: query
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [inputText, isLoading, selectedAccountId, user?.first_name]
  );

  const retryMessage = useCallback(
    async (failedMessageId: string) => {
      if (isLoading) return;
      const failedMsg = messages.find((m) => m.id === failedMessageId);
      if (!failedMsg || !failedMsg.failedQuery) return;

      const queryToRetry = failedMsg.failedQuery;
      // Remove the error message from history
      setMessages((prev) => prev.filter((m) => m.id !== failedMessageId));
      await sendMessage(queryToRetry);
    },
    [isLoading, messages, sendMessage]
  );

  const clearConversation = useCallback(() => {
    if (isLoading) return;
    setMessages([]);
    setInputText('');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, [isLoading]);

  return (
    <ChatContext.Provider
      value={{
        messages,
        inputText,
        setInputText,
        isLoading,
        thinkingStep,
        isFloatingOpen,
        setIsFloatingOpen,
        toggleFloating,
        sendMessage,
        retryMessage,
        clearConversation
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = (): ChatContextType => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};
