import { z } from "zod";

const keySchema = z.string().min(1).max(200);

export const sourceSwitchSchema = z.object({ key: keySchema, isOn: z.boolean() });
/** `name` is what the owner typed to confirm it. */
export const purgeSourceSchema = z.object({ key: keySchema, name: z.string().max(200) });

export type SourceSwitch = z.infer<typeof sourceSwitchSchema>;
export type PurgeSource = z.infer<typeof purgeSourceSchema>;
