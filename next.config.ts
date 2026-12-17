import type { NextConfig } from "next";

/*
 * Cabeçalhos de segurança em todas as respostas:
 * - frame-ancestors / X-Frame-Options: ninguém põe o app dentro de um iframe (clickjacking);
 * - nosniff: o navegador não "adivinha" o tipo de um arquivo;
 * - Referrer-Policy: links externos recebem só o domínio, nunca o caminho (ex.: /s/<token>);
 * - HSTS: sempre HTTPS;
 * - base-uri / object-src: fecham dois vetores clássicos de injeção.
 */
const securityHeaders = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        // O service worker precisa ser revalidado sempre: é assim que atualizações chegam.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

export default nextConfig;
