const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");
const { toPublicUser } = require("../utils/public-user");

async function getCurrentUser(userId) {
    const user = await getDB().collection("users").findOne({
        _id: userId,
        isActive: true
    });

    if (!user || user.passwordHash === "!SEED_ACCOUNT_DISABLED!") {
        throw createAppError(
            "AUTHENTICATION_REQUIRED",
            401,
            "Authentication required"
        );
    }

    return toPublicUser(user);
}

module.exports = {
    getCurrentUser
};
