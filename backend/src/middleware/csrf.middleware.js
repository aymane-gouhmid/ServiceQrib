const { timingSafeEqual } = require("node:crypto");
const {
    getRefreshTokenConfig
} = require("../config/security.config");
const { createAppError } = require("../utils/errors");

function hasMatchingCsrfToken(cookieValue, headerValue) {
    if (
        typeof cookieValue !== "string" ||
        typeof headerValue !== "string"
    ) {
        return false;
    }

    const cookie = Buffer.from(cookieValue, "utf8");
    const header = Buffer.from(headerValue, "utf8");

    return cookie.length === header.length &&
        timingSafeEqual(cookie, header);
}

function protectWithCsrf(req, res, next) {
    const { csrfCookieName } = getRefreshTokenConfig();

    if (
        !hasMatchingCsrfToken(
            req.cookies?.[csrfCookieName],
            req.get("x-csrf-token")
        )
    ) {
        return next(
            createAppError(
                "CSRF_VALIDATION_FAILED",
                403,
                "CSRF validation failed"
            )
        );
    }

    return next();
}

module.exports = {
    hasMatchingCsrfToken,
    protectWithCsrf
};
