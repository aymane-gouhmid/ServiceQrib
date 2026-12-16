import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { api, message, query } from "../services/api";
import {
  Notice,
  PageTitle,
  Pagination,
  reviewStatus,
  availability,
} from "../components/common/UI";
import { useAuth } from "../contexts/AuthContext";

const sections = [
  ["/admin", "Vue d’ensemble"],
  ["/admin/providers", "Prestataires"],
  ["/admin/professions", "Professions"],
  ["/admin/reviews", "Avis"],
  ["/admin/users", "Utilisateurs"],
];
function useAdminList(path) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api(path, { authenticated: true, signal: controller.signal })
      .then((r) => {
        setData(r);
        setError("");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(message(e));
      });
    return () => controller.abort();
  }, [path, revision]);
  return { data, error, setError, refresh: () => setRevision((x) => x + 1) };
}
async function mutate(path, method, body) {
  return api(path, {
    authenticated: true,
    method,
    ...(body === undefined ? {} : { body }),
  });
}
function AdminLayout({ children }) {
  return (
    <main className="shell admin-layout">
      <aside className="admin-sidebar">
        <span className="eyebrow">ADMINISTRATION</span>
        <h2>Tableau de bord</h2>
        <nav aria-label="Administration">
          {sections.map(([to, title]) => (
            <NavLink end={to === "/admin"} key={to} to={to}>
              {title}
            </NavLink>
          ))}
        </nav>
        <Link className="back-link" to="/">
          ← Retour au site
        </Link>
      </aside>
      <div className="admin-content">{children}</div>
    </main>
  );
}
function AdminHome() {
  const providers = useAdminList("/admin/providers?limit=1"),
    reviews = useAdminList("/admin/reviews?status=pending&limit=1"),
    users = useAdminList("/admin/users?limit=1"),
    professions = useAdminList("/admin/professions"),
    dataset = useAdminList("/admin/dataset");
  return (
    <>
      <PageTitle
        eyebrow="VUE D’ENSEMBLE"
        title="Administration"
        description="Gérez les données et les activités de la plateforme."
      />
      <Notice kind="error">
        {providers.error ||
          reviews.error ||
          users.error ||
          professions.error ||
          dataset.error}
      </Notice>
      <div className="dashboard-cards">
        {[
          [
            "Prestataires",
            providers.data?.pagination.total,
            "/admin/providers",
          ],
          ["Avis en attente", reviews.data?.pagination.total, "/admin/reviews"],
          ["Utilisateurs", users.data?.pagination.total, "/admin/users"],
          ["Professions", professions.data?.data.length, "/admin/professions"],
        ].map(([title, count, path]) => (
          <Link className="panel metric" key={title} to={path}>
            <span>{title}</span>
            <strong>{count ?? "—"}</strong>
            <small>Consulter →</small>
          </Link>
        ))}
      </div>
      <section className="panel dataset-quality">
        <h2>Qualité du jeu de données</h2>
        {!dataset.data && !dataset.error && <p>Chargement des indicateurs…</p>}
        {dataset.data && (
          <>
            <p>
              {dataset.data.data.providers} profils ·{" "}
              {dataset.data.data.invalidCoordinates} coordonnées invalides
            </p>
            <div className="dataset-distributions">
              <div>
                <h3>Par ville</h3>
                <ul>
                  {dataset.data.data.cities.map((item) => (
                    <li key={item.name}>
                      <span>{item.name}</span>
                      <strong>{item.count}</strong>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Par profession</h3>
                <ul>
                  {dataset.data.data.professions.map((item) => (
                    <li key={item.name}>
                      <span>{item.name}</span>
                      <strong>{item.count}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}
function Professions() {
  const list = useAdminList("/admin/professions");
  const [editing, setEditing] = useState(null);
  async function save(event) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    if (
      !window.confirm(
        editing?._id
          ? "Modifier cette profession ?"
          : "Créer cette profession ?",
      )
    )
      return;
    try {
      await mutate(
        editing?._id
          ? `/admin/professions/${editing._id}`
          : "/admin/professions",
        editing?._id ? "PATCH" : "POST",
        { name: f.get("name"), slug: f.get("slug") },
      );
      setEditing(null);
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  async function toggle(p) {
    if (
      !window.confirm(
        `${p.isActive ? "Désactiver" : "Activer"} cette profession ?`,
      )
    )
      return;
    try {
      await mutate(`/admin/professions/${p._id}`, "PATCH", {
        isActive: !p.isActive,
      });
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  async function remove(p) {
    if (!window.confirm(`Supprimer la profession « ${p.name} » ?`)) return;
    try {
      await mutate(`/admin/professions/${p._id}`, "DELETE");
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="RÉFÉRENTIEL"
        title="Professions"
        description="Gérez les métiers proposés sur la plateforme."
        action={
          <button
            className="button button-primary"
            onClick={() => setEditing({})}
          >
            Ajouter
          </button>
        }
      />
      <Notice kind="error">{list.error}</Notice>
      {editing && (
        <form
          className="panel form-stack"
          onSubmit={save}
          key={editing._id || "new"}
        >
          <h2>
            {editing._id ? "Modifier la profession" : "Nouvelle profession"}
          </h2>
          <div className="form-row">
            <label>
              Nom
              <input
                name="name"
                defaultValue={editing.name}
                required
                maxLength="100"
              />
            </label>
            <label>
              Slug
              <input
                name="slug"
                defaultValue={editing.slug}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
              />
            </label>
          </div>
          <div className="actions">
            <button className="button button-primary">Enregistrer</button>
            <button
              className="button button-outline"
              type="button"
              onClick={() => setEditing(null)}
            >
              Annuler
            </button>
          </div>
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nom</th>
              <th>Slug</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.data.map((p) => (
              <tr key={p._id}>
                <td>{p.name}</td>
                <td>{p.slug}</td>
                <td>{p.isActive ? "Active" : "Inactive"}</td>
                <td className="table-actions">
                  <button onClick={() => setEditing(p)}>Modifier</button>
                  <button onClick={() => toggle(p)}>
                    {p.isActive ? "Désactiver" : "Activer"}
                  </button>
                  <button onClick={() => remove(p)}>Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function Users() {
  const { user } = useAuth();
  const [role, setRole] = useState(""),
    [active, setActive] = useState(""),
    [page, setPage] = useState(1);
  const list = useAdminList(
    `/admin/users?${query({ role, isActive: active, page, limit: 10 })}`,
  );
  async function toggle(u) {
    if (!window.confirm(`${u.isActive ? "Désactiver" : "Activer"} ce compte ?`))
      return;
    try {
      await mutate(`/admin/users/${u._id}/status`, "PATCH", {
        isActive: !u.isActive,
      });
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="COMPTES"
        title="Utilisateurs"
        description="Consultez les comptes et leur état."
      />
      <div className="filter-row">
        <label>
          Rôle
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous</option>
            {["CLIENT", "PROVIDER", "ADMIN"].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Statut
          <select
            value={active}
            onChange={(e) => {
              setActive(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous</option>
            <option value="true">Actif</option>
            <option value="false">Inactif</option>
          </select>
        </label>
      </div>
      <Notice kind="error">{list.error}</Notice>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nom</th>
              <th>E-mail</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.data.map((u) => (
              <tr key={u._id}>
                <td>
                  {u.profile?.firstName} {u.profile?.lastName}
                </td>
                <td>{u.email}</td>
                <td>{u.role}</td>
                <td>{u.isActive ? "Actif" : "Inactif"}</td>
                <td className="table-actions">
                  {u._id === user?._id && u.isActive ? (
                    <span>Compte actuel</span>
                  ) : (
                    <button onClick={() => toggle(u)}>
                      {u.isActive ? "Désactiver" : "Activer"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.data && <Pagination {...list.data.pagination} onChange={setPage} />}
    </>
  );
}
function Reviews() {
  const [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [providerId, setProviderId] = useState("");
  const list = useAdminList(
    `/admin/reviews?${query({ status, providerId, page, limit: 10 })}`,
  );
  async function act(r, action) {
    if (
      !window.confirm(
        action === "delete"
          ? "Supprimer définitivement cet avis ?"
          : `${action === "published" ? "Publier" : "Refuser"} cet avis ?`,
      )
    )
      return;
    try {
      await mutate(
        action === "delete"
          ? `/admin/reviews/${r._id}`
          : `/admin/reviews/${r._id}/moderation`,
        action === "delete" ? "DELETE" : "PATCH",
        action === "delete" ? undefined : { status: action },
      );
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="MODÉRATION"
        title="Avis"
        description="Examinez et modérez les avis des clients."
      />
      <form
        className="filter-row"
        onSubmit={(e) => {
          e.preventDefault();
          setProviderId(new FormData(e.currentTarget).get("providerId").trim());
          setPage(1);
        }}
      >
        <label>
          Statut
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous</option>
            {Object.entries(reviewStatus).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Identifiant du prestataire
          <input name="providerId" pattern="[a-fA-F0-9]{24}" />
        </label>
        <button className="button button-outline">Filtrer</button>
      </form>
      <Notice kind="error">{list.error}</Notice>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Avis</th>
              <th>Note</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.data.map((r) => (
              <tr key={r._id}>
                <td>
                  {r.comment}
                  <small>Prestataire : {r.providerId}</small>
                </td>
                <td>{r.score}/5</td>
                <td>{reviewStatus[r.status]}</td>
                <td className="table-actions">
                  <button onClick={() => act(r, "published")}>Publier</button>
                  <button onClick={() => act(r, "rejected")}>Refuser</button>
                  <button onClick={() => act(r, "delete")}>Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.data && <Pagination {...list.data.pagination} onChange={setPage} />}
    </>
  );
}
function ProviderEditor({ provider, professions, onSave, onCancel }) {
  function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const lat = Number(f.get("latitude")),
      lng = Number(f.get("longitude"));
    const body = {
      fullName: f.get("fullName"),
      professionId: f.get("professionId"),
      description: f.get("description"),
      contact: {
        phone: f.get("phone"),
        ...(f.get("email") ? { email: f.get("email") } : {}),
      },
      location: { type: "Point", coordinates: [lng, lat] },
    };
    if (!provider?._id) body.userId = f.get("userId");
    else if (body.professionId === provider.profession.id)
      delete body.professionId;
    if (f.get("city") && f.get("region"))
      body.address = { city: f.get("city"), region: f.get("region") };
    onSave(body);
  }
  return (
    <form
      className="panel form-stack"
      onSubmit={submit}
      key={provider?._id || "new"}
    >
      <h2>{provider?._id ? "Modifier le profil" : "Créer un profil"}</h2>
      {!provider?._id && (
        <label>
          Identifiant du compte PROVIDER
          <input name="userId" required pattern="[a-fA-F0-9]{24}" />
        </label>
      )}
      <div className="form-row">
        <label>
          Nom complet
          <input name="fullName" required defaultValue={provider?.fullName} />
        </label>
        <label>
          Profession
          <select
            name="professionId"
            required
            defaultValue={provider?.profession?.id || ""}
          >
            <option value="">Choisir</option>
            {provider?.profession &&
              !professions.some(
                (p) => p._id === provider.profession.id && p.isActive,
              ) && (
                <option value={provider.profession.id}>
                  {provider.profession.name} (inactive)
                </option>
              )}
            {professions
              .filter((p) => p.isActive)
              .map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label>
        Description
        <textarea
          name="description"
          required
          defaultValue={provider?.description}
        />
      </label>
      <div className="form-row">
        <label>
          Téléphone
          <input
            name="phone"
            required
            defaultValue={provider?.contact?.phone}
          />
        </label>
        <label>
          E-mail public
          <input
            type="email"
            name="email"
            defaultValue={provider?.contact?.email}
          />
        </label>
      </div>
      <div className="form-row">
        <label>
          Latitude
          <input
            name="latitude"
            type="number"
            step="any"
            min="-90"
            max="90"
            required
            defaultValue={provider?.location?.coordinates[1]}
          />
        </label>
        <label>
          Longitude
          <input
            name="longitude"
            type="number"
            step="any"
            min="-180"
            max="180"
            required
            defaultValue={provider?.location?.coordinates[0]}
          />
        </label>
      </div>
      <div className="form-row">
        <label>
          Ville
          <input name="city" defaultValue={provider?.address?.city} />
        </label>
        <label>
          Région
          <input name="region" defaultValue={provider?.address?.region} />
        </label>
      </div>
      <div className="actions">
        <button className="button button-primary">Enregistrer</button>
        <button
          type="button"
          className="button button-outline"
          onClick={onCancel}
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
function Providers() {
  const [status, setStatus] = useState(""),
    [city, setCity] = useState(""),
    [professionId, setProfession] = useState(""),
    [page, setPage] = useState(1),
    [editing, setEditing] = useState(null);
  const list = useAdminList(
      `/admin/providers?${query({ status, city, professionId, page, limit: 10 })}`,
    ),
    professions = useAdminList("/admin/professions");
  async function save(body) {
    if (
      !window.confirm(
        editing._id
          ? "Modifier ce profil professionnel ?"
          : "Créer ce profil professionnel ?",
      )
    )
      return;
    try {
      await mutate(
        editing._id ? `/admin/providers/${editing._id}` : "/admin/providers",
        editing._id ? "PATCH" : "POST",
        body,
      );
      setEditing(null);
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  async function action(p, what, value) {
    if (
      !window.confirm(
        what === "delete"
          ? "Supprimer ce profil et tous ses avis ?"
          : "Confirmer ce changement ?",
      )
    )
      return;
    try {
      await mutate(
        what === "delete"
          ? `/admin/providers/${p._id}`
          : `/admin/providers/${p._id}/${what}`,
        what === "delete" ? "DELETE" : "PATCH",
        what === "delete" ? undefined : value,
      );
      list.refresh();
    } catch (e) {
      list.setError(message(e));
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="PROFILS"
        title="Prestataires"
        description="Gérez les profils et leur publication."
        action={
          <button
            className="button button-primary"
            onClick={() => setEditing({})}
          >
            Ajouter
          </button>
        }
      />
      <div className="filter-row">
        <label>
          Publication
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous</option>
            <option value="published">Publiés</option>
            <option value="unpublished">Non publiés</option>
          </select>
        </label>
        <label>
          Ville
          <input
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Profession
          <select
            value={professionId}
            onChange={(e) => {
              setProfession(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Toutes</option>
            {professions.data?.data.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Notice kind="error">{list.error || professions.error}</Notice>
      {editing && (
        <ProviderEditor
          provider={editing}
          professions={professions.data?.data || []}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Prestataire</th>
              <th>Profession</th>
              <th>Publication</th>
              <th>Disponibilité</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.data.map((p) => (
              <tr key={p._id}>
                <td>
                  {p.fullName}
                  <small>{p.address?.city}</small>
                </td>
                <td>{p.profession?.name}</td>
                <td>{p.isPublished ? "Publié" : "Non publié"}</td>
                <td>
                  <select
                    aria-label={`Disponibilité de ${p.fullName}`}
                    value={p.availability.status}
                    onChange={(e) =>
                      action(p, "availability", { status: e.target.value })
                    }
                  >
                    {Object.entries(availability).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="table-actions">
                  <button onClick={() => setEditing(p)}>Modifier</button>
                  <button
                    onClick={() =>
                      action(p, "publication", { isPublished: !p.isPublished })
                    }
                  >
                    {p.isPublished ? "Dépublier" : "Publier"}
                  </button>
                  <button onClick={() => action(p, "delete")}>Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.data && <Pagination {...list.data.pagination} onChange={setPage} />}
    </>
  );
}
export default function Admin() {
  const path = useLocation().pathname;
  const pages = {
    "/admin": <AdminHome />,
    "/admin/providers": <Providers />,
    "/admin/professions": <Professions />,
    "/admin/reviews": <Reviews />,
    "/admin/users": <Users />,
  };
  return (
    <AdminLayout>
      {pages[path] || <Notice kind="error">Page introuvable.</Notice>}
    </AdminLayout>
  );
}
