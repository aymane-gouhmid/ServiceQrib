const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { MongoClient } = require("mongodb");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const request = require("supertest");
const { addKhouribga, captureBaseline, expectedBaseline, verifyFixtures, id, databaseName, uri } = require("../../../database/scripts/seed-khouribga");
const { center } = require("../../../database/data/khouribga");
const { demoQueries, runDemo } = require("../../../database/scripts/demo-nosql-readonly");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = uri;
process.env.MONGODB_DB_NAME = databaseName;
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
const app = require("../../src/app");
const { connectDB, closeDB } = require("../../src/config/database");
const userIds = Array.from({ length: 20 }, (_, index) => id("user", index));
const providerIds = Array.from({ length: 20 }, (_, index) => id("provider", index));
let client, db, ownFixtures = false, baselineProviders, baseline;

before(async () => {
    assert.equal(databaseName, "local_services_integration_test");
    assert.equal(uri, "mongodb://127.0.0.1:27017");
    client = new MongoClient(uri);
    await client.connect();
    db = client.db(databaseName);
    await connectDB();
    assert.equal(await db.collection("users").countDocuments({ _id: { $in: userIds } }), 0);
    assert.equal(await db.collection("providers").countDocuments({ _id: { $in: providerIds } }), 0);
    baselineProviders = await db.collection("providers").find({}).sort({ _id: 1 }).toArray();
    baseline = await captureBaseline(db);
    assert.equal(await addKhouribga(client), 20);
    ownFixtures = true;
});
after(async () => {
    try {
        if (ownFixtures) {
            assert.equal(db.databaseName, "local_services_integration_test");
            await db.collection("providers").deleteMany({ _id: { $in: providerIds }, userId: { $in: userIds } });
            await db.collection("users").deleteMany({ _id: { $in: userIds }, email: /^khouribga\.provider\d\d@serviceqrib\.test$/ });
        }
    } finally { await closeDB(); if (client) await client.close(); }
});

test("addition is idempotent and leaves existing fixture documents unchanged", async () => {
    const before = await db.collection("providers").find({ _id: { $in: providerIds } }).sort({ _id: 1 }).toArray();
    assert.equal(await addKhouribga(client), 0);
    assert.deepEqual(await db.collection("providers").find({ _id: { $in: providerIds } }).sort({ _id: 1 }).toArray(), before);
    assert.equal(before.length, 20);
    assert.deepEqual(await captureBaseline(db), baseline);
    assert.deepEqual(await db.collection("providers").find({ _id: { $nin: providerIds } }).sort({ _id: 1 }).toArray(), baselineProviders);
    const distribution = new Map();
    for (const provider of before) {
        distribution.set(provider.profession.id.toString(), (distribution.get(provider.profession.id.toString()) || 0) + 1);
        assert.deepEqual(provider.rating, { average: null, count: 0 });
        assert.equal(provider.address.city, "Khouribga");
    }
    assert.equal(distribution.size, 10);
    assert.ok([...distribution.values()].every(count => count === 2));
});

test("fixture checks reject modified and contradictory fields without overwriting them", async () => {
    assert.equal((await verifyFixtures(db)).present, 20);
    const col = db.collection("providers"), original = await col.findOne({ _id: providerIds[0] });
    const cases = [
        ["provider.location", { "location.coordinates": [0, 0] }],
        ["provider.isPublished", { isPublished: false }],
        ["provider.availability.status", { "availability.status": "busy" }],
        ["provider.profession", { "profession.name": "Contradiction" }],
        ["provider.userId", { userId: userIds[1] }]
    ];
    for (const [field, change] of cases) {
        // userId is unique; use an unrelated ObjectId for a contradictory reference.
        if (field === "provider.userId") change.userId = new (require("mongodb").ObjectId)();
        try {
            await col.updateOne({ _id: original._id }, { $set: change });
            const altered = await col.findOne({ _id: original._id });
            await assert.rejects(verifyFixtures(db), error => error.message.includes(field));
            await assert.rejects(addKhouribga(client), error => error.message.includes(field));
            assert.deepEqual(await col.findOne({ _id: original._id }), altered);
        } finally { await col.replaceOne({ _id: original._id }, original); }
    }
});

test("fixture checks reject partial pairs and partial sets", async () => {
    const col = db.collection("providers"), original = await col.findOne({ _id: providerIds[0] });
    try {
        await col.deleteOne({ _id: original._id });
        await assert.rejects(verifyFixtures(db), /Partial fixture 1: missing provider/);
        await assert.rejects(addKhouribga(client), /Partial fixture 1: missing provider/);
        assert.equal(await col.findOne({ _id: original._id }), null);
    } finally { await col.insertOne(original); }
    const users = db.collection("users"), user = await users.findOne({ _id: userIds[0] });
    try {
        await col.deleteOne({ _id: original._id }); await users.deleteOne({ _id: user._id });
        await assert.rejects(verifyFixtures(db), /Partial fixture set: 19 of 20 pairs/);
    } finally { await users.insertOne(user); await col.insertOne(original); }
});

