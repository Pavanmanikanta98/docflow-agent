'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { Drawer } from 'antd';
import { Menu, Moon, Sun } from 'lucide-react';
import { TourTrigger } from '@/components/AppTour';
import { UsageBanner } from '@/components/SettingsModal';
import { useHydrated } from '@/lib/useHydrated';

const GITHUB_URL =
  process.env.NEXT_PUBLIC_GITHUB_URL ?? 'https://github.com/Pavanmanikanta98/docflow-agent';

const navLinks = [
  { href: '/#upload', label: 'Try it' },
  { href: '/#results', label: 'Results' },
  { href: '/#why', label: 'Why this' },
  { href: '/documents', label: 'Your documents', tour: 'nav-documents' },
  { href: GITHUB_URL, label: 'Source' },
];

const iconButton =
  'flex h-11 w-11 cursor-pointer items-center justify-center rounded-md hover:bg-desk-deep';

export function Navbar() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useHydrated();
  const [menuOpen, setMenuOpen] = useState(false);
  const dark = resolvedTheme === 'dark';

  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-desk">
      <div className="mx-auto flex h-16 max-w-[84rem] items-center justify-between gap-4 px-4 sm:px-8">
        <Link
          href="/"
          className="text-[1.25rem] font-[680] text-ink tracking-[-0.02em] [font-stretch:112%]"
        >
          DocFlow
        </Link>
        <nav className="hidden items-center gap-7 text-[0.9688rem] font-[520] lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              data-tour={link.tour}
              className="text-soft decoration-1 underline-offset-[6px] hover:text-ink hover:underline"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex h-11 items-center gap-1">
          {mounted && (
            <>
              <UsageBanner />
              <TourTrigger className="hidden min-h-11 cursor-pointer rounded-md px-2.5 text-[0.9375rem] text-soft hover:bg-desk-deep lg:block" />
              <button
                type="button"
                className={iconButton}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={() => setTheme(dark ? 'light' : 'dark')}
              >
                {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </button>
              <button
                type="button"
                data-testid="menu-button"
                className={`${iconButton} lg:hidden`}
                aria-label="Open menu"
                onClick={() => setMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
      <Drawer
        title="DocFlow"
        placement="right"
        size="default"
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      >
        <nav className="flex flex-col" data-testid="menu-drawer">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="border-b border-rule py-3.5 text-lg font-[560]"
            >
              {link.label}
            </Link>
          ))}
          <TourTrigger
            className="cursor-pointer py-3.5 text-left text-lg font-[560]"
            onStart={() => setMenuOpen(false)}
          />
        </nav>
      </Drawer>
    </header>
  );
}
