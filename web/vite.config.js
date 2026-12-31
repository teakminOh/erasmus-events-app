import { defineConfig, loadEnv } from 'vite';

/**
 * The login token is kept in the browser (ADR-022), so a script that isn't ours must not run, or send it anywhere.
 * The policy is added when building, because it needs the address of the API. The headers that a page can't set for
 * itself are in vercel.json. ID card photos go straight to Supabase Storage (ADR-011).
 */
function contentSecurityPolicy(api) {
  const storage = 'https://*.supabase.co';
  const policy = [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", `img-src 'self' data: blob: ${storage}`,
    `connect-src 'self' ${new URL(api).origin} ${storage}`, "base-uri 'none'", "form-action 'none'"
  ].join('; ');
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }
    ]
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [contentSecurityPolicy(loadEnv(mode, process.cwd()).VITE_API_URL || 'http://localhost:8080')]
}));
