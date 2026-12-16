import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, message } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import {
  Notice,
  PageTitle,
  Pagination,
  Rating,
  reviewStatus,
  availability,
} from "../components/common/UI";
import ProviderMap from "../components/map/ProviderMap";
import CoordinatePicker from "../components/map/CoordinatePicker";

const destination = (role) =>
  role === "ADMIN"
    ? "/admin"
    : role === "PROVIDER"
      ? "/provider/dashboard"
      : "/account";
export function AuthPage({ register = false }) {
  const { login, register: signup } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      const credentials = {
        email: data.get("email"),
        password: data.get("password"),
      };
      const result = register
        ? await signup({
            ...credentials,
            role: data.get("role"),
            profile: {
              firstName: data.get("firstName"),
              lastName: data.get("lastName"),
              ...(data.get("phone") ? { phone: data.get("phone") } : {}),
            },
          })
        : await login(credentials);
      navigate(destination(result.user.role), { replace: true });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-wrap">
      <div className="auth-intro">
        <span className="eyebrow">BIENVENUE SUR SERVICEQRIB</span>
        <h1>
          {register
            ? "Rejoignez votre quartier."
            : "Heureux de vous retrouver."}
        </h1>
        <p>Des services de proximité, réunis au même endroit.</p>
        <div className="auth-art">
          <span>
            Des échanges
            <br />
            <strong>plus proches.</strong>
            <small>Image illustrative générée par IA</small>
          </span>
        </div>
      </div>
      <div className="auth-panel">
        <h2>{register ? "Créer un compte" : "Se connecter"}</h2>
        <p>
          {register
            ? "Quelques informations pour commencer."
            : "Accédez à votre espace personnel."}
        </p>
        <form className="form-stack" onSubmit={submit}>
          {register && (
            <>
              <div className="form-row">
                <label>
                  Prénom
                  <input
                    name="firstName"
                    minLength="2"
                    maxLength="50"
                    autoComplete="given-name"
                    required
                  />
                </label>
                <label>
                  Nom
                  <input
                    name="lastName"
                    minLength="2"
                    maxLength="50"
                    autoComplete="family-name"
                    required
                  />
                </label>
              </div>
              <label>
                Téléphone (facultatif)
                <input
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+212600000000"
                />
              </label>
              <label>
                Je souhaite
                <select name="role">
                  <option value="CLIENT">Trouver des services</option>
                  <option value="PROVIDER">Proposer mes services</option>
                </select>
              </label>
            </>
          )}
          <label>
            Adresse e-mail
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              minLength={register ? 8 : undefined}
              maxLength="128"
              autoComplete={register ? "new-password" : "current-password"}
              required
            />
          </label>
          <Notice kind="error">{error}</Notice>
          <button className="button button-primary full" disabled={busy}>
            {busy
              ? "Patientez…"
              : register
                ? "Créer mon compte"
                : "Se connecter"}
          </button>
        </form>
        <p className="auth-switch">
          {register ? "Déjà inscrit ?" : "Pas encore de compte ?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Se connecter" : "Créer un compte"}
          </Link>
        </p>
      </div>
    </main>
  );
}

