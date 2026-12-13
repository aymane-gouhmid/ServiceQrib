
const { getDB, getClient } = require("../config/database");
const { generateAccessToken } = require("./token.service");
const {
    createRefreshSession,
    revokeRefreshToken,
    rotateRefreshToken
} = require("./refresh-token.service");
const { toPublicUser } = require("../utils/public-user");

const {
    hashPassword,
    verifyPassword
} = require("../utils/password");

const {
    validateRegister,
    validateLogin
} = require("../validators/auth.validator");

// Public, fixed Argon2id hash used only to equalize work for unknown accounts.
const DUMMY_HASH = "$argon2id$v=19$m=19456,t=2,p=1$zVpezvIw6GkU3Xk/ED+b4A$W9jhRXSsWNi4Ll28K7h6pwWV7wn+wzzerOHA7pGVf/s";

async function register(data) {
    const errors = validateRegister(data);

    if (errors.length > 0) {
        const error = new Error("Validation failed");
        error.statusCode = 400;
        error.code = "VALIDATION_ERROR";
        error.details = errors;
        throw error;
    }

    const db = getDB();
    const users = db.collection("users");

    const email = data.email.trim().toLowerCase();

    const existingUser = await users.findOne({ email });

    if (existingUser) {
        const error = new Error("Email already registered");
        error.statusCode = 409;
        error.code = "EMAIL_ALREADY_EXISTS";
        throw error;
    }

    const passwordHash = await hashPassword(data.password);

    const profile = {
        firstName: data.profile.firstName.trim(),
        lastName: data.profile.lastName.trim()
    };

    if (data.profile.phone !== undefined) {
        profile.phone = data.profile.phone.trim();
    }

    const now = new Date();

    const user = {
        email,
        passwordHash,
        role: data.role ?? "CLIENT",
        profile,
        isActive: true,
        createdAt: now,
        updatedAt: now
    };

    let result;
    let refreshToken;
    const session = getClient().startSession();

    try {
        await session.withTransaction(async () => {
            result = await users.insertOne(user, { session });
            refreshToken = await createRefreshSession(result.insertedId, session);
        });
    } catch (error) {
        if (error.code === 11000) {
            const duplicateError = new Error("Email already registered");
            duplicateError.statusCode = 409;
            duplicateError.code = "EMAIL_ALREADY_EXISTS";
            throw duplicateError;
        }

        throw error;
    } finally {
        await session.endSession();
    }

    const storedUser = {
        _id: result.insertedId,
        ...user
    };

    return {
        user: toPublicUser(storedUser),
        refreshToken
    };
}

async function login(data) {
    const errors = validateLogin(data);

    if (errors.length > 0) {
        const error = new Error("Validation failed");
        error.statusCode = 400;
        error.code = "VALIDATION_ERROR";
        error.details = errors;
        throw error;
    }

    const db = getDB();
    const users = db.collection("users");

    const email = data.email.trim().toLowerCase();

    const user = await users.findOne({ email });

    if (
        !user ||
        user.passwordHash === "!SEED_ACCOUNT_DISABLED!"
    ) {
        await verifyPassword(DUMMY_HASH, data.password);
        const error = new Error("Invalid credentials");
        error.statusCode = 401;
        error.code = "INVALID_CREDENTIALS";
        throw error;
    }

    const isPasswordValid = await verifyPassword(
        user.passwordHash,
        data.password
    );

    if (!isPasswordValid || !user.isActive) {
        const error = new Error("Invalid credentials");
        error.statusCode = 401;
        error.code = "INVALID_CREDENTIALS";
        throw error;
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = await createRefreshSession(user._id);

    return {
        user: toPublicUser(user),
        accessToken,
        refreshToken
    };
}

async function refresh(refreshToken) {
    const result = await rotateRefreshToken(refreshToken);

    return {
        user: toPublicUser(result.user),
        accessToken: generateAccessToken(result.user),
        refreshToken: result.refreshToken
    };
}

async function logout(refreshToken) {
    await revokeRefreshToken(refreshToken);
}

module.exports = {
    register,
    login,
    refresh,
    logout
};
