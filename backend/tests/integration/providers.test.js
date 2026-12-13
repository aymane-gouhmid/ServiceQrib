const { test, before, after } = require("node:test");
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
const { generateAccessToken } = require("../../src/services/token.service");
const userIds = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];
const professionId = new ObjectId();
let db;
let providerId;
let tokens;

before(async () => {
    db = await connectDB();
    assert.equal(db.databaseName, "local_services_integration_test");
    const now = new Date();
    const roles = ["PROVIDER", "PROVIDER", "CLIENT", "ADMIN"];
    await db.collection("users").insertMany(userIds.map((id, i) => ({
        _id: id, email: `${randomUUID()}@provider-test.invalid`, passwordHash: "test-hash",
        role: roles[i], profile: { firstName: "Test", lastName: "User" }, isActive: true, createdAt: now, updatedAt: now
    })));
    await db.collection("professions").insertOne({ _id: professionId, name: "Test Profession", slug: `test-${randomUUID()}`, isActive: true, createdAt: now });
    tokens = userIds.map((id, i) => generateAccessToken({ _id: id, role: roles[i] }));
});

after(async () => {
    try {
        if (db) {
            assert.equal(db.databaseName, "local_services_integration_test");
            await db.collection("providers").deleteMany({ userId: { $in: userIds } });
            await db.collection("users").deleteMany({ _id: { $in: userIds } });
            await db.collection("professions").deleteOne({ _id: professionId });
        }
    } finally { await closeDB(); }
});

function body() {
    return { fullName: "Test Provider", professionId: professionId.toHexString(), description: "Test service", contact: { phone: "+212600000101" }, location: { type: "Point", coordinates: [-7.58, 33.57] } };
}
function auth(index) { return `Bearer ${tokens[index]}`; }

test("provider creation validates authorization and server-owned fields", async () => {
    assert.equal((await request(app).post("/api/providers").send(body())).statusCode, 401);
    for (const index of [2, 3]) assert.equal((await request(app).post("/api/providers").set("Authorization", auth(index)).send(body())).statusCode, 403);
    assert.equal((await request(app).post("/api/providers").set("Authorization", "Bearer invalid").send(body())).statusCode, 401);
    assert.equal((await request(app).post("/api/providers").set("Authorization", auth(0)).send({})).statusCode, 400);
    assert.equal((await request(app).post("/api/providers").set("Authorization", auth(0)).send({ ...body(), professionId: new ObjectId().toHexString() })).statusCode, 400);
    for (const invalid of [{ ...body(), userId: userIds[1] }, { ...body(), rating: {} }, { ...body(), location: { type: "Point", coordinates: [200, 0] } }]) {
        assert.equal((await request(app).post("/api/providers").set("Authorization", auth(0)).send(invalid)).statusCode, 400);
    }
    assert.equal(await db.collection("providers").countDocuments({ userId: userIds[0] }), 0);
    const beforeCreate = Date.now();
    const response = await request(app).post("/api/providers").set("Authorization", auth(0)).send(body());
    const afterCreate = Date.now();
    assert.equal(response.statusCode, 201);
    providerId = response.body.data._id;
    assert.equal(response.body.data.isPublished, true);
    assert.deepEqual(response.body.data.rating, { average: null, count: 0 });
    assert.equal(response.body.data.availability.status, "available");
    const createdAt = Date.parse(response.body.data.createdAt);
    const updatedAt = Date.parse(response.body.data.updatedAt);
    const availabilityUpdatedAt = Date.parse(response.body.data.availability.updatedAt);
    assert.ok(createdAt >= beforeCreate && createdAt <= afterCreate);
    assert.equal(updatedAt, createdAt);
    assert.equal(availabilityUpdatedAt, createdAt);
    const created = await db.collection("providers").findOne({ _id: new ObjectId(providerId) });
    assert.equal(created.createdAt.getTime(), createdAt);
    assert.equal(created.updatedAt.getTime(), updatedAt);
    assert.equal(created.availability.updatedAt.getTime(), availabilityUpdatedAt);
    assert.equal((await request(app).post("/api/providers").set("Authorization", auth(0)).send(body())).statusCode, 409);
});

