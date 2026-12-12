const { getAccessTokenConfig } = require("../services/token.service");

const COOKIE_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function parsePositiveInteger(value, name, fallback, maximum) {
    const resolvedValue = value ?? fallback;
    const parsedValue = Number(resolvedValue);

    if (
        !Number.isInteger(parsedValue) ||
        parsedValue < 1 ||
        parsedValue > maximum
    ) {
        throw new Error(`Invalid ${name} configuration`);
    }

    return parsedValue;
}

function getRefreshTokenConfig() {
    const expiresInDays = parsePositiveInteger(
        process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS,
        "REFRESH_TOKEN_EXPIRES_IN_DAYS",
        "7",
        30
    );

    const cookieName = process.env.REFRESH_TOKEN_COOKIE_NAME ||
        "refreshToken";

    const csrfCookieName = process.env.CSRF_COOKIE_NAME || "csrfToken";

    if (
        !COOKIE_NAME_PATTERN.test(cookieName) ||
        !COOKIE_NAME_PATTERN.test(csrfCookieName) ||
        cookieName === csrfCookieName
    ) {
        throw new Error("Invalid refresh token cookie configuration");
    }

    const isProduction = process.env.NODE_ENV === "production";
    const sameSite = isProduction ? "strict" : "lax";
    const maxAge = expiresInDays * 24 * 60 * 60 * 1000;

    return {
        expiresInDays,
        cookieName,
        csrfCookieName,
        cookieOptions: {
            httpOnly: true,
            secure: isProduction,
            sameSite,
            path: "/api/auth",
            maxAge
        },
        csrfCookieOptions: {
            httpOnly: false,
            secure: isProduction,
            sameSite,
            path: "/api/auth",
            maxAge
        }
    };
}

function getRateLimitConfig() {
    return {
        windowMs: parsePositiveInteger(
            process.env.AUTH_RATE_LIMIT_WINDOW_MS,
            "AUTH_RATE_LIMIT_WINDOW_MS",
            "900000",
            24 * 60 * 60 * 1000
        ),
        max: parsePositiveInteger(
            process.env.AUTH_RATE_LIMIT_MAX,
            "AUTH_RATE_LIMIT_MAX",
            "10",
            1000
        )
    };
}

function validateSecurityConfig() {
    getAccessTokenConfig();
    getRefreshTokenConfig();
    getRateLimitConfig();
}

module.exports = {
    getRefreshTokenConfig,
    getRateLimitConfig,
    validateSecurityConfig
};
