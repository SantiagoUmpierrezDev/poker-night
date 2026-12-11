import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes, stubApi } from '../test/fixtures'
import { PlayerPicker } from './PlayerPicker'

afterEach(() => vi.unstubAllGlobals())

const p = (id: string, displayName: string, archived = false) => ({ id, displayName, archived })

it.each([
  ['ana', 'Ana is already at the table'],
  ['OLD', 'Old is archived'],
])('does not POST when %j matches an excluded or archived player', async (typed, message) => {
  const fetchMock = stubApi({ 'GET /groups/g1/players': () => [p('p1', 'Ana'), p('p2', 'Old', true)] })
  renderRoutes([{ path: '/', element: <PlayerPicker groupId="g1" excludeIds={['p1']} label="Player" onSelect={vi.fn()} /> }], '/')
  await userEvent.type(await screen.findByLabelText('Player'), `${typed}{Enter}`)
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})
