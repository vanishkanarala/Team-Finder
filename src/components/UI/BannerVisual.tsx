import { useState } from 'react';
import { Calendar, MapPin } from 'lucide-react';
import { formatShortDate } from '../../lib/utils.ts';

interface BannerVisualProps {
  src?: string;
  tone: 'violet' | 'navy' | 'indigo' | 'slate';
  title: string;
  mode: string;
  startDate: string;
  location: string;
}

const TONE_CLASSES = {
  violet: 'from-[#2e1065] via-[#4c1d95] to-[#0f172a]',
  navy: 'from-[#0f172a] via-[#1e293b] to-[#312e81]',
  indigo: 'from-[#1e1b4b] via-[#3730a3] to-[#0f172a]',
  slate: 'from-[#0f172a] via-[#334155] to-[#1e1b4b]',
};

export function BannerVisual({ src, tone, title, mode, startDate, location }: BannerVisualProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src && !failed);

  return (
    <div className={`relative h-44 w-full overflow-hidden rounded-t-2xl bg-gradient-to-br ${TONE_CLASSES[tone]}`}>
      {showImage ? (
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <svg
          className="absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 600 220"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <pattern id={`grid-${tone}`} width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M 36 0 L 0 0 0 36" fill="none" stroke="white" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="600" height="220" fill={`url(#grid-${tone})`} />
          <circle cx="510" cy="40" r="110" fill="#7c3aed" fillOpacity="0.45" />
          <circle cx="90" cy="210" r="95" fill="#6366f1" fillOpacity="0.3" />
        </svg>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-slate-950/10" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-200/95 mb-1">
          <span className="font-medium">{mode}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <Calendar className="h-3.5 w-3.5" />
            {formatShortDate(startDate)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{location}</span>
          </span>
        </div>
        <h3 className="font-display text-lg font-semibold leading-snug tracking-tight text-white line-clamp-1">
          {title}
        </h3>
      </div>
    </div>
  );
}
