import { useState } from "react";
import { supabase } from "../app/appContext";

export function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="appShell">
      <div className="topBar">
        <div className="title">A Todo List</div>
      </div>

      <div className="authCard">
        <div style={{ fontWeight: 750, fontSize: 14, color: "var(--primary)" }}>{mode === "signup" ? "Create account" : "Sign in"}</div>
        <input className="field" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input
          className="field"
          placeholder="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="row">
          <button className="btn btnPrimary" disabled={busy || !email || !password} onClick={submit}>
            {busy ? "…" : mode === "signup" ? "Sign up" : "Sign in"}
          </button>
          <button className="btn" disabled={busy} onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>
            {mode === "signup" ? "Have an account" : "Create account"}
          </button>
        </div>
        {error ? <div className="hint" style={{ color: "#b91c1c" }}>{error}</div> : null}
        <div className="hint">
          Configure Supabase in <code>.env.local</code> (see <code>.env.example</code>).
        </div>
      </div>
    </div>
  );
}

