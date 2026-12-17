const { after, before, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const request = require("supertest");
const argon2 = require("argon2");

const ROOT_DIR = path.resolve(__dirname, "../../..");
const MONGODB_URI = "mongodb://127.0.0.1:27017";
const TEST_DB_NAME = "local_services_integration_test";
const RUN_ID = randomUUID();
const TEST_PASSWORD = "TestPassword123!";

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = MONGODB_URI;
process.env.MONGODB_DB_NAME = TEST_DB_NAME;
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS = "7";
process.env.REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
process.env.CSRF_COOKIE_NAME = "csrfToken";
process.env.AUTH_ALLOWED_ORIGIN = "http://localhost:3000";

const app = require("../../src/app");
const {
    connectDB,
    closeDB
} = require("../../src/config/database");
const {
    hashRefreshToken
} = require("../../src/services/refresh-token.service");

const REGISTER_URL = "/api/auth/register";
const LOGIN_URL = "/api/auth/login";
const REFRESH_URL = "/api/auth/refresh";
const LOGOUT_URL = "/api/auth/logout";
const ME_URL = "/api/users/me";
const testEmails = new Set();

let db;

function assertSafeTestDatabase() {
    assert.equal(process.env.NODE_ENV, "test");
    assert.equal(process.env.MONGODB_URI, MONGODB_URI);
    assert.equal(process.env.MONGODB_DB_NAME, TEST_DB_NAME);

    if (db) {
        assert.equal(db.databaseName, TEST_DB_NAME);
    }
}

function createTestUser(overrides = {}) {
    const user = {
        email: `security-${RUN_ID}-${randomUUID()}@serviceqrib.test`,
        password: TEST_PASSWORD,
        role: "CLIENT",
        profile: {
            firstName: "Secure",
            lastName: "User",
            phone: "+212600000000"
        },
        ...overrides
    };

    testEmails.add(user.email.trim().toLowerCase());

    return user;
}

async function registerUser(overrides = {}) {
    const user = createTestUser(overrides);
    const response = await request(app)
        .post(REGISTER_URL)
        .send(user);

    assert.equal(response.statusCode, 201);

    return { user, response };
}

function getCookie(response, name) {
    const cookies = response.headers["set-cookie"] || [];
    const cookie = cookies.find(value => value.startsWith(`${name}=`));

    assert.ok(cookie, `Missing ${name} cookie`);

    return cookie.slice(name.length + 1).split(";")[0];
}

function getAuthenticationCookies(response) {
    return {
        refreshToken: getCookie(response, "refreshToken"),
        csrfToken: getCookie(response, "csrfToken")
    };
}

function withAuthenticationCookies(requestBuilder, cookies) {
    return requestBuilder
        .set("Origin", "http://localhost:3000")
        .set(
            "Cookie",
            `refreshToken=${cookies.refreshToken}; csrfToken=${cookies.csrfToken}`
        )
        .set("x-csrf-token", cookies.csrfToken);
}

async function loginUser(user) {
    return request(app)
        .post(LOGIN_URL)
        .send({
            email: user.email,
            password: user.password
        });
}

before(async () => {
    assertSafeTestDatabase();

    const scriptPath = path.join(
        ROOT_DIR,
        "database",
        "scripts",
        "init-db.js"
    );
    const result = spawnSync(process.execPath, [scriptPath], {
        cwd: ROOT_DIR,
        env: { ...process.env },
        encoding: "utf8",
        timeout: 60000
    });

    assert.equal(result.status, 0, result.stderr || result.stdout);

    db = await connectDB();
    assertSafeTestDatabase();
});

after(async () => {
    try {
        if (db && testEmails.size > 0) {
            assertSafeTestDatabase();

            const users = await db.collection("users")
                .find({ email: { $in: [...testEmails] } })
                .project({ _id: 1 })
                .toArray();

            if (users.length > 0) {
                await db.collection("refresh_tokens").deleteMany({
                    userId: { $in: users.map(user => user._id) }
                });
            }

            await db.collection("users").deleteMany({
                email: { $in: [...testEmails] }
            });
        }
    } finally {
        await closeDB();
    }
});

describe("Authentication - Refresh tokens and cookies", () => {
    test("registration commits before refresh rejects a different local origin", async () => {
        for (const role of ["CLIENT", "PROVIDER"]) {
            const user = createTestUser({ role });
            const registration = await request(app).post(REGISTER_URL)
                .set("Origin", "http://127.0.0.1:3000").send(user);
            assert.equal(registration.statusCode, 201);
            const stored = await db.collection("users").findOne({ email: user.email });
            assert.equal(stored.role, role);
            const cookies = getAuthenticationCookies(registration);
            const rejected = await request(app).post(REFRESH_URL)
                .set("Origin", "http://127.0.0.1:3000")
                .set("Cookie", `refreshToken=${cookies.refreshToken}; csrfToken=${cookies.csrfToken}`)
                .set("x-csrf-token", cookies.csrfToken).send({});
            assert.equal(rejected.statusCode, 403);
            assert.equal(rejected.body.error.code, "CSRF_VALIDATION_FAILED");
            assert.equal((await request(app).post(REGISTER_URL).send(user)).statusCode, 409);
            const allowed = await withAuthenticationCookies(request(app).post(REFRESH_URL), cookies).send({});
            assert.equal(allowed.statusCode, 200);
            assert.equal(allowed.body.data.user.role, role);
        }
    });
    test("Should store only a SHA-256 hash and send the token in HttpOnly cookie", async () => {
        const { user, response } = await registerUser();
        const cookies = getAuthenticationCookies(response);
        const storedUser = await db.collection("users").findOne({
            email: user.email
        });
        const storedToken = await db.collection("refresh_tokens").findOne({
            userId: storedUser._id,
            tokenHash: hashRefreshToken(cookies.refreshToken)
        });

        assert.ok(storedToken);
        assert.match(storedToken.tokenHash, /^[a-f0-9]{64}$/);
        assert.notEqual(storedToken.tokenHash, cookies.refreshToken);
        assert.equal(Object.hasOwn(storedToken, "token"), false);
        assert.equal(storedToken.revokedAt, null);
        assert.ok(storedToken.expiresAt instanceof Date);
        assert.ok(storedToken.createdAt instanceof Date);
        assert.ok(
            response.headers["set-cookie"].some(cookie =>
                cookie.startsWith("refreshToken=") &&
                cookie.includes("HttpOnly") &&
                cookie.includes("SameSite=Lax") &&
                cookie.includes("Path=/api/auth")
            )
        );
        assert.equal(response.text.includes(cookies.refreshToken), false);
    });

    test("Should issue a refresh cookie during login without exposing it in JSON", async () => {
        const { user } = await registerUser();
        const response = await loginUser(user);
        const cookies = getAuthenticationCookies(response);

        assert.equal(response.statusCode, 200);
        assert.equal(typeof response.body.data.accessToken, "string");
        assert.equal(Object.hasOwn(response.body.data, "refreshToken"), false);
        assert.equal(response.text.includes(cookies.refreshToken), false);
    });

    test("Should rotate a refresh token atomically", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);
        const originalCookies = getAuthenticationCookies(loginResponse);

        const refreshResponse = await withAuthenticationCookies(
            request(app).post(REFRESH_URL),
            originalCookies
        ).send({});

        assert.equal(refreshResponse.statusCode, 200);
        assert.equal(
            refreshResponse.body.data.user.email,
            user.email
        );
        assert.equal(
            typeof refreshResponse.body.data.accessToken,
            "string"
        );

        const rotatedCookies = getAuthenticationCookies(refreshResponse);
        assert.notEqual(
            rotatedCookies.refreshToken,
            originalCookies.refreshToken
        );
        assert.notEqual(rotatedCookies.csrfToken, originalCookies.csrfToken);

        const originalToken = await db.collection("refresh_tokens").findOne({
            tokenHash: hashRefreshToken(originalCookies.refreshToken)
        });
        const rotatedToken = await db.collection("refresh_tokens").findOne({
            tokenHash: hashRefreshToken(rotatedCookies.refreshToken)
        });

        assert.ok(originalToken.revokedAt instanceof Date);
        assert.equal(
            originalToken.replacedByTokenId.toHexString(),
            rotatedToken._id.toHexString()
        );
        assert.equal(
            originalToken.familyId.toHexString(),
            rotatedToken.familyId.toHexString()
        );
        assert.equal(rotatedToken.revokedAt, null);
    });

    test("Should revoke a family when concurrent refreshes race", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);
        const cookies = getAuthenticationCookies(loginResponse);

        const responses = await Promise.all([
            withAuthenticationCookies(
                request(app).post(REFRESH_URL),
                cookies
            ).send({}),
            withAuthenticationCookies(
                request(app).post(REFRESH_URL),
                cookies
            ).send({})
        ]);

        assert.deepEqual(
            responses.map(response => response.statusCode).sort(),
            [200, 401]
        );

        const originalToken = await db.collection("refresh_tokens").findOne({
            tokenHash: hashRefreshToken(cookies.refreshToken)
        });
        const familyTokens = await db.collection("refresh_tokens")
            .find({ familyId: originalToken.familyId })
            .toArray();

        assert.equal(familyTokens.length, 2);
        assert.ok(familyTokens.every(token => token.revokedAt instanceof Date));
    });

    test("Should revoke the entire family when a rotated token is reused", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);
        const originalCookies = getAuthenticationCookies(loginResponse);

        const rotationResponse = await withAuthenticationCookies(
            request(app).post(REFRESH_URL),
            originalCookies
        ).send({});

        assert.equal(rotationResponse.statusCode, 200);

        const replayResponse = await withAuthenticationCookies(
            request(app).post(REFRESH_URL),
            originalCookies
        ).send({});

        assert.deepEqual(replayResponse.body, {
            error: {
                code: "REFRESH_TOKEN_REUSED",
                message: "Refresh token reuse detected"
            }
        });

        const originalToken = await db.collection("refresh_tokens").findOne({
            tokenHash: hashRefreshToken(originalCookies.refreshToken)
        });
        const familyTokens = await db.collection("refresh_tokens")
            .find({ familyId: originalToken.familyId })
            .toArray();

        assert.equal(familyTokens.length, 2);
        assert.ok(familyTokens.every(token => token.revokedAt instanceof Date));

        const rotatedCookies = getAuthenticationCookies(rotationResponse);
        const blockedResponse = await withAuthenticationCookies(
            request(app).post(REFRESH_URL),
            rotatedCookies
        ).send({});

        assert.deepEqual(blockedResponse.body, {
            error: {
                code: "REFRESH_TOKEN_REUSED",
                message: "Refresh token reuse detected"
            }
        });
    });

    test("Should reject refresh requests without a matching CSRF header", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);
        const cookies = getAuthenticationCookies(loginResponse);

        const response = await request(app)
            .post(REFRESH_URL)
            .set(
                "Cookie",
                `refreshToken=${cookies.refreshToken}; csrfToken=${cookies.csrfToken}`
            )
            .send({});

        assert.deepEqual(response.body, {
            error: {
                code: "CSRF_VALIDATION_FAILED",
                message: "CSRF validation failed"
            }
        });

        const storedToken = await db.collection("refresh_tokens").findOne({
            tokenHash: hashRefreshToken(cookies.refreshToken)
        });

        assert.equal(storedToken.revokedAt, null);
    });

    test("Should reject an untrusted or missing origin even with a matching CSRF token", async () => {
        const { response } = await registerUser();
        const cookies = getAuthenticationCookies(response);
        for (const origin of ["https://attacker.example", "null"]) {
            const result = await withAuthenticationCookies(request(app).post(REFRESH_URL), cookies)
                .set("Origin", origin).send({});
            assert.equal(result.statusCode, 403);
        }
        const missing = await request(app).post(REFRESH_URL)
            .set("Cookie", `refreshToken=${cookies.refreshToken}; csrfToken=${cookies.csrfToken}`)
            .set("x-csrf-token", cookies.csrfToken).send({});
        assert.equal(missing.statusCode, 403);
    });

    test("Should reject an expired refresh token", async () => {
        const { response } = await registerUser();
        const cookies = getAuthenticationCookies(response);
        await db.collection("refresh_tokens").updateOne(
            { tokenHash: hashRefreshToken(cookies.refreshToken) },
            { $set: { expiresAt: new Date(Date.now() - 1000) } }
        );
        const result = await withAuthenticationCookies(request(app).post(REFRESH_URL), cookies).send({});
        assert.equal(result.statusCode, 401);
        assert.equal(result.body.error.code, "INVALID_REFRESH_TOKEN");
    });

    test("Should revoke the successor when logout presents an already rotated token", async () => {
        const { response } = await registerUser();
        const oldCookies = getAuthenticationCookies(response);
        const rotation = await withAuthenticationCookies(request(app).post(REFRESH_URL), oldCookies).send({});
        assert.equal(rotation.statusCode, 200);
        const successor = getAuthenticationCookies(rotation);
        const logout = await withAuthenticationCookies(request(app).post(LOGOUT_URL), oldCookies).send({});
        assert.equal(logout.statusCode, 204);
        const token = await db.collection("refresh_tokens").findOne({ tokenHash: hashRefreshToken(successor.refreshToken) });
        assert.ok(token.revokedAt instanceof Date);
    });

    test("Should roll back registration when session insertion fails", async () => {
        const { Collection } = require("mongodb");
        const insertOne = Collection.prototype.insertOne;
        const user = createTestUser();
        Collection.prototype.insertOne = function (document, options) {
            if (this.collectionName === "refresh_tokens") {
                throw new Error("Simulated session write failure");
            }
            return insertOne.call(this, document, options);
        };
        try {
            const response = await request(app).post(REGISTER_URL).send(user);
            assert.equal(response.statusCode, 500);
            assert.equal(await db.collection("users").findOne({ email: user.email }), null);
        } finally {
            Collection.prototype.insertOne = insertOne;
        }
    });

    test("Should leave no active descendant after concurrent refresh and logout", async () => {
        const { response } = await registerUser();
        const cookies = getAuthenticationCookies(response);
        const [refresh, logout] = await Promise.all([
            withAuthenticationCookies(request(app).post(REFRESH_URL), cookies).send({}),
            withAuthenticationCookies(request(app).post(LOGOUT_URL), cookies).send({})
        ]);
        assert.ok([200, 401].includes(refresh.statusCode));
        assert.equal(logout.statusCode, 204);
        const original = await db.collection("refresh_tokens").findOne({ tokenHash: hashRefreshToken(cookies.refreshToken) });
        assert.equal(await db.collection("refresh_tokens").countDocuments({ familyId: original.familyId, revokedAt: null }), 0);
    });

    test("Should send non-cacheable responses and expose the CSRF cookie to frontend paths", async () => {
        const { response } = await registerUser();
        assert.equal(response.headers["cache-control"], "no-store");
        const csrf = response.headers["set-cookie"].find(cookie => cookie.startsWith("csrfToken="));
        assert.match(csrf, /Path=\//);
        assert.doesNotMatch(csrf, /HttpOnly/);
    });

    test("Should revoke the current refresh token on logout", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);
        const cookies = getAuthenticationCookies(loginResponse);

        const response = await withAuthenticationCookies(
            request(app).post(LOGOUT_URL),
            cookies
        ).send({});

        assert.equal(response.statusCode, 204);

        const storedToken = await db.collection("refresh_tokens").findOne({
            tokenHash: hashRefreshToken(cookies.refreshToken)
        });

        assert.ok(storedToken.revokedAt instanceof Date);
        assert.ok(
            response.headers["set-cookie"].some(cookie =>
                cookie.startsWith("refreshToken=;")
            )
        );
    });
});

