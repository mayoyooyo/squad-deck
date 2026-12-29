declare module "bun:sqlite" {
  export class Database {
    constructor(filename?: string, options?: { create?: boolean; readonly?: boolean });
    exec(sql: string): void;
    query(sql: string): { all(...args: unknown[]): unknown[]; get(...args: unknown[]): unknown; run(...args: unknown[]): unknown };
    prepare(sql: string): unknown;
    close(): void;
  }
}

declare module "bun:test" {
  export function afterAll(fn: () => void | Promise<void>): void;
  export function describe(label: string, fn: () => void): void;
  export function test(label: string, fn: () => void | Promise<void>): void;
  export function expect(value: unknown): {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toHaveLength(length: number): void;
    toContain(item: unknown): void;
    toBeCloseTo(num: number, digits?: number): void;
    toBeGreaterThan(num: number): void;
    toBeLessThanOrEqual(num: number): void;
    not: {
      toBeNull(): void;
      toBe(expected: unknown): void;
    };
  };
}
