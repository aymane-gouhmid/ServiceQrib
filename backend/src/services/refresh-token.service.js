const {
    createHash,
    randomBytes
} = require("node:crypto");
const { ObjectId } = require("mongodb");
const { getClient, getDB } = require("../config/database");
const {
    getRefreshTokenConfig
} = require("../config/security.config");
const { createAppError } = require("../utils/errors");

function generateRefreshToken() {
    return randomBytes(64).toString("base64url");
}

function hashRefreshToken(token) {
    return createHash("sha256")
        .update(token, "utf8")
        .digest("hex");
}

function getExpiryDate(now = new Date()) {
    const { expiresInDays } = getRefreshTokenConfig();

    return new Date(
        now.getTime() + expiresInDays * 24 * 60 * 60 * 1000
    );
}

function createRefreshTokenDocument(userId, familyId, token, now) {
    return {
        _id: new ObjectId(),
        userId,
        tokenHash: hashRefreshToken(token),
        familyId,
        replacedByTokenId: null,
        expiresAt: getExpiryDate(now),
        revokedAt: null,
        createdAt: now
    };
}

function invalidRefreshTokenError() {
    return createAppError(
        "INVALID_REFRESH_TOKEN",
        401,
        "Invalid refresh token"
    );
}

function reusedRefreshTokenError() {
    return createAppError(
        "REFRESH_TOKEN_REUSED",
        401,
        "Refresh token reuse detected"
    );
}

function validateRefreshTokenValue(refreshToken) {
    if (
        typeof refreshToken !== "string" ||
        refreshToken.length < 40 ||
        refreshToken.length > 256
    ) {
        throw invalidRefreshTokenError();
    }
}

async function createRefreshSession(userId, session) {
    const db = getDB();
    const refreshToken = generateRefreshToken();
    const now = new Date();

    await db.collection("refresh_tokens").insertOne(
        createRefreshTokenDocument(
            userId,
            new ObjectId(),
            refreshToken,
            now
        ),
        { session }
    );

    return refreshToken;
}

async function revokeRefreshToken(refreshToken) {
    validateRefreshTokenValue(refreshToken);

    const db = getDB();

    const session = getClient().startSession();
    try {
        await session.withTransaction(async () => {
            const tokens = db.collection("refresh_tokens");
            const stored = await tokens.findOne(
                { tokenHash: hashRefreshToken(refreshToken) }, { session }
            );
            if (!stored) return;
            // Write the presented token as a common conflict point with rotation.
            await tokens.updateOne(
                { _id: stored._id },
                { $set: { revokedAt: new Date() } },
                { session }
            );
            await tokens.updateMany(
                { familyId: stored.familyId, revokedAt: null },
                { $set: { revokedAt: new Date() } },
                { session }
            );
        });
    } finally {
        await session.endSession();
    }
}

async function rotateRefreshToken(refreshToken) {
    validateRefreshTokenValue(refreshToken);

    const db = getDB();
    const client = getClient();
    const tokenHash = hashRefreshToken(refreshToken);
    const session = client.startSession();
    let outcome;

    try {
        await session.withTransaction(async () => {
            const now = new Date();
            const refreshTokens = db.collection("refresh_tokens");
            const users = db.collection("users");
            const storedToken = await refreshTokens.findOne(
                { tokenHash },
                { session }
            );

            if (!storedToken) {
                outcome = { type: "invalid" };
                return;
            }

            if (
                storedToken.revokedAt ||
                storedToken.replacedByTokenId
            ) {
                await refreshTokens.updateMany(
                    {
                        familyId: storedToken.familyId,
                        revokedAt: null
                    },
                    {
                        $set: {
                            revokedAt: now
                        }
                    },
                    { session }
                );

                outcome = { type: "reused" };
                return;
            }

            if (storedToken.expiresAt <= now) {
                await refreshTokens.updateOne(
                    { _id: storedToken._id, revokedAt: null },
                    { $set: { revokedAt: now } },
                    { session }
                );

                outcome = { type: "invalid" };
                return;
            }

            const user = await users.findOne(
                { _id: storedToken.userId },
                { session }
            );

            if (
                !user ||
                !user.isActive ||
                user.passwordHash === "!SEED_ACCOUNT_DISABLED!"
            ) {
                await refreshTokens.updateMany(
                    {
                        familyId: storedToken.familyId,
                        revokedAt: null
                    },
                    { $set: { revokedAt: now } },
                    { session }
                );

                outcome = { type: "invalid" };
                return;
            }

            const nextRefreshToken = generateRefreshToken();
            const nextToken = createRefreshTokenDocument(
                user._id,
                storedToken.familyId,
                nextRefreshToken,
                now
            );

            const revocation = await refreshTokens.updateOne(
                {
                    _id: storedToken._id,
                    revokedAt: null,
                    replacedByTokenId: null
                },
                {
                    $set: {
                        revokedAt: now,
                        replacedByTokenId: nextToken._id
                    }
                },
                { session }
            );

            if (revocation.modifiedCount !== 1) {
                await refreshTokens.updateMany(
                    {
                        familyId: storedToken.familyId,
                        revokedAt: null
                    },
                    { $set: { revokedAt: now } },
                    { session }
                );

                outcome = { type: "reused" };
                return;
            }

            await refreshTokens.insertOne(nextToken, { session });

            outcome = {
                type: "success",
                refreshToken: nextRefreshToken,
                user
            };
        });
    } finally {
        await session.endSession();
    }

    if (outcome?.type === "success") {
        return outcome;
    }

    if (outcome?.type === "reused") {
        throw reusedRefreshTokenError();
    }

    throw invalidRefreshTokenError();
}

module.exports = {
    createRefreshSession,
    generateRefreshToken,
    hashRefreshToken,
    revokeRefreshToken,
    rotateRefreshToken
};
