import "server-only";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements, userAc } from "better-auth/plugins/admin/access";

const accessControl = createAccessControl(defaultStatements);

/** The roles of ADR 0021: `admin` is the owner, `user` a guest. Members can do what guests can. */
export const roleOptions = {
  ac: accessControl,
  roles: { admin: adminAc, member: accessControl.newRole({ user: [], session: [] }), user: userAc },
  defaultRole: "user",
};