test("public catalog filters and hides unpublished and inactive profiles", async () => {
    let response = await request(app).get(`/api/providers?professionId=${professionId}`);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.pagination.total, 1);
    assert.equal(response.body.data[0]._id, providerId);
    assert.equal(Object.hasOwn(response.body.data[0], "userId"), false);
    assert.equal((await request(app).get(`/api/providers/${providerId}`)).statusCode, 200);
    assert.equal((await request(app).get(`/api/providers/${new ObjectId()}`)).statusCode, 404);
    assert.equal((await request(app).get("/api/providers?limit=101")).statusCode, 400);
    assert.equal((await request(app).get(`/api/providers?professionId=${professionId}&page=1000001`)).statusCode, 200);
    assert.equal((await request(app).get("/api/providers/not-an-id")).statusCode, 400);
    await db.collection("users").updateOne({ _id: userIds[0] }, { $set: { isActive: false } });
    response = await request(app).get(`/api/providers/${providerId}`);
    assert.equal(response.statusCode, 404);
    await db.collection("users").updateOne({ _id: userIds[0] }, { $set: { isActive: true } });
});

test("only owner can update, change availability and unpublish", async () => {
    const path = `/api/providers/${providerId}`;
    assert.equal((await request(app).patch(path).set("Authorization", auth(1)).send({ fullName: "Other" })).statusCode, 403);
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({ rating: { count: 2 } })).statusCode, 400);
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({ contact: { email: "public@example.com" } })).statusCode, 200);
    let stored = await db.collection("providers").findOne({ _id: new ObjectId(providerId) });
    assert.equal(stored.contact.phone, "+212600000101");
    assert.equal(stored.contact.email, "public@example.com");
    const oldTimestamp = new Date("2000-01-01T00:00:00.000Z");
    await db.collection("providers").updateOne(
        { _id: new ObjectId(providerId) },
        { $set: { updatedAt: oldTimestamp, "availability.updatedAt": oldTimestamp } }
    );
    const beforeAvailability = Date.now();
    const availability = await request(app).patch(`${path}/availability`).set("Authorization", auth(0)).send({ status: "busy" });
    const afterAvailability = Date.now();
    assert.equal(availability.statusCode, 200);
    const availabilityDate = Date.parse(availability.body.data.availability.updatedAt);
    const profileDate = Date.parse(availability.body.data.updatedAt);
    assert.ok(availabilityDate >= beforeAvailability && availabilityDate <= afterAvailability);
    assert.ok(profileDate >= beforeAvailability && profileDate <= afterAvailability);
    stored = await db.collection("providers").findOne({ _id: new ObjectId(providerId) });
    assert.equal(stored.availability.updatedAt.getTime(), availabilityDate);
    assert.equal(stored.updatedAt.getTime(), profileDate);
    assert.equal((await request(app).patch(`${path}/publication`).set("Authorization", auth(0)).send({ isPublished: true })).statusCode, 400);
    await db.collection("providers").updateOne(
        { _id: new ObjectId(providerId) }, { $set: { updatedAt: oldTimestamp } }
    );
    const beforePublication = Date.now();
    const publication = await request(app).patch(`${path}/publication`).set("Authorization", auth(0)).send({ isPublished: false });
    const afterPublication = Date.now();
    assert.equal(publication.statusCode, 200);
    const publicationDate = Date.parse(publication.body.data.updatedAt);
    assert.ok(publicationDate >= beforePublication && publicationDate <= afterPublication);
    assert.equal(Date.parse(publication.body.data.availability.updatedAt), availabilityDate);
    assert.equal((await request(app).get(path)).statusCode, 404);
    stored = await db.collection("providers").findOne({ _id: new ObjectId(providerId) });
    assert.equal(stored.isPublished, false);
    assert.equal(stored.availability.status, "busy");
    assert.equal(stored.updatedAt.getTime(), publicationDate);
    assert.equal(stored.availability.updatedAt.getTime(), availabilityDate);
});

test("concurrent creations yield one profile", async () => {
    const responses = await Promise.all([
        request(app).post("/api/providers").set("Authorization", auth(1)).send(body()),
        request(app).post("/api/providers").set("Authorization", auth(1)).send(body())
    ]);
    assert.deepEqual(responses.map(response => response.statusCode).sort(), [201, 409]);
    assert.equal(await db.collection("providers").countDocuments({ userId: userIds[1] }), 1);
});

