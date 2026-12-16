import { describe, expect, it, vi } from "vitest";
import {
  act,
  render,
  screen,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ProviderCard, Pagination } from "../components/common/UI";
import { toLeaflet } from "../components/map/ProviderMap";
import { ContactPanel, Home, SearchPage } from "../pages/Public";

vi.mock("../services/api", () => ({
  api: vi.fn(async (path) =>
    path.startsWith("/professions")
      ? { data: [] }
      : { data: [], pagination: { page: 1, limit: 9, total: 0 } },
  ),
  message: () => "Erreur réseau",
  query: (values) =>
    new URLSearchParams(
      Object.entries(values).filter(([, v]) => v !== "" && v != null),
    ).toString(),
}));
import { api } from "../services/api";

describe("interface de recherche", () => {
  it.each([
    { phone: "FICTIF-KH-01", email: "demo@serviceqrib.test" },
    { phone: "+212600000123", email: "demo@serviceqrib.test" },
    { phone: "FICTIF-001", email: "example@example.org" },
  ])("ne propose aucune action de contact pour des coordonnées fictives", (contact) => {
    const { container } = render(<ContactPanel contact={contact} />);
    expect(screen.getByText("Coordonnées fictives — démonstration")).toBeInTheDocument();
    expect(container.querySelector('a[href^="tel:"], a[href^="mailto:"]')).toBeNull();
  });
  it("conserve les actions pour les coordonnées non fictives valides", () => {
    render(<ContactPanel contact={{ phone: "+212600000123", email: "example@example.org" }} />);
    expect(screen.getByRole("link", { name: "+212600000123" })).toHaveAttribute("href", "tel:+212600000123");
    expect(screen.getByRole("link", { name: "Envoyer un e-mail" })).toHaveAttribute("href", "mailto:example@example.org");
  });
  it("affiche les métiers fournis par l’API et garde une solution pour une nouvelle profession", async () => {
    api.mockImplementation(async (path) =>
      path.startsWith("/professions")
        ? {
            data: [
              { _id: "p1", name: "Plombier", slug: "plombier" },
              { _id: "p2", name: "Autre métier", slug: "autre-metier" },
            ],
          }
        : { data: [] },
    );
    const { container } = render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("link", { name: /Plombier/ }),
    ).toHaveAttribute("href", "/search?professionId=p1");
    expect(screen.getByRole("link", { name: /Autre métier/ })).toHaveAttribute(
      "href",
      "/search?professionId=p2",
    );
    expect(
      container.querySelector(
        '.category-photo[src="/images/professions/plombier.webp"]',
      ),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole("link", { name: /Autre métier/ })
        .querySelector(".category-icon"),
    ).toBeInTheDocument();
  });
  it("recherche autour de la position fournie par le navigateur", async () => {
    api.mockImplementation(async (path) =>
      path.startsWith("/professions")
        ? { data: [] }
        : { data: [], pagination: { page: 1, limit: 9, total: 0 } },
    );
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (success) =>
          success({ coords: { latitude: 32.87008, longitude: -6.90407 } }),
      },
    });
    try {
      render(
        <MemoryRouter>
          <SearchPage />
        </MemoryRouter>,
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Utiliser ma position/i }),
      );
      await waitFor(() =>
        expect(api).toHaveBeenCalledWith(
          expect.stringMatching(
            /\/providers\/nearby\?.*latitude=32\.87008.*longitude=-6\.90407.*radius=10000/,
          ),
          expect.anything(),
        ),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it.each([
    [1, "Accès à la position refusé."],
    [2, "Position indisponible."],
    [3, "La demande de position a expiré."],
  ])("explique l'erreur de géolocalisation %s", async (code, text) => {
    api.mockImplementation(async (path) =>
      path.startsWith("/professions")
        ? { data: [] }
        : { data: [], pagination: { page: 1, limit: 9, total: 0 } },
    );
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (_success, failure) => failure({ code }),
      },
    });
    try {
      render(
        <MemoryRouter>
          <SearchPage />
        </MemoryRouter>,
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Utiliser ma position/i }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(text);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "choisir un lieu sur la carte",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("converts GeoJSON longitude/latitude to Leaflet latitude/longitude", () =>
    expect(toLeaflet([-7.58, 33.57])).toEqual([33.57, -7.58]));
  it("shows an empty state and sends kilometers as meters", async () => {
    render(
      <MemoryRouter initialEntries={["/search?latitude=33.5&longitude=-7.5"]}>
        <SearchPage />
      </MemoryRouter>,
    );
    await screen.findByText("Aucun résultat");
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining("radius=10000"),
      expect.anything(),
    );
    fireEvent.change(screen.getByRole("slider"), { target: { value: "25" } });
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining("radius=25000"),
        expect.anything(),
      ),
    );
  });
  it("shows no rating instead of zero", () => {
    render(
      <MemoryRouter>
        <ProviderCard
          provider={{
            _id: "1",
            fullName: "Test Exemple",
            profession: { name: "Service" },
            rating: { average: null, count: 0 },
            availability: { status: "available" },
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("Aucun avis")).toBeInTheDocument();
  });
  it("paginates according to the server total", () => {
    const change = vi.fn();
    render(<Pagination page={1} limit={10} total={21} onChange={change} />);
    expect(screen.getByText("Page 1 sur 3")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Suivant"));
    expect(change).toHaveBeenCalledWith(2);
  });
  it("shows network failures instead of inventing results", async () => {
    api.mockImplementation(async (path) => {
      if (path.startsWith("/professions")) return { data: [] };
      throw new Error("offline");
    });
    render(
      <MemoryRouter>
        <SearchPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Erreur réseau");
    expect(screen.queryByText("Aucun résultat")).not.toBeInTheDocument();
  });
  it("ignores an obsolete response after filters change", async () => {
    const pending = [];
    api.mockImplementation((path) =>
      path.startsWith("/professions")
        ? Promise.resolve({ data: [] })
        : new Promise((resolve) => pending.push(resolve)),
    );
    render(
      <MemoryRouter>
        <SearchPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.change(screen.getByLabelText("Note minimale"), {
      target: { value: "4" },
    });
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () =>
      pending[1]({ data: [], pagination: { page: 1, limit: 9, total: 1 } }),
    );
    expect(
      screen.getByRole("heading", { name: "1 résultat" }),
    ).toBeInTheDocument();
    await act(async () =>
      pending[0]({ data: [], pagination: { page: 1, limit: 9, total: 99 } }),
    );
    expect(
      screen.queryByRole("heading", { name: "99 résultats" }),
    ).not.toBeInTheDocument();
  });
});
