import { canUseRole, getStoredUser } from "../permissions";

export async function requireSuperadminPassword(actionLabel = "continue") {
  return requireRolePassword(actionLabel, ["superadmin", "admin"]);
}

export async function requireRolePassword(_actionLabel = "continue", allowedRoles = ["superadmin", "admin"]) {
  void _actionLabel;
  const user = getStoredUser();
  if (!canUseRole(allowedRoles, user)) {
    alert(`Only ${allowedRoles.join(" or ")} can perform this action.`);
    return false;
  }

  return true;
}
