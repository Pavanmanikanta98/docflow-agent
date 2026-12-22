'use client';

import React from 'react';
import { ConfigProvider, theme, App } from 'antd';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { useHydrated } from '@/lib/useHydrated';

function AntdThemeProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const hydrated = useHydrated();

  // Until hydration the theme is unknown, so antd starts light. The page itself
  // is themed by CSS variables on <html>, so it shows at once and never flashes.
  const dark = hydrated && resolvedTheme === 'dark';

  return (
    <ConfigProvider
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: dark ? '#9cc3ff' : '#1f55a5',
          colorText: dark ? '#e8efe9' : '#17263a',
          colorBgContainer: dark ? '#263735' : '#fcfdfb',
          colorBgElevated: dark ? '#263735' : '#fcfdfb',
          borderRadius: 6,
          fontFamily: 'inherit',
          fontSize: 15,
        },
      }}
    >
      <App>{children}</App>
    </ConfigProvider>
  );
}

export function ThemeRegistry({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
      <AntdRegistry layer>
        <AntdThemeProvider>{children}</AntdThemeProvider>
      </AntdRegistry>
    </NextThemesProvider>
  );
}
