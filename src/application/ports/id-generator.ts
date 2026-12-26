import crypto from "node:crypto";

export interface IdGenerator {
  nextId(prefix?: string): string;
}

export class CryptoIdGenerator implements IdGenerator {
  nextId(prefix?: string): string {
    const raw = crypto.randomUUID();
    return prefix ? `${prefix}_${raw}` : raw;
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  nextId(prefix = "id"): string {
    this.counter += 1;
    return `${prefix}_${this.counter}`;
  }
}
