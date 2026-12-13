const { test, before, after, mock } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";

const app = require("../../src/app");
const { connectDB, closeDB } = require("../../src/config/database");
const runId = randomUUID();
const ids = [];
let db;

before(async () => {
    db = await connectDB();
    assert.equal(db.databaseName, "local_services_integration_test");
    const now = new Date();
    const result = await db.collection("professions").insertMany([
        { name: `A-${runId}`, slug: `test-a-${runId}`, isActive: true, createdAt: now },
        { name: `B-${runId}`, slug: `test-b-${runId}`, isActive: false, createdAt: now }
    ]);
    ids.push(...Object.values(result.insertedIds));
});

after(async () => {
    try {
        if (db && ids.length) {
            assert.equal(db.databaseName, "local_services_integration_test");
            await db.collection("professions").deleteMany({ _id: { $in: ids } });
        }
    } finally {
        await closeDB();
    }
});

test("public professions default to active and sort by name", async () => {
    const response = await request(app).get("/api/professions");
    assert.equal(response.statusCode, 200);
    assert.ok(response.body.data.some(p => p._id === ids[0].toString()));
    assert.ok(response.body.data.every(p => p.isActive));
    const names = response.body.data.map(p => p.name);
    assert.deepEqual(names, [...names].sort());
});

test("inactive professions are filtered explicitly", async () => {
    const response = await request(app).get("/api/professions?active=false");
    assert.equal(response.statusCode, 200);
    assert.ok(response.body.data.some(p => p._id === ids[1].toString()));
    assert.ok(response.body.data.every(p => !p.isActive));
});

test("public professions returns an empty array when no profession matches", async () => {
    const realCollection = db.collection.bind(db);
    let observedFilter;
    let observedSort;
    const collectionMock = mock.method(db, "collection", name => {
        if (name !== "professions") return realCollection(name);
        return {
            find(filter) {
                observedFilter = filter;
                return {
                    project() { return this; },
                    sort(sort) { observedSort = sort; return this; },
                    async toArray() { return []; }
                };
            }
        };
    });

    try {
        const response = await request(app).get("/api/professions?active=false");
        assert.equal(response.statusCode, 200);
        assert.deepEqual(response.body, { data: [] });
        assert.deepEqual(observedFilter, { isActive: false });
        assert.deepEqual(observedSort, { name: 1, _id: 1 });
    } finally {
        collectionMock.mock.restore();
    }
});

test("invalid, repeated and unknown filters are rejected", async () => {
    for (const query of ["active=1", "active=true&active=false", "other=1"]) {
        const response = await request(app).get(`/api/professions?${query}`);
        assert.equal(response.statusCode, 400);
        assert.equal(response.body.error.code, "VALIDATION_ERROR");
    }
});
