import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  authApi,
  message,
  query,
  setSessionListener,
  setToken,
} from "../services/api";

const response = (status, body) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
});
beforeEach(() => {
  document.cookie = "csrfToken=csrf-test; path=/";
  setToken(null);
  setSessionListener(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "csrfToken=; Max-Age=0; path=/";
});

describe("client API", () => {
  it("serializes filters without empty parameters", () => {
    expect(
      query({ page: 2, radius: 10000, professionId: "", minRating: null }),
    ).toBe("page=2&radius=10000");
  });
  it("accepts 204 responses without parsing JSON", async () => {
    const json = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ status: 204, ok: true, json }),
    );
    expect(await api("/reviews/1", { method: "DELETE" })).toBeNull();
    expect(json).not.toHaveBeenCalled();
  });
  it("restores one session for simultaneous 401 responses and retries both requests", async () => {
    let requests = 0,
      refreshes = 0;
    const listener = vi.fn();
    setSessionListener(listener);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, options) => {
        if (url === "/api/auth/refresh") {
          refreshes++;
          expect(options.headers["X-CSRF-Token"]).toBe("csrf-test");
          return response(200, {
            data: { accessToken: "fresh", user: { role: "CLIENT" } },
          });
        }
        requests++;
        return options.headers.Authorization === "Bearer fresh"
          ? response(200, { data: "ok" })
          : response(401, { error: { code: "INVALID_ACCESS_TOKEN" } });
      }),
    );
    const results = await Promise.all([
      api("/users/me", { authenticated: true }),
      api("/users/me/reviews", { authenticated: true }),
    ]);
    expect(results).toEqual([{ data: "ok" }, { data: "ok" }]);
    expect(refreshes).toBe(1);
    expect(requests).toBe(4);
    expect(listener).toHaveBeenCalledWith({ role: "CLIENT" });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
  it("retries at most once after refresh", async () => {
    let protectedRequests = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) =>
        url === "/api/auth/refresh"
          ? response(200, { data: { accessToken: "fresh", user: {} } })
          : (protectedRequests++,
            response(401, { error: { code: "INVALID_ACCESS_TOKEN" } })),
      ),
    );
    await expect(
      api("/users/me", { authenticated: true }),
    ).rejects.toMatchObject({ status: 401 });
    expect(protectedRequests).toBe(2);
  });
  it("refreshes after registration, which does not return an access token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) =>
        url.endsWith("/register")
          ? response(201, { data: { user: { role: "CLIENT" } } })
          : response(200, {
              data: { accessToken: "token", user: { role: "CLIENT" } },
            }),
      ),
    );
    expect((await authApi.register({})).user.role).toBe("CLIENT");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("reports a created account when its subsequent session fails CSRF validation", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => url.endsWith("/register")
      ? response(201, { data: { user: { role: "PROVIDER" } } })
      : response(403, { error: { code: "CSRF_VALIDATION_FAILED" } })));
    let failure;
    try { await authApi.register({}); } catch (error) { failure = error; }
    expect(failure).toMatchObject({ code: "REGISTRATION_SESSION_FAILED" });
    expect(message(failure)).toMatch(/compte a été créé.*sans refaire l'inscription/);
    expect(message(failure)).toMatch(/adresse utilisée/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("does not replay an authenticated action after an account changes in another tab", async () => {
    let actions = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (url.endsWith("/login"))
          return response(200, {
            data: {
              accessToken: "first",
              user: { _id: "first", role: "CLIENT" },
            },
          });
        if (url.endsWith("/refresh"))
          return response(200, {
            data: {
              accessToken: "second",
              user: { _id: "second", role: "ADMIN" },
            },
          });
        actions++;
        return response(401, { error: { code: "INVALID_ACCESS_TOKEN" } });
      }),
    );
    await authApi.login({});
    await expect(
      api("/users/me", { method: "PATCH", authenticated: true, body: {} }),
    ).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(actions).toBe(1);
  });
});