describe("Authentication - Protected endpoints", () => {
    test("Should return the authenticated CLIENT profile", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);

        const response = await request(app)
            .get(ME_URL)
            .set(
                "Authorization",
                `Bearer ${loginResponse.body.data.accessToken}`
            );

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.user.email, user.email);
        assert.equal(response.body.data.user.role, "CLIENT");
        assert.equal(
            Object.hasOwn(response.body.data.user, "passwordHash"),
            false
        );
    });

    test("Should return the authenticated PROVIDER profile", async () => {
        const { user } = await registerUser({ role: "PROVIDER" });
        const loginResponse = await loginUser(user);

        const response = await request(app)
            .get(ME_URL)
            .set(
                "Authorization",
                `Bearer ${loginResponse.body.data.accessToken}`
            );

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.user.role, "PROVIDER");
    });

    test("Should return the authenticated ADMIN profile", async () => {
        const user = createTestUser({ role: "ADMIN" });
        const now = new Date();

        await db.collection("users").insertOne({
            email: user.email,
            passwordHash: await argon2.hash(user.password, {
                type: argon2.argon2id,
                memoryCost: 19456,
                timeCost: 2,
                parallelism: 1
            }),
            role: "ADMIN",
            profile: user.profile,
            isActive: true,
            createdAt: now,
            updatedAt: now
        });

        const loginResponse = await loginUser(user);
        const response = await request(app)
            .get(ME_URL)
            .set(
                "Authorization",
                `Bearer ${loginResponse.body.data.accessToken}`
            );

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.user.role, "ADMIN");
    });

    test("Should reject missing and invalid access tokens", async () => {
        const missingResponse = await request(app).get(ME_URL);
        const invalidResponse = await request(app)
            .get(ME_URL)
            .set("Authorization", "Bearer invalid-token");

        assert.deepEqual(missingResponse.body, {
            error: {
                code: "AUTHENTICATION_REQUIRED",
                message: "Authentication required"
            }
        });
        assert.deepEqual(invalidResponse.body, {
            error: {
                code: "INVALID_ACCESS_TOKEN",
                message: "Invalid or expired access token"
            }
        });
    });

    test("Should invalidate an access token after a role change", async () => {
        const { user } = await registerUser();
        const loginResponse = await loginUser(user);

        await db.collection("users").updateOne(
            { email: user.email },
            { $set: { role: "PROVIDER", updatedAt: new Date() } }
        );

        const response = await request(app)
            .get(ME_URL)
            .set(
                "Authorization",
                `Bearer ${loginResponse.body.data.accessToken}`
            );

        assert.deepEqual(response.body, {
            error: {
                code: "INVALID_ACCESS_TOKEN",
                message: "Invalid or expired access token"
            }
        });
    });

    test("Should reject a disabled seed account without passing its sentinel to Argon2", async () => {
        const user = createTestUser();
        const now = new Date();

        await db.collection("users").insertOne({
            email: user.email,
            passwordHash: "!SEED_ACCOUNT_DISABLED!",
            role: "CLIENT",
            profile: user.profile,
            isActive: true,
            createdAt: now,
            updatedAt: now
        });

        const response = await loginUser(user);

        assert.deepEqual(response.body, {
            error: {
                code: "INVALID_CREDENTIALS",
                message: "Invalid credentials"
            }
        });

        const storedUser = await db.collection("users").findOne({
            email: user.email
        });
        const refreshTokenCount = await db.collection("refresh_tokens")
            .countDocuments({ userId: storedUser._id });

        assert.equal(refreshTokenCount, 0);
    });
});
