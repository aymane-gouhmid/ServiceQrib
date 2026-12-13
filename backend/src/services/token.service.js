const jwt = require("jsonwebtoken");

const VALID_ROLES = ["CLIENT", "PROVIDER", "ADMIN"];

function getAccessTokenConfig() {
    const secret = process.env.JWT_ACCESS_SECRET;
    const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN;

    if (!secret || !/^[a-f0-9]{128}$/i.test(secret)) {
        throw new Error("Invalid JWT_ACCESS_SECRET configuration");
    }

    if (expiresIn !== "15m") {
        throw new Error("Invalid JWT_ACCESS_EXPIRES_IN configuration");
    }

    return {
        secret,
        expiresIn
    };
}

function validateAccessTokenClaims(payload) {
    const now = Math.floor(Date.now() / 1000);

    if (
        !payload ||
        typeof payload !== "object" ||
        typeof payload.sub !== "string" ||
        !/^[a-f0-9]{24}$/i.test(payload.sub) ||
        !VALID_ROLES.includes(payload.role) ||
        !Number.isInteger(payload.iat) ||
        !Number.isInteger(payload.exp) ||
        payload.iat > now ||
        payload.exp - payload.iat !== 900
    ) {
        throw new jwt.JsonWebTokenError(
            "Invalid access token claims"
        );
    }
}

function generateAccessToken(user) {
    const { secret, expiresIn } = getAccessTokenConfig();

    const payload = {
        sub: user._id.toString(),
        role: user.role
    };

    return jwt.sign(payload, secret, {
        algorithm: "HS256",
        expiresIn
    });
}

function verifyAccessToken(token) {
    const { secret } = getAccessTokenConfig();

    const payload = jwt.verify(token, secret, {
        algorithms: ["HS256"]
    });

    validateAccessTokenClaims(payload);

    return payload;
}

module.exports = {
    getAccessTokenConfig,
    generateAccessToken,
    verifyAccessToken
};