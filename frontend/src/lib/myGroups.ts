export interface MyGroup { id: string; name: string }

const KEY = 'myGroups'

export function getMyGroups(): MyGroup[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const save = (groups: MyGroup[]) => localStorage.setItem(KEY, JSON.stringify(groups))

// Adds the group, or refreshes its stored name (e.g. after a rename elsewhere).
export function addMyGroup(group: MyGroup) {
  const groups = getMyGroups()
  const known = groups.find((g) => g.id === group.id)
  if (!known) save([...groups, group])
  else if (known.name !== group.name) save(groups.map((g) => (g.id === group.id ? group : g)))
}

export function removeMyGroup(id: string) {
  save(getMyGroups().filter((g) => g.id !== id))
}
