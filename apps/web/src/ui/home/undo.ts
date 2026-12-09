// _Annuler_ after _Pas ce mois-ci_ and _Prendre sur une autre ligne_: each
// touched line's override goes back to what it was (plan Decisions: the
// skip and move answers carry `previous`), through the existing
// `PUT`/`DELETE lines/:id/overrides/:month`. None before → deleted.
import type { ApiClient, PreviousOverride } from "@pocket/shared";

type OverridesClient = Pick<
  ApiClient,
  "lineOverridesPut" | "lineOverridesDelete"
>;

export async function restoreOverrides(
  api: OverridesClient,
  previous: readonly PreviousOverride[],
): Promise<void> {
  for (const p of previous) {
    const params = { id: p.lineId, month: p.month };
    if (p.amount === null) await api.lineOverridesDelete({ params });
    else await api.lineOverridesPut({ params, body: { amount: p.amount } });
  }
}
