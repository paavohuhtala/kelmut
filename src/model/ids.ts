const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'

/** Ids must stay unique across sessions and devices, since every copy of a deck can create them. 12 base-36 characters give 62 bits. */
export function newId(prefix: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return prefix + Array.from(bytes, (b) => alphabet[b % 36]).join('')
}
