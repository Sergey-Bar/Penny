/** Error shape carried by @penny/db domain errors; matched by name so partial test mocks work. */
export interface NamedDomainError extends Error {
  code: string;
  children?: unknown;
}

export function isNamedDomainError(error: unknown, name: string): error is NamedDomainError {
  return error instanceof Error && error.name === name;
}
