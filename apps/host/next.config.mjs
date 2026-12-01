import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Cheap, safe headers for every response. A Content-Security-Policy is deliberately NOT set here: Next.js
// dev mode and its inline bootstrap scripts need a nonce setup that deserves its own change.
// Strict-Transport-Security is left to the reverse proxy / hosting platform that terminates HTTPS.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // The join link carries the PIN (?pin=123456); do not leak it to other sites through the Referer header.
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  transpilePackages: ['@dotquiz/contract', '@dotquiz/game-engine', '@dotquiz/ui'],
  sassOptions: {
    loadPaths: [path.join(here, '../../packages/ui/src/styles')],
  },
  // Phones open the dev server through the computer's LAN address. Next 16 blocks its dev scripts
  // for unknown origins, which leaves the page visible but dead. Allow private network ranges.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.16.*.*', '*.local'],
};

export default nextConfig;
