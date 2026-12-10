let counter = 0

export const newId = (prefix = 'n') => `${prefix}${(++counter).toString(36)}${Math.random().toString(36).slice(2, 6)}`
