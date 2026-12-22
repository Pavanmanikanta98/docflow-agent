'use client';

import type { ReactNode } from 'react';
import { TourProvider, useTour } from '@reactour/tour';

const STEPS = [
  {
    target: 'logo',
    title: 'Watch a real run first',
    body: 'The front page replays recorded runs, including one where the model was fooled.',
  },
  {
    target: 'nav-upload',
    title: 'Then send a document',
    body: 'Use a sample or your own PDF, PNG or JPG. It is read, extracted and checked.',
  },
  {
    target: 'nav-documents',
    title: 'Find it again here',
    body: 'Anything marked "Needs you" was held. Open it to see why, and to fix or reject it.',
  },
  {
    target: 'theme-toggle',
    title: 'Light or dark',
    body: 'Your choice is remembered on this device.',
  },
];

const steps = STEPS.map(({ target, title, body }) => ({
  selector: `[data-tour="${target}"]`,
  content: (
    <div className="text-ink">
      <strong className="block text-[1.0625rem] font-[640]">{title}</strong>
      <p className="mt-1 text-[0.9375rem] leading-snug text-soft">{body}</p>
    </div>
  ),
}));

// Rendered inside TourProvider. Hidden on phones, where the menu holds the links.
function TourTrigger() {
  const { setIsOpen, setCurrentStep } = useTour();
  return (
    <button
      type="button"
      className="hidden min-h-11 cursor-pointer rounded-md px-2.5 text-[0.9375rem] text-soft hover:bg-desk-deep lg:block"
      onClick={() => {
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
      steps={steps}
      styles={{
        popover: (base) => ({
          ...base,
          borderRadius: 6,
          padding: '20px 24px',
          background: 'var(--sheet)',
          color: 'var(--ink)',
        }),
        badge: (base) => ({ ...base, background: 'var(--action)', color: 'var(--action-ink)' }),
        dot: (base, state) => ({
          ...base,
          background: state?.current ? 'var(--action)' : 'var(--rule)',
        }),
      }}
      padding={{ mask: 6, popover: [8, 10] }}
    >
      {children}
    </TourProvider>
  );
}

export { TourTrigger };
