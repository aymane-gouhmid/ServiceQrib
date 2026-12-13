const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { ObjectId, Collection } = require("mongodb");
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
const app = require("../../src/app");
const { connectDB, closeDB } = require("../../src/config/database");
const { generateAccessToken } = require("../../src/services/token.service");
const users = Array.from({ length: 6 }, () => new ObjectId());
const providerId = new ObjectId();
const professionId = new ObjectId();
const roles = ["PROVIDER", "CLIENT", "CLIENT", "CLIENT", "ADMIN", "PROVIDER"];
const reviews = [];
let db;
let tokens;

function assertSafe() {
    assert.equal(process.env.MONGODB_URI, "mongodb://127.0.0.1:27017");
    assert.equal(process.env.MONGODB_DB_NAME, "local_services_integration_test");
    if (db) assert.equal(db.databaseName, "local_services_integration_test");
}
const auth = index => `Bearer ${tokens[index]}`;

before(async () => {
    assertSafe();
    db = await connectDB();
    assertSafe();
    const now = new Date();
    await db.collection("users").insertMany(users.map((value, index) => ({
        _id: value, email: `${randomUUID()}@reviews-test.invalid`, passwordHash: "test-hash",
        role: roles[index], profile: { firstName: "Review", lastName: "Test" },
        isActive: true, createdAt: now, updatedAt: now
    })));
    await db.collection("professions").insertOne({ _id: professionId, name: "Review Test", slug: `reviews-${randomUUID()}`, isActive: true, createdAt: now });
    await db.collection("providers").insertOne({
        _id: providerId, userId: users[0], fullName: "Review Provider",
        profession: { id: professionId, name: "Review Test" }, description: "Test",
        contact: { phone: "+212600000101" }, location: { type: "Point", coordinates: [0, 0] },
        rating: { average: null, count: 0 }, availability: { status: "available", updatedAt: now },
        isPublished: true, createdAt: now, updatedAt: now
    });
    tokens = users.map((value, index) => generateAccessToken({ _id: value, role: roles[index] }));
});

after(async () => {
    try {
        if (db) {
            assertSafe();
            await db.collection("reviews").deleteMany({ providerId });
            await db.collection("providers").deleteOne({ _id: providerId });
            await db.collection("users").deleteMany({ _id: { $in: users } });
            await db.collection("professions").deleteOne({ _id: professionId });
        }
    } finally { await closeDB(); }
});

test("review creation is restricted, validated and uniquely owned", async () => {
    const path = `/api/providers/${providerId}/reviews`;
    assert.equal((await request(app).post(path).send({ score: 5, comment: "ok" })).statusCode, 401);
    assert.equal((await request(app).post(path).set("Authorization", auth(0)).send({ score: 5, comment: "ok" })).statusCode, 403);
    assert.equal((await request(app).post(path).set("Authorization", auth(4)).send({ score: 5, comment: "ok" })).statusCode, 403);
    for (const body of [{ score: 5.5, comment: "x" }, { score: 0, comment: "x" }, { score: 5, comment: " " }, { score: 5, comment: "x", status: "published" }]) {
        assert.equal((await request(app).post(path).set("Authorization", auth(1)).send(body)).statusCode, 400);
    }
    assert.equal((await request(app).post(`/api/providers/${new ObjectId()}/reviews`).set("Authorization", auth(1)).send({ score: 5, comment: "x" })).statusCode, 404);
    const responses = await Promise.all([
        request(app).post(path).set("Authorization", auth(1)).send({ score: 4, comment: "Good" }),
        request(app).post(path).set("Authorization", auth(1)).send({ score: 4, comment: "Good" })
    ]);
    assert.deepEqual(responses.map(value => value.statusCode).sort(), [201, 409]);
    const created = responses.find(value => value.statusCode === 201).body.data;
    assert.equal(created.status, "pending");
    assert.equal(created.clientId, users[1].toHexString());
    reviews.push(created._id);
    for (const [index, score] of [[2, 5], [3, 4]]) {
        const response = await request(app).post(path).set("Authorization", auth(index)).send({ score, comment: "Test review" });
        assert.equal(response.statusCode, 201);
        reviews.push(response.body.data._id);
    }
    const publicList = await request(app).get(path);
    assert.equal(publicList.statusCode, 200);
    assert.equal(publicList.body.pagination.total, 0);
});

