import React from 'react';
import { Logo } from './Logo';

interface InstitutionalBrandProps {
  compact?: boolean;
  className?: string;
  imageClassName?: string;
  size?: number;
}

/**
 * ArcadeFxBrand (exported as InstitutionalBrand for backward compatibility)
 * Renders the canonical gold ArcadeFX logo with red and blue candlesticks.
 */
export const ArcadeFxBrand: React.FC<InstitutionalBrandProps> = ({
  compact = false,
  className = '',
  size,
}) => (
  <span className={`inline-flex min-w-0 items-center ${className}`}>
    <Logo
      variant={compact ? 'mark' : 'full'}
      size={size ?? (compact ? 28 : 48)}
      alt="ArcadeFX"
      priority
    />
  </span>
);

export const InstitutionalBrand = ArcadeFxBrand;
export default ArcadeFxBrand;
