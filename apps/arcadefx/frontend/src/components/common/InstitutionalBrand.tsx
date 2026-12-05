import React from 'react';

interface InstitutionalBrandProps {
  compact?: boolean;
  className?: string;
  imageClassName?: string;
}

export const InstitutionalBrand: React.FC<InstitutionalBrandProps> = ({
  compact = false,
  className = '',
  imageClassName = '',
}) => (
  <span className={`inline-flex min-w-0 items-center gap-3 ${className}`}>
    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950 shadow-sm">
      <img
        src="/brand/institutional-ea-logo.png"
        alt=""
        aria-hidden="true"
        width={40}
        height={40}
        className={`h-9 w-9 object-contain ${imageClassName}`}
      />
    </span>
    {!compact && (
      <span className="flex min-w-0 flex-col items-start leading-tight">
        <span className="truncate text-[17px] font-extrabold tracking-tight text-content-primary">Institutional EA</span>
        <span className="truncate text-xs font-medium text-content-secondary">powered by arcade fx</span>
      </span>
    )}
  </span>
);

export default InstitutionalBrand;