test("concurrent moderation maintains exact published rating and public visibility", async () => {
    assert.equal((await request(app).get("/api/admin/reviews").set("Authorization", auth(1))).statusCode, 403);
    const responses = await Promise.all(reviews.map(review =>
        request(app).patch(`/api/admin/reviews/${review}/moderation`).set("Authorization", auth(4)).send({ status: "published" })
    ));
    assert.ok(responses.every(response => response.statusCode === 200));
    let provider = await db.collection("providers").findOne({ _id: providerId });
    assert.deepEqual(provider.rating, { average: 4.33, count: 3 });
    const revision = provider.reviewRevision;
    assert.equal((await request(app).patch(`/api/admin/reviews/${reviews[0]}/moderation`).set("Authorization", auth(4)).send({ status: "published" })).statusCode, 200);
    provider = await db.collection("providers").findOne({ _id: providerId });
    assert.equal(provider.reviewRevision, revision);
    assert.deepEqual(provider.rating, { average: 4.33, count: 3 });
    const nearby = await request(app).get(`/api/providers/nearby?longitude=0&latitude=0&radius=1000&professionId=${professionId}&minRating=4`);
    assert.equal(nearby.statusCode, 200);
    assert.equal(nearby.body.pagination.total, 1);
    assert.equal(nearby.body.data[0]._id, providerId.toHexString());
    const list = await request(app).get(`/api/providers/${providerId}/reviews?limit=2`);
    assert.equal(list.statusCode, 200);
    assert.equal(list.body.pagination.total, 3);
    assert.equal(list.body.data.length, 2);
    assert.ok(list.body.data.every(review => !Object.hasOwn(review, "clientId")));
    assert.equal((await request(app).patch(`/api/admin/reviews/${reviews[0]}/moderation`).set("Authorization", auth(4)).send({ status: "pending" })).statusCode, 400);
    assert.equal((await request(app).patch(`/api/admin/reviews/${reviews[0]}/moderation`).set("Authorization", auth(4)).send({ status: "rejected" })).statusCode, 200);
    provider = await db.collection("providers").findOne({ _id: providerId });
    assert.deepEqual(provider.rating, { average: 4.5, count: 2 });
});

test("moderation rolls back when rating update fails", async () => {
    const updateOne = Collection.prototype.updateOne;
    Collection.prototype.updateOne = function (filter, update, options) {
        if (this.collectionName === "providers" && update.$set?.rating) throw new Error("Simulated rating failure");
        return updateOne.call(this, filter, update, options);
    };
    try {
        const response = await request(app).patch(`/api/admin/reviews/${reviews[0]}/moderation`).set("Authorization", auth(4)).send({ status: "published" });
        assert.equal(response.statusCode, 500);
    } finally { Collection.prototype.updateOne = updateOne; }
    const stored = await db.collection("reviews").findOne({ _id: new ObjectId(reviews[0]) });
    const provider = await db.collection("providers").findOne({ _id: providerId });
    assert.equal(stored.status, "rejected");
    assert.deepEqual(provider.rating, { average: 4.5, count: 2 });
});

test("review deletion enforces ownership and resets rating after final published review", async () => {
    assert.equal((await request(app).delete(`/api/reviews/${reviews[1]}`).set("Authorization", auth(1))).statusCode, 403);
    assert.equal((await request(app).delete(`/api/reviews/${reviews[1]}`).set("Authorization", auth(2))).statusCode, 204);
    assert.equal((await request(app).delete(`/api/admin/reviews/${reviews[2]}`).set("Authorization", auth(4))).statusCode, 204);
    const provider = await db.collection("providers").findOne({ _id: providerId });
    assert.deepEqual(provider.rating, { average: null, count: 0 });
    const nearby = await request(app).get(`/api/providers/nearby?longitude=0&latitude=0&radius=1000&professionId=${professionId}&minRating=4`);
    assert.equal(nearby.body.pagination.total, 0);
});

test("review visibility follows provider publication and owner account", async () => {
    const path = `/api/providers/${providerId}/reviews`;
    await db.collection("providers").updateOne({ _id: providerId }, { $set: { isPublished: false } });
    try {
        assert.equal((await request(app).get(path)).statusCode, 404);
        assert.equal((await request(app).post(path).set("Authorization", auth(2)).send({ score: 5, comment: "Test" })).statusCode, 404);
    } finally {
        await db.collection("providers").updateOne({ _id: providerId }, { $set: { isPublished: true } });
    }
    await db.collection("users").updateOne({ _id: users[0] }, { $set: { isActive: false } });
    try {
        assert.equal((await request(app).get(path)).statusCode, 404);
        assert.equal((await request(app).post(path).set("Authorization", auth(2)).send({ score: 5, comment: "Test" })).statusCode, 404);
    } finally {
        await db.collection("users").updateOne({ _id: users[0] }, { $set: { isActive: true } });
    }
    const adminList = await request(app).get(`/api/admin/reviews?providerId=${providerId}&status=rejected`).set("Authorization", auth(4));
    assert.equal(adminList.statusCode, 200);
    assert.equal(adminList.body.pagination.total, 1);
});
