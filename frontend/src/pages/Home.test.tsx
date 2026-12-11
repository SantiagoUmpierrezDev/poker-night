import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '../i18n'
import { ToastProvider } from '../components/Toasts'
import { getMyGroups } from '../lib/myGroups'
import { Home } from './Home'

it('creates a group, saves it to my groups and navigates to it', async () => {
  const group = { id: 'g1', name: 'Friday', defaultBuyIn: 100, defaultMaxRefills: 5, defaultCurrency: 'UYU', createdAt: '' }
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(group), { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)

  const router = createMemoryRouter(
    [{ path: '/', element: <Home /> }, { path: '/groups/:groupId', element: <p>group page</p> }],
    { initialEntries: ['/'] },
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider><RouterProvider router={router} /></ToastProvider>
    </QueryClientProvider>,
  )

  await userEvent.type(screen.getByLabelText('Group name'), 'Friday')
  await userEvent.click(screen.getByRole('button', { name: 'Create group' }))

  expect(await screen.findByText('group page')).toBeInTheDocument()
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/groups')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body)).toEqual({ name: 'Friday', defaultBuyIn: 100, defaultMaxRefills: 5, defaultCurrency: 'UYU' })
  expect(getMyGroups()).toEqual([{ id: 'g1', name: 'Friday' }])
  vi.unstubAllGlobals()
})
