const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const request = require("supertest");
const argon2 = require("argon2");

const jwt = require("jsonwebtoken");

const {
    verifyAccessToken
} = require("../../src/services/token.service");

const ROOT_DIR = path.resolve(__dirname, "../../..");

const MONGODB_URI = "mongodb://127.0.0.1:27017";
const TEST_DB_NAME = "local_services_integration_test";

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = MONGODB_URI;
process.env.MONGODB_DB_NAME = TEST_DB_NAME;
process.env.JWT_ACCESS_SECRET = require("node:crypto")
    .randomBytes(64)
    .toString("hex");

process.env.JWT_ACCESS_EXPIRES_IN = "15m";

const app = require("../../src/app");

const {
    connectDB,
    closeDB
} = require("../../src/config/database");

const REGISTER_URL = "/api/auth/register";
const LOGIN_URL = "/api/auth/login";

const TEST_PASSWORD = "TestPassword123!";

const RUN_ID = randomUUID();

const testEmails = new Set();

let db;

function assertSafeTestDatabase() {
    assert.equal(process.env.NODE_ENV, "test");

    assert.equal(
        process.env.MONGODB_URI,
        MONGODB_URI
    );

    assert.equal(
        process.env.MONGODB_DB_NAME,
        TEST_DB_NAME
    );

    if (db) {
        assert.equal(db.databaseName, TEST_DB_NAME);
    }
}

function createTestUser(overrides = {}) {
    const email =
        `auth-${RUN_ID}-${randomUUID()}@serviceqrib.test`;

    const user = {
        email,
        password: TEST_PASSWORD,
        profile: {
            firstName: "Test",
            lastName: "User",
            phone: "+212600000000"
        },
        role: "CLIENT",
        ...overrides
    };

    if (typeof user.email === "string") {
        testEmails.add(
            user.email.trim().toLowerCase()
        );
    }

    return user;
}

function registerUser(user) {
    return request(app)
        .post(REGISTER_URL)
        .send(user);
}

function loginUser(data) {
    return request(app)
        .post(LOGIN_URL)
        .send(data);
}

async function createRegisteredUser(overrides = {}) {
    const user = createTestUser(overrides);

    const response = await registerUser(user);

    assert.equal(response.statusCode, 201);

    return user;
}

function assertAuthenticationError(response) {
    assert.equal(response.statusCode, 401);

    assert.deepEqual(response.body, {
        error: {
            code: "INVALID_CREDENTIALS",
            message: "Invalid credentials"
        }
    });
}

function assertValidationError(response, message, field) {
    assert.equal(response.statusCode, 400);

    assert.ok(response.body.error);

    assert.equal(
        response.body.error.code,
        "VALIDATION_ERROR"
    );

    assert.equal(
        response.body.error.message,
        "Validation failed"
    );

    assert.ok(
        Array.isArray(response.body.error.details)
    );

    assert.ok(
        response.body.error.details.some(detail =>
            detail.message === message &&
            (field === undefined || detail.field === field)
        )
    );
}

before(async () => {
    assertSafeTestDatabase();

    const scriptPath = path.join(
        ROOT_DIR,
        "database",
        "scripts",
        "init-db.js"
    );

    const result = spawnSync(
        process.execPath,
        [scriptPath],
        {
            cwd: ROOT_DIR,
            env: { ...process.env },
            encoding: "utf8",
            timeout: 60000
        }
    );

    if (result.error) {
        throw result.error;
    }

    assert.equal(
        result.status,
        0,
        result.stderr || result.stdout
    );

    db = await connectDB();

    assertSafeTestDatabase();

    const ping = await db.command({ ping: 1 });

    assert.equal(ping.ok, 1);
});

after(async () => {
    try {
        if (db && testEmails.size > 0) {
            assertSafeTestDatabase();

            const users = await db.collection("users")
                .find({
                    email: {
                        $in: [...testEmails]
                    }
                })
                .project({ _id: 1 })
                .toArray();

            if (users.length > 0) {
                await db.collection("refresh_tokens").deleteMany({
                    userId: {
                        $in: users.map(user => user._id)
                    }
                });
            }

            await db.collection("users").deleteMany({
                email: {
                    $in: [...testEmails]
                }
            });
        }
    } finally {
        await closeDB();
    }
});