export function Account() {
  const { user, setUser } = useAuth();
  const [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    try {
      const data = await api("/users/me", {
        authenticated: true,
        method: "PATCH",
        body: {
          profile: {
            firstName: f.get("firstName"),
            lastName: f.get("lastName"),
            ...(f.get("phone") ? { phone: f.get("phone") } : {}),
          },
        },
      });
      setUser(data.data.user);
      setError("");
      setNotice("Vos informations ont été enregistrées.");
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <main className="shell narrow section">
      <PageTitle
        eyebrow="MON ESPACE"
        title="Mon compte"
        description="Retrouvez et modifiez vos informations personnelles."
      />
      {user?.role === "CLIENT" && (
        <Link className="text-link account-link" to="/account/reviews">
          Consulter mes avis →
        </Link>
      )}
      <form className="panel form-stack" onSubmit={submit}>
        <div className="form-row">
          <label>
            Prénom
            <input
              name="firstName"
              defaultValue={user.profile.firstName}
              minLength="2"
              maxLength="50"
              required
            />
          </label>
          <label>
            Nom
            <input
              name="lastName"
              defaultValue={user.profile.lastName}
              minLength="2"
              maxLength="50"
              required
            />
          </label>
        </div>
        <label>
          Téléphone
          <input
            name="phone"
            type="tel"
            defaultValue={user.profile.phone || ""}
          />
        </label>
        <label>
          Adresse e-mail
          <input value={user.email} readOnly />
        </label>
        <small>La modification de l’adresse e-mail n’est pas disponible.</small>
        <Notice kind="error">{error}</Notice>
        <Notice>{notice}</Notice>
        <button className="button button-primary">Enregistrer</button>
      </form>
    </main>
  );
}

export function MyReviews() {
  const [page, setPage] = useState(1),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    api(`/users/me/reviews?page=${page}&limit=10`, {
      authenticated: true,
      signal: c.signal,
    })
      .then(setResult)
      .catch((e) => {
        if (e.name !== "AbortError") setError(message(e));
      });
    return () => c.abort();
  }, [page, revision]);
  async function remove(id) {
    if (!window.confirm("Supprimer définitivement cet avis ?")) return;
    try {
      await api(`/reviews/${id}`, { method: "DELETE", authenticated: true });
      setRevision((x) => x + 1);
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <main className="shell narrow section">
      <PageTitle
        eyebrow="MON ESPACE"
        title="Mes avis"
        description="Retrouvez tous vos avis et leur état de modération."
      />
      <Notice kind="error">{error}</Notice>
      {!result && !error && <p>Chargement…</p>}
      {result?.data.length === 0 && (
        <div className="empty-state">
          <h3>Vous n’avez pas encore d’avis</h3>
          <Link to="/search">Découvrir les prestataires</Link>
        </div>
      )}
      {result?.data.map((r) => (
        <article className="panel review" key={r._id}>
          <div className="inline-between">
            <strong>
              {r.provider?.fullName || "Prestataire indisponible"}
            </strong>
            <span className={`status status-${r.status}`}>
              {reviewStatus[r.status]}
            </span>
          </div>
          <p>
            {"★".repeat(r.score)}
            {"☆".repeat(5 - r.score)} · {r.comment}
          </p>
          <div className="inline-between">
            <small>{new Date(r.createdAt).toLocaleDateString("fr-FR")}</small>
            <button className="link-danger" onClick={() => remove(r._id)}>
              Supprimer
            </button>
          </div>
        </article>
      ))}
      {result && <Pagination {...result.pagination} onChange={setPage} />}
    </main>
  );
}

