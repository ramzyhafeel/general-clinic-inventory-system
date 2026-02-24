import { useEffect, useState } from "react";
import { listApprovals, decideApproval } from "../../api/approvals";
import Badge from "../ui/Badge";

export default function ApprovalsWidget() {
  const [items, setItems] = useState([]);
  const [err, setErr] = useState("");

  async function load() {
    setErr("");
    try {
      const r = await listApprovals("PENDING");
      setItems(r.items || []);
    } catch (e) {
      setErr(e.message || "Failed to load approvals");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(id, decision) {
    setErr("");
    try {
      await decideApproval(id, decision);
      await load();
    } catch (e) {
      setErr(e.message || "Action failed");
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="font-semibold">Pending Approvals</div>
        <Badge tone="amber">{items.length}</Badge>
      </div>

      {err ? (
        <div className="mt-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{err}</div>
      ) : null}

      <div className="mt-3 space-y-2">
        {!items.length ? (
          <div className="text-sm text-slate-500">No pending requests.</div>
        ) : (
          items.slice(0, 6).map((x) => (
            <div key={x.id} className="border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium truncate">{x.action_type} • {x.entity}</div>
                  <div className="text-xs text-slate-500">
                    By: {x.requested_by_username} • {new Date(x.created_at).toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Reason: {x.reason}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => decide(x.id, "APPROVE")}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white hover:bg-teal-700 text-sm"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => decide(x.id, "REJECT")}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <button
        onClick={load}
        className="mt-3 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
      >
        Refresh
      </button>
    </div>
  );
}
