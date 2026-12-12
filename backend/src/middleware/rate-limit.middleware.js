const { rateLimit } = require("express-rate-limit");
const { getRateLimitConfig } = require("../config/security.config");

function createAuthenticationRateLimiter() {
    const config = getRateLimitConfig();
    const max = process.env.NODE_ENV === "test" ? 1000 : config.max;

    return rateLimit({
        windowMs: config.windowMs,
        max,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: (req, res) => {
            res.status(429).json({
                error: {
                    code: "RATE_LIMITED",
                    message: "Too many authentication requests"
                }
            });
        }
    });
}

const authenticationRateLimiter = createAuthenticationRateLimiter();

module.exports = {
    authenticationRateLimiter,
    createAuthenticationRateLimiter
};
