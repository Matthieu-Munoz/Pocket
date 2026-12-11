// The migration's bridge (local-first design §11): GET legacy/export.json is
// Phase 6's export of the legacy tables, for the Pocket's owner only, removed
// with those tables (cleanup-docs).
import { exportJsonSchema } from "./export";

export const legacyExportResponseSchema = exportJsonSchema;