describe("Authentication - Register", () => {

    test("Should register a CLIENT successfully", async () => {
        const user = createTestUser();

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        assert.equal(
            response.body.data.user.email,
            user.email
        );

        assert.equal(
            response.body.data.user.role,
            "CLIENT"
        );
    });

    test("Should register a PROVIDER successfully", async () => {
        const user = createTestUser({
            role: "PROVIDER"
        });

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        assert.equal(
            response.body.data.user.role,
            "PROVIDER"
        );
    });

    test("Should store the registered user in MongoDB", async () => {
        const user = createTestUser();

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        const storedUser = await db
            .collection("users")
            .findOne({ email: user.email });

        assert.ok(storedUser);

        assert.equal(
            storedUser._id.toHexString(),
            response.body.data.user._id
        );

        assert.equal(storedUser.email, user.email);
        assert.equal(storedUser.role, user.role);
        assert.equal(storedUser.isActive, true);

        assert.deepEqual(storedUser.profile, {
            firstName: user.profile.firstName,
            lastName: user.profile.lastName,
            phone: user.profile.phone
        });

        assert.ok(storedUser.createdAt instanceof Date);
        assert.ok(storedUser.updatedAt instanceof Date);
    });

    test("Should hash the password using Argon2id", async () => {
        const user = createTestUser();

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        const storedUser = await db
            .collection("users")
            .findOne({ email: user.email });

        assert.ok(storedUser);

        assert.notEqual(
            storedUser.passwordHash,
            user.password
        );

        assert.ok(
            storedUser.passwordHash.startsWith("$argon2id$")
        );

        assert.equal(
            Object.hasOwn(storedUser, "password"),
            false
        );

        const isValid = await argon2.verify(
            storedUser.passwordHash,
            user.password
        );

        assert.equal(isValid, true);
    });

    test("Should not expose password information in the response", async () => {
        const user = createTestUser();

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        assert.equal(
            Object.hasOwn(response.body.data.user, "passwordHash"),
            false
        );

        assert.equal(
            Object.hasOwn(response.body.data.user, "password"),
            false
        );

        assert.ok(
            !response.text.includes(user.password)
        );

        assert.ok(
            !response.text.includes("$argon2id$")
        );
    });

    test("Should normalize the email address", async () => {
        const user = createTestUser();

        const expectedEmail = user.email;

        user.email = `  ${user.email.toUpperCase()}  `;

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        assert.equal(
            response.body.data.user.email,
            expectedEmail
        );

        const storedUser = await db
            .collection("users")
            .findOne({ email: expectedEmail });

        assert.ok(storedUser);
    });

    test("Should reject duplicate email addresses", async () => {
        const user = createTestUser();

        const firstResponse = await registerUser(user);

        assert.equal(firstResponse.statusCode, 201);

        const secondResponse = await registerUser({
            ...user,
            email: ` ${user.email.toUpperCase()} `
        });

        assert.equal(secondResponse.statusCode, 409);
        assert.deepEqual(secondResponse.body, {
            error: {
                code: "EMAIL_ALREADY_EXISTS",
                message: "Email already registered"
            }
        });

        const count = await db
            .collection("users")
            .countDocuments({ email: user.email });

        assert.equal(count, 1);
    });

    test("Should reject an invalid email address", async () => {
        const user = createTestUser({
            email: `invalid-email-${RUN_ID}`
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Invalid email address"
        );
    });

    test("Should reject a short password", async () => {
        const user = createTestUser({
            password: "123"
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Password must contain between 8 and 128 characters"
        );
    });

    test("Should reject missing required fields", async () => {
        const response = await registerUser({});

        assertValidationError(
            response,
            "Invalid email address",
            "email"
        );

        assertValidationError(
            response,
            "Password must contain between 8 and 128 characters",
            "password"
        );

        assertValidationError(
            response,
            "Invalid profile",
            "profile"
        );
    });

    test("Should reject public registration with ADMIN role", async () => {
        const user = createTestUser({
            role: "ADMIN"
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Invalid role"
        );

        const storedUser = await db
            .collection("users")
            .findOne({ email: user.email });

        assert.equal(storedUser, null);
    });

    test("Should reject an invalid phone number", async () => {
        const user = createTestUser({
            profile: {
                firstName: "Test",
                lastName: "User",
                phone: "invalid-phone"
            }
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Invalid phone number",
            "profile.phone"
        );
    });

    test("Should prevent manipulation of isActive", async () => {
        const user = createTestUser({
            isActive: false
        });

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        assert.equal(
            response.body.data.user.isActive,
            true
        );

        const storedUser = await db
            .collection("users")
            .findOne({ email: user.email });

        assert.ok(storedUser);
        assert.equal(storedUser.isActive, true);
    });

    test("Should prevent concurrent duplicate registrations", async () => {
        const user = createTestUser();

        const responses = await Promise.all([
            registerUser(user),
            registerUser(user)
        ]);

        const statuses = responses
            .map(response => response.statusCode)
            .sort((a, b) => a - b);

        assert.deepEqual(statuses, [201, 409]);

        const count = await db
            .collection("users")
            .countDocuments({ email: user.email });

        assert.equal(count, 1);
    });

    test("Should default the role to CLIENT when omitted", async () => {
        const user = createTestUser();
        delete user.role;

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);
        assert.equal(response.body.data.user.role, "CLIENT");
    });

    test("Should accept a profile without a phone number", async () => {
        const user = createTestUser({
            profile: {
                firstName: "Test",
                lastName: "User"
            }
        });

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);
        assert.deepEqual(response.body.data.user.profile, {
            firstName: "Test",
            lastName: "User"
        });
    });

    test("Should reject an invalid profile first name", async () => {
        const user = createTestUser({
            profile: {
                firstName: "T",
                lastName: "User"
            }
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Invalid first name",
            "profile.firstName"
        );
    });

    test("Should reject an invalid profile last name", async () => {
        const user = createTestUser({
            profile: {
                firstName: "Test",
                lastName: "U"
            }
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Invalid last name",
            "profile.lastName"
        );
    });

    test("Should return a JSON error for malformed JSON", async () => {
        const response = await request(app)
            .post(REGISTER_URL)
            .set("Content-Type", "application/json")
            .send("{invalid-json");

        assert.equal(response.statusCode, 400);
        assert.deepEqual(response.body, {
            error: {
                code: "INVALID_JSON",
                message: "Invalid JSON request body"
            }
        });
    });
});


describe("Authentication - Login", () => {

    test("Should login a CLIENT successfully", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.user.email, user.email);
        assert.equal(response.body.data.user.role, "CLIENT");
        assert.equal(response.body.data.user.isActive, true);
    });

    test("Should login a PROVIDER successfully", async () => {
        const user = await createRegisteredUser({
            role: "PROVIDER"
        });

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.user.role, "PROVIDER");
    });

    test("Should login an ADMIN successfully", async () => {
        const user = createTestUser({
            role: "ADMIN"
        });

        const passwordHash = await argon2.hash(
            user.password,
            {
                type: argon2.argon2id,
                memoryCost: 19456,
                timeCost: 2,
                parallelism: 1
            }
        );

        const now = new Date();

        assertSafeTestDatabase();

        await db.collection("users").insertOne({
            email: user.email,
            passwordHash,
            role: "ADMIN",
            profile: {
                firstName: user.profile.firstName,
                lastName: user.profile.lastName,
                phone: user.profile.phone
            },
            isActive: true,
            createdAt: now,
            updatedAt: now
        });

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.user.role, "ADMIN");
    });

    test("Should normalize the email address during login", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: `  ${user.email.toUpperCase()}  `,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        assert.equal(
            response.body.data.user.email,
            user.email
        );
    });

    test("Should not expose password information during login", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        assert.equal(
            Object.hasOwn(response.body.data.user, "passwordHash"),
            false
        );

        assert.equal(
            Object.hasOwn(response.body.data.user, "password"),
            false
        );

        assert.ok(!response.text.includes(user.password));
        assert.ok(!response.text.includes("$argon2id$"));
    });

    test("Should reject an incorrect password", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: "WrongPassword123!"
        });

        assertAuthenticationError(response);
    });

    test("Should reject an unknown email address", async () => {
        const user = createTestUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assertAuthenticationError(response);
    });

    test("Should reject an inactive account", async () => {
        const user = await createRegisteredUser();

        assertSafeTestDatabase();

        const result = await db.collection("users").updateOne(
            { email: user.email },
            {
                $set: {
                    isActive: false,
                    updatedAt: new Date()
                }
            }
        );

        assert.equal(result.modifiedCount, 1);

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assertAuthenticationError(response);
    });

    test("Should reject an invalid email address during login", async () => {
        const response = await loginUser({
            email: "invalid-email",
            password: TEST_PASSWORD
        });

        assertValidationError(
            response,
            "Invalid email address"
        );
    });

    test("Should reject an empty password", async () => {
        const user = createTestUser();

        const response = await loginUser({
            email: user.email,
            password: ""
        });

        assertValidationError(
            response,
            "Invalid password"
        );
    });

    test("Should reject missing login fields", async () => {
        const response = await loginUser({});

        assertValidationError(
            response,
            "Invalid email address",
            "email"
        );

        assertValidationError(
            response,
            "Invalid password",
            "password"
        );
    });

    test("Should reject NoSQL injection attempts", async () => {
        const response = await loginUser({
            email: { $ne: null },
            password: { $ne: null }
        });

        assertValidationError(
            response,
            "Invalid email address"
        );

        assertValidationError(
            response,
            "Invalid password"
        );
    });

    test("Should prevent role manipulation during login", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password,
            role: "ADMIN"
        });

        assert.equal(response.statusCode, 200);

        assert.equal(
            response.body.data.user.role,
            "CLIENT"
        );

        const storedUser = await db.collection("users").findOne({
            email: user.email
        });

        assert.ok(storedUser);
        assert.equal(storedUser.role, "CLIENT");
    });

    test("Should return consistent authentication error responses", async () => {
        const activeUser = await createRegisteredUser();
        const inactiveUser = await createRegisteredUser();
        const unknownUser = createTestUser();

        assertSafeTestDatabase();

        const result = await db.collection("users").updateOne(
            { email: inactiveUser.email },
            {
                $set: {
                    isActive: false,
                    updatedAt: new Date()
                }
            }
        );

        assert.equal(result.modifiedCount, 1);

        const wrongPasswordResponse = await loginUser({
            email: activeUser.email,
            password: "WrongPassword123!"
        });

        const unknownEmailResponse = await loginUser({
            email: unknownUser.email,
            password: unknownUser.password
        });

        const inactiveAccountResponse = await loginUser({
            email: inactiveUser.email,
            password: inactiveUser.password
        });

        assertAuthenticationError(wrongPasswordResponse);
        assertAuthenticationError(unknownEmailResponse);
        assertAuthenticationError(inactiveAccountResponse);

        assert.deepEqual(
            wrongPasswordResponse.body,
            unknownEmailResponse.body
        );

        assert.deepEqual(
            wrongPasswordResponse.body,
            inactiveAccountResponse.body
        );
    });

    test("Should reject a password exceeding 128 characters", async () => {
        const user = createTestUser();

        const response = await loginUser({
            email: user.email,
            password: "a".repeat(129)
        });

        assertValidationError(
            response,
            "Invalid password"
        );
    });

});

