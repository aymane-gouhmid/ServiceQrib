import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const auth = vi.hoisted(() => ({ current: { loading: false, user: null } }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth.current }));
vi.mock("../components/common/UI", () => ({
  Header: () => null,
  Footer: () => null,
}));
vi.mock("../pages/Public", () => ({
  Home: () => <p>Accueil test</p>,
  SearchPage: () => null,
  ProviderDetail: () => null,
}));
vi.mock("../pages/Account", () => ({
  AuthPage: () => <p>Connexion test</p>,
  Account: () => <p>Compte test</p>,
  MyReviews: () => null,
  ProviderDashboard: () => <p>Prestataire test</p>,
  ProviderProfile: () => null,
}));
vi.mock("../pages/Admin", () => ({ default: () => <p>Admin test</p> }));
import App from "../App";

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}
describe("protection des routes", () => {
  it("redirects an anonymous user to login", () => {
    auth.current = { loading: false, user: null };
    renderAt("/account");
    expect(screen.getByText("Connexion test")).toBeInTheDocument();
  });
  it("refuses a client access to administration", () => {
    auth.current = { loading: false, user: { role: "CLIENT" } };
    renderAt("/admin");
    expect(screen.getByText("Accès non autorisé")).toBeInTheDocument();
    expect(screen.queryByText("Admin test")).not.toBeInTheDocument();
  });
  it("allows the owner role into its dashboard", () => {
    auth.current = { loading: false, user: { role: "PROVIDER" } };
    renderAt("/provider/dashboard");
    expect(screen.getByText("Prestataire test")).toBeInTheDocument();
  });
  it("waits for session restoration before redirecting", () => {
    auth.current = { loading: true, user: null };
    renderAt("/account");
    expect(
      screen.getByText("Vérification de votre session…"),
    ).toBeInTheDocument();
  });
});
