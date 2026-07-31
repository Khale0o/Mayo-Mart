const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/v1';
const tokenKey = 'city_runner_admin_session';

export function isDevelopmentLoginEnabled(flag: string | undefined, environment: string): boolean {
  return flag === 'true' && environment !== 'production';
}

export const developmentTools = isDevelopmentLoginEnabled(
  process.env.NEXT_PUBLIC_DEV_TOOLS_ENABLED,
  process.env.NODE_ENV,
);

export function hasSession(): boolean {
  return typeof window !== 'undefined' && Boolean(localStorage.getItem(tokenKey));
}

export async function developmentLogin(): Promise<void> {
  if (!developmentTools) throw new Error('Development login unavailable');
  const response = await fetch(`${baseUrl}/dev/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ persona: 'ADMIN' }),
  });
  if (!response.ok) throw new Error(String(response.status));
  const value = (await response.json()) as { token: string };
  localStorage.setItem(tokenKey, value.token);
}

export function logout(): void {
  localStorage.removeItem(tokenKey);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${localStorage.getItem(tokenKey) ?? ''}`,
      ...init?.headers,
    },
  });
  if (response.status === 401) logout();
  if (!response.ok) throw new Error(`${response.status}`);
  return (response.status === 204 ? undefined : await response.json()) as T;
}
