import { describe, expect, it } from "vitest";
import { filterUsers } from "./user-filters";

const users = [
  { id: 1, role: "admin" as const, active: true },
  { id: 2, role: "admin" as const, active: false },
  { id: 3, role: "user" as const, active: true },
  { id: 4, role: "user" as const, active: false },
];

describe("user filters", () => {
  it("returns all users without filters", () => {
    expect(filterUsers(users, "all", "all").map(user => user.id)).toEqual([1, 2, 3, 4]);
  });

  it("filters by profile", () => {
    expect(filterUsers(users, "admin", "all").map(user => user.id)).toEqual([1, 2]);
    expect(filterUsers(users, "user", "all").map(user => user.id)).toEqual([3, 4]);
  });

  it("filters by status", () => {
    expect(filterUsers(users, "all", "active").map(user => user.id)).toEqual([1, 3]);
    expect(filterUsers(users, "all", "inactive").map(user => user.id)).toEqual([2, 4]);
  });

  it("combines profile and status filters", () => {
    expect(filterUsers(users, "admin", "active").map(user => user.id)).toEqual([1]);
    expect(filterUsers(users, "user", "inactive").map(user => user.id)).toEqual([4]);
  });
});