describe("Authentication - JWT Access Token", () => {

    test("Should return an access token after successful login", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);
        assert.equal(typeof response.body.data.accessToken, "string");
        assert.equal(response.body.data.accessToken.split(".").length, 3);
    });

    test("Should return a valid signed access token", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        const payload = verifyAccessToken(
            response.body.data.accessToken
        );

        assert.equal(payload.sub, response.body.data.user._id);
        assert.equal(payload.role, "CLIENT");
    });

    test("Should include the real MongoDB user ID in the token", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        const storedUser = await db.collection("users").findOne({
            email: user.email
        });

        assert.ok(storedUser);

        const payload = verifyAccessToken(
            response.body.data.accessToken
        );

        assert.equal(
            payload.sub,
            storedUser._id.toHexString()
        );
    });

    test("Should return a token valid for 15 minutes", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        const payload = verifyAccessToken(
            response.body.data.accessToken
        );

        assert.ok(Number.isInteger(payload.iat));
        assert.ok(Number.isInteger(payload.exp));
        assert.equal(payload.exp - payload.iat, 900);
    });

    test("Should generate a token using HS256", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        const decoded = jwt.decode(
            response.body.data.accessToken,
            { complete: true }
        );

        assert.equal(decoded.header.alg, "HS256");
        assert.equal(decoded.header.typ, "JWT");
    });

    test("Should include the correct PROVIDER role in the token", async () => {
        const user = await createRegisteredUser({
            role: "PROVIDER"
        });

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        const payload = verifyAccessToken(
            response.body.data.accessToken
        );

        assert.equal(payload.role, "PROVIDER");
        assert.equal(payload.role, response.body.data.user.role);
    });

    test("Should prevent role manipulation in the access token", async () => {
        const user = await createRegisteredUser({
            role: "CLIENT"
        });

        const response = await loginUser({
            email: user.email,
            password: user.password,
            role: "ADMIN"
        });

        assert.equal(response.statusCode, 200);

        const payload = verifyAccessToken(
            response.body.data.accessToken
        );

        assert.equal(payload.role, "CLIENT");
        assert.equal(response.body.data.user.role, "CLIENT");
    });

    test("Should not include sensitive information in the token", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assert.equal(response.statusCode, 200);

        const payload = verifyAccessToken(
            response.body.data.accessToken
        );

        assert.deepEqual(
            Object.keys(payload).sort(),
            ["exp", "iat", "role", "sub"]
        );
    });

    test("Should not issue an access token for invalid credentials", async () => {
        const user = await createRegisteredUser();

        const response = await loginUser({
            email: user.email,
            password: "WrongPassword123!"
        });

        assertAuthenticationError(response);

        assert.equal(
            Object.hasOwn(response.body.data || {}, "accessToken"),
            false
        );
    });

    test("Should not issue an access token for an inactive account", async () => {
        const user = await createRegisteredUser();

        assertSafeTestDatabase();

        const result = await db.collection("users").updateOne(
            { email: user.email },
            {
                $set: {
                    isActive: false,
                    updatedAt: new Date()
                }
            }
        );

        assert.equal(result.modifiedCount, 1);

        const response = await loginUser({
            email: user.email,
            password: user.password
        });

        assertAuthenticationError(response);

        assert.equal(
            Object.hasOwn(response.body.data || {}, "accessToken"),
            false
        );
    });
});
