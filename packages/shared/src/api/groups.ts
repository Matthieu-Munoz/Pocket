// Groups routes (roadmap §2.4). DELETE is refused while the group has lines.
import { z } from "zod";
import { groupSchema } from "../domain/groups";
import { queryBoolSchema } from "./query";

export const groupsListQuerySchema = z.object({
  archived: queryBoolSchema.optional(),
});
export type GroupsListQuery = z.input<typeof groupsListQuerySchema>;

export const groupsListResponseSchema = z.object({
  groups: z.array(groupSchema),
});
export type GroupsListResponse = z.infer<typeof groupsListResponseSchema>;
