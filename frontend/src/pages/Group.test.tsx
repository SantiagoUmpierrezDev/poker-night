import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getMyGroups } from '../lib/myGroups'
import { renderRoutes, stubApi } from '../test/fixtures'
import { Group } from './Group'

afterEach(() => vi.unstubAllGlobals())

const group = { id: 'g1', name: 'Friday', defaultBuyIn: 100, defaultMaxRefills: 5, defaultCurrency: 'UYU', createdAt: '' }
const api = (extra: Parameters<typeof stubApi>[0] = {}) =>
  stubApi({ 'GET /groups/g1': () => group, 'GET /groups/g1/players': () => [], 'GET /groups/g1/sessions': () => [], ...extra })
const renderGroup = () => renderRoutes([{ path: '/groups/:groupId', element: <Group /> }], '/groups/g1')

it('opening a group link adds it to my groups', async () => {
  api()
  renderGroup()
  expect(await screen.findByRole('heading', { name: 'Friday' })).toBeInTheDocument()
  expect(getMyGroups()).toEqual([{ id: 'g1', name: 'Friday' }])
})

it('renames the group, patches the API and refreshes my groups', async () => {
  const fetchMock = api({ 'PATCH /groups/g1': () => ({ ...group, name: 'Thursday' }) })
  renderGroup()
  await userEvent.click(await screen.findByRole('button', { name: 'Rename group' }))
  const input = screen.getByLabelText('Group name')
  await userEvent.clear(input)
  await userEvent.type(input, 'Thursday')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('heading', { name: 'Thursday' })).toBeInTheDocument()
  const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH')!
  expect(JSON.parse(init!.body as string)).toEqual({ name: 'Thursday' })
  expect(getMyGroups()).toEqual([{ id: 'g1', name: 'Thursday' }])
  expect(screen.queryByLabelText('Group name')).not.toBeInTheDocument()
})

it('cancel leaves the name alone and a failed rename shows a translated error', async () => {
  const fetchMock = api()
  renderGroup()
  await userEvent.click(await screen.findByRole('button', { name: 'Rename group' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('heading', { name: 'Friday' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Rename group' }))
  await userEvent.type(screen.getByLabelText('Group name'), '2')
  await userEvent.click(screen.getByRole('button', { name: 'Save' })) // PATCH is unstubbed -> 404
  expect(await screen.findByRole('alert')).toHaveTextContent("This group doesn't exist anymore.")
  expect(fetchMock.mock.calls.filter(([, i]) => i?.method === 'PATCH')).toHaveLength(1)
})

it('share copies the group link with a short text when there is no share sheet', async () => {
  const user = userEvent.setup()
  api()
  renderGroup()
  await user.click(await screen.findByRole('button', { name: 'Share group' }))

  expect(await screen.findByText('Link copied')).toBeInTheDocument()
  expect(await navigator.clipboard.readText()).toBe(`Join the group Friday on Poker Night ${location.origin}/groups/g1`)
})
