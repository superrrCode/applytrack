import { lazy, Suspense } from "react";
import { Navigate, NavLink, Outlet, Route, Routes } from "react-router";
import { useSignOut, useUser } from "./auth";
import AuthPage from "./pages/AuthPage";
import Board from "./pages/Board";
import ImportPage from "./pages/ImportPage";
import ResumesPage from "./pages/ResumesPage";

// The charts library is large, so the dashboard loads only when it is opened.
const Dashboard = lazy(() => import("./pages/Dashboard"));

function Layout() {
  const { data: user, isLoading } = useUser();
  const signOut = useSignOut();
  if (isLoading) return <p className="p-8 text-stone-500">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;

  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:text-stone-900"}`;

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="text-lg font-semibold tracking-tight">
            Apply<span className="text-brand-600">Track</span>
          </span>
          <nav className="order-last -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            <NavLink to="/" end className={link}>Board</NavLink>
            <NavLink to="/dashboard" className={link}>Dashboard</NavLink>
            <NavLink to="/resumes" className={link}>Résumés</NavLink>
            <NavLink to="/import" className={link}>Import</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-stone-500 sm:inline">{user.name}</span>
            <button onClick={signOut} className="text-stone-600 hover:text-stone-900">Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Suspense fallback={<p className="text-stone-500">Loading…</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route element={<Layout />}>
        <Route index element={<Board />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="resumes" element={<ResumesPage />} />
        <Route path="import" element={<ImportPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
