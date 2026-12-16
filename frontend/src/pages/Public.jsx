import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  Wrench,
} from "lucide-react";
import { api, message, query } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import ProviderMap from "../components/map/ProviderMap";
import CoordinatePicker from "../components/map/CoordinatePicker";
import {
  Notice,
  PageTitle,
  Pagination,
  ProviderCard,
  Rating,
  availability,
} from "../components/common/UI";

const places = [
  ["Casablanca", 33.5731, -7.5898],
  ["Rabat", 34.0209, -6.8416],
  ["Marrakech", 31.6295, -7.9811],
  ["Fès", 34.0331, -5.0003],
  ["Tanger", 35.7595, -5.834],
  ["Agadir", 30.4278, -9.5981],
  ["Khouribga", 32.8811, -6.9063],
];
// Asset availability only; the actual categories and names come from the API.
const illustratedProfessions = new Set([
  "plombier",
  "electricien",
  "menuisier",
  "peintre",
  "macon",
  "jardinier",
  "serrurier",
  "technicien-informatique",
  "reparateur-electromenager",
  "technicien-climatisation",
]);
function useGet(path, authenticated = false) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path, { authenticated, signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ loading: false, data, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted && error.name !== "AbortError")
          setState({ loading: false, data: null, error: message(error) });
      });
    return () => controller.abort();
  }, [path, authenticated]);
  return state;
}
function locate(onSuccess, onError) {
  if (!navigator.geolocation) {
    onError("La géolocalisation n’est pas disponible sur cet appareil.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) =>
      onSuccess([position.coords.latitude, position.coords.longitude]),
    (error) => {
      const explanations = {
        1: "Accès à la position refusé.",
        2: "Position indisponible.",
        3: "La demande de position a expiré.",
      };
      onError(
        `${explanations[error.code] || "Position indisponible."} Vous pouvez choisir un lieu sur la carte.`,
      );
    },
    { timeout: 12000 },
  );
}

function EditorialImage({ name }) {
  return (
    <figure className="editorial-image">
      <img
        src={`/images/illustrations/${name}.webp`}
        alt=""
        width="1000"
        height="563"
        loading="lazy"
      />
      <figcaption>Image illustrative générée par IA</figcaption>
    </figure>
  );
}

export function ContactPanel({ contact }) {
  const phone = contact?.phone || "";
  const email = contact?.email || "";
  const demo = /^fictif(?:-|$)/i.test(phone.trim()) || /@[^@]+\.test$/i.test(email.trim());
  return (
    <div className="panel contact-panel">
      <h2>Contacter</h2>
      {demo ? <p>Coordonnées fictives — démonstration</p> : (
        <>
          <p>Échangez directement avec ce professionnel.</p>
          {/^\+?[0-9]{9,15}$/.test(phone.trim()) && <a className="button button-primary full" href={`tel:${phone.trim()}`}>{phone}</a>}
          {email && <a className="button button-outline full" href={`mailto:${email}`}>Envoyer un e-mail</a>}
        </>
      )}
      <div className="trust-note">Des profils fictifs peuvent figurer dans les données de démonstration.</div>
    </div>
  );
}

export function Home() {
  const professions = useGet("/professions");
  const providers = useGet("/providers?limit=3");
  const [profession, setProfession] = useState("");
  const [place, setPlace] = useState("");
  const [position, setPosition] = useState(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  function submit(event) {
    event.preventDefault();
    const selected = places.find((item) => item[0] === place);
    const point = position || (selected && [selected[1], selected[2]]);
    navigate(
      `/search?${query({ professionId: profession, latitude: point?.[0], longitude: point?.[1] })}`,
    );
  }
  return (
    <main>
      <section className="hero">
        <div className="shell hero-grid">
          <div className="hero-copy">
            <div className="hero-tag">
              <span /> DES SERVICES TOUT PRÈS DE VOUS
            </div>
            <h1>
              Les bons services,
              <br />
              <em>près de vous.</em>
            </h1>
            <p>
              Trouvez facilement un professionnel de proximité pour vos besoins
              du quotidien.
            </p>
            <form className="hero-search" onSubmit={submit}>
              <label>
                <span>Quel service ?</span>
                <select
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                >
                  <option value="">Tous les services</option>
                  {professions.data?.data.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Où ?</span>
                <select
                  value={place}
                  onChange={(e) => {
                    setPlace(e.target.value);
                    setPosition(null);
                  }}
                >
                  <option value="">Choisir une ville</option>
                  {places.map((p) => (
                    <option key={p[0]}>{p[0]}</option>
                  ))}
                </select>
              </label>
              <button
                className="locate-button"
                type="button"
                aria-label="Utiliser ma position"
                title="Utiliser ma position"
                onClick={() =>
                  locate(
                    (p) => {
                      setPosition(p);
                      setPlace("");
                      setError("Position sélectionnée.");
                    },
                    (reason) => {
                      setPosition(null);
                      setError(reason);
                    },
                  )
                }
              >
                <LocateFixed size={19} />
              </button>
              <button className="button button-primary" type="submit">
                <Search size={18} /> Rechercher
              </button>
            </form>
            <Notice>{error}</Notice>
            <div className="hero-foot">
              <span>
                <CheckCircle2 size={16} /> Recherche géolocalisée
              </span>
              <span>
                <CheckCircle2 size={16} /> Profils à découvrir
              </span>
            </div>
          </div>
          <div className="hero-art">
            <img
              className="hero-photo"
              src="/images/hero/proximite.webp"
              width="1280"
              height="720"
              fetchPriority="high"
              alt="Illustration : un professionnel et un habitant se rencontrent à domicile"
            />
            <span className="hero-photo-caption">
              Image illustrative générée par IA
            </span>
          </div>
        </div>
      </section>
      <section className="section shell">
        <div className="section-heading">
          <div>
            <span className="eyebrow">À VOTRE SERVICE</span>
            <h2>De quoi avez-vous besoin ?</h2>
            <p>Explorez les métiers disponibles près de chez vous.</p>
          </div>
          <Link className="text-link" to="/search">
            Tous les services <ArrowRight size={17} />
          </Link>
        </div>
        {professions.loading && <p>Chargement des services…</p>}
        <Notice kind="error">{professions.error}</Notice>
        <div className="category-grid">
          {professions.data?.data.map((p, i) => (
            <Link
              className="category-card"
              key={p._id}
              to={`/search?professionId=${p._id}`}
            >
              {illustratedProfessions.has(p.slug) ? (
                <img
                  className="category-photo"
                  src={`/images/professions/${p.slug}.webp`}
                  alt=""
                  width="640"
                  height="640"
                  loading="lazy"
                />
              ) : (
                <span className={`category-icon category-${i % 3}`}>
                  <Wrench size={21} />
                </span>
              )}
              <strong>{p.name}</strong>
              <span>
                Découvrir <ArrowRight size={15} />
              </span>
            </Link>
          ))}
        </div>
        <p className="demo-note">
          Images des métiers illustratives, générées par IA.
        </p>
      </section>
      <section className="section soft-section">
        <div className="shell">
          <div className="section-heading">
            <div>
              <span className="eyebrow">À DÉCOUVRIR</span>
              <h2>Des professionnels à découvrir</h2>
              <p>Parcourez les profils disponibles sur ServiceQrib.</p>
            </div>
            <Link className="text-link" to="/search">
              Voir tous les profils <ArrowRight size={17} />
            </Link>
          </div>
          {providers.loading && <p>Chargement des profils…</p>}
          <Notice kind="error">{providers.error}</Notice>
          <div className="cards-grid">
            {providers.data?.data.map((p) => (
              <ProviderCard key={p._id} provider={p} />
            ))}
          </div>
          {providers.data?.data.length === 0 && (
            <p>Aucun profil disponible pour le moment.</p>
          )}
          <p className="demo-note">
            Des profils fictifs peuvent figurer parmi les données de démonstration.
          </p>
        </div>
      </section>
      <section className="section shell proximity-section">
        <EditorialImage name="proximite" />
        <div>
          <span className="eyebrow">PRÈS DE CHEZ VOUS</span>
          <h2>Un service de proximité, à votre rythme.</h2>
          <p>
            Choisissez une position et un rayon pour découvrir les
            professionnels disponibles autour de vous.
          </p>
          <Link className="button button-primary" to="/search">
            Explorer la carte <ArrowRight size={17} />
          </Link>
        </div>
      </section>
      <section id="comment-ca-marche" className="section shell">
        <div className="section-heading centered">
          <div>
            <span className="eyebrow">SIMPLE COMME BONJOUR</span>
            <h2>Comment ça marche ?</h2>
            <p>Un service de proximité, en quelques étapes.</p>
          </div>
        </div>
        <div className="steps-grid">
          {[
            [
              Search,
              "01",
              "Recherchez",
              "Choisissez le service et le lieu qui vous intéressent.",
            ],
            [
              Compass,
              "02",
              "Comparez",
              "Consultez les profils, les disponibilités et les avis publiés.",
            ],
            [
              CheckCircle2,
              "03",
              "Contactez",
              "Prenez directement contact avec le professionnel de votre choix.",
            ],
          ].map(([Icon, number, title, body]) => (
            <article className="step" key={number}>
              <div className="step-icon">
                <Icon size={24} />
                <span>{number}</span>
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
        <EditorialImage name="comment-ca-marche" />
      </section>
      <section className="shell join-section">
        <div>
          <span className="eyebrow light">VOUS ÊTES PROFESSIONNEL ?</span>
          <h2>Faites connaître votre savoir-faire.</h2>
          <p>
            Créez votre profil et rendez vos services visibles près de chez
            vous.
          </p>
        </div>
        <Link className="button button-white" to="/register">
          Rejoindre ServiceQrib <ArrowRight size={18} />
        </Link>
        <EditorialImage name="devenir-prestataire" />
      </section>
    </main>
  );
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    professionId: params.get("professionId") || "",
    availability: "",
    minRating: "",
    radius: "10",
    page: 1,
  }));
  const initialLat = Number(params.get("latitude")),
    initialLng = Number(params.get("longitude"));
  const [center, setCenter] = useState(() =>
    params.has("latitude") &&
    params.has("longitude") &&
    Number.isFinite(initialLat) &&
    Number.isFinite(initialLng)
      ? [initialLat, initialLng]
      : null,
  );
  const [view, setView] = useState("list"),
    [filtersOpen, setFiltersOpen] = useState(true),
    [error, setError] = useState(""),
    [activeId, setActiveId] = useState(null),
    [recenterVersion, setRecenterVersion] = useState(0);
  const professions = useGet("/professions");
  const path = useMemo(() => {
    const { radius, ...rest } = filters;
    return center
      ? `/providers/nearby?${query({ ...rest, limit: 9, latitude: center[0], longitude: center[1], radius: Number(radius) * 1000 })}`
      : `/providers?${query({ ...rest, limit: 9 })}`;
  }, [filters, center]);
  const [result, setResult] = useState({
    loading: true,
    data: null,
    error: "",
  });
  useEffect(() => {
    const controller = new AbortController();
    setResult((previous) => ({ ...previous, loading: true, error: "" }));
    api(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setResult({ loading: false, data, error: "" });
      })
      .catch((e) => {
        if (!controller.signal.aborted && e.name !== "AbortError")
          setResult({ loading: false, data: null, error: message(e) });
      });
    return () => controller.abort();
  }, [path]);
  const change = (key, value) =>
    setFilters((previous) => ({
      ...previous,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  const selected = useMemo(() => result.data?.data || [], [result.data]);
  function reset() {
    setFilters({
      professionId: "",
      availability: "",
      minRating: "",
      radius: "10",
      page: 1,
    });
    setCenter(null);
    setParams({});
    setError("");
  }
  return (
    <main className="shell search-page">
      <PageTitle
        eyebrow="EXPLORER PRÈS DE VOUS"
        title="Trouvez le bon professionnel"
        description="Recherchez parmi les profils disponibles et choisissez en toute simplicité."
      />
      <button
        className="button button-outline filter-toggle"
        type="button"
        aria-expanded={filtersOpen}
        aria-controls="search-filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        <SlidersHorizontal size={16} />{" "}
        {filtersOpen ? "Masquer les filtres" : "Afficher les filtres"}
      </button>
      <div
        id="search-filters"
        className={`search-toolbar${filtersOpen ? "" : " is-collapsed"}`}
      >
        <label>
          Service
          <select
            value={filters.professionId}
            onChange={(e) => change("professionId", e.target.value)}
          >
            <option value="">Tous les services</option>
            {professions.data?.data.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Disponibilité
          <select
            value={filters.availability}
            onChange={(e) => change("availability", e.target.value)}
          >
            <option value="">Toutes</option>
            {Object.entries(availability).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Note minimale
          <select
            value={filters.minRating}
            onChange={(e) => change("minRating", e.target.value)}
          >
            <option value="">Toutes les notes</option>
            {[3, 4, 4.5, 5].map((value) => (
              <option key={value} value={value}>
                {value} / 5
              </option>
            ))}
          </select>
        </label>
        <label>
          Rayon : {filters.radius} km
          <input
            type="range"
            min="1"
            max="100"
            value={filters.radius}
            onChange={(e) => change("radius", e.target.value)}
          />
        </label>
        <button className="button button-outline" onClick={reset}>
          <SlidersHorizontal size={16} /> Réinitialiser
        </button>
      </div>
      <Notice kind="error">{professions.error || error || result.error}</Notice>
      <div className="search-position">
        <button
          className="text-link"
          onClick={() =>
            locate((point) => {
              setCenter(point);
              change("page", 1);
              setError("");
            }, setError)
          }
        >
          <LocateFixed size={17} /> Utiliser ma position
        </button>
        <span>
          {center
            ? "Position sélectionnée · cliquez sur la carte pour la modifier"
            : "Choisissez une position sur la carte pour rechercher à proximité."}
        </span>
      </div>
      <div className="mobile-view">
        <button
          className={view === "list" ? "active" : ""}
          onClick={() => setView("list")}
        >
          Liste
        </button>
        <button
          className={view === "map" ? "active" : ""}
          onClick={() => setView("map")}
        >
          Carte
        </button>
      </div>
      <div className="search-layout">
        <div
          className={`search-results ${view === "map" ? "mobile-hidden" : ""}`}
        >
          <div className="results-heading">
            <h2>
              {result.loading
                ? "Recherche…"
                : `${result.data?.pagination.total ?? 0} résultat${result.data?.pagination.total === 1 ? "" : "s"}`}
            </h2>
            <span>Des profils fictifs peuvent être présents</span>
          </div>
          {!result.loading && !result.error && selected.length === 0 && (
            <div className="empty-state">
              <Search size={25} />
              <h3>Aucun résultat</h3>
              <p>Essayez d’élargir le rayon ou de modifier les filtres.</p>
            </div>
          )}
          <div className="results-cards">
            {selected.map((p) => (
              <ProviderCard
                key={p._id}
                provider={p}
                active={activeId === p._id}
                onHover={setActiveId}
              />
            ))}
          </div>
          {result.data && (
            <Pagination
              {...result.data.pagination}
              onChange={(page) => change("page", page)}
            />
          )}
        </div>
        <div className={`search-map ${view === "list" ? "mobile-hidden" : ""}`}>
          <ProviderMap
            center={center}
            providers={selected}
            activeId={activeId}
            onActive={setActiveId}
            recenterVersion={recenterVersion}
            layoutVersion={view}
            radius={center ? Number(filters.radius) : null}
            onSelect={(point) => {
              setCenter(point);
              change("page", 1);
            }}
          />
          <button
            className="text-link recenter"
            onClick={() => setRecenterVersion((x) => x + 1)}
          >
            <LocateFixed size={16} /> Recentrer la carte
          </button>
          <CoordinatePicker
            center={center}
            onSelect={(point) => {
              setCenter(point);
              change("page", 1);
            }}
          />
          <p>
            Les marqueurs représentent uniquement la page de résultats affichée.
          </p>
        </div>
      </div>
    </main>
  );
}

export function ProviderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [page, setPage] = useState(1),
    [reload, setReload] = useState(0),
    [score, setScore] = useState("5"),
    [comment, setComment] = useState(""),
    [feedback, setFeedback] = useState(""),
    [error, setError] = useState("");
  const provider = useGet(`/providers/${id}`),
    reviews = useGet(
      `/providers/${id}/reviews?page=${page}&limit=5&${reload ? `reload=${reload}` : ""}`.replace(
        /&reload=\d+/,
        "",
      ),
    );
  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await api(`/providers/${id}/reviews`, {
        method: "POST",
        authenticated: true,
        body: { score: Number(score), comment },
      });
      setComment("");
      setFeedback("Votre avis a été envoyé et attend une modération.");
      setReload((x) => x + 1);
    } catch (e) {
      setError(
        e.status === 409
          ? "Vous avez déjà laissé un avis pour ce prestataire."
          : message(e),
      );
    }
  }
  if (provider.loading)
    return <main className="shell section">Chargement du profil…</main>;
  if (provider.error)
    return (
      <main className="shell section">
        <Notice kind="error">{provider.error}</Notice>
        <Link to="/search">Retour à la recherche</Link>
      </main>
    );
  const p = provider.data.data;
  return (
    <main className="shell section">
      <Link className="back-link" to="/search">
        ← Retour aux résultats
      </Link>
      <div className="detail-grid">
        <div>
          <div className="detail-heading">
            <span className="avatar avatar-large">
              {p.fullName
                .split(/\s+/)
                .slice(0, 2)
                .map((x) => x[0])
                .join("")}
            </span>
            <div>
              <span className="eyebrow">{p.profession?.name}</span>
              <h1>{p.fullName}</h1>
              <p>
                <MapPin size={16} /> {p.address?.city || "Ville non renseignée"}
              </p>
              <Rating rating={p.rating} />
            </div>
          </div>
          <section className="panel">
            <h2>À propos</h2>
            <p>{p.description}</p>
            <span className={`status status-${p.availability?.status}`}>
              {availability[p.availability?.status]}
            </span>
          </section>
          <section className="panel">
            <h2>Avis publiés</h2>
            {reviews.loading && <p>Chargement…</p>}
            <Notice kind="error">{reviews.error}</Notice>
            {reviews.data?.data.length === 0 && (
              <p>Aucun avis publié pour le moment.</p>
            )}
            {reviews.data?.data.map((r) => (
              <article className="review" key={r._id}>
                <strong>
                  {"★".repeat(r.score)}
                  {"☆".repeat(5 - r.score)}
                </strong>
                <p>{r.comment}</p>
                <small>
                  {new Date(r.createdAt).toLocaleDateString("fr-FR")}
                </small>
              </article>
            ))}
            {reviews.data && (
              <Pagination {...reviews.data.pagination} onChange={setPage} />
            )}
          </section>
          {user?.role === "CLIENT" && (
            <form className="panel form-stack" onSubmit={submit}>
              <h2>Donner votre avis</h2>
              <p>Votre avis sera visible après modération.</p>
              <label>
                Note
                <select
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Commentaire
                <textarea
                  required
                  maxLength="2000"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </label>
              <Notice kind="error">{error}</Notice>
              <Notice>{feedback}</Notice>
              <button className="button button-primary">
                Envoyer mon avis
              </button>
            </form>
          )}
        </div>
        <aside>
          <ContactPanel contact={p.contact} />
          <div className="detail-map">
            <ProviderMap
              center={
                p.location?.coordinates
                  ? [p.location.coordinates[1], p.location.coordinates[0]]
                  : null
              }
              providers={[p]}
            />
          </div>
        </aside>
      </div>
    </main>
  );
}
