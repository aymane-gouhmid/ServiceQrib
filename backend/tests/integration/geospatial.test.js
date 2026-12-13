const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { ObjectId } = require("mongodb");
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";

const app = require("../../src/app");
const { connectDB, closeDB } = require("../../src/config/database");
const professionId = new ObjectId();
const otherProfessionId = new ObjectId();
const userIds = Array.from({ length: 11 }, () => new ObjectId());
const providerIds = Array.from({ length: 11 }, () => new ObjectId());
const base = `/api/providers/nearby?longitude=0&latitude=0&professionId=${professionId}`;
let db;

function assertSafeDatabase() {
    assert.equal(process.env.NODE_ENV, "test");
    assert.equal(process.env.MONGODB_URI, "mongodb://127.0.0.1:27017");
    assert.equal(process.env.MONGODB_DB_NAME, "local_services_integration_test");
    if (db) assert.equal(db.databaseName, "local_services_integration_test");
}

before(async () => {
    assertSafeDatabase();
    db = await connectDB();
    assertSafeDatabase();
    const now = new Date();
    const professions = [professionId, otherProfessionId].map((id, index) => ({
        _id: id, name: `Geo Test ${index}`, slug: `geo-${randomUUID()}`,
        isActive: true, createdAt: now
    }));
    const users = userIds.filter((_, index) => index !== 8).map((id) => {
        const index = userIds.findIndex(value => value.equals(id));
        return {
            _id: id, email: `${randomUUID()}@geo-test.invalid`, passwordHash: "private-hash",
            role: index === 7 ? "CLIENT" : "PROVIDER", isActive: index !== 6,
            profile: { firstName: "Geo", lastName: "Test" }, createdAt: now, updatedAt: now
        };
    });
    const longitudes = [0, 0, 0.001, 0.01, 0.1, 0, 0, 0, 0, 0.002, 0.003];
    const providers = providerIds.map((id, index) => ({
        _id: id, userId: userIds[index], fullName: `Geo Provider ${index}`,
        profession: { id: index === 10 ? otherProfessionId : professionId, name: "Geo Test" },
        description: "Geospatial fixture", contact: { phone: "+212600000101", privateNote: "must-not-leak" },
        location: { type: "Point", coordinates: [longitudes[index], 0] },
        rating: index === 9 ? { average: null, count: 0 } : { average: index === 3 ? 3.5 : 4.5, count: 1 },
        availability: { status: index === 3 ? "busy" : "available", updatedAt: now },
        isPublished: index !== 5, createdAt: now, updatedAt: now
    }));
    await db.collection("professions").insertMany(professions);
    await db.collection("users").insertMany(users);
    await db.collection("providers").insertMany(providers);
});

after(async () => {
    try {
        if (db) {
            assertSafeDatabase();
            await db.collection("providers").deleteMany({ _id: { $in: providerIds } });
            await db.collection("users").deleteMany({ _id: { $in: userIds } });
            await db.collection("professions").deleteMany({ _id: { $in: [professionId, otherProfessionId] } });
        }
    } finally {
        await closeDB();
    }
});

test("nearby returns exact center, ascending distance and deterministic ties", async () => {
    const response = await request(app).get(`${base}&radius=1000`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.pagination, { page: 1, limit: 20, total: 4 });
    const items = response.body.data;
    const ties = [providerIds[0], providerIds[1]].map(id => id.toHexString()).sort();
    assert.deepEqual(items.slice(0, 2).map(item => item._id), ties);
    assert.equal(items[0].distanceMeters, 0);
    assert.equal(items[1].distanceMeters, 0);
    assert.equal(items[2]._id, providerIds[2].toHexString());
    // At the equator 0.001 degree is approximately 111.2 m; allow 2 m for Earth model differences.
    assert.ok(Math.abs(items[2].distanceMeters - 111.2) < 2);
    assert.equal(items[3]._id, providerIds[9].toHexString());
    assert.ok(items.every((item, index) => index === 0 || item.distanceMeters >= items[index - 1].distanceMeters));
    assert.equal(response.text.includes("private-hash"), false);
    assert.equal(response.text.includes("must-not-leak"), false);
    assert.ok(items.every(item => !Object.hasOwn(item, "userId") && !Object.hasOwn(item, "owner")));
});

test("nearby respects small, large, default and empty radii in meters", async () => {
    const small = await request(app).get(`${base}&radius=100`);
    const larger = await request(app).get(`${base}&radius=1200`);
    const defaults = await request(app).get(base);
    const empty = await request(app).get(`/api/providers/nearby?longitude=50&latitude=50&radius=1&professionId=${professionId}`);
    assert.equal(small.body.pagination.total, 2);
    assert.equal(larger.body.pagination.total, 5);
    assert.ok(Math.abs(larger.body.data.find(item => item._id === providerIds[3].toHexString()).distanceMeters - 1112) < 5);
    assert.equal(defaults.body.pagination.total, 5);
    assert.deepEqual(empty.body, { data: [], pagination: { page: 1, limit: 20, total: 0 } });
});

