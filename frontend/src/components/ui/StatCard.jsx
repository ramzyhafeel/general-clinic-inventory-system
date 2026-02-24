import { Card, CardContent } from "./Card";

export default function StatCard({ title, value, sub, icon: Icon }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-slate-600">{title}</div>
          <div className="text-2xl font-semibold mt-1">{value}</div>
          {sub ? <div className="text-xs text-slate-500 mt-1">{sub}</div> : null}
        </div>
        {Icon ? (
          <div className="shrink-0 w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center">
            <Icon size={18} className="text-teal-700" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
