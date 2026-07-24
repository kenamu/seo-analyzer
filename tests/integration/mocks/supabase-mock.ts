import { vi } from "vitest";

type Row = Record<string, unknown>;
type Filter =
  | { op: "eq" | "is" | "gt" | "gte" | "lte"; col: string; val: unknown }
  | { op: "in"; col: string; val: unknown[] };

function matches(row: Row, filters: Filter[]): boolean {
  return filters.every((filter) => {
    const { op, col } = filter;
    // Postgres/PostgREST treat an unset column as NULL; mirror that so
    // .is(col, null) matches rows where the fake table simply omitted the key.
    if (op === "eq" || op === "is") return (row[col] ?? null) === filter.val;
    if (op === "gt") return (row[col] as string) > (filter.val as string);
    if (op === "gte") return (row[col] as string) >= (filter.val as string);
    if (op === "lte") return (row[col] as string) <= (filter.val as string);
    if (op === "in") return filter.val.includes(row[col]);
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
  private withCount = false;
  private limitCount: number | null = null;
  private rangeBounds: { from: number; to: number } | null = null;
  private orderBy: { col: string; ascending: boolean } | null = null;

  constructor(private table: Row[]) {}

  select(_columns?: string, opts?: { count?: "exact" }) {
    this.withCount = opts?.count === "exact";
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
  gte(col: string, val: unknown) {
    this.filters.push({ op: "gte", col, val });
    return this;
  }
  lte(col: string, val: unknown) {
    this.filters.push({ op: "lte", col, val });
    return this;
  }
  in(col: string, val: unknown[]) {
    this.filters.push({ op: "in", col, val });
    return this;
  }
  limit(count: number) {
    this.limitCount = count;
    return this;
  }
  range(from: number, to: number) {
    this.rangeBounds = { from, to };
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: opts?.ascending ?? true };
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
      const inserted = rows.map((row) => ({ id: row.id ?? crypto.randomUUID(), ...row }));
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
      // onConflict may name multiple columns (e.g. a composite unique
      // constraint like "search_console_property_id,metric_date,search_type");
      // a match requires every listed column to be equal.
      const conflictCols = this.conflictCol
        ? this.conflictCol.split(",").map((c) => c.trim())
        : null;
      const result: Row[] = [];
      for (const row of rows) {
        const existing = conflictCols
          ? this.table.find((r) => conflictCols.every((col) => r[col] === row[col]))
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

  private orderedRows(): Row[] {
    const rows = this.resolveRows();
    if (!this.orderBy) return rows;
    const { col, ascending } = this.orderBy;
    return [...rows].sort((a, b) => {
      const av = a[col] as string | number;
      const bv = b[col] as string | number;
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return ascending ? cmp : -cmp;
    });
  }

  async maybeSingle() {
    const rows = this.orderedRows();
    return { data: rows[0] ?? null, error: null };
  }

  async single() {
    const rows = this.orderedRows();
    return rows[0]
      ? { data: rows[0], error: null }
      : { data: null, error: new Error("no rows") };
  }

  then<TResult1 = { data: unknown; error: unknown; count?: number | null }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: unknown; error: unknown; count?: number | null }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    let rows = this.orderedRows();
    const count = this.withCount ? rows.length : undefined;

    if (this.rangeBounds) {
      rows = rows.slice(this.rangeBounds.from, this.rangeBounds.to + 1);
    } else if (this.limitCount !== null) {
      rows = rows.slice(0, this.limitCount);
    }

    return Promise.resolve({ data: rows, error: null, count }).then(onfulfilled, onrejected);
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
