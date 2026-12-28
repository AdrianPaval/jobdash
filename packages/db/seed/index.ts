import { ROLES } from "./roles";
import { SKILLS } from "./skills";

/** The taxonomy as the owner reviews it. Only scripts and tests read it: the Workers read the database. */
export const SEED = {
  /** Raise it with every change: the next run then reads the open jobs again. */
  version: 1,
  onet: "31.1",
  skills: SKILLS,
  roles: ROLES,
};
