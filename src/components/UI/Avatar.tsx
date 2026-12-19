import { useState } from 'react';
import { getInitials } from '../../lib/utils.ts';

interface AvatarProps {
  src?: string;
  name: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

export function Avatar({ src, name, color = '#7C3AED', size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImg = Boolean(src && src.trim() && !failed);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full flex items-center justify-center font-display font-semibold text-white select-none ring-1 ring-slate-200/80 dark:ring-slate-700/80 ${SIZE_MAP[size]} ${className}`}
      style={!showImg ? { backgroundColor: color } : undefined}
    >
      {showImg ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}
