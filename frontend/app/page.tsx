import type { ReactNode } from 'react';
import DocumentUploader from '@/components/DocumentUploader';
import { CaseReplay } from '@/components/desk/CaseReplay';

const CONTACT_EMAIL = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'contact@yourdomain.com').split(
  ',',
)[0];
const GITHUB_URL =
  process.env.NEXT_PUBLIC_GITHUB_URL ?? 'https://github.com/Pavanmanikanta98/docflow-agent';

interface Measurement {
  what: string;
  score: string;
  meaning: string;
  date: string;
  file: string;
}

/** Copied from committed files; the last column links each one. Bad ones stay in. */
const measurements: Measurement[] = [
  {
    what: 'Fields read correctly, 32 test documents',
    score: '262 of 274',
    meaning:
      'gpt-oss-20b, one run. 12 of the documents are built to trick it. The invoice prompt has changed since.',
    date: '18 Sep 2026',
    file: 'evals/results/SUMMARY.md',
  },
  {
    what: 'The same documents, stricter scorer',
    score: '235 of 261',
    meaning: 'One rate-limit error cost 8 fields. This is also the run where the model got fooled.',
    date: '28 Sep 2026',
    file: 'evals/results/2026-09-28-openai-gpt-oss-20b.json',
  },
  {
    what: 'Real photographed receipts',
    score: '35.5%',
    meaning:
      'Poor. 50 Indonesian till receipts, a format this was not built for. Test on your own scans first.',
    date: '26 Sep 2026',
    file: 'evals/results/2026-09-26-ocr-openai-gpt-oss-20b.json',
  },
  {
    what: 'Totals copied into the subtotal, caught by code',
    score: '16 of 16',
    meaning:
      'The most common mistake in our error log, made on purpose. Tuned on these same invoices.',
    date: '22 Dec 2026',
    file: 'evals/results/2026-12-22-evidence.json',
  },
  {
    what: 'Wrong values from two recorded runs, caught by code',
    score: '2 of 13',
    meaning:
      'Low, and worth knowing. The other 11 are printed on the page but are the wrong ones, or are written differently.',
    date: '22 Dec 2026',
    file: 'evals/results/2026-12-22-evidence.json',
  },
  {
    what: 'Correct values the evidence check objects to',
    score: '6 of 219',
    meaning: 'False alarms. Mostly a badly scanned page and totals the contract never prints.',
    date: '22 Dec 2026',
    file: 'evals/results/2026-12-22-evidence.json',
  },
  {
    what: 'Cost for each document',
    score: 'Not measured',
    meaning: 'No run has recorded token counts for each document yet.',
    date: '',
    file: 'evals/results/2026-09-24-cost.json',
  },
];

const questions: { ask: string; answer: ReactNode }[] = [
  {
    ask: 'Why not paste the invoice into a chatbot?',
    answer:
      'For one invoice, do that. For a stack of them, you need the same fields every time, a queue, and something other than the model deciding what is safe to pass on. Here that is plain code: it looks each value up and adds the sum up again.',
  },
  {
    ask: 'Why not Rossum, Textract or Document AI?',
    answer:
      'They do more: more formats, support contracts, connectors. Several also show sources and confidence scores. Choose this when you want to read and change every rule yourself, run it without a platform fee, and see its mistakes published next to its scores.',
  },
  {
    ask: 'When is this the wrong choice?',
    answer:
      'Photographed receipts, document types other than invoices and contracts, or a team that needs logins and an audit trail today. None of that is built.',
  },
  {
    ask: 'What happens to my file?',
    answer:
      'It is deleted as soon as it passes, fails, or you have reviewed it. If you never review it, it goes an hour after it was processed. The extracted fields and the short lines quoted as evidence are kept in the database. On this demo the text goes to Groq to be read.',
  },
];

export default function Home() {
  return (
    <>
      <section className="pt-10 sm:pt-16">
        <div className="grid items-end gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <h1 className="display text-[clamp(2.6rem,6.4vw,5.25rem)]">
            Data from documents, with receipts
          </h1>
          <div className="lg:pb-2">
            <p className="max-w-[34rem] text-[1.1875rem] leading-normal">
              DocFlow reads invoices and contracts, then makes every value point to the line it came
              from. What can&apos;t be traced, or doesn&apos;t add up, waits for a person.
            </p>
            <a href="#upload" className="btn btn-primary mt-5">
              Try it on a document
            </a>
          </div>
        </div>
        <div className="mt-12 sm:mt-16">
          <CaseReplay />
        </div>
      </section>

      <section id="upload" className="mt-28 border-t-2 border-ink pt-10 sm:mt-36">
        <h2 className="display text-[clamp(2rem,4vw,3.25rem)]">Try to fool it</h2>
        <p className="mt-4 max-w-[38rem] text-[1.125rem]">
          This one is live. Send a sample or a file of your own; there is nothing to sign up for.
          The server sleeps when idle, so the first run can take a minute to start.
        </p>
        <div className="mt-9">
          <DocumentUploader />
        </div>
      </section>

      <section id="results" className="mt-28 border-t-2 border-ink pt-10 sm:mt-36">
        <h2 className="display text-[clamp(2rem,4vw,3.25rem)]">What we measured, good and bad</h2>
        <p className="mt-4 max-w-[38rem] text-[1.125rem]">
          Each line links to the file it was copied from. Small test sets, mostly single runs, so
          read them as evidence and not as a promise.
        </p>
        <ul className="mt-9">
          {measurements.map((row) => (
            <li
              key={row.what}
              className="grid gap-x-10 gap-y-1 border-b border-rule py-5 md:grid-cols-[minmax(0,1.1fr)_11rem_minmax(0,1.3fr)]"
            >
              <p className="text-[1.125rem] font-[560] leading-snug">{row.what}</p>
              <p className="text-[1.5rem] font-[640] leading-tight tabular-nums md:text-right">
                {row.score}
              </p>
              <p className="text-[0.9688rem] leading-relaxed text-soft">
                {row.meaning}{' '}
                <a
                  className="link whitespace-nowrap"
                  href={`${GITHUB_URL}/blob/main/${row.file}`}
                  aria-label={`Source file for: ${row.what}`}
                >
                  {row.date || 'See the file'}
                </a>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section id="why" className="mt-28 border-t-2 border-ink pt-10 sm:mt-36">
        <h2 className="display text-[clamp(2rem,4vw,3.25rem)]">Should you use this?</h2>
        <dl className="mt-9 grid gap-x-16 gap-y-10 md:grid-cols-2">
          {questions.map(({ ask, answer }) => (
            <div key={ask}>
              <dt className="text-[1.3125rem] font-[620] leading-snug">{ask}</dt>
              <dd className="mt-2 max-w-[36rem] leading-relaxed text-soft">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="contact" className="mt-28 border-t-2 border-ink pt-10 sm:mt-36">
        <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <h2 className="display text-[clamp(2rem,4vw,3.25rem)]">
            Your documents will break it in a new way
          </h2>
          <div>
            <p className="max-w-[34rem] text-[1.125rem]">
              I&apos;m Pavan Manikanta, and I built this. Tell me how yours are different, and
              I&apos;ll tell you honestly whether it is worth building for.
            </p>
            <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a className="btn btn-primary" href={`mailto:${CONTACT_EMAIL}`}>
                Write to me
              </a>
              <a className="link" href={GITHUB_URL}>
                Read the code
              </a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
