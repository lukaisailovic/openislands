import { describe, expect, it } from "vitest";
import { buildBoard, planCardMove } from "../src/islands/BoardKanban.js";

const rows = [
  { id: "1", title: "Fix auth", status: "todo", owner: "Ada" },
  { id: "2", title: "Ship board", status: "doing", owner: "Grace" },
  { id: "3", title: "Write docs", status: "todo", owner: "" },
  { id: "4", title: "Done item", status: "done", owner: "Ada" },
  { id: "5", title: "Weird status", status: "blocked", owner: "Lin" },
];

const base = { key: "id", column: "status", titleField: "title" };

describe("board.kanban buildBoard", () => {
  it("groups rows into columns by the bound field", () => {
    const board = buildBoard(base, rows);
    expect(board.map((c) => c.id)).toEqual(["todo", "doing", "done", "blocked"]);
    expect(board[0]!.cards.map((c) => c.key)).toEqual(["1", "3"]);
    expect(board[1]!.cards[0]!.title).toBe("Ship board");
  });

  it("keeps declared empty columns and appends unknown values", () => {
    const board = buildBoard({ ...base, columns: ["todo", "doing", "done", "parked"] }, rows);
    expect(board.map((c) => c.id)).toEqual(["todo", "doing", "done", "parked", "blocked"]);
    expect(board.find((c) => c.id === "parked")!.cards).toEqual([]);
  });

  it("attaches optional detail fields on cards", () => {
    const board = buildBoard({ ...base, details: ["owner"] }, rows.slice(0, 1));
    expect(board[0]!.cards[0]!.details).toEqual([{ field: "owner", value: "Ada" }]);
  });

  it("returns empty for empty input with no declared columns", () => {
    expect(buildBoard(base, [])).toEqual([]);
  });

  it("still renders declared columns when there are no rows", () => {
    const board = buildBoard({ ...base, columns: ["todo", "done"] }, []);
    expect(board.map((c) => ({ id: c.id, n: c.cards.length }))).toEqual([
      { id: "todo", n: 0 },
      { id: "done", n: 0 },
    ]);
  });
});

describe("board.kanban planCardMove", () => {
  it("builds match/set for an update action", () => {
    expect(planCardMove("id", "1", "status", "doing")).toEqual({
      match: { id: "1" },
      set: { status: "doing" },
    });
  });
});