test("invalid inputs and public visibility rules are enforced", async () => {
    const path = `/api/providers/${providerId}`;
    for (const query of ["page=0", "limit=0", "page=1&page=2", "minRating=NaN", "minRating=0", "availability=free", "professionId=invalid"]) {
        assert.equal((await request(app).get(`/api/providers?${query}`)).statusCode, 400);
    }
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({})).statusCode, 400);
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({ location: { type: "Point", coordinates: ["0", 1] } })).statusCode, 400);
    assert.equal((await request(app).patch(`${path}/availability`).set("Authorization", auth(0)).send({ status: "busy", extra: true })).statusCode, 400);
    assert.equal((await request(app).patch(`${path}/publication`).set("Authorization", auth(0)).send({ isPublished: false })).statusCode, 200);
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({ fullName: "Edited Unpublished" })).statusCode, 200);
    const empty = await request(app).get(`/api/providers?professionId=${professionId}&minRating=4`);
    assert.equal(empty.statusCode, 200);
    assert.equal(empty.body.pagination.total, 0);
});

test("public pagination and visibility use eligible accounts before counting", async () => {
    const second = await db.collection("providers").findOne({ userId: userIds[1] });
    let response = await request(app).get(`/api/providers?professionId=${professionId}&availability=available&page=1&limit=1`);
    assert.equal(response.body.pagination.total, 1);
    assert.equal(response.body.data[0]._id, second._id.toHexString());
    response = await request(app).get(`/api/providers?professionId=${professionId}&page=2&limit=1`);
    assert.equal(response.body.pagination.total, 1);
    assert.deepEqual(response.body.data, []);
    await db.collection("users").updateOne({ _id: userIds[1] }, { $set: { role: "CLIENT" } });
    try {
        response = await request(app).get(`/api/providers?professionId=${professionId}`);
        assert.equal(response.body.pagination.total, 0);
        assert.equal((await request(app).get(`/api/providers/${second._id}`)).statusCode, 404);
    } finally {
        await db.collection("users").updateOne({ _id: userIds[1] }, { $set: { role: "PROVIDER" } });
    }
});

test("combined filters paginate deterministically across equal creation timestamps", async () => {
    const isolatedProfession = new ObjectId();
    const owners = Array.from({ length: 10 }, () => new ObjectId());
    const profiles = Array.from({ length: 10 }, () => new ObjectId());
    const tied = new Date("2025-02-01T12:00:00.000Z");
    const newer = new Date("2025-02-02T12:00:00.000Z");
    const now = new Date();
    const users = owners.map((id, index) => ({
        _id: id, email: `${randomUUID()}@pagination-test.invalid`, passwordHash: "test-hash",
        role: index === 9 ? "CLIENT" : "PROVIDER",
        profile: { firstName: "Test", lastName: "User" },
        isActive: index !== 5, createdAt: now, updatedAt: now
    }));
    const documents = profiles.map((id, index) => ({
        _id: id, userId: owners[index], fullName: `Pagination ${index}`,
        profession: { id: isolatedProfession, name: "Pagination Test" },
        description: "Pagination fixture", contact: { phone: "+212600000101" },
        location: { type: "Point", coordinates: [-7.58, 33.57] },
        rating: index === 8 ? { average: null, count: 0 } : { average: 4.5, count: 1 },
        availability: { status: index === 7 ? "busy" : "available", updatedAt: now },
        isPublished: index !== 6, createdAt: index === 0 ? newer : tied, updatedAt: now
    }));

    try {
        await db.collection("professions").insertOne({
            _id: isolatedProfession, name: "Pagination Test", slug: `pagination-${randomUUID()}`,
            isActive: true, createdAt: now
        });
        await db.collection("users").insertMany(users);
        await db.collection("providers").insertMany(documents);

        const expected = [
            profiles[0].toHexString(),
            ...profiles.slice(1, 5).map(id => id.toHexString()).sort().reverse()
        ];
        const received = [];
        for (let page = 1; page <= 3; page++) {
            const url = `/api/providers?professionId=${isolatedProfession}&availability=available&minRating=4&page=${page}&limit=2`;
            const response = await request(app).get(url);
            const repeated = await request(app).get(url);
            assert.equal(response.statusCode, 200);
            assert.deepEqual(response.body.pagination, { page, limit: 2, total: 5 });
            assert.deepEqual(response.body.data.map(item => item._id), expected.slice((page - 1) * 2, page * 2));
            assert.deepEqual(repeated.body, response.body);
            received.push(...response.body.data.map(item => item._id));
        }
        assert.deepEqual(received, expected);
        assert.equal(new Set(received).size, received.length);
        const beyond = await request(app).get(`/api/providers?professionId=${isolatedProfession}&availability=available&minRating=4&page=4&limit=2`);
        assert.deepEqual(beyond.body, { data: [], pagination: { page: 4, limit: 2, total: 5 } });
    } finally {
        assert.equal(db.databaseName, "local_services_integration_test");
        await db.collection("providers").deleteMany({ _id: { $in: profiles } });
        await db.collection("users").deleteMany({ _id: { $in: owners } });
        await db.collection("professions").deleteOne({ _id: isolatedProfession });
    }
});

