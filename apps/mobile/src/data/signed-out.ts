// What else goes with the budget when it leaves this phone (a sign-out, its
// data deleted): the reminders, what was typed in a search. Each module says
// so itself; startup.ts runs them once the store has gone.
type Task = () => void | Promise<void>;

const tasks = new Set<Task>();

export function onBudgetRemoved(task: Task): void {
  tasks.add(task);
}

/** Every one runs, whatever another does; then the first failure is thrown. */
export async function runBudgetRemoved(): Promise<void> {
  const results = await Promise.allSettled([...tasks].map(async (t) => t()));
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}