test("radius boundary and coordinate order select the expected provider", async () => {
    const justOutside = await request(app).get(`${base}&radius=111`);
    const justInside = await request(app).get(`${base}&radius=112`);
    assert.equal(justOutside.body.data.some(item => item._id === providerIds[2].toHexString()), false);
    assert.equal(justInside.body.data.some(item => item._id === providerIds[2].toHexString()), true);
    const shifted = await request(app).get(`/api/providers/nearby?longitude=0.001&latitude=0&radius=1&professionId=${professionId}`);
    assert.equal(shifted.statusCode, 200);
    assert.deepEqual(shifted.body.data.map(item => item._id), [providerIds[2].toHexString()]);
    assert.ok(shifted.body.data[0].distanceMeters < 0.001);
});

test("nearby applies profession availability rating and visibility before pagination", async () => {
    const response = await request(app).get(`${base}&radius=20000&availability=available&minRating=4`);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.pagination.total, 4);
    const ids = response.body.data.map(item => item._id);
    for (const index of [0, 1, 2, 4]) assert.ok(ids.includes(providerIds[index].toHexString()));
    for (const index of [3, 5, 6, 7, 8, 9, 10]) assert.ok(!ids.includes(providerIds[index].toHexString()));
    const busy = await request(app).get(`${base}&radius=2000&availability=busy`);
    assert.deepEqual(busy.body.data.map(item => item._id), [providerIds[3].toHexString()]);
    const other = await request(app).get(`/api/providers/nearby?longitude=0&latitude=0&radius=1000&professionId=${otherProfessionId}`);
    assert.deepEqual(other.body.data.map(item => item._id), [providerIds[10].toHexString()]);
});

test("nearby paginates stable ties without duplicates and preserves filtered total", async () => {
    const pages = [];
    for (let page = 1; page <= 3; page++) {
        const response = await request(app).get(`${base}&radius=20000&availability=available&minRating=4&limit=2&page=${page}`);
        assert.equal(response.statusCode, 200);
        assert.equal(response.body.pagination.total, 4);
        pages.push(response.body.data.map(item => item._id));
    }
    const flattened = pages.flat();
    assert.equal(flattened.length, 4);
    assert.equal(new Set(flattened).size, 4);
    assert.deepEqual(pages[2], []);
    assert.deepEqual(pages[0], [providerIds[0], providerIds[1]].map(id => id.toHexString()).sort());
    assert.deepEqual(pages[1], [providerIds[2], providerIds[4]].map(id => id.toHexString()));
});

test("near and geoNear agree for equivalent filters and active owners", async () => {
    const visibleUserIds = [userIds[0], userIds[1], userIds[2], userIds[3], userIds[4], userIds[9]];
    const near = await db.collection("providers").find({
        userId: { $in: visibleUserIds }, isPublished: true,
        "profession.id": professionId, "availability.status": "available", "rating.average": { $gte: 4 },
        location: { $near: { $geometry: { type: "Point", coordinates: [0, 0] }, $maxDistance: 20000 } }
    }).project({ _id: 1 }).toArray();
    const response = await request(app).get(`${base}&radius=20000&availability=available&minRating=4`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(near.map(item => item._id.toHexString()).sort(), response.body.data.map(item => item._id).sort());
});

test("geoNear execution plan uses the existing 2dsphere index", async () => {
    const plan = await db.collection("providers").aggregate([
        { $geoNear: {
            near: { type: "Point", coordinates: [0, 0] },
            distanceField: "distanceMeters", maxDistance: 20000, spherical: true,
            key: "location", query: { isPublished: true, "profession.id": professionId }
        } }
    ]).explain("executionStats");
    assert.match(JSON.stringify(plan), /idx_providers_location/);
});

test("nearby rejects invalid and injected query parameters with JSON 400", async () => {
    const queries = [
        "latitude=0", "longitude=0", "longitude=181&latitude=0", "longitude=0&latitude=-91",
        "longitude=&latitude=0", "longitude=NaN&latitude=0", "longitude=Infinity&latitude=0",
        "longitude=0&latitude=0&radius=0", "longitude=0&latitude=0&radius=-1",
        "longitude=0&latitude=0&radius=100001", "longitude=0&latitude=0&radius=abc",
        "longitude=0&longitude=1&latitude=0", "longitude%5B%24ne%5D=0&latitude=0",
        "longitude=0&latitude=0&other=1", "longitude=0&latitude=0&page=0",
        "longitude=0&latitude=0&limit=101", "longitude=0&latitude=0&professionId=bad",
        "longitude=0&latitude=0&availability=free", "longitude=0&latitude=0&minRating=6"
    ];
    for (const query of queries) {
        const response = await request(app).get(`/api/providers/nearby?${query}`);
        assert.equal(response.statusCode, 400, query);
        assert.equal(response.body.error.code, "VALIDATION_ERROR");
    }
});

test("nearby route does not shadow provider detail route", async () => {
    assert.equal((await request(app).get(base)).statusCode, 200);
    const detail = await request(app).get(`/api/providers/${providerIds[0]}`);
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.body.data._id, providerIds[0].toHexString());
    assert.equal((await request(app).get("/api/providers/not-an-object-id")).statusCode, 400);
});
