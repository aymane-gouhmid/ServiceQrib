const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { ObjectId } = require("mongodb");
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
const app = require("../../src/app");
const { connectDB, closeDB } = require("../../src/config/database");
const { generateAccessToken } = require("../../src/services/token.service");
const ids = Array.from({ length: 4 }, () => new ObjectId());
const profileId = new ObjectId(), professionId = new ObjectId();
const roles = ["CLIENT", "CLIENT", "PROVIDER", "PROVIDER"];
let db, tokens;
const auth = i => `Bearer ${tokens[i]}`;

before(async () => {
    db = await connectDB();
    assert.equal(db.databaseName, "local_services_integration_test");
    const now = new Date();
    await db.collection("users").insertMany(ids.map((id, i) => ({
        _id: id, email: `${randomUUID()}@personal-test.invalid`, passwordHash: "test-hash", role: roles[i],
        profile: { firstName: "Test", lastName: "User", phone: "+212600000101" }, isActive: true, createdAt: now, updatedAt: now
    })));
    await db.collection("professions").insertOne({ _id: professionId, name: `Personnel ${randomUUID()}`, slug: `personal-${randomUUID()}`, isActive: true, createdAt: now });
    await db.collection("providers").insertOne({ _id: profileId, userId: ids[2], fullName: "Test Provider", profession: { id: professionId, name: "Personnel" }, description: "Test", contact: { phone: "+212600000101" }, location: { type: "Point", coordinates: [0, 0] }, rating: { average: null, count: 0 }, availability: { status: "available", updatedAt: now }, isPublished: false, createdAt: now, updatedAt: now });
    await db.collection("reviews").insertMany(["pending", "rejected"].map((status, i) => ({ _id: new ObjectId(), providerId: i === 0 ? profileId : new ObjectId(), clientId: ids[0], score: i + 3, comment: status, status, createdAt: now, updatedAt: now })));
    await db.collection("reviews").insertOne({ _id: new ObjectId(), providerId: profileId, clientId: ids[1], score: 5, comment: "private other", status: "pending", createdAt: now, updatedAt: now });
    tokens = ids.map((id, i) => generateAccessToken({ _id: id, role: roles[i] }));
});

after(async () => {
    try {
        if (db) {
            assert.equal(db.databaseName, "local_services_integration_test");
            await db.collection("reviews").deleteMany({ clientId: { $in: ids } });
            await db.collection("providers").deleteOne({ _id: profileId });
            await db.collection("professions").deleteOne({ _id: professionId });
            await db.collection("users").deleteMany({ _id: { $in: ids } });
        }
    } finally { await closeDB(); }
});

test("personal account updates are authenticated, strict and preserve other fields", async () => {
    assert.equal((await request(app).patch("/api/users/me").send({ profile: { firstName: "Alice" } })).statusCode, 401);
    for (const body of [{ role: "ADMIN" }, { email: "x@y.com" }, { profile: { firstName: "A" } }, { profile: { role: "ADMIN" } }, { profile: {} }, { profile: { phone: "wrong" } }]) {
        assert.equal((await request(app).patch("/api/users/me").set("Authorization", auth(0)).send(body)).statusCode, 400);
    }
    const response = await request(app).patch("/api/users/me").set("Authorization", auth(0)).send({ profile: { firstName: " Alice " } });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.data.user.profile, { firstName: "Alice", lastName: "User", phone: "+212600000101" });
    assert.equal(response.body.data.user.role, "CLIENT");
    assert.equal(JSON.stringify(response.body).includes("passwordHash"), false);
});

test("a provider can retrieve only their own unpublished profile", async () => {
    assert.equal((await request(app).get("/api/providers/me")).statusCode, 401);
    assert.equal((await request(app).get("/api/providers/me").set("Authorization", auth(0))).statusCode, 403);
    assert.equal((await request(app).get("/api/providers/me").set("Authorization", auth(3))).statusCode, 404);
    const response = await request(app).get("/api/providers/me").set("Authorization", auth(2));
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data._id, profileId.toHexString());
    assert.equal(response.body.data.isPublished, false);
    assert.equal((await request(app).get(`/api/providers/${profileId}`)).statusCode, 404);
});

test("personal reviews are private, paginated and include real statuses", async () => {
    assert.equal((await request(app).get("/api/users/me/reviews")).statusCode, 401);
    assert.equal((await request(app).get("/api/users/me/reviews").set("Authorization", auth(2))).statusCode, 403);
    assert.equal((await request(app).get("/api/users/me/reviews?page=1&page=2").set("Authorization", auth(0))).statusCode, 400);
    const all = [];
    for (const page of [1, 2]) {
        const response = await request(app).get(`/api/users/me/reviews?page=${page}&limit=1`).set("Authorization", auth(0));
        assert.equal(response.statusCode, 200);
        assert.equal(response.body.pagination.total, 2);
        all.push(response.body.data[0]);
    }
    assert.deepEqual(all.map(item => item.status).sort(), ["pending", "rejected"]);
    assert.equal(all.find(item => item.providerId === profileId.toHexString()).provider.fullName, "Test Provider");
    assert.equal(new Set(all.map(item => item._id)).size, 2);
    assert.equal(JSON.stringify(all).includes("private other"), false);
});
