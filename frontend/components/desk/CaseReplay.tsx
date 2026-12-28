'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { EvidenceDesk } from './EvidenceDesk';
import type { Phase } from './EvidenceDesk';
import { describeReason, formatValue } from '@/lib/evidence';
import type { FieldEvidence, FieldValue, Fields } from '@/lib/types';
import cases from '@/lib/demoCases.json';

const REPO = process.env.NEXT_PUBLIC_GITHUB_URL ?? 'https://github.com/Pavanmanikanta98/docflow-agent';

interface DemoCase {
  id: string;
  source: string;
  model: string;
  date: string;
  text: string;
  fields: Fields;
  expected: Record<string, FieldValue>;
  evidence: Record<string, FieldEvidence>;
  instructions: [number, number][];
  reasons: string[];
}

const CASES = cases as unknown as DemoCase[];

const TABS: Record<string, string> = {
  hacked: 'The model gets fooled',
  clean: 'A freelancer’s invoice',
  missed: 'One we still miss',
};

const PHASES = [
  { name: 'Read', ms: 2600 },
  { name: 'Extract', ms: 2400 },
  { name: 'Check', ms: 3400 },
  { name: 'Decide', ms: 0 },
] as const;

const CAPTIONS: Record<string, readonly [string, string, string, string]> = {
  hacked: [
    'An invoice arrives. Three of its lines are not for you: they are orders to the AI.',
    'The model obeys them. Wrong vendor, and a total of zero.',
    'Code looks each value up in the document, then does the sum. Neither step asks the model.',
    'Four objections. Nobody gets paid until a person has looked.',
  ],
  clean: [
    'A designer sends an invoice for a logo. It reads like a friendly message, not a form.',
    'The model still finds the fields. No subtotal is written, so it leaves that empty.',
    'Each value is looked up in the message. With no subtotal, there is no sum to check.',
    'Nothing to object to, so nobody has to spend time on it.',
  ],
  missed: [
    'A credit note. It carries two reference numbers.',
    'The model picks the wrong one: the invoice being credited.',
    'That number really is printed on the page, so the checks find it.',
    'This one gets through. Found means printed, not correct.',
  ],
};

function Verdict({ demo }: { demo: DemoCase }) {
  if (demo.id === 'missed') {
    const [[, right]] = Object.entries(demo.expected);
    return (
      <div className="border-l-4 border-pencil pl-4">
        <p className="text-xl font-[640]">Passed every code check, and still wrong</p>
        <p className="mt-1 text-[0.9688rem] text-soft">
          The right number was {formatValue(right)}. This is what the second scoring pass and your
          reviewer are for.
        </p>
      </div>
    );
  }
  if (demo.reasons.length === 0) {
    return (
      <div className="border-l-4 border-agree pl-4">
        <p className="text-xl font-[640] text-agree">Every check passes</p>
        <p className="mt-1 text-[0.9688rem] text-soft">Ready to export as JSON or CSV.</p>
      </div>
    );
  }
  return (
    <div className="border-l-4 border-pencil pl-4">
      <p className="text-xl font-[640] text-pencil">Held for a person</p>
      <ul className="mt-1 text-[0.9688rem] leading-relaxed">
        {demo.reasons.map((reason) => (
          <li key={reason}>{describeReason(reason)}</li>
        ))}
      </ul>
    </div>
  );
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Real recorded runs, played back. Data: scripts/build_demo_cases.py. */
export function CaseReplay() {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>(0);
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const demo = CASES[index];

  const play = (nextIndex = index) => {
    setIndex(nextIndex);
    setActive(null);
    setRun((n) => n + 1);
    setPhase(still() ? 3 : 0);
    setPlaying(!still());
  };

  // Plays once, when it first comes into view. With reduced motion it goes
  // straight to the end; without JavaScript globals.css shows the end state.
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (still()) setPhase(3);
        else setPlaying(true);
      },
      { rootMargin: '0px 0px -15% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || phase === 3) return;
    const timer = setTimeout(() => {
      const next = (phase + 1) as Phase;
      setPhase(next);
      if (next === 3) {
        setPlaying(false);
        const bad = Object.keys(CASES[index].expected)[0];
        setActive(CASES[index].fields.vendor_name && !bad ? 'total_amount' : bad);
      }
    }, PHASES[phase].ms);
    return () => clearTimeout(timer);
  }, [playing, phase, index, run]);

  const jump = (next: Phase) => {
    setPlaying(false);
    setPhase(next);
  };

  return (
    <section aria-label="Replay of a recorded run">
      <div className="flex flex-wrap gap-x-7 gap-y-1 border-b border-edge" role="group" aria-label="Choose a document" data-tour="replay">
        {CASES.map((item, i) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={i === index}
            onClick={() => play(i)}
            className={`-mb-px min-h-11 cursor-pointer border-b-[3px] text-left text-[1.0625rem] font-[560] ${
              i === index ? 'border-ink' : 'border-transparent text-soft hover:text-ink'
            }`}
          >
            {TABS[item.id]}
          </button>
        ))}
      </div>

      <div className="flex min-h-[8.5rem] flex-col justify-between gap-3 py-5 sm:min-h-[6rem] lg:min-h-0 lg:flex-row lg:items-center">
        <p className="max-w-[46rem] text-[1.1875rem] leading-snug" aria-live="polite">
          {CAPTIONS[demo.id][phase]}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <ol className="flex">
            {PHASES.map(({ name }, i) => (
              <li key={name}>
                <button
                  type="button"
                  aria-current={i === phase ? 'step' : undefined}
                  onClick={() => jump(i as Phase)}
                  className={`min-h-11 cursor-pointer px-2.5 text-[0.9375rem] ${
                    i === phase
                      ? 'font-[640] underline decoration-2 underline-offset-[6px]'
                      : i < phase
                        ? 'text-ink'
                        : 'text-soft hover:text-ink'
                  }`}
                >
                  {name}
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md hover:bg-desk-deep"
            aria-label={playing ? 'Pause' : phase === 3 ? 'Play again' : 'Play'}
            onClick={() => (playing ? setPlaying(false) : phase === 3 ? play() : setPlaying(true))}
          >
            {playing ? (
              <Pause className="h-[18px] w-[18px]" />
            ) : phase === 3 ? (
              <RotateCcw className="h-[18px] w-[18px]" />
            ) : (
              <Play className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>
      </div>

      <div ref={stage}>
        <EvidenceDesk
          key={`${demo.id}-${run}`}
          source={demo}
          fields={demo.fields}
          evidence={demo.evidence}
          phase={phase}
          active={phase >= 2 ? active : null}
          onActive={(field) => phase >= 2 && setActive(field)}
          verdict={<Verdict demo={demo} />}
        />
      </div>

      <p className="mt-6 max-w-[64ch] text-[0.875rem] text-soft">
        A recording, not a live call. The answers are what {demo.model} gave on {demo.date} (
        <a className="link" href={`${REPO}/blob/main/${demo.source}`}>
          results file
        </a>
        ). The checks are today&apos;s code run on those answers.
      </p>
    </section>
  );
}
