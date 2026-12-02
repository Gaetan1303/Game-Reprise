export interface RandomSource {
  next(): number;
}

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  next(): string;
}

export interface ContentSource<T> {
  get(id: string): T | undefined;
  all(): readonly T[];
}

export interface ImageResolver {
  resolve(source: string): string;
}
