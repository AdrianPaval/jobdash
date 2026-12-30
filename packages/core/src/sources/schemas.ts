import { z } from "zod";

export const sourceSwitchSchema = z.object({ key: z.string().min(1).max(200), isOn: z.boolean() });

export type SourceSwitch = z.infer<typeof sourceSwitchSchema>;
