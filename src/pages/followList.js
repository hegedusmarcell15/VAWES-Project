/** The people in a follower/following answer: the API sends a plain array, a page of items also works. */
export function followListItems(result) {
  if (Array.isArray(result)) return result
  return Array.isArray(result?.items) ? result.items : []
}

/** The list after following or unfollowing one person in it, from the server's answer. */
export function applyFollowResult(users, targetId, result) {
  return users.map((person) => (String(person.id) === String(targetId)
    ? { ...person, isFollowing: result.followed, followers: result.followers }
    : person))
}