export function ProviderDashboard() {
  const [profile, setProfile] = useState(undefined),
    [error, setError] = useState("");
  useEffect(() => {
    api("/providers/me", { authenticated: true })
      .then((r) => setProfile(r.data))
      .catch((e) => {
        if (e.status === 404) setProfile(null);
        else setError(message(e));
      });
  }, []);
  return (
    <main className="shell section">
      <PageTitle
        eyebrow="ESPACE PROFESSIONNEL"
        title="Bonjour, bienvenue dans votre espace"
        description="Gérez votre présence sur ServiceQrib."
        action={
          <Link className="button button-primary" to="/provider/profile">
            {profile ? "Modifier mon profil" : "Créer mon profil"}
          </Link>
        }
      />
      <Notice kind="error">{error}</Notice>
      {profile === undefined && !error && <p>Chargement…</p>}
      {profile === null && (
        <div className="panel empty-state">
          <h2>Votre profil vous attend</h2>
          <p>Présentez votre activité pour apparaître dans la recherche.</p>
          <Link className="button button-primary" to="/provider/profile">
            Créer mon profil
          </Link>
        </div>
      )}
      {profile && (
        <div className="dashboard-cards">
          <div className="panel">
            <span className="eyebrow">MON PROFIL</span>
            <h2>{profile.fullName}</h2>
            <p>{profile.profession?.name}</p>
            <span
              className={`status status-${profile.isPublished ? "published" : "rejected"}`}
            >
              {profile.isPublished ? "Publié" : "Non publié"}
            </span>
          </div>
          <div className="panel">
            <span className="eyebrow">DISPONIBILITÉ</span>
            <h2>{availability[profile.availability.status]}</h2>
            <Link to="/provider/profile">Modifier →</Link>
          </div>
          <div className="panel">
            <span className="eyebrow">AVIS</span>
            <h2>
              <Rating rating={profile.rating} />
            </h2>
            {profile.isPublished && (
              <Link to={`/providers/${profile._id}`}>
                Voir mon profil public →
              </Link>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export function ProviderProfile() {
  const [profile, setProfile] = useState(undefined),
    [professions, setProfessions] = useState([]),
    [point, setPoint] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    api("/professions")
      .then((r) => setProfessions(r.data))
      .catch((e) => setError(message(e)));
    api("/providers/me", { authenticated: true })
      .then((r) => {
        setProfile(r.data);
        setPoint([
          r.data.location.coordinates[1],
          r.data.location.coordinates[0],
        ]);
      })
      .catch((e) => {
        if (e.status === 404) setProfile(null);
        else setError(message(e));
      });
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (!point) {
      setError("Choisissez une position sur la carte.");
      return;
    }
    const f = new FormData(event.currentTarget);
    const body = {
      fullName: f.get("fullName"),
      professionId: f.get("professionId"),
      description: f.get("description"),
      contact: {
        phone: f.get("phone"),
        ...(f.get("email") ? { email: f.get("email") } : {}),
      },
      location: { type: "Point", coordinates: [point[1], point[0]] },
    };
    if (Boolean(f.get("city")) !== Boolean(f.get("region"))) {
      setError("Renseignez la ville et la région ensemble.");
      return;
    }
    if (f.get("city") && f.get("region"))
      body.address = { city: f.get("city"), region: f.get("region") };
    if (profile && body.professionId === profile.profession.id)
      delete body.professionId;
    try {
      const result = await api(
        profile ? `/providers/${profile._id}` : "/providers",
        { method: profile ? "PATCH" : "POST", authenticated: true, body },
      );
      setProfile(result.data);
      setNotice("Profil enregistré.");
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  async function availabilityChange(status) {
    try {
      const result = await api(`/providers/${profile._id}/availability`, {
        method: "PATCH",
        authenticated: true,
        body: { status },
      });
      setProfile(result.data);
      setNotice("Disponibilité mise à jour.");
    } catch (e) {
      setError(message(e));
    }
  }
  async function unpublish() {
    if (
      !window.confirm(
        "Dépublier votre profil ? Seul un administrateur pourra le republier.",
      )
    )
      return;
    try {
      const result = await api(`/providers/${profile._id}/publication`, {
        method: "PATCH",
        authenticated: true,
        body: { isPublished: false },
      });
      setProfile(result.data);
      setNotice("Profil dépublié.");
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <main className="shell section">
      <PageTitle
        eyebrow="ESPACE PROFESSIONNEL"
        title={profile ? "Mon profil professionnel" : "Créer mon profil"}
        description="Présentez votre activité aux personnes près de vous."
      />
      <Notice kind="error">{error}</Notice>
      <Notice>{notice}</Notice>
      {profile === undefined ? (
        <p>Chargement…</p>
      ) : (
        <div className="profile-layout">
          <form
            className="panel form-stack"
            onSubmit={submit}
            key={profile?._id || "new"}
          >
            <label>
              Nom professionnel
              <input
                name="fullName"
                required
                maxLength="100"
                defaultValue={profile?.fullName}
              />
            </label>
            <label>
              Profession
              <select
                name="professionId"
                required
                defaultValue={profile?.profession?.id || ""}
              >
                <option value="">Choisir une profession</option>
                {profile?.profession &&
                  !professions.some((p) => p._id === profile.profession.id) && (
                    <option value={profile.profession.id}>
                      {profile.profession.name} (inactive)
                    </option>
                  )}
                {professions.map((p) => (
                  <option value={p._id} key={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Description
              <textarea
                name="description"
                required
                maxLength="2000"
                defaultValue={profile?.description}
              />
            </label>
            <div className="form-row">
              <label>
                Téléphone
                <input
                  name="phone"
                  type="tel"
                  required
                  defaultValue={profile?.contact?.phone}
                />
              </label>
              <label>
                E-mail public
                <input
                  name="email"
                  type="email"
                  defaultValue={profile?.contact?.email}
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Ville
                <input name="city" defaultValue={profile?.address?.city} />
              </label>
              <label>
                Région
                <input name="region" defaultValue={profile?.address?.region} />
              </label>
            </div>
            <small>
              Renseignez la ville et la région ensemble. Cliquez sur la carte
              pour choisir votre position.
            </small>
            <button className="button button-primary">
              {profile ? "Enregistrer" : "Créer et publier le profil"}
            </button>
          </form>
          <div>
            <div className="profile-map">
              <ProviderMap center={point} onSelect={setPoint} autoFit={false} />
              <CoordinatePicker center={point} onSelect={setPoint} />
            </div>
            {profile && (
              <div className="panel form-stack">
                <label>
                  Disponibilité
                  <select
                    value={profile.availability.status}
                    onChange={(e) => availabilityChange(e.target.value)}
                  >
                    {Object.entries(availability).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                {profile.isPublished ? (
                  <button className="button button-outline" onClick={unpublish}>
                    Dépublier mon profil
                  </button>
                ) : (
                  <p>
                    Votre profil est dépublié. Sa republication est réservée à
                    l’administration.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
