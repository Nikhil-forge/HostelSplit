import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Stops a Vercel build whose settings would publish a site that cannot work. */
function checkHostedSettings(env: Record<string, string | undefined>) {
  const problems: string[] = [];
  if (!/^https:\/\/[^/\s]+\/?$/.test(env.VITE_API_URL ?? '')) {
    problems.push('VITE_API_URL must be your backend address, like https://name.onrender.com (no /api)');
  }
  if (!env.VITE_GOOGLE_CLIENT_ID) problems.push('VITE_GOOGLE_CLIENT_ID is missing');
  if (env.VITE_DEV_LOGIN === 'true') problems.push('VITE_DEV_LOGIN must not be true');
  if (problems.length > 0) {
    throw new Error(`Fix these environment variables in Vercel:\n- ${problems.join('\n- ')}`);
  }
}

export default defineConfig(({ command }) => {
  if (command === 'build' && process.env.VERCEL) checkHostedSettings(process.env);
  return {
    plugins: [react(), tailwindcss()],
    // Fixed port: the backend's default CORS origin is http://localhost:5173.
    server: { port: 5173, strictPort: true },
  };
});
