import { vi } from "vitest";

type Row = Record<string, unknown>;
type Filter = { op: "eq" | "is" | "gt"; col: string; val: unknown };

function matches(row: Row, filters: Filter[]): boolean {
  return filters.every(({ op, col, val }) => {
    // Postgres/PostgREST treat an unset column as NULL; mirror that so
    // .is(col, null) matches rows where the fake table simply omitted the key.
    if (op === "eq" || op === "is") return (row[col] ?? null) === val;
    if (op === "gt") return (row[col] as string) > (val as string);
    return true;
  });
}

/**
 * Minimal in-memory stand-in for the subset of the supabase-js query builder
 * this app actually uses (select/insert/update/delete/upsert with
 * eq/is/gt/order, terminated by single/maybeSingle or awaited directly).
 * Not a general PostgREST simulator -- only covers our query shapes.
 */
class FakeQueryBuilder implements PromiseLike<{ data: unknown; error: unknown }> {
  private filters: Filter[] = [];
  private mode: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: Row | Row[] | null = null;
  private conflictCol: string | null = null;

  constructor(private table: Row[]) {}

  select() {
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push({ op: "eq", col, val });
    return this;
  }
  is(col: string, val: unknown) {
    this.filters.push({ op: "is", col, val });
    return this;
  }
  gt(col: string, val: unknown) {
    this.filters.push({ op: "gt", col, val });
    return this;
  }
  order() {
    return this;
  }
  insert(payload: Row | Row[]) {
    this.mode = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: Row) {
    this.mode = "update";
    this.payload = payload;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  upsert(payload: Row | Row[], opts?: { onConflict?: string }) {
    this.mode = "upsert";
    this.payload = payload;
    this.conflictCol = opts?.onConflict ?? null;
    return this;
  }

  private resolveRows(): Row[] {
    if (this.mode === "select") {
      return this.table.filter((row) => matches(row, this.filters));
    }
    if (this.mode === "insert") {
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const inserted = rows.map((row) => ({ ...row }));
      this.table.push(...inserted);
      return inserted;
    }
    if (this.mode === "update") {
      const matched = this.table.filter((row) => matches(row, this.filters));
      matched.forEach((row) => Object.assign(row, this.payload));
      return matched;
    }
    if (this.mode === "delete") {
      const matched = this.table.filter((row) => matches(row, this.filters));
      const remaining = this.table.filter((row) => !matches(row, this.filters));
      this.table.length = 0;
      this.table.push(...remaining);
      return matched;
    }
    if (this.mode === "upsert") {
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const result: Row[] = [];
      for (const row of rows) {
        const existing = this.conflictCol
          ? this.table.find((r) => r[this.conflictCol as string] === row[this.conflictCol as string])
          : undefined;
        if (existing) {
          Object.assign(existing, row);
          result.push(existing);
        } else {
          const inserted = { id: row.id ?? crypto.randomUUID(), ...row };
          this.table.push(inserted);
          result.push(inserted);
        }
      }
      return result;
    }
    return [];
  }

  async maybeSingle() {
    const rows = this.resolveRows();
    return { data: rows[0] ?? null, error: null };
  }

  async single() {
    const rows = this.resolveRows();
    return rows[0]
      ? { data: rows[0], error: null }
      : { data: null, error: new Error("no rows") };
  }

  then<TResult1 = { data: unknown; error: unknown }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    const rows = this.resolveRows();
    return Promise.resolve({ data: rows, error: null }).then(onfulfilled, onrejected);
  }
}

export type FakeTables = Record<string, Row[]>;

export function createFakeSupabaseClient(tables: FakeTables) {
  // Params are unused in the default stub but keep the signature open so
  // tests can swap in a typed `vi.fn((name, args) => ...)` implementation.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => ({
    data: null as unknown,
    error: null as unknown,
  }));

  return {
    from: (table: string) => new FakeQueryBuilder(tables[table] ?? (tables[table] = [])),
    rpc,
  };
}
