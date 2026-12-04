import React from 'react';
import { Calendar, Newspaper, Globe } from 'lucide-react';

/**
 * Header for the News page (Forex Intelligence & News).
 * Re‑uses the existing theme tokens (surface, border, accent, etc.)
 * and simply restructures the markup to match the supplied design reference.
 */
export const NewsPageHeader: React.FC<{ activeTab: 'calendar' | 'news' | 'macro' }> = ({ activeTab }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface border border-border-subtle p-3.5 sm:p-4 rounded-2xl shadow-xs">
    <div className="flex items-center space-x-3">
      <span className="p-2.5 rounded-xl bg-accent-primary/10 text-accent-primary border border-accent-primary/20 shrink-0">
        {activeTab === 'calendar' ? (
          <Calendar className="w-5 h-5" />
        ) : activeTab === 'news' ? (
          <Newspaper className="w-5 h-5" />
        ) : (
          <Globe className="w-5 h-5" />
        )}
      </span>
    </div>
    {/* Future space for notification / settings icons if needed */}
    <div className="flex items-center gap-2">
      {/* Placeholder icons – can be replaced with actual controls later */}
    </div>
  </div>
);
