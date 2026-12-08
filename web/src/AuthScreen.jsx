import { useState } from "react";
import { GraduationCap, LockKeyhole, Mail, UserRound } from "lucide-react";
import { login, register } from "./services/api";

function AuthScreen({ onAuthenticated, connectionError }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Student");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isRegistering = mode === "register";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = isRegistering
        ? await register({ name, email, password, role })
        : await login({ email, password });
      onAuthenticated(user);
    } catch (requestError) {
      const response = requestError.response?.data;
      setError(response?.message || Object.values(response?.errors || {})[0] || "Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand-icon"><GraduationCap size={26} /></div>
        <p className="auth-eyebrow">ASSIGNMENTHUB</p>
        <h1 id="auth-title">{isRegistering ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-description">{isRegistering ? "Set up your account to manage assignments." : "Sign in to continue to your student workspace."}</p>

        {(connectionError || error) && <div className="auth-error" role="alert">{error || connectionError}</div>}

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegistering && (
            <>
              <label htmlFor="auth-name">Full name</label>
              <div className="auth-input-wrap"><UserRound size={17} /><input id="auth-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" minLength={2} maxLength={80} required /></div>
              <label htmlFor="auth-role">I am a</label>
              <select id="auth-role" value={role} onChange={(event) => setRole(event.target.value)}>
                <option value="Student">Student</option>
                <option value="Teacher">Teacher</option>
              </select>
            </>
          )}

          <label htmlFor="auth-email">Email address</label>
          <div className="auth-input-wrap"><Mail size={17} /><input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} required /></div>

          <label htmlFor="auth-password">Password</label>
          <div className="auth-input-wrap"><LockKeyhole size={17} /><input id="auth-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isRegistering ? "new-password" : "current-password"} minLength={isRegistering ? 10 : undefined} maxLength={128} required /></div>
          {isRegistering && <small className="auth-hint">Use at least 10 characters. Teacher accounts are self-registered and are not institutionally verified.</small>}

          <button className="primary-btn auth-submit" type="submit" disabled={busy}>
            {busy ? "Please wait…" : isRegistering ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegistering ? "Already have an account?" : "New to AssignmentHub?"}{" "}
          <button type="button" onClick={() => { setMode(isRegistering ? "login" : "register"); setError(""); }}>
            {isRegistering ? "Sign in" : "Create an account"}
          </button>
        </p>
      </section>
    </main>
  );
}

export default AuthScreen;
