import { addMyGroup, getMyGroups, removeMyGroup } from './myGroups'

describe('myGroups', () => {
  it('starts empty, also with corrupt storage', () => {
    expect(getMyGroups()).toEqual([])
    localStorage.setItem('myGroups', '{oops')
    expect(getMyGroups()).toEqual([])
  })
  it('adds without duplicates and removes', () => {
    addMyGroup({ id: '1', name: 'A' })
    addMyGroup({ id: '1', name: 'A' })
    addMyGroup({ id: '2', name: 'B' })
    expect(getMyGroups().map((g) => g.id)).toEqual(['1', '2'])
    addMyGroup({ id: '1', name: 'A2' })
    expect(getMyGroups()[0]).toEqual({ id: '1', name: 'A2' })
    removeMyGroup('1')
    expect(getMyGroups()).toEqual([{ id: '2', name: 'B' }])
  })
})
