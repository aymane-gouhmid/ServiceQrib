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
import { SearchPage } from "../pages/Public";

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
