import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { login as apiLogin } from "../api/auth";
import { useAuth } from "../auth/AuthProvider";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [mounted, setMounted] = useState(false);

  const { isAuthed, setAuth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/dashboard";

  useEffect(() => {
    setMounted(true);
    if (isAuthed) navigate("/dashboard", { replace: true });
  }, [isAuthed, navigate]);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await apiLogin(username.trim(), password);
      setAuth(data.token, data.user);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500;600&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .login-root {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 1fr 1fr;
          font-family: 'DM Sans', sans-serif;
          background: #f5f3ef;
        }

        @media (max-width: 768px) {
          .login-root { grid-template-columns: 1fr; }
          .left-panel { display: none !important; }
        }

        /* ── Left Panel ── */
        .left-panel {
          position: relative;
          background: #0f2027;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 48px;
        }

        .left-panel::before {
          content: '';
          position: absolute;
          inset: 0;
          background:
            radial-gradient(ellipse 80% 60% at 20% 80%, rgba(20,184,166,.18) 0%, transparent 60%),
            radial-gradient(ellipse 60% 40% at 80% 10%, rgba(6,182,212,.12) 0%, transparent 55%);
          pointer-events: none;
        }

        /* decorative cross grid */
        .left-panel::after {
          content: '';
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px);
          background-size: 48px 48px;
          pointer-events: none;
        }

        .brand-area { position: relative; z-index: 1; }

        .cross-icon {
          width: 48px; height: 48px;
          background: linear-gradient(135deg, #14b8a6, #0891b2);
          border-radius: 14px;
          display: flex; align-items: center; justify-content: center;
          margin-bottom: 28px;
          box-shadow: 0 0 32px rgba(20,184,166,.35);
        }
        .cross-icon svg { width: 26px; height: 26px; }

        .brand-name {
          font-family: 'DM Serif Display', serif;
          font-size: 32px;
          color: #fff;
          line-height: 1.2;
          letter-spacing: -.5px;
        }

        .brand-sub {
          margin-top: 8px;
          font-size: 14px;
          color: rgba(255,255,255,.45);
          font-weight: 300;
          letter-spacing: .3px;
        }

        .creds-section {
          position: relative; z-index: 1;
        }

        .creds-label {
          font-size: 10px;
          letter-spacing: 2px;
          text-transform: uppercase;
          color: rgba(255,255,255,.3);
          margin-bottom: 14px;
          font-weight: 500;
        }

        .cred-row {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-radius: 10px;
          margin-bottom: 6px;
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.07);
          transition: background .2s;
        }
        .cred-row:hover { background: rgba(255,255,255,.07); }

        .cred-avatar {
          width: 30px; height: 30px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          font-size: 12px; font-weight: 600; color: #fff;
          flex-shrink: 0;
        }
        .av-doctor1 { background: linear-gradient(135deg,#14b8a6,#0891b2); }
        .av-doctor2 { background: linear-gradient(135deg,#6366f1,#8b5cf6); }
        .av-pharma  { background: linear-gradient(135deg,#f59e0b,#ef4444); }

        .cred-info { flex: 1; }
        .cred-role { font-size: 11px; color: rgba(255,255,255,.35); font-weight: 400; }
        .cred-user { font-size: 13px; color: rgba(255,255,255,.8); font-weight: 500; margin-top: 1px; font-family: 'DM Mono', monospace; }

        .offline-badge {
          position: relative; z-index: 1;
          display: inline-flex; align-items: center; gap: 7px;
          font-size: 11px; color: rgba(255,255,255,.3);
        }
        .offline-dot {
          width: 7px; height: 7px; border-radius: 50%;
          background: #14b8a6;
          box-shadow: 0 0 8px #14b8a6;
          animation: pulse 2s infinite;
        }
        @keyframes pulse {
          0%,100% { opacity: 1; }
          50% { opacity: .4; }
        }

        /* ── Right Panel ── */
        .right-panel {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px;
          background: #f5f3ef;
        }

        .form-card {
          width: 100%;
          max-width: 400px;
          opacity: 0;
          transform: translateY(16px);
          transition: opacity .5s ease, transform .5s ease;
        }
        .form-card.visible {
          opacity: 1;
          transform: translateY(0);
        }

        .form-header { margin-bottom: 32px; }

        .form-eyebrow {
          font-size: 11px;
          letter-spacing: 2px;
          text-transform: uppercase;
          color: #14b8a6;
          font-weight: 600;
          margin-bottom: 10px;
        }

        .form-title {
          font-family: 'DM Serif Display', serif;
          font-size: 36px;
          color: #111827;
          line-height: 1.15;
          letter-spacing: -.5px;
        }

        .form-desc {
          margin-top: 8px;
          font-size: 14px;
          color: #6b7280;
          font-weight: 300;
          line-height: 1.5;
        }

        .field-group { margin-bottom: 16px; }

        .field-label {
          display: block;
          font-size: 12px;
          font-weight: 500;
          color: #374151;
          margin-bottom: 6px;
          letter-spacing: .2px;
        }

        .field-wrap { position: relative; }

        .field-icon {
          position: absolute;
          left: 14px; top: 50%;
          transform: translateY(-50%);
          color: #9ca3af;
          pointer-events: none;
        }
        .field-icon svg { display: block; }

        .field-input {
          width: 100%;
          border: 1.5px solid #e5e7eb;
          border-radius: 12px;
          padding: 11px 14px 11px 42px;
          font-size: 14px;
          font-family: 'DM Sans', sans-serif;
          color: #111827;
          background: #fff;
          outline: none;
          transition: border-color .2s, box-shadow .2s;
        }
        .field-input::placeholder { color: #9ca3af; }
        .field-input:focus {
          border-color: #14b8a6;
          box-shadow: 0 0 0 3px rgba(20,184,166,.12);
        }

        .toggle-pass {
          position: absolute;
          right: 12px; top: 50%;
          transform: translateY(-50%);
          background: none; border: none;
          cursor: pointer; color: #9ca3af;
          padding: 4px;
          display: flex; align-items: center;
          transition: color .2s;
        }
        .toggle-pass:hover { color: #6b7280; }

        .error-box {
          display: flex; align-items: flex-start; gap: 10px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          border-radius: 10px;
          padding: 12px 14px;
          margin-bottom: 16px;
        }
        .error-box svg { flex-shrink: 0; margin-top: 1px; color: #ef4444; }
        .error-text { font-size: 13px; color: #dc2626; line-height: 1.4; }

        .submit-btn {
          width: 100%;
          border: none;
          border-radius: 12px;
          padding: 13px;
          font-size: 15px;
          font-family: 'DM Sans', sans-serif;
          font-weight: 600;
          color: #fff;
          cursor: pointer;
          position: relative;
          overflow: hidden;
          background: linear-gradient(135deg, #14b8a6 0%, #0891b2 100%);
          transition: opacity .2s, transform .15s, box-shadow .2s;
          box-shadow: 0 4px 20px rgba(20,184,166,.3);
          letter-spacing: .2px;
        }
        .submit-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 28px rgba(20,184,166,.4);
        }
        .submit-btn:active:not(:disabled) { transform: translateY(0); }
        .submit-btn:disabled { opacity: .65; cursor: not-allowed; }

        .btn-inner {
          display: flex; align-items: center; justify-content: center; gap: 8px;
        }

        .spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,.35);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin .7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .form-footer {
          margin-top: 20px;
          display: flex; align-items: center; gap: 8px;
        }
        .footer-dot {
          width: 6px; height: 6px; border-radius: 50%;
          background: #d1fae5; border: 1.5px solid #6ee7b7;
          flex-shrink: 0;
        }
        .footer-text {
          font-size: 12px; color: #9ca3af; font-weight: 300;
        }

        .divider {
          display: flex; align-items: center; gap: 12px;
          margin: 24px 0 20px;
        }
        .divider-line { flex: 1; height: 1px; background: #e5e7eb; }
        .divider-text { font-size: 11px; color: #d1d5db; letter-spacing: 1px; text-transform: uppercase; }
      `}</style>

      <div className="login-root">
        {/* ── Left Panel ── */}
        <div className="left-panel">
          <div className="brand-area">
            <div className="cross-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 2v20M2 12h20" />
              </svg>
            </div>
            <div className="brand-name">General Medical<br />Clinic</div>
            <div className="brand-sub">Offline Inventory Management System</div>
          </div>

          <div className="creds-section">
            <div className="creds-label">Quick Access Accounts</div>
            {[
              { role: "Doctor 1", user: "faleel / faleel@123", av: "av-doctor1", initials: "D1" },
              { role: "Doctor 2", user: "gazzaly / gazzaly@123", av: "av-doctor2", initials: "D2" },
              { role: "Pharmacist", user: "Staff / Staff@123", av: "av-pharma", initials: "Ph" },
            ].map((c) => (
              <div className="cred-row" key={c.role}>
                <div className={`cred-avatar ${c.av}`}>{c.initials}</div>
                <div className="cred-info">
                  <div className="cred-role">{c.role}</div>
                  <div className="cred-user">{c.user}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="offline-badge">
            <span className="offline-dot" />
            Runs fully offline on this device
          </div>
        </div>

        {/* ── Right Panel ── */}
        <div className="right-panel">
          <div className={`form-card ${mounted ? "visible" : ""}`}>
            <div className="form-header">
              <div className="form-eyebrow">Clinic Portal</div>
              <div className="form-title">Welcome<br />back.</div>
              <div className="form-desc">Sign in with your assigned clinic credentials to continue.</div>
            </div>

            <form onSubmit={onSubmit}>
              {/* Username */}
              <div className="field-group">
                <label className="field-label" htmlFor="username">Username</label>
                <div className="field-wrap">
                  <span className="field-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
                    </svg>
                  </span>
                  <input
                    id="username"
                    className="field-input"
                    placeholder="Enter username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div className="field-group">
                <label className="field-label" htmlFor="password">Password</label>
                <div className="field-wrap">
                  <span className="field-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                  </span>
                  <input
                    id="password"
                    className="field-input"
                    placeholder="Enter password"
                    type={showPass ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="toggle-pass"
                    onClick={() => setShowPass((v) => !v)}
                    tabIndex={-1}
                    aria-label={showPass ? "Hide password" : "Show password"}
                  >
                    {showPass ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="error-box">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                  <span className="error-text">{error}</span>
                </div>
              )}

              <button className="submit-btn" type="submit" disabled={busy}>
                <span className="btn-inner">
                  {busy ? (
                    <>
                      <span className="spinner" />
                      Signing in…
                    </>
                  ) : (
                    <>
                      Sign In
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
                      </svg>
                    </>
                  )}
                </span>
              </button>
            </form>

            <div className="divider">
              <div className="divider-line" />
              <span className="divider-text">secure</span>
              <div className="divider-line" />
            </div>

            <div className="form-footer">
              <span className="footer-dot" />
              <span className="footer-text">Offline system — all data stays on this device</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}