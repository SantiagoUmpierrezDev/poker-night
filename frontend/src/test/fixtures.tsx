import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import '../i18n'
import type { SessionPlayer, SessionResponse } from '../api/types'
import { ToastProvider } from '../components/Toasts'

export const player = (id: string, name: string, overrides: Partial<SessionPlayer> = {}): SessionPlayer => ({
  playerId: id, displayName: name, totalBuyIn: 100, refillCount: 0,
  buyIns: [{ id: `${id}-init`, kind: 'Initial', amount: 100, createdAt: '2026-12-10T20:00:00Z' }],
  cashOutAmount: null, adjustment: 0, net: null, ...overrides,
})

export const session = (players: SessionPlayer[], overrides: Partial<SessionResponse> = {}): SessionResponse => ({
  id: 's1', groupId: 'g1', name: 'Friday', buyInAmount: 100, maxRefills: 3, currency: 'USD', status: 'Open',
  startedAt: new Date(Date.now() - 102 * 60_000).toISOString(), totalInBank: players.reduce((n, p) => n + p.totalBuyIn, 0),
  players, settledAt: null, closedAt: null, totalCashOut: null, difference: null, transfers: [], updatedAt: '', ...overrides,
})

type Handler = (url: string, init?: RequestInit) => unknown
// Routes fetch by "METHOD /path" (without the /api prefix) and records the calls.
export function stubApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace(/^\/api/, '')}`
    const handler = handlers[key]
    return Promise.resolve(handler ? new Response(JSON.stringify(handler(url, init)), { status: 200 }) : new Response('{}', { status: 404 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function renderRoutes(routes: RouteObject[], initialEntry: string): ReactElement | void {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider><RouterProvider router={router} /></ToastProvider>
    </QueryClientProvider>,
  )
}
