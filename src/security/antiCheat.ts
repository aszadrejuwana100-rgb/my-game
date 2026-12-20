/**
 * Production Security Shield & Safe API Proxy Client.
 * Call initSecurityShield() once inside src/main.tsx before rendering <App />.
 */

import { buildProxyApiUrl } from './secureVault';

export function initSecurityShield(): void {
  if (!import.meta.env.PROD) return;

  // 1. Silence console output in production builds
  const noop = () => {};
  console.log = noop;
  console.info = noop;
  console.debug = noop;
  console.warn = noop;

  // 2. Disable context menu & common inspect shortcuts on WebView/Desktop
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    const blocked =
      e.key === 'F12' ||
      (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) ||
      (e.ctrlKey && e.key.toUpperCase() === 'U');
    if (blocked) {
      e.preventDefault();
    }
  });
}

/**
 * Secure API call wrapper — routes all requests through VITE_API_PROXY_URL
 * so no API key is ever bundled inside frontend code or APKs.
 */
export async function secureApiRequest<T>(
  endpoint: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const url = buildProxyApiUrl(endpoint);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Client': 'doors-mystery-v1',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`);
  }
  return (await response.json()) as T;
}
