const { afterEach, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");

const {
    getRefreshTokenConfig,
    validateSecurityConfig
} = require("../../src/config/security.config");
const {
    hashRefreshToken,
    generateRefreshToken
} = require("../../src/services/refresh-token.service");
const {
    hasMatchingCsrfToken
} = require("../../src/middleware/csrf.middleware");
const { authorize } = require("../../src/middleware/rbac.middleware");
const request = require("supertest");
const express = require("express");
const { createAuthenticationRateLimiter } = require("../../src/middleware/rate-limit.middleware");

const originalEnvironment = {
    NODE_ENV: process.env.NODE_ENV,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
    JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN,
    REFRESH_TOKEN_EXPIRES_IN_DAYS:
        process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS,
    REFRESH_TOKEN_COOKIE_NAME: process.env.REFRESH_TOKEN_COOKIE_NAME,
    CSRF_COOKIE_NAME: process.env.CSRF_COOKIE_NAME,
    AUTH_RATE_LIMIT_WINDOW_MS: process.env.AUTH_RATE_LIMIT_WINDOW_MS,
    AUTH_RATE_LIMIT_MAX: process.env.AUTH_RATE_LIMIT_MAX
};

function restoreEnvironmentValue(name, value) {
    if (value === undefined) {
        delete process.env[name];
        return;
    }

    process.env[name] = value;
}

function setValidSecurityEnvironment() {
    process.env.NODE_ENV = "test";
    process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
    process.env.JWT_ACCESS_EXPIRES_IN = "15m";
    process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS = "7";
    process.env.REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
    process.env.CSRF_COOKIE_NAME = "csrfToken";
    process.env.AUTH_RATE_LIMIT_WINDOW_MS = "900000";
    process.env.AUTH_RATE_LIMIT_MAX = "10";
}

afterEach(() => {
    for (const [name, value] of Object.entries(originalEnvironment)) {
        restoreEnvironmentValue(name, value);
    }
});

describe("Refresh token configuration", () => {
    test("Should use secure Strict cookies in production", () => {
        setValidSecurityEnvironment();
        process.env.NODE_ENV = "production";

        const config = getRefreshTokenConfig();

        assert.equal(config.cookieOptions.httpOnly, true);
        assert.equal(config.cookieOptions.secure, true);
        assert.equal(config.cookieOptions.sameSite, "strict");
        assert.equal(config.csrfCookieOptions.httpOnly, false);
        assert.equal(config.csrfCookieOptions.secure, true);
    });

    test("Should reject an unsafe refresh lifetime configuration", () => {
        setValidSecurityEnvironment();
        process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS = "31";

        assert.throws(
            () => getRefreshTokenConfig(),
            /Invalid REFRESH_TOKEN_EXPIRES_IN_DAYS configuration/
        );
    });

    test("Should validate the complete security configuration", () => {
        setValidSecurityEnvironment();

        assert.doesNotThrow(() => validateSecurityConfig());
    });
});

describe("Refresh token primitives", () => {
    test("Should generate opaque tokens and deterministic SHA-256 hashes", () => {
        const token = generateRefreshToken();

        assert.match(token, /^[A-Za-z0-9_-]{80,}$/);
        assert.equal(hashRefreshToken(token).length, 64);
        assert.equal(hashRefreshToken(token), hashRefreshToken(token));
        assert.notEqual(hashRefreshToken(token), token);
    });
});

describe("CSRF and RBAC middleware", () => {
    test("Should compare CSRF values safely and reject mismatches", () => {
        assert.equal(hasMatchingCsrfToken("a".repeat(43), "a".repeat(43)), true);
        assert.equal(hasMatchingCsrfToken("a".repeat(43), "b".repeat(43)), false);
        assert.equal(hasMatchingCsrfToken("same-value", undefined), false);
    });

    test("Should allow and reject roles through RBAC", () => {
        const allowAdmin = authorize("ADMIN");
        let nextError;

        allowAdmin({ auth: { role: "ADMIN" } }, {}, error => {
            nextError = error;
        });

        assert.equal(nextError, undefined);

        allowAdmin({ auth: { role: "CLIENT" } }, {}, error => {
            nextError = error;
        });

        assert.equal(nextError.code, "INSUFFICIENT_PERMISSIONS");
        assert.equal(nextError.statusCode, 403);
    });
});

test("Should return a structured 429 when the rate limit is exceeded", async () => {
    setValidSecurityEnvironment();
    process.env.NODE_ENV = "development";
    process.env.AUTH_RATE_LIMIT_MAX = "1";
    const app = express();
    app.get("/", createAuthenticationRateLimiter(), (req, res) => res.sendStatus(204));
    assert.equal((await request(app).get("/")).statusCode, 204);
    const response = await request(app).get("/");
    assert.equal(response.statusCode, 429);
    assert.equal(response.body.error.code, "RATE_LIMITED");
});
