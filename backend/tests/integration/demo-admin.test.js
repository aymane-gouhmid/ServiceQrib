const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { MongoClient, ObjectId } = require("mongodb");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const request = require("supertest");
const { PassThrough, Writable } = require("node:stream");
const { createTestAdmin, deactivateTestAdmin, marker, secret } = require("../../scripts/demo-admin");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.AUTH_ALLOWED_ORIGIN = "http://localhost:3000";
const { connectDB, closeDB } = require("../../src/config/database");
const app = require("../../src/app");
const email = `${randomUUID()}@demo-test.invalid`;
const password = randomBytes(24).toString("hex");
const seedId = new ObjectId();
let db, client;

before(async () => {
    assert.equal(process.env.MONGODB_DB_NAME, "local_services_integration_test");
    client = new MongoClient(process.env.MONGODB_URI); await client.connect(); db = await connectDB();
});
after(async () => {
    try {
        if (db) {
            const user = await db.collection("users").findOne({ email, demoAdmin: marker });
            if (user) await db.collection("refresh_tokens").deleteMany({ userId: user._id });
            await db.collection("users").deleteMany({ $or: [{ email, demoAdmin: marker }, { _id: seedId }] });
        }
    } finally { await closeDB(); if (client) await client.close(); }
});

test("demo admin creation is distinct, authenticated and deactivation revokes sessions", async () => {
    const now = new Date();
    await db.collection("users").insertOne({ _id: seedId, email: `seed-${email}`, passwordHash: "!SEED_ACCOUNT_DISABLED!",
        role: "ADMIN", profile: { firstName: "Seed", lastName: "Admin" }, isActive: true, createdAt: now, updatedAt: now });
    await assert.rejects(createTestAdmin(client, `seed-${email}`, password), /already exists/);
    await assert.rejects(deactivateTestAdmin(client, `seed-${email}`, password), /Account unavailable/);
    await assert.rejects(createTestAdmin(client, email, "short"), /Invalid credentials/);
    assert.equal((await db.collection("users").findOne({ _id: seedId })).passwordHash, "!SEED_ACCOUNT_DISABLED!");
    await createTestAdmin(client, email, password);
    await assert.rejects(createTestAdmin(client, email, password), /already exists/);
    const stored = await db.collection("users").findOne({ email });
    assert.equal(stored.demoAdmin, marker); assert.equal(stored.role, "ADMIN");
    assert.notEqual(stored.passwordHash, password); assert.match(stored.passwordHash, /^\$argon2id\$/);
    const login = await request(app).post("/api/auth/login").send({ email, password });
    assert.equal(login.statusCode, 200);
    const token = login.body.data.accessToken;
    assert.equal((await request(app).get("/api/admin/dataset").set("Authorization", `Bearer ${token}`)).statusCode, 200);
    await assert.rejects(deactivateTestAdmin(client, email, "not-the-correct-password"), /credentials invalid/);
    assert.equal((await db.collection("users").findOne({ email })).isActive, true);
    await deactivateTestAdmin(client, email, password);
    assert.equal((await db.collection("users").findOne({ email })).isActive, false);
    assert.equal(await db.collection("refresh_tokens").countDocuments({ userId: stored._id, revokedAt: null }), 0);
    assert.equal((await request(app).get("/api/admin/dataset").set("Authorization", `Bearer ${token}`)).statusCode, 401);
    assert.equal((await request(app).post("/api/auth/login").send({ email, password })).statusCode, 401);
    assert.equal((await db.collection("users").findOne({ _id: seedId })).isActive, true);
});

test("public ADMIN registration and non-interactive development tool are refused", async () => {
    const response = await request(app).post("/api/auth/register").send({ email, password, role: "ADMIN", profile: { firstName: "Demo", lastName: "Admin" } });
    assert.equal(response.statusCode, 400);
    const result = spawnSync(process.execPath, [path.resolve(__dirname, "../../scripts/demo-admin.js"), "--create", "--allow-development", "--confirm-database=local_services"], {
        env: { ...process.env, NODE_ENV: "development", MONGODB_DB_NAME: "local_services" }, encoding: "utf8", input: ""
    });
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stderr, new RegExp(password));
});

test("interactive secret entry hides input and restores terminal mode", async () => {
    const input = new PassThrough(); input.isTTY = true;
    const modes = []; input.setRawMode = value => modes.push(value);
    let outputText = "";
    const output = new Writable({ write(chunk, _encoding, done) { outputText += chunk.toString(); done(); } });
    output.isTTY = true;
    const pending = secret("Prompt: ", input, output);
    input.write("private-value\r");
    assert.equal(await pending, "private-value");
    assert.equal(outputText, "Prompt: \n");
    assert.deepEqual(modes, [true, false]);
});
