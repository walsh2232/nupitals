import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useWedding } from "@/hooks/use-wedding";
import { planningQuery } from "@/hooks/use-wedding-data";
import { budgetSummary, formatMoney, localDate, plannerDates, todayIso } from "@/lib/wedding-rules";

export function PlannerDeadlines() {
  const wedding = useWedding();
  const {
    data: { plans, payments },
  } = useSuspenseQuery(planningQuery(wedding.id));
  const { paidByExpense } = budgetSummary(
    plans.filter((plan) => plan.kind === "expense"),
    payments,
  );
  const today = localDate();
  const through = todayIso(new Date(Date.parse(today) + 14 * 86400000));
  const due = plannerDates(plans, paidByExpense, null).filter((entry) => entry.date <= through);
  if (!due.length) return null;
  const late = due.filter((entry) => entry.date < today).length;
  const outstanding = due.reduce((sum, entry) => sum + (entry.balance ?? 0), 0);

  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-3xl">Planning deadlines</h2>
        <Link to="/dashboard/planner" className="text-sm text-primary underline underline-offset-4">
          Open planner
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {late} overdue · {due.length - late} due in the next two weeks
        {outstanding > 0 &&
          " · " + formatMoney(outstanding, wedding.currency) + " outstanding including estimates"}
      </p>
      <ul className="mt-3 divide-y text-sm">
        {due.slice(0, 6).map((entry) => (
          <li key={entry.id}>
            <Link
              to="/dashboard/planner"
              search={{ section: entry.kind }}
              className="flex items-baseline justify-between gap-4 py-3 hover:underline"
            >
              <span className="min-w-0 break-words">
                {entry.title}
                {entry.balance !== null && " · " + formatMoney(entry.balance, wedding.currency)}
              </span>
              <time
                dateTime={entry.date}
                className={
                  entry.date < today
                    ? "shrink-0 text-destructive"
                    : "shrink-0 text-muted-foreground"
                }
              >
                {entry.date === today ? "Today" : entry.date}
              </time>
            </Link>
          </li>
        ))}
      </ul>
      {due.length > 6 && (
        <p className="text-sm text-muted-foreground">Plus {due.length - 6} more in Planner</p>
      )}
    </section>
  );
}
