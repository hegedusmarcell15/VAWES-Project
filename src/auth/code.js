// The 6-digit email confirmation code as typed or pasted. Pure, no DOM.

/** Digits only, at most six ("123 456" and "12-34-56" both become "123456"). */
export function cleanCode(input) {
  return String(input ?? '').replace(/\D/g, '').slice(0, 6)
}

/** Whether the input holds a whole code. */
export function isCompleteCode(input) {
  return cleanCode(input).length === 6
}
