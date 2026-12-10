import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Graph, type LearnEvent, type Model } from "./api";

interface Store {
  graph: Graph | null;
  model: Model | null;
  loading: boolean;
  login: (name: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Report one or more learning events; resolves to the updated learner model. */
  report: (e: LearnEvent | LearnEvent[]) => Promise<Model>;
  setModel: (m: Model) => void;
}
const Ctx = createContext<Store>(null as unknown as Store);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [model, setModel] = useState<Model | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [m, g] = await Promise.all([api.get<Model>("api/me"), api.get<Graph>("api/graph")]);
      setModel(m);
      setGraph(g);
    } catch {
      setModel(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const login = async (name: string, password: string) => {
    await api.post<Model>("api/login", { name, password });
    await load();
  };
  const logout = async () => {
    await api.post("api/logout", {});
    setModel(null);
  };
  const report = async (e: LearnEvent | LearnEvent[]) => {
    const m = await api.post<Model>("api/events", Array.isArray(e) ? { events: e } : e);
    setModel(m);
    return m;
  };
  return <Ctx.Provider value={{ graph, model, loading, login, logout, report, setModel }}>{children}</Ctx.Provider>;
}