test("an internally consistent published review can make strict installation verification fail", async () => {
    assert.equal(db.databaseName, "local_services_integration_test");
    const { ObjectId } = require("mongodb");
    const reviewId = new ObjectId();
    const provider = await db.collection("providers").findOne({ _id: providerIds[0] });
    const customer = await db.collection("users").findOne({ role: "CLIENT" });
    assert.ok(provider && customer);
    const now = new Date();
    let inserted = false;
    try {
        await db.collection("reviews").insertOne({ _id: reviewId, providerId: provider._id, clientId: customer._id,
            score: 5, comment: "Avis de test", status: "published", createdAt: now, updatedAt: now });
        inserted = true;
        await db.collection("providers").updateOne({ _id: provider._id }, { $set: { rating: { average: 5, count: 1 } } });
        const totals = await db.collection("reviews").aggregate([
            { $match: { providerId: provider._id, status: "published" } },
            { $group: { _id: null, average: { $avg: "$score" }, count: { $sum: 1 } } }
        ]).toArray();
        assert.equal(totals[0].average, 5);
        assert.equal(totals[0].count, 1);
        await assert.rejects(verifyFixtures(db), /provider.rating/);
        await assert.rejects(addKhouribga(client), /provider.rating/);
        assert.deepEqual((await db.collection("providers").findOne({ _id: provider._id })).rating, { average: 5, count: 1 });
    } finally {
        if (inserted) await db.collection("reviews").deleteOne({ _id: reviewId });
        await db.collection("providers").updateOne({ _id: provider._id }, { $set: { rating: provider.rating } });
    }
});

test("script refuses unconfirmed development before connecting", () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, "../../../database/scripts/seed-khouribga.js"), "--confirm-test-khouribga"], {
        env: { ...process.env, NODE_ENV: "development", MONGODB_DB_NAME: "local_services" }, encoding: "utf8"
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Refusing unconfirmed/);
});

test("isolated delivery database requires separate confirmation before connecting", () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, "../../../database/scripts/seed-khouribga.js"), "--confirm-test-khouribga"], {
        env: { ...process.env, NODE_ENV: "test", MONGODB_DB_NAME: "serviceqrib_final_delivery_test" }, encoding: "utf8"
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Refusing unconfirmed/);
});

test("custom baseline requires confirmation and all three valid fingerprints", () => {
    const values = ["documents", "indexes", "options"].map((name, index) => `--baseline-${name}-sha256=${String(index + 1).repeat(64)}`);
    assert.throws(() => expectedBaseline(values), /Custom baseline requires/);
    assert.throws(() => expectedBaseline(["--confirm-custom-baseline", values[0]]), /Custom baseline requires/);
    assert.throws(() => expectedBaseline(["--confirm-custom-baseline", ...values, values[0]]), /Duplicate/);
    assert.deepEqual(expectedBaseline(["--confirm-custom-baseline", ...values]), {
        documents: "1".repeat(64), indexes: "2".repeat(64), options: "3".repeat(64)
    });
});

test("explicit test command is idempotent", () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, "../../../database/scripts/seed-khouribga.js"), "--confirm-test-khouribga"], {
        env: process.env, encoding: "utf8"
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /inserted: 0/);
});

test("geospatial API returns actual fixtures at four radii around the faculty", async () => {
    const expected = new Set(providerIds.map(value => value.toString()));
    for (const [radius, count] of [[1000, 2], [3000, 9], [5000, 18], [10000, 20]]) {
        const response = await request(app).get(`/api/providers/nearby?latitude=${center.latitude}&longitude=${center.longitude}&radius=${radius}&limit=100`);
        assert.equal(response.statusCode, 200);
        const items = response.body.data.filter(item => expected.has(item._id));
        assert.equal(items.length, count);
        assert.ok(items.every(item => item.distanceMeters <= radius));
    }
});

test("read-only demo compares geoWithin with near and geoNear for four radii", async () => {
    const ids = { $in: providerIds };
    for (const [radius, count] of [[1000, 2], [3000, 9], [5000, 18], [10000, 20]]) {
        const q = demoQueries([center.longitude, center.latitude], radius);
        const near = await db.collection("providers").find({ ...q.near, _id: ids }, { projection: { _id: 1 } }).toArray();
        const within = await db.collection("providers").find({ ...q.within, _id: ids }, { projection: { _id: 1 } }).toArray();
        q.geoNear[0].$geoNear.query._id = ids;
        const geo = await db.collection("providers").aggregate(q.geoNear).toArray();
        const sortedIds = rows => rows.map(item => item._id.toString()).sort();
        assert.equal(near.length, count);
        assert.deepEqual(sortedIds(within), sortedIds(near));
        assert.deepEqual(sortedIds(geo), sortedIds(near));
        assert.ok(geo.every(row => row.distanceMeters <= radius));
    }
});

test("read-only demo rejects invalid coordinates, database and host before queries", () => {
    assert.throws(() => demoQueries([181, 0], 1000), /invalides/);
    assert.throws(() => demoQueries([0, 0], 0), /invalides/);
    assert.throws(() => runDemo({ getName: () => "other" }), /Base refusée/);
    assert.throws(() => runDemo({ getName: () => "local_services", getMongo: () => ({ getURI: () => "mongodb://example.com:27017/" }) }), /Serveur refusé/);
});
