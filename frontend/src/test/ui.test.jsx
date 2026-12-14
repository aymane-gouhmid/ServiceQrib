import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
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
});
