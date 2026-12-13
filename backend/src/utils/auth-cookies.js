const { randomBytes } = require("node:crypto");
const {
    getRefreshTokenConfig
} = require("../config/security.config");

function generateCsrfToken() {
    return randomBytes(32).toString("base64url");
}

function setAuthCookies(res, refreshToken) {
    const config = getRefreshTokenConfig();

    res.cookie(
        config.cookieName,
        refreshToken,
        config.cookieOptions
    );

    res.cookie(
        config.csrfCookieName,
        generateCsrfToken(),
        config.csrfCookieOptions
    );
}

function clearAuthCookies(res) {
    const config = getRefreshTokenConfig();
    const { maxAge, ...refreshCookieOptions } = config.cookieOptions;
    const { maxAge: csrfMaxAge, ...csrfCookieOptions } =
        config.csrfCookieOptions;

    res.clearCookie(config.cookieName, refreshCookieOptions);
    res.clearCookie(config.csrfCookieName, csrfCookieOptions);
}

module.exports = {
    setAuthCookies,
    clearAuthCookies
};
