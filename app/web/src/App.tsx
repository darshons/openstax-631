import { useState, type FormEvent } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import ClassView from "./pages/ClassView";
import ConceptPage from "./pages/ConceptPage";
import Credits from "./pages/Credits";
import Home from "./pages/Home";
import Progress from "./pages/Progress";
import { Logo } from "./components/Brand";
import { useStore } from "./store";

function SignIn() {
  const { login } = useStore();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try { await login(name, password); } catch (err) { setError((err as Error).message); }
  };
  return (
    <main className="signin">
      <form onSubmit={submit}>
        <Logo big />
        <div className="peas" aria-hidden="true"><i /><i className="y" /><i /><i /></div>
        <h1>Learn genetics by doing.</h1>
        <p className="muted">Four student projects from ELEC 631, joined into one course on OpenStax Biology 2e, section 12.2.</p>
        <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        <label>Class password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="note bad">{error}</p>}
        <button className="primary" disabled={!name.trim() || !password}>Start</button>
        <p className="muted small">Your name keeps your progress together across every activity. Use the same one each time.</p>
      </form>
    </main>
  );
}

export default function App() {
  const { model, graph, loading, logout } = useStore();
  if (loading) return <main className="signin"><p className="muted">Loading…</p></main>;
  if (!model || !graph) return <SignIn />;
  return (
    <>
      <header className="top">
        <NavLink to="/" aria-label="Home"><Logo /></NavLink>
        <nav>
          <NavLink to="/" end>Map</NavLink>
          <NavLink to="/progress">My progress</NavLink>
          <NavLink to="/class">Class</NavLink>
          <NavLink to="/credits">Credits</NavLink>
        </nav>
        <span className="who"><span className="avatar">{model.learner.name.slice(0, 1).toUpperCase()}</span>{model.learner.name} <button className="link" onClick={logout}>sign out</button></span>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/concept/:id" element={<ConceptPage />} />
          <Route path="/concept/:id/:activity" element={<ConceptPage />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/class" element={<ClassView />} />
          <Route path="/credits" element={<Credits />} />
        </Routes>
      </main>
    </>
  );
}
