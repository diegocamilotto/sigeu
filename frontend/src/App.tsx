import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AgendaPage } from "./pages/AgendaPage";
import { ApprovalsPage } from "./pages/ApprovalsPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { MyReservationsPage } from "./pages/MyReservationsPage";
import { NewReservationPage } from "./pages/NewReservationPage";

// Em produção o app é servido pelo WildFly em /app/; em desenvolvimento o Vite
// usa a raiz. O basename mantém as rotas consistentes.
const basename = import.meta.env.BASE_URL.replace(/\/+$/, "");

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={basename || undefined}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="/reservas/nova" element={<NewReservationPage />} />
              <Route path="/reservas/minhas" element={<MyReservationsPage />} />
              <Route path="/agenda" element={<AgendaPage />} />
              <Route path="/autorizacoes" element={<ApprovalsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
