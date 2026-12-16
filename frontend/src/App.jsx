import { Navigate, Route, Routes } from "react-router-dom";
import { Header, Footer } from "./components/common/UI";
import { useAuth } from "./contexts/AuthContext";
import { Home, SearchPage, ProviderDetail } from "./pages/Public";
import {
  AuthPage,
  Account,
  MyReviews,
  ProviderDashboard,
  ProviderProfile,
} from "./pages/Account";
import Admin from "./pages/Admin";

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <main className="shell section">Vérification de votre session…</main>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role))
    return (
      <main className="shell section">
        <h1>Accès non autorisé</h1>
        <p>Votre compte ne permet pas d’accéder à cette page.</p>
      </main>
    );
  return children;
}
export default function App() {
  return (
    <>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <Header />
      <div id="contenu" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/providers/:id" element={<ProviderDetail />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage register />} />
          <Route
            path="/account"
            element={
              <Protected>
                <Account />
              </Protected>
            }
          />
          <Route
            path="/account/reviews"
            element={
              <Protected roles={["CLIENT"]}>
                <MyReviews />
              </Protected>
            }
          />
          <Route
            path="/provider/dashboard"
            element={
              <Protected roles={["PROVIDER"]}>
                <ProviderDashboard />
              </Protected>
            }
          />
          <Route
            path="/provider/profile"
            element={
              <Protected roles={["PROVIDER"]}>
                <ProviderProfile />
              </Protected>
            }
          />
          {[
            "/admin",
            "/admin/providers",
            "/admin/professions",
            "/admin/reviews",
            "/admin/users",
          ].map((path) => (
            <Route
              key={path}
              path={path}
              element={
                <Protected roles={["ADMIN"]}>
                  <Admin />
                </Protected>
              }
            />
          ))}
          <Route
            path="*"
            element={
              <main className="shell section">
                <h1>Page introuvable</h1>
                <p>Cette page n’existe pas ou a été déplacée.</p>
                <a href="/">Retour à l’accueil</a>
              </main>
            }
          />
        </Routes>
      </div>
      <Footer />
    </>
  );
}
