import { withTamagui } from '@tamagui/next-plugin';

import { contentSecurityPolicy } from './src/lib/content-security-policy.js';

// The browser calls no API from this site: every source is read on the server.
const CSP = contentSecurityPolicy({
  development: process.env.NODE_ENV === 'development',
  connectOrigins: [],
});

/** @type {import('next').NextConfig} */

const nextConfig = {
  transpilePackages: [
    '@tonnta/ui',
    '@tonnta/data',
    '@tonnta/feature-hourly-waves',
    '@tonnta/types',
    '@tonnta/web-conditions',
    '@tonnta/web-shell',
    'react-native',
    'react-native-web',
    'tamagui',
    '@tamagui/core',
    '@tamagui/web',
    '@tamagui/animations-css',
    '@tamagui/animations-react-native',
    '@tamagui/shorthands',
    '@tamagui/themes',
  ],
  typedRoutes: true,
  reactCompiler: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: CSP },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=60, stale-while-revalidate=300',
          },
        ],
      },
    ];
  },
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      config.resolve.alias = {
        ...(config.resolve.alias ?? {}),
        'react-native$': 'react-native-web',
      };
    }
    config.plugins.push(
      new webpack.DefinePlugin({
        'process.env.TAMAGUI_TARGET': JSON.stringify('web'),
        'process.env.IS_STATIC': JSON.stringify(''),
        __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
      })
    );
    return config;
  },
};

const tamaguiPlugin = withTamagui({
  config: './tamagui.config.ts',
  components: ['tamagui', '@tonnta/ui'],
  appDir: true,
  outputCSS: null,
  disableExtraction: true,
  logTimings: true,
  doesMedia: true,
});

export default tamaguiPlugin(nextConfig);
