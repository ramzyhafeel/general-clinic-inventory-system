import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="text-center">
        <div className="text-3xl font-semibold">404</div>
        <div className="text-slate-600 mt-1">Page not found</div>
        <Link
          to="/dashboard"
          className="inline-block mt-4 px-4 py-2 rounded-xl bg-teal-600 text-white"
        >
          Go to Dashboard
        </Link>
      </div>
    </div>
  );
}
