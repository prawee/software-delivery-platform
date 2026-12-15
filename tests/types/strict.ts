// These directives become compiler errors if the shared checks are relaxed.
declare function requireId(id: string): void;
declare const ids: string[];

// @ts-expect-error A missing ID cannot be passed as a string.
requireId(null);
// @ts-expect-error The array may be empty.
requireId(ids[0]);

export {};
