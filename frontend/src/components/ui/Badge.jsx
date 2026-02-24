export default function Badge({ children, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 border-slate-200",
    green: "bg-emerald-50 text-emerald-800 border-emerald-200",
    red: "bg-red-50 text-red-800 border-red-200",
    yellow: "bg-amber-50 text-amber-800 border-amber-200",
    teal: "bg-teal-50 text-teal-800 border-teal-200"
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs rounded-full border ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  );
}
