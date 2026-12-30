import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface ScrollIndicatorBoxProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  label?: string;
}

/**
 * Lightweight scrollable container that displays a bottom fade and
 * subtle downward chevron cue only when more content overflows below.
 */
export const ScrollIndicatorBox: React.FC<ScrollIndicatorBoxProps> = ({
  children,
  className = '',
  contentClassName = '',
  label = 'More below',
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const remaining = el.scrollHeight - el.clientHeight - el.scrollTop;
    setHasMoreBelow(remaining > 8);
  }, []);

  useEffect(() => {
    checkOverflow();
    const el = scrollRef.current;
    if (!el) return;

    const raf = window.requestAnimationFrame(checkOverflow);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(checkOverflow);
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    window.addEventListener('resize', checkOverflow);
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', checkOverflow);
    };
  }, [checkOverflow, children]);

  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${className}`}>
      <div
        ref={scrollRef}
        onScroll={checkOverflow}
        className={`min-h-0 flex-1 overflow-y-auto ${contentClassName}`}
      >
        {children}
      </div>

      {hasMoreBelow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 flex h-11 items-end justify-center bg-gradient-to-t from-[#120e0a]/95 via-[#120e0a]/65 to-transparent pb-1"
        >
          <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300/45 bg-[#1b150f]/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 shadow">
            {label}
            <ChevronDown className="h-3 w-3 animate-bounce text-amber-300" />
          </span>
        </div>
      )}
    </div>
  );
};
