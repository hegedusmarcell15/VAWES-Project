export function isAllowedAdmin(user) {
  return Boolean(user?.isAdmin && user.email?.trim())
}
