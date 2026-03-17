import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useApp } from "./app/appContext";
import { LoginPage } from "./pages/LoginPage";
import { ListsPage } from "./pages/ListsPage";
import { ExpiringPage } from "./pages/ExpiringPage";

function Authed({ children }: { children: React.ReactNode }) {
  const { userId } = useApp();
  if (!userId) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  const { userId } = useApp();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={userId ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route
          path="/"
          element={
            <Authed>
              <ListsPage />
            </Authed>
          }
        />
        <Route
          path="/expiring"
          element={
            <Authed>
              <ExpiringPage />
            </Authed>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
