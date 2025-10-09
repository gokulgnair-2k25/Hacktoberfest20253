import { useState, useEffect } from "react";
import API from "./api";
import "./styles.css";

function App() {
  const [user, setUser] = useState(null);
  const [form, setForm] = useState({ username: "", password: "" });
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await API.post("/login", form);
      localStorage.setItem("accessToken", data.accessToken);
      localStorage.setItem("refreshToken", data.refreshToken);
      setUser(form.username);
      setForm({ username: "", password: "" });
    } catch {
      alert("Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  const fetchPosts = async () => {
    setLoading(true);
    try {
      const { data } = await API.get("/posts");
      setPosts(data);
    } catch (err) {
      console.error(err);
      alert("Failed to load posts");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem("refreshToken");
    await API.post("/logout", { token: refreshToken });
    localStorage.clear();
    setUser(null);
    setPosts([]);
  };

  useEffect(() => {
    if (localStorage.getItem("accessToken")) setUser("LoggedUser");
  }, []);

  return (
    <div className="app-container">
      {!user ? (
        <div className="card login-card">
          <h2 className="card-title">Welcome Back</h2>
          <form onSubmit={handleLogin} className="form">
            <input
              type="text"
              placeholder="Username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="input-field"
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="input-field"
              required
            />
            <button className="button primary-btn" disabled={loading}>
              {loading ? "Logging in..." : "Login"}
            </button>
          </form>
        </div>
      ) : (
        <div className="card posts-card">
          <div className="header-row">
            <h2 className="card-title">Hello, {user}</h2>
            <button className="button danger-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
          <button className="button success-btn" onClick={fetchPosts} disabled={loading}>
            {loading ? "Loading..." : "Load My Posts"}
          </button>
          <ul className="posts-list">
            {posts.map((p, i) => (
              <li key={i} className="post-item">
                {p.title}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default App;
