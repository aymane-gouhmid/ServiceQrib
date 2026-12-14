import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  authApi,
  csrfCookie,
  refresh,
  setSessionListener,
  setToken,
  tabId,
} from "../services/api";

const Context = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setSessionListener((value) => {
      if (active) setUser(value);
    });
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("serviceqrib-session")
        : null;
    if (channel)
      channel.onmessage = (event) => {
        if (
          event.data === "logout" ||
          (event.data?.type === "identity-changed" &&
            event.data.tabId !== tabId)
        ) {
          setToken(null);
          setUser(null);
        }
      };
    (csrfCookie() ? refresh().catch(() => null) : Promise.resolve()).finally(
      () => {
        if (active) setLoading(false);
      },
    );
    return () => {
      active = false;
      channel?.close();
      setSessionListener(() => {});
    };
  }, []);
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      const channel =
        typeof BroadcastChannel !== "undefined"
          ? new BroadcastChannel("serviceqrib-session")
          : null;
      channel?.postMessage("logout");
      channel?.close();
    }
  }, []);
  return (
    <Context.Provider
      value={{
        user,
        setUser,
        loading,
        login: authApi.login,
        register: authApi.register,
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  return useContext(Context);
}
