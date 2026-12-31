export type UserRoleFilter = "all" | "admin" | "user";
export type UserStatusFilter = "all" | "active" | "inactive";

type FilterableUser = { role: "admin" | "user"; active: boolean };

export function filterUsers<T extends FilterableUser>(users: T[], roleFilter: UserRoleFilter, statusFilter: UserStatusFilter) {
  return users.filter(user => {
    const matchesRole = roleFilter === "all" || user.role === roleFilter;
    const matchesStatus = statusFilter === "all" || (statusFilter === "active" ? user.active : !user.active);
    return matchesRole && matchesStatus;
  });
}
