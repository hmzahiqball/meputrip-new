import { describe, expect, it } from "vitest";
import {
  canRevert,
  changedKeys,
  deletedGroups,
  rowLabel,
  type AuditRow,
} from "./audit";

let seq = 0;
const entry = (over: Partial<AuditRow>): AuditRow => ({
  id: ++seq,
  table_name: "packages",
  row_id: "trip-bali",
  action: "update",
  old_data: null,
  new_data: null,
  actor_email: "admin@test",
  tx: 1,
  created_at: "2026-12-19T10:00:00Z",
  ...over,
});

describe("audit log helpers", () => {
  it("lists changed columns without timestamps", () => {
    const row = entry({
      old_data: { id: "a", name: "Lama", price: 1, updated_at: "x" },
      new_data: { id: "a", name: "Baru", price: 1, updated_at: "y" },
    });
    expect(changedKeys(row)).toEqual(["name"]);
    expect(canRevert(row)).toBe(true);
    expect(canRevert({ ...row, row_id: "tkj:telkom" })).toBe(false);
  });

  it("labels rows by name, title or day", () => {
    expect(rowLabel(entry({ new_data: { name: "Bromo" } }))).toBe("Bromo");
    expect(
      rowLabel(entry({ old_data: { day_number: 2, title: "Pulang" } })),
    ).toBe("Hari 2: Pulang");
    expect(rowLabel(entry({ row_id: "x1", new_data: {} }))).toBe("x1");
  });

  it("groups cascaded deletes under the main row and spots restores", () => {
    const rows = [
      entry({
        action: "delete",
        tx: 7,
        table_name: "package_itineraries",
        row_id: "i1",
      }),
      entry({
        action: "delete",
        tx: 7,
        table_name: "packages",
        row_id: "trip-bali",
        old_data: { name: "Bali" },
      }),
      entry({
        action: "delete",
        tx: 7,
        table_name: "package_itineraries",
        row_id: "i2",
      }),
      entry({
        action: "delete",
        tx: 9,
        table_name: "destinations",
        row_id: "d1",
      }),
      entry({
        action: "insert",
        tx: 10,
        table_name: "destinations",
        row_id: "d1",
      }),
    ];
    const groups = deletedGroups(rows);
    expect(
      groups.map((g) => [g.tx, g.main.table_name, g.related, g.restored]),
    ).toEqual([
      [9, "destinations", 0, true],
      [7, "packages", 2, false],
    ]);
  });
});
