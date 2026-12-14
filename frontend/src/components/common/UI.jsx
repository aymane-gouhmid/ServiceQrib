import { Link, NavLink, useNavigate } from "react-router-dom";
import { ArrowRight, MapPin, Menu, Star, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";

export const availability = {
  available: "Disponible",
  busy: "Occupé",
  unavailable: "Indisponible",
};
export const reviewStatus = {
  pending: "En attente",
  published: "Publié",
  rejected: "Refusé",
};
export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="ServiceQrib, accueil">
      <span className="brand-mark">
        <MapPin size={21} strokeWidth={2.4} />
      </span>
      <span>
        Service<span>Qrib</span>
        <small>LES SERVICES PRÈS DE VOUS</small>
      </span>
    </Link>
  );
}
export function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const dashboard =
    user?.role === "ADMIN"
      ? "/admin"
      : user?.role === "PROVIDER"
        ? "/provider/dashboard"
        : "/account";
  async function signOut() {
    try {
      await logout();
    } finally {
      setOpen(false);
      navigate("/");
    }
  }
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Brand />
        <button
          className="icon-button nav-toggle"
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={open}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          className={open ? "main-nav is-open" : "main-nav"}
          aria-label="Navigation principale"
          onClick={() => setOpen(false)}
        >
          <NavLink to="/" end>
            Accueil
          </NavLink>
          <NavLink to="/search">Trouver un service</NavLink>
          <a href="/#comment-ca-marche">Comment ça marche</a>
          <span className="nav-separator" />
          {user ? (
            <>
              <Link to={dashboard}>Mon espace</Link>
              <button
                className="button button-outline button-small"
                type="button"
                onClick={signOut}
              >
                Déconnexion
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Connexion</Link>
              <Link
                className="button button-primary button-small"
                to="/register"
              >
                S’inscrire <ArrowRight size={15} />
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="footer">
      <div className="shell footer-grid">
        <div>
          <Brand />
          <p>Des services de proximité, plus faciles à trouver.</p>
        </div>
        <div>
          <strong>Explorer</strong>
          <Link to="/search">Trouver un prestataire</Link>
          <Link to="/register">Rejoindre ServiceQrib</Link>
        </div>
        <div>
          <strong>À propos</strong>
          <p>
            Projet universitaire NoSQL
            <br />
            Données de démonstration
          </p>
        </div>
      </div>
      <div className="shell footer-bottom">
        © {new Date().getFullYear()} ServiceQrib{" "}
        <span>Créé pour rapprocher les services et les personnes.</span>
      </div>
    </footer>
  );
}
export function Rating({ rating }) {
  return (
    <span className="rating">
      <Star size={15} fill="currentColor" />{" "}
      {rating?.average == null ? (
        "Aucun avis"
      ) : (
        <>
          {Number(rating.average).toFixed(1)}{" "}
          <span className="muted">({rating.count} avis)</span>
        </>
      )}
    </span>
  );
}
export function ProviderCard({ provider, onHover, active }) {
  const initials = (provider.fullName || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
  return (
    <article
      className={`provider-card ${active ? "is-active" : ""}`}
      onMouseEnter={() => onHover?.(provider._id)}
      onMouseLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(provider._id)}
      onBlur={() => onHover?.(null)}
    >
      <div className="provider-top">
        <span className="avatar">{initials}</span>
        <span className={`status status-${provider.availability?.status}`}>
          {availability[provider.availability?.status] ||
            "Disponibilité inconnue"}
        </span>
      </div>
      <div className="provider-profession">
        {provider.profession?.name || "Service de proximité"}
      </div>
      <h3>
        <Link to={`/providers/${provider._id}`}>{provider.fullName}</Link>
      </h3>
      <p className="provider-location">
        <MapPin size={15} />
        {provider.address?.city || "Ville non renseignée"}
        {provider.distanceMeters != null && (
          <> · {(provider.distanceMeters / 1000).toFixed(1)} km</>
        )}
      </p>
      <p className="card-description">{provider.description}</p>
      <div className="card-bottom">
        <Rating rating={provider.rating} />
        <Link className="card-link" to={`/providers/${provider._id}`}>
          Voir le profil <ArrowRight size={16} />
        </Link>
      </div>
    </article>
  );
}
export function Notice({ children, kind = "info" }) {
  return children ? (
    <div
      className={`notice notice-${kind}`}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  ) : null;
}
export function Pagination({ page, limit, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Précédent
      </button>
      <span>
        Page {page} sur {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        Suivant
      </button>
    </nav>
  );
}
export function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