test("nested updates preserve untouched fields and reject invalid partial objects", async () => {
    const id = new ObjectId(providerId);
    const path = `/api/providers/${id}`;
    const before = await db.collection("providers").findOne({ _id: id });
    const response = await request(app).patch(path).set("Authorization", auth(0)).send({
        contact: { phone: "+212611111111" },
        location: { type: "Point", coordinates: [-6.84, 34.02] },
        address: { city: "Rabat", region: "Rabat-Salé-Kénitra" }
    });
    assert.equal(response.statusCode, 200);
    const updated = await db.collection("providers").findOne({ _id: id });
    assert.deepEqual(updated.contact, { ...before.contact, phone: "+212611111111" });
    assert.deepEqual(updated.location, { type: "Point", coordinates: [-6.84, 34.02] });
    assert.deepEqual(updated.address, { city: "Rabat", region: "Rabat-Salé-Kénitra" });
    assert.deepEqual(updated.profession, before.profession);
    assert.deepEqual(updated.rating, before.rating);
    assert.deepEqual(updated.availability, before.availability);
    assert.equal(updated.isPublished, before.isPublished);

    for (const invalid of [
        { contact: { phone: "+212622222222", extra: "forbidden" } },
        { location: { type: "Point", coordinates: [-6.84, 34.02], extra: true } },
        { address: { city: "Rabat" } }
    ]) {
        const rejected = await request(app).patch(path).set("Authorization", auth(0)).send(invalid);
        assert.equal(rejected.statusCode, 400);
        assert.equal(rejected.body.error.code, "VALIDATION_ERROR");
        assert.deepEqual(await db.collection("providers").findOne({ _id: id }), updated);
    }
});

test("invalid profession, account status and owner restrictions are enforced", async () => {
    const second = await db.collection("providers").findOne({ userId: userIds[1] });
    const path = `/api/providers/${second._id}`;
    assert.equal((await request(app).patch(path).set("Authorization", auth(1)).send({ professionId: new ObjectId().toHexString() })).statusCode, 400);
    assert.equal((await request(app).patch(path).set("Authorization", auth(1)).send({ professionId: "bad" })).statusCode, 400);
    assert.equal((await request(app).patch(`${path}/availability`).set("Authorization", auth(0)).send({ status: "busy" })).statusCode, 403);
    assert.equal((await request(app).patch(`${path}/publication`).set("Authorization", auth(3)).send({ isPublished: false })).statusCode, 403);
    await db.collection("users").updateOne({ _id: userIds[1] }, { $set: { isActive: false } });
    try {
        assert.equal((await request(app).patch(path).set("Authorization", auth(1)).send({ fullName: "No" })).statusCode, 401);
    } finally {
        await db.collection("users").updateOne({ _id: userIds[1] }, { $set: { isActive: true } });
    }
});

