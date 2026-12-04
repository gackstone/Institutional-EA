import React from 'react';
import { Calendar, Newspaper, Globe, RefreshCw } from 'lucide-react';

type ActiveTab = 'calendar' | 'news' | 'macro';

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

/**
 * Tab navigation for the News page. Uses existing Tailwind tokens and mimics the
 * visual layout from the reference image while keeping the current color theme.
 */
export const NewsNavigationTabs: React.FC<Props> = ({ activeTab, setActiveTab, onRefresh, isRefreshing }) => (
  <div className="flex items-center gap-1.5 p-1 bg-surface-secondary border border-border-subtle rounded-xl">
    <button
      onClick={() => setActiveTab('calendar')}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
        activeTab === 'calendar' ? 'bg-accent-primary text-white shadow-xs' : 'text-content-muted hover:text-content-primary'
      }`}
    >
      <Calendar className="w-3.5 h-3.5" />
      <span>Calendar</span>
    </button>
    <button
      onClick={() => setActiveTab('news')}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
        activeTab === 'news' ? 'bg-accent-primary text-white shadow-xs' : 'text-content-muted hover:text-content-primary'
      }`}
    >
      <Newspaper className="w-3.5 h-3.5" />
      <span>News Feed</span>
    </button>
    <button
      onClick={() => setActiveTab('macro')}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
        activeTab === 'macro' ? 'bg-accent-primary text-white shadow-xs' : 'text-content-muted hover:text-content-primary'
      }`}
    >
      <Globe className="w-3.5 h-3.5" />
      <span>Macro Pulse</span>
    </button>
    {/* Refresh control – visible on the right side */}
    <button
      onClick={onRefresh}
      disabled={isRefreshing}
      className="ml-auto p-1.5 rounded-md text-content-muted hover:text-content-primary transition"
    >
      <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
    </button>
  </div>
);
