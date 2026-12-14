import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mock = vi.hoisted(() => ({
  api: vi.fn(),
  user: {
    _id: "admin",
    role: "ADMIN",
    profile: { firstName: "Test", lastName: "Admin" },
  },
}));
vi.mock("../services/api", () => ({
  api: mock.api,
  message: () => "Erreur réseau",
  query: (values) =>
    new URLSearchParams(
      Object.entries(values).filter(([, v]) => v !== "" && v != null),
    ).toString(),
}));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ user: mock.user }),
}));
vi.mock("../components/map/ProviderMap", () => ({
  default: ({ onSelect }) => (
    <button type="button" onClick={() => onSelect?.([33.5, -7.5])}>
      Choisir sur la carte
    </button>
  ),
}));
import Admin from "../pages/Admin";
import { MyReviews, ProviderProfile } from "../pages/Account";

beforeEach(() => {
  mock.api.mockReset();
  vi.restoreAllMocks();
});
describe("parcours métier", () => {
  it("asks for confirmation before deleting a personal review", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    mock.api.mockResolvedValue({
      data: [
        {
          _id: "review1",
          status: "pending",
          score: 5,
          comment: "Un avis",
          createdAt: "2026-01-01",
          provider: { fullName: "Test" },
        },
      ],
      pagination: { page: 1, limit: 10, total: 1 },
    });
    render(
      <MemoryRouter>
        <MyReviews />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByText("Supprimer"));
    expect(confirm).toHaveBeenCalled();
    expect(mock.api).toHaveBeenCalledTimes(1);
  });
  it("creates a provider with longitude before latitude", async () => {
    mock.api.mockImplementation(async (path) => {
      if (path === "/professions")
        return { data: [{ _id: "p1", name: "Plombier" }] };
      if (path === "/providers/me")
        throw Object.assign(new Error(), { status: 404 });
      if (path === "/providers")
        return {
          data: {
            _id: "profile1",
            profession: { id: "p1" },
            availability: { status: "available" },
            isPublished: true,
            location: { coordinates: [-7.5, 33.5] },
          },
        };
      throw new Error("unexpected request");
    });
    render(
      <MemoryRouter>
        <ProviderProfile />
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByLabelText("Nom professionnel"), {
      target: { value: "Test service" },
    });
    fireEvent.change(screen.getByLabelText("Profession"), {
      target: { value: "p1" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Description test" },
    });
    fireEvent.change(screen.getByLabelText("Téléphone"), {
      target: { value: "+212600000123" },
    });
    fireEvent.click(screen.getByText("Choisir sur la carte"));
    fireEvent.click(screen.getByText("Créer et publier le profil"));
    await waitFor(() =>
      expect(mock.api).toHaveBeenCalledWith(
        "/providers",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            location: { type: "Point", coordinates: [-7.5, 33.5] },
          }),
        }),
      ),
    );
  });
  it("moderates an administrative review after confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mock.api.mockImplementation(async (path, options) =>
      options?.method
        ? { data: {} }
        : {
            data: [
              {
                _id: "r1",
                comment: "Avis test",
                score: 4,
                status: "pending",
                providerId: "provider",
              },
            ],
            pagination: { page: 1, limit: 10, total: 1 },
          },
    );
    render(
      <MemoryRouter initialEntries={["/admin/reviews"]}>
        <Admin />
      </MemoryRouter>,
    );
    const row = (await screen.findByText("Avis test")).closest("tr");
    fireEvent.click(within(row).getByText("Publier"));
    await waitFor(() =>
      expect(mock.api).toHaveBeenCalledWith(
        "/admin/reviews/r1/moderation",
        expect.objectContaining({
          method: "PATCH",
          body: { status: "published" },
        }),
      ),
    );
  });
  it("creates a profession and reports conflicts", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mock.api.mockImplementation(async (path, options) =>
      options?.method ? Promise.reject({ status: 409 }) : { data: [] },
    );
    render(
      <MemoryRouter initialEntries={["/admin/professions"]}>
        <Admin />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Ajouter"));
    fireEvent.change(screen.getByLabelText("Nom"), {
      target: { value: "Test" },
    });
    fireEvent.change(screen.getByLabelText("Slug"), {
      target: { value: "test" },
    });
    fireEvent.click(screen.getByText("Enregistrer"));
    expect(await screen.findByText("Erreur réseau")).toBeInTheDocument();
  });
  it("does not offer self-deactivation in the user table", async () => {
    mock.api.mockResolvedValue({
      data: [
        {
          _id: "admin",
          profile: { firstName: "Test", lastName: "Admin" },
          email: "test@example.invalid",
          role: "ADMIN",
          isActive: true,
        },
      ],
      pagination: { page: 1, limit: 10, total: 1 },
    });
    render(
      <MemoryRouter initialEntries={["/admin/users"]}>
        <Admin />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Compte actuel")).toBeInTheDocument();
    expect(screen.queryByText("Désactiver")).not.toBeInTheDocument();
  });
});
