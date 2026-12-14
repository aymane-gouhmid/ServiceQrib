const { ObjectId } = require("mongodb");
const { getDB } = require("../config/database");
const { verifyAccessToken } = require("../services/token.service");
const { createAppError } = require("../utils/errors");
const { toPublicUser } = require("../utils/public-user");

function invalidAccessTokenError() {
    return createAppError(
        "INVALID_ACCESS_TOKEN",
        401,
        "Invalid or expired access token"
    );
}

async function authenticate(req, res, next) {
    const authorization = req.get("authorization");

    if (
        typeof authorization !== "string" ||
        !authorization.startsWith("Bearer ") ||
        authorization.length <= "Bearer ".length
    ) {
        return next(
            createAppError(
                "AUTHENTICATION_REQUIRED",
                401,
                "Authentication required"
            )
        );
    }

    const token = authorization.slice("Bearer ".length);

    let payload;
    try {
        payload = verifyAccessToken(token);
    } catch (error) {
        if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError" || error.name === "NotBeforeError") {
            return next(invalidAccessTokenError());
        }
        return next(error);
    }

    try {
        const user = await getDB().collection("users").findOne({
            _id: new ObjectId(payload.sub)
        });

        if (
            !user ||
            !user.isActive ||
            user.role !== payload.role ||
            (user.tokensInvalidBefore instanceof Date && payload.iat * 1000 <= user.tokensInvalidBefore.getTime()) ||
            user.passwordHash === "!SEED_ACCOUNT_DISABLED!"
        ) {
            throw invalidAccessTokenError();
        }

        req.auth = {
            userId: user._id,
            role: user.role
        };
        req.user = toPublicUser(user);

        return next();
    } catch (error) {
        if (error.code === "INVALID_ACCESS_TOKEN") {
            return next(error);
        }

        return next(error);
    }
}

module.exports = {
    authenticate
};
