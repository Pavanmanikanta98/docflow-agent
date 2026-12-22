'use client';

import { useEffect, useState } from 'react';
import { Modal } from 'antd';
import api from '@/lib/api';

interface UsageData {
  used: number;
  limit: number;
  remaining: number;
  reset_seconds: number;
}

const CONTACT_EMAIL = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'contact@yourdomain.com').split(
  ',',
)[0];

/** How many free runs this browser has left today. Asking also wakes the server. */
export function UsageBanner() {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    const fetchUsage = () => {
      api
        .get<UsageData>('/api/v1/usage')
        .then(({ data }) => {
          if (!ignore) setUsage(data);
        })
        .catch(() => {}); // the count just stays hidden
    };
    fetchUsage();
    const interval = setInterval(fetchUsage, 30000);
    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, []);

  if (!usage) return null;
  const hours = Math.max(1, Math.ceil(usage.reset_seconds / 3600));

  return (
    <>
      <button
        type="button"
        data-tour="settings"
        onClick={() => setOpen(true)}
        className={`min-h-11 cursor-pointer rounded-md px-2.5 text-[0.9375rem] tabular-nums hover:bg-desk-deep ${
          usage.remaining <= 0 ? 'font-[560] text-pencil' : 'text-soft'
        }`}
      >
        {usage.remaining} <span className="max-sm:sr-only">runs</span> left
      </button>
      <Modal
        title="Free runs today"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={440}
        destroyOnHidden
        centered
      >
        <p className="text-[1rem]">
          {usage.remaining} of {usage.limit} left. The count resets in about {hours}{' '}
          {hours === 1 ? 'hour' : 'hours'}, at midnight UTC.
        </p>
        <p className="mt-3 text-[1rem] text-soft">
          Everyone here shares one free model account. If you need more,{' '}
          <a className="link" href={`mailto:${CONTACT_EMAIL}`}>
            write to me
          </a>
          .
        </p>
      </Modal>
    </>
  );
}
