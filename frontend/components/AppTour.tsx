'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { TourProvider, useTour } from '@reactour/tour';
import type { StepType } from '@reactour/tour';
import pages from '@/lib/tour.json';

interface Stop {
  target: string;
  title: string;
  body: string;
}

const selector = (target: string) => `[data-tour="${target}"]`;

const stopsFor = (pathname: string): Stop[] => {
  if (pathname.startsWith('/review')) return pages.review;
  if (pathname.startsWith('/documents')) return pages.documents;
  return pages.home;
};

const isShown = ({ target }: Stop) =>
  (document.querySelector(selector(target))?.getClientRects().length ?? 0) > 0;

const toStep = ({ target, title, body }: Stop): StepType => ({
  selector: selector(target),
  position: target === 'review-decision' ? 'top' : 'bottom',
  content: (
    <div className="text-ink">
      <strong className="block text-[1.0625rem] font-[640]">{title}</strong>
      <p className="mt-1 text-[0.9375rem] leading-snug text-soft">{body}</p>
    </div>
  ),
});

/** Starts the tour of the current page. A stop that is not on screen here is left out. */
export function TourTrigger({
  className,
  onStart,
}: {
  className: string;
  onStart?: () => void;
}) {
  const pathname = usePathname();
  const { setIsOpen, setCurrentStep, setSteps } = useTour();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onStart?.();
        setSteps?.(stopsFor(pathname).filter(isShown).map(toStep));
        setCurrentStep(0);
        setIsOpen(true);
      }}
    >
      Tour
    </button>
  );
}

export function AppTour({ children }: { children: ReactNode }) {
  return (
    <TourProvider
      steps={[]}
      scrollSmooth
      // Clear of the sticky header. Pressing Run mid-tour would leave the page.
      inViewThreshold={{ x: 0, y: 90 }}
      disableInteraction
      styles={{
        popover: (base) => ({
          ...base,
          borderRadius: 6,
          maxWidth: 'min(22rem, calc(100vw - 2rem))',
          padding: '20px 24px',
          background: 'var(--sheet)',
          color: 'var(--ink)',
        }),
        badge: (base) => ({ ...base, left: 12, background: 'var(--action)', color: 'var(--action-ink)' }),
        dot: (base, state) => ({
          ...base,
          background: state?.current ? 'var(--action)' : 'var(--rule)',
        }),
      }}
      padding={{ mask: 6, popover: [8, 0] }}
    >
      {children}
    </TourProvider>
  );
}
