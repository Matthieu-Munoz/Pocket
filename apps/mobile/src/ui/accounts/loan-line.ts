// _Ajouter la mensualité_: the bill line of a loan made without one (AC-31).
// Setup's `saveAccount` only makes a line with a new loan. As there, a second
// press patches the row an earlier one stored instead of making another.
import type { Id } from "@pocket/shared";
import { createOrPatch } from "../plan/create-or-patch";
import type { LineBody } from "../plan/line-form";
import { type AccountsApi, loansGroupId } from "../setup/writes";

export async function saveLoanLine(
  api: AccountsApi,
  {
    loan,
    ids,
    line,
  }: {
    loan: Id;
    /** Chosen once, when the form opens. */
    ids: { group: Id; line: Id };
    line: ((groupId: Id) => LineBody | null) | null;
  },
): Promise<void> {
  if (!line) return;
  const made = line(await loansGroupId(api, ids.group));
  if (!made) return;
  const body = { ...made, loanAccountId: loan };
  const id = ids.line;
  await createOrPatch({
    id,
    list: async () => (await api.linesList()).lines,
    create: () => api.linesCreate({ body: { ...body, id } }),
    patch: () => api.linesPatch({ params: { id }, body }),
  });
}