test("orphan profiles and unlisted nested private fields never appear publicly", async () => {
    const second = await db.collection("providers").findOne({ userId: userIds[1] });
    const orphanId = new ObjectId();
    await db.collection("providers").insertOne({ ...second, _id: orphanId, userId: new ObjectId() });
    await db.collection("providers").updateOne({ _id: second._id }, { $set: { "contact.privateNote": "must-not-leak" } });
    try {
        const list = await request(app).get(`/api/providers?professionId=${professionId}`);
        assert.equal(list.body.pagination.total, 1);
        assert.equal(JSON.stringify(list.body).includes("must-not-leak"), false);
        assert.equal((await request(app).get(`/api/providers/${orphanId}`)).statusCode, 404);
        const detail = await request(app).get(`/api/providers/${second._id}`);
        assert.equal(JSON.stringify(detail.body).includes("must-not-leak"), false);
    } finally {
        await db.collection("providers").deleteOne({ _id: orphanId });
        await db.collection("providers").updateOne({ _id: second._id }, { $unset: { "contact.privateNote": "" } });
    }
});

test("inactive professions are rejected for creation and modification", async () => {
    const second = await db.collection("providers").findOne({ userId: userIds[1] });
    await db.collection("professions").updateOne({ _id: professionId }, { $set: { isActive: false } });
    try {
        assert.equal((await request(app).post("/api/providers").set("Authorization", auth(1)).send(body())).statusCode, 400);
        assert.equal((await request(app).patch(`/api/providers/${second._id}`).set("Authorization", auth(1)).send({ professionId: professionId.toHexString() })).statusCode, 400);
    } finally {
        await db.collection("professions").updateOne({ _id: professionId }, { $set: { isActive: true } });
    }
});

test("combined filters and profession name synchronization use stored data", async () => {
    const second = await db.collection("providers").findOne({ userId: userIds[1] });
    await db.collection("providers").updateOne({ _id: second._id }, { $set: { rating: { average: 4.5, count: 1 } } });
    await db.collection("professions").updateOne({ _id: professionId }, { $set: { name: "Renamed Profession" } });
    try {
        const update = await request(app).patch(`/api/providers/${second._id}`).set("Authorization", auth(1)).send({ professionId: professionId.toHexString() });
        assert.equal(update.statusCode, 200);
        assert.equal(update.body.data.profession.name, "Renamed Profession");
        const result = await request(app).get(`/api/providers?professionId=${professionId}&availability=available&minRating=4.5`);
        assert.equal(result.body.pagination.total, 1);
        assert.equal(result.body.data[0]._id, second._id.toHexString());
        const excluded = await request(app).get(`/api/providers?professionId=${professionId}&minRating=5`);
        assert.equal(excluded.body.pagination.total, 0);
    } finally {
        await db.collection("providers").updateOne({ _id: second._id }, { $set: { rating: { average: null, count: 0 } } });
        await db.collection("professions").updateOne({ _id: professionId }, { $set: { name: "Test Profession" } });
    }
});

test("availability accepts each status and unpublishing preserves reviews", async () => {
    const second = await db.collection("providers").findOne({ userId: userIds[1] });
    const reviewId = new ObjectId();
    const now = new Date();
    await db.collection("reviews").insertOne({ _id: reviewId, providerId: second._id, clientId: userIds[2], score: 4, comment: "Test", status: "pending", createdAt: now, updatedAt: now });
    try {
        for (const status of ["available", "busy", "unavailable"]) {
            const result = await request(app).patch(`/api/providers/${second._id}/availability`).set("Authorization", auth(1)).send({ status });
            assert.equal(result.statusCode, 200);
            assert.equal(result.body.data.availability.status, status);
        }
        assert.equal((await request(app).patch(`/api/providers/${second._id}/availability`).set("Authorization", auth(1)).send({ status: "unknown" })).statusCode, 400);
        assert.equal((await request(app).patch(`/api/providers/${second._id}/publication`).set("Authorization", auth(1)).send({ isPublished: false })).statusCode, 200);
        assert.ok(await db.collection("reviews").findOne({ _id: reviewId }));
        assert.equal((await request(app).get(`/api/providers/${second._id}`)).statusCode, 404);
    } finally {
        await db.collection("reviews").deleteOne({ _id: reviewId });
    }
});
