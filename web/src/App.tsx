import { useEffect, useMemo, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:3000';

type AuthResponse = { accessToken: string; user: { email: string; name: string } };
type Todo = { _id: string; title: string; description?: string; completed: boolean };

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('accessToken'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [todos, setTodos] = useState<Todo[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  function getHeaders(overrideToken?: string) {
    const t = overrideToken ?? token ?? undefined;
    return {
      'Content-Type': 'application/json',
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
    } as Record<string, string>;
  }

  async function loadTodos(overrideToken?: string) {
    const r = await fetch(`${API_BASE}/todos`, { headers: getHeaders(overrideToken) });
    if (r.status === 401) {
      logout();
      return;
    }
    if (!r.ok) throw new Error(await r.text());
    const list: Todo[] = await r.json();
    setTodos(list);
  }

  useEffect(() => {
    if (!token) return;
    // verify token then load todos
    (async () => {
      try {
        const me = await fetch(`${API_BASE}/auth/me`, { headers: getHeaders() });
        if (!me.ok) {
          logout();
          return;
        }
        await loadTodos();
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [token]);

  function setAndPersistToken(t: string | null) {
    setToken(t);
    if (t) localStorage.setItem('accessToken', t);
    else localStorage.removeItem('accessToken');
  }

  async function login() {
    setError(null);
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST', headers: getHeaders(), body: JSON.stringify({ email, password })
    });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    const data: AuthResponse = await res.json();
    setAndPersistToken(data.accessToken);
    await loadTodos(data.accessToken);
  }

  async function register() {
    setError(null);
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST', headers: getHeaders(), body: JSON.stringify({ email, password, name })
    });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    const data: AuthResponse = await res.json();
    setAndPersistToken(data.accessToken);
    await loadTodos(data.accessToken);
  }

  async function addTodo() {
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    setError(null);
    const res = await fetch(`${API_BASE}/todos`, {
      method: 'POST', headers: getHeaders(), body: JSON.stringify({ title: title.trim(), description: description.trim() || undefined })
    });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    const created: Todo = await res.json();
    setTodos((t) => [created, ...t]);
    setTitle('');
    setDescription('');
  }

  async function toggleTodo(id: string, completed: boolean) {
    const res = await fetch(`${API_BASE}/todos/${id}`, {
      method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ completed: !completed })
    });
    const updated: Todo = await res.json();
    setTodos((t) => t.map((x) => (x._id === id ? updated : x)));
  }

  async function deleteTodo(id: string) {
    if (!id) return;
    await fetch(`${API_BASE}/todos/${id}`, { method: 'DELETE', headers: getHeaders() });
    setTodos((t) => t.filter((x) => x._id !== id));
  }

  function logout() {
    setAndPersistToken(null);
    setTodos([]);
  }

  if (!token) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="w-full max-w-md space-y-4">
          <h1 className="text-2xl font-semibold">Welcome</h1>
          {error && <div className="text-red-600 text-sm">{error}</div>}
          <div className="space-y-2">
            <input className="w-full border rounded p-2" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className="w-full border rounded p-2" placeholder="Name (for register)" type="text" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="w-full border rounded p-2" placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <button className="px-4 py-2 bg-blue-600 text-white rounded" onClick={login}>Login</button>
            <button className="px-4 py-2 bg-green-600 text-white rounded" onClick={register}>Register</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Your Todos</h1>
        <button className="px-3 py-1 border rounded" onClick={logout}>Logout</button>
      </div>
      {error && <div className="text-red-600 text-sm mb-3">{error}</div>}
      <div className="flex gap-2 mb-4">
        <input className="flex-1 border rounded p-2" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="flex-1 border rounded p-2" placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
        <button className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50" onClick={addTodo} disabled={!title.trim()}>Add</button>
      </div>
      <ul className="space-y-2">
        {todos.map((t) => (
          <li key={t._id} className="border rounded p-3 flex items-center justify-between">
            <div>
              <div className={`font-medium ${t.completed ? 'line-through text-gray-500' : ''}`}>{t.title}</div>
              {t.description && <div className="text-sm text-gray-600">{t.description}</div>}
            </div>
            <div className="flex gap-2">
              <button className="px-3 py-1 border rounded" onClick={() => toggleTodo(t._id, t.completed)}>
                {t.completed ? 'Undo' : 'Complete'}
              </button>
              <button className="px-3 py-1 border rounded text-red-600" onClick={() => deleteTodo(t._id)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}


