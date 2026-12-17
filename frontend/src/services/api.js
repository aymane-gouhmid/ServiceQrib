let accessToken = null;
let refreshPromise = null;
let onSession = () => {};
let sessionUserId = null;
export const tabId = crypto.randomUUID();

function notifyIdentityChange() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel("serviceqrib-session");
  channel.postMessage({ type: "identity-changed", tabId });
  channel.close();
}

export const setSessionListener = (listener) => {
  onSession = listener;
};
export const setToken = (token) => {
  accessToken = token;
  if (!token) sessionUserId = null;
};
export function csrfCookie() {
  const value = document.cookie
    .split("; ")
    .find((item) => item.startsWith("csrfToken="));
  return value ? decodeURIComponent(value.slice("csrfToken=".length)) : null;
}
export class ApiError extends Error {
  constructor(status, code, details) {
    super(code || "REQUEST_FAILED");
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
function withSessionLock(operation) {
  return navigator.locks
    ? navigator.locks.request("serviceqrib-refresh", operation)
    : operation();
}
async function raw(
  path,
  { method = "GET", body, headers = {}, signal, csrf = false } = {},
) {
  const options = {
    method,
    credentials: "same-origin",
    signal,
    headers: { Accept: "application/json", ...headers },
  };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  if (csrf) {
    const token = csrfCookie();
    if (token) options.headers["X-CSRF-Token"] = token;
  }
  const response = await fetch(`/api${path}`, options);
  const result =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      response.status,
      result?.error?.code,
      result?.error?.details,
    );
  return result;
}
async function rotateSession() {
  if (!csrfCookie()) throw new ApiError(401, "SESSION_EXPIRED");
  const previousUserId = sessionUserId;
  const result = await raw("/auth/refresh", { method: "POST", csrf: true });
  if (previousUserId && result.data.user._id !== previousUserId)
    throw new ApiError(401, "SESSION_CHANGED");
  sessionUserId = result.data.user._id;
  setToken(result.data.accessToken);
  onSession(result.data.user);
  return result.data;
}
export async function refresh() {
  if (!refreshPromise) {
    refreshPromise = withSessionLock(rotateSession)
      .catch((error) => {
        setToken(null);
        onSession(null);
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}
export async function api(path, options = {}) {
  const { authenticated = false, ...request } = options;
  const requestUserId = sessionUserId;
  const invoke = () =>
    raw(path, {
      ...request,
      headers: {
        ...request.headers,
        ...(authenticated && accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : {}),
      },
    });
  try {
    return await invoke();
  } catch (error) {
    if (!authenticated || error.status !== 401 || request.signal?.aborted)
      throw error;
    const session = await refresh();
    if (requestUserId && session.user._id !== requestUserId) {
      setToken(null);
      onSession(null);
      throw new ApiError(401, "SESSION_CHANGED");
    }
    return invoke();
  }
}
export const authApi = {
  async login(body) {
    return withSessionLock(async () => {
      const result = await raw("/auth/login", { method: "POST", body });
      sessionUserId = result.data.user._id;
      setToken(result.data.accessToken);
      onSession(result.data.user);
      notifyIdentityChange();
      return result.data;
    });
  },
  async register(body) {
    return withSessionLock(async () => {
      await raw("/auth/register", { method: "POST", body });
      setToken(null);
      // Registration replaces the shared cookies even if the following refresh fails.
      notifyIdentityChange();
      try {
        const result = await rotateSession();
        return result;
      } catch (error) {
        setToken(null);
        onSession(null);
        throw new ApiError(error.status, "REGISTRATION_SESSION_FAILED", {
          reason: error.code,
        });
      }
    });
  },
  async logout() {
    const operation = () => raw("/auth/logout", { method: "POST", csrf: true });
    try {
      await withSessionLock(operation);
    } finally {
      setToken(null);
      onSession(null);
    }
  },
};
export function message(error) {
  if (error?.name === "AbortError") return "";
  if (error?.code === "REGISTRATION_SESSION_FAILED")
    return error.details?.reason === "CSRF_VALIDATION_FAILED"
      ? "Votre compte a été créé, mais la session n'a pas pu démarrer. Vérifiez l'adresse utilisée et sa configuration, puis connectez-vous sans refaire l'inscription."
      : "Votre compte a été créé, mais la session n'a pas pu démarrer. Connectez-vous sans refaire l'inscription.";
  if (error?.code === "CSRF_VALIDATION_FAILED")
    return "La vérification de sécurité de la session a échoué. Vérifiez que l'adresse utilisée correspond à l'origine autorisée, puis reconnectez-vous.";
  if (error?.status === 401)
    return "Votre session a expiré. Veuillez vous reconnecter.";
  if (error?.status === 403)
    return "Vous ne disposez pas des droits nécessaires.";
  if (error?.status === 404) return "Cette ressource est introuvable.";
  if (error?.status === 409)
    return "Cette action est impossible : un élément existe déjà ou est utilisé.";
  if (error?.status === 429)
    return "Trop de tentatives. Réessayez dans quelques instants.";
  if (error?.status === 400) return "Vérifiez les informations saisies.";
  return "Une erreur est survenue. Vérifiez votre connexion et réessayez.";
}
export function query(values) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined)
      params.set(key, String(value));
  });
  return params.toString();
}
