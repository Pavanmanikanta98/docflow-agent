'use client';

import { useState } from 'react';
import { Modal } from 'antd';
import api from '@/lib/api';

const CODE_URL = '/api/v1/assistant/code';
const SOURCE = 'git+https://github.com/Pavanmanikanta98/docflow-agent';
const DAY_SECONDS = 24 * 3600;

interface CodeStatus {
  active: boolean;
  expires_in_seconds: number;
}

const settingsFor = (code: string) =>
  JSON.stringify(
    {
      mcpServers: {
        docflow: {
          command: 'uvx',
          args: ['--from', SOURCE, 'docflow-mcp'],
          env: {
            DOCFLOW_CODE: code,
            DOCFLOW_FOLDER: '/full/path/to/your/folder',
            DOCFLOW_API_URL: api.defaults.baseURL,
            DOCFLOW_SITE_URL: window.location.origin,
          },
        },
      },
    },
    null,
    2,
  );

/** Makes the code an AI assistant connects with. The server never lets it approve. */
export function ConnectAssistant() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<CodeStatus | null>(null);
  const [settings, setSettings] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await work();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  const show = () => {
    setOpen(true);
    setSettings(null);
    setCopied(false);
    run(async () => setStatus((await api.get<CodeStatus>(CODE_URL)).data));
  };

  const create = () =>
    run(async () => {
      const { data } = await api.post<{ code: string; expires_in_seconds: number }>(CODE_URL);
      setSettings(settingsFor(data.code));
      setCopied(false);
      setStatus({ active: true, expires_in_seconds: data.expires_in_seconds });
    });

  const cancel = () =>
    run(async () => {
      await api.delete(CODE_URL);
      setSettings(null);
      setStatus({ active: false, expires_in_seconds: 0 });
    });

  const copy = async () => {
    if (!settings) return;
    try {
      await navigator.clipboard.writeText(settings);
      setCopied(true);
    } catch {
      setCopied(false); // the text is on screen and can be selected by hand
    }
  };

  const days = Math.ceil((status?.expires_in_seconds ?? 0) / DAY_SECONDS);

  return (
    <>
      <button type="button" className="link mt-3 min-h-11 cursor-pointer" onClick={show}>
        Connect an assistant
      </button>
      <Modal
        title="Connect an AI assistant"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={600}
        destroyOnHidden
        centered
      >
        <p className="text-[1rem]">
          It can send documents and read the results. It can&apos;t approve anything; you do that
          here.
        </p>
        {settings ? (
          <>
            <p className="mt-4 text-[1rem]">
              Paste this into your assistant&apos;s MCP settings and change the folder. The code is
              shown only now, so treat it like a password.
            </p>
            <pre
              tabIndex={0}
              aria-label="Assistant settings"
              className="mt-3 max-h-72 overflow-auto border border-edge bg-desk p-3 text-[0.8125rem] leading-relaxed"
            >
              {settings}
            </pre>
          </>
        ) : (
          status?.active && (
            <p className="mt-4 text-[1rem]">
              An assistant is connected for {days} more {days === 1 ? 'day' : 'days'}. A new code
              replaces it.
            </p>
          )
        )}
        {failed && (
          <p role="alert" className="mt-4 text-pencil">
            The server did not answer. It may be waking up, so try again in a minute.
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {settings ? (
            <button type="button" className="btn btn-primary" onClick={copy}>
              {copied ? 'Copied' : 'Copy settings'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={create}>
              {status?.active ? 'Make a new code' : 'Make a code'}
            </button>
          )}
          {status?.active && (
            <button type="button" className="btn btn-danger" disabled={busy} onClick={cancel}>
              Disconnect
            </button>
          )}
          <a
            className="link"
            href="https://github.com/Pavanmanikanta98/docflow-agent/blob/main/docs/connect-an-assistant.md"
          >
            How to set it up
          </a>
        </div>
      </Modal>
    </>
  );
}
