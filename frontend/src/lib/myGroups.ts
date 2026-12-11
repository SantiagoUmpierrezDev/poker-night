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

export function addMyGroup(group: MyGroup) {
  const groups = getMyGroups()
  if (!groups.some((g) => g.id === group.id)) save([...groups, group])
}

export function removeMyGroup(id: string) {
  save(getMyGroups().filter((g) => g.id !== id))
}
