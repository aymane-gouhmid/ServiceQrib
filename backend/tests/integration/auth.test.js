const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const request = require("supertest");
const argon2 = require("argon2");

const ROOT_DIR = path.resolve(__dirname, "../../..");

const MONGODB_URI = "mongodb://127.0.0.1:27017";
const TEST_DB_NAME = "local_services_integration_test";

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = MONGODB_URI;
process.env.MONGODB_DB_NAME = TEST_DB_NAME;

const app = require("../../src/app");

const {
    connectDB,
    closeDB
} = require("../../src/config/database");

const REGISTER_URL = "/api/auth/register";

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
        firstName: "Test",
        lastName: "User",
        phone: "+212600000000",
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

function assertValidationError(response, message) {
    assert.equal(response.statusCode, 400);

    assert.equal(response.body.success, false);

    assert.equal(
        response.body.message,
        "Validation failed"
    );

    assert.ok(
        Array.isArray(response.body.details)
    );

    assert.ok(
        response.body.details.includes(message)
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
        assert.equal(response.body.success, true);

        assert.equal(
            response.body.message,
            "User registered successfully"
        );

        assert.equal(
            response.body.data.email,
            user.email
        );

        assert.equal(
            response.body.data.role,
            "CLIENT"
        );
    });

    test("Should register a PROVIDER successfully", async () => {
        const user = createTestUser({
            role: "PROVIDER"
        });

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);
        assert.equal(response.body.success, true);

        assert.equal(
            response.body.data.role,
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
            response.body.data._id
        );

        assert.equal(storedUser.email, user.email);
        assert.equal(storedUser.role, user.role);
        assert.equal(storedUser.isActive, true);

        assert.deepEqual(storedUser.profile, {
            firstName: user.firstName,
            lastName: user.lastName,
            phone: user.phone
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
            Object.hasOwn(response.body.data, "passwordHash"),
            false
        );

        assert.equal(
            Object.hasOwn(response.body.data, "password"),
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
            response.body.data.email,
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
        assert.equal(secondResponse.body.success, false);

        assert.equal(
            secondResponse.body.message,
            "Email already registered"
        );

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

        assert.equal(response.statusCode, 400);
        assert.equal(response.body.success, false);

        assert.deepEqual(response.body.details, [
            "Invalid email address",
            "Password must contain between 8 and 128 characters",
            "Invalid first name",
            "Invalid last name",
            "Invalid role"
        ]);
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
            phone: "invalid-phone"
        });

        const response = await registerUser(user);

        assertValidationError(
            response,
            "Invalid phone number"
        );
    });

    test("Should prevent manipulation of isActive", async () => {
        const user = createTestUser({
            isActive: false
        });

        const response = await registerUser(user);

        assert.equal(response.statusCode, 201);

        assert.equal(
            response.body.data.isActive,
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
});