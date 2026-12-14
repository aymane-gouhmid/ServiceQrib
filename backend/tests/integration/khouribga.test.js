const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { MongoClient } = require("mongodb");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const request = require("supertest");
const { addKhouribga, captureBaseline, expectedBaseline, id, databaseName, uri } = require("../../../database/scripts/seed-khouribga");
const { center } = require("../../../database/data/khouribga");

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

test("script refuses unconfirmed development before connecting", () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, "../../../database/scripts/seed-khouribga.js"), "--confirm-test-khouribga"], {
        env: { ...process.env, NODE_ENV: "development", MONGODB_DB_NAME: "local_services" }, encoding: "utf8"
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
    for (const [radius, count] of [[1000, 2], [3000, 6], [5000, 10], [10000, 20]]) {
        const response = await request(app).get(`/api/providers/nearby?latitude=${center.latitude}&longitude=${center.longitude}&radius=${radius}&limit=100`);
        assert.equal(response.statusCode, 200);
        const items = response.body.data.filter(item => expected.has(item._id));
        assert.equal(items.length, count);
        assert.ok(items.every(item => item.distanceMeters <= radius));
    }
});
