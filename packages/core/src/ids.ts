import { ulid as ulidImpl } from "ulid";

export type Ulid = string;

export function ulid(): Ulid {
  return ulidImpl();
}

