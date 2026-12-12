import i18n, { type TFunction } from 'i18next'
import type { ProblemDetails } from './types'

export class ApiError extends Error {
  status: number
  problem: ProblemDetails | null

  constructor(status: number, problem: ProblemDetails | null) {
    super(problem?.detail ?? problem?.title ?? `HTTP ${status}`)
    this.status = status
    this.problem = problem
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  })
  if (!res.ok) {
    const problem = await res.json().catch(() => null)
    throw new ApiError(res.status, problem)
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

export const send = <T>(method: string, path: string, body?: unknown) =>
  api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })

// Translated message per action and status (errors.<action>.<status>); the English detail is only a last resort.
export function errorMessage(err: unknown, t: TFunction, action?: string): string {
  if (!(err instanceof ApiError)) return t('errors.generic')
  const key = `errors.${action}.${err.status}`
  if (action && i18n.exists(key)) return t(key)
  if (err.status === 429) return t('errors.rateLimited')
  if (err.status === 409) return t('errors.concurrent')
  if (err.status === 400) return t('errors.validation')
  const firstValidation = Object.values(err.problem?.errors ?? {})[0]?.[0]
  return err.problem?.detail ?? firstValidation ?? t('errors.generic')
}
