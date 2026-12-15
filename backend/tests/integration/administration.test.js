const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { ObjectId, Collection } = require("mongodb");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const argon2 = require("argon2");
const request = require("supertest");
const { qualityPipeline } = require("../../src/routes/admin-dataset.routes");

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
const app = require("../../src/app");
const { connectDB, closeDB } = require("../../src/config/database");
const { generateAccessToken } = require("../../src/services/token.service");
const users = Array.from({ length: 5 }, () => new ObjectId());
const roles = ["ADMIN", "PROVIDER", "CLIENT", "PROVIDER", "CLIENT"];
const emails = users.map(() => `${randomUUID()}@admin-test.invalid`);
const professionIds = [];
const TEST_PASSWORD = "TestPassword123!";
let db;
let tokens;
let professionId;
let providerId;

function assertSafe() {
    assert.equal(process.env.NODE_ENV, "test");
    assert.equal(process.env.MONGODB_URI, "mongodb://127.0.0.1:27017");
    assert.equal(process.env.MONGODB_DB_NAME, "local_services_integration_test");
    if (db) assert.equal(db.databaseName, "local_services_integration_test");
}
const auth = index => `Bearer ${tokens[index]}`;
function profile(userId = users[1]) {
    return {
        userId: userId.toHexString(), fullName: "Admin Provider", professionId,
        description: "Admin test", contact: { phone: "+212600000101" },
        location: { type: "Point", coordinates: [0, 0] }
    };
}

before(async () => {
    assertSafe();
    db = await connectDB();
    assertSafe();
    const passwordHash = await argon2.hash(TEST_PASSWORD, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const now = new Date();
    await db.collection("users").insertMany(users.map((value, index) => ({
        _id: value, email: emails[index], passwordHash, role: roles[index],
        profile: { firstName: "Admin", lastName: "Test" }, isActive: true, createdAt: now, updatedAt: now
    })));
    tokens = users.map((value, index) => generateAccessToken({ _id: value, role: roles[index] }));
});

test("administrative collections reject missing authentication and non-admin roles", async () => {
    for (const route of ["/api/admin/reviews", "/api/admin/providers", "/api/admin/professions", "/api/admin/users", "/api/admin/dataset"]) {
        assert.equal((await request(app).get(route)).statusCode, 401);
        assert.equal((await request(app).get(route).set("Authorization", auth(1))).statusCode, 403);
        assert.equal((await request(app).get(route).set("Authorization", auth(2))).statusCode, 403);
    }
    for (const route of ["/api/admin/users?role=ROOT", "/api/admin/providers?status=other", "/api/admin/reviews?status=other", "/api/admin/professions?active=maybe"]) {
        assert.equal((await request(app).get(route).set("Authorization", auth(0))).statusCode, 400);
    }
});

test("dataset quality indicators are admin-only and reflect stored data", async () => {
    const route = "/api/admin/dataset";
    assert.equal((await request(app).get(route)).statusCode, 401);
    assert.equal((await request(app).get(route).set("Authorization", auth(1))).statusCode, 403);
    const before = await request(app).get(route).set("Authorization", auth(0));
    assert.equal(before.statusCode, 200);
    const fixtureId = new ObjectId();
    const label = `Fixture ${randomUUID()}`;
    try {
        // An intentionally malformed test-only document exercises the quality audit.
        await db.collection("providers").insertOne({ _id: fixtureId, address: { city: label }, profession: { name: label } }, { bypassDocumentValidation: true });
        const response = await request(app).get(route).set("Authorization", auth(0));
        assert.equal(response.statusCode, 200);
        assert.equal(response.body.data.providers, before.body.data.providers + 1);
        assert.equal(response.body.data.invalidCoordinates, before.body.data.invalidCoordinates + 1);
        assert.deepEqual(response.body.data.cities.find(item => item.name === label), { name: label, count: 1 });
        assert.deepEqual(response.body.data.professions.find(item => item.name === label), { name: label, count: 1 });
    } finally {
        await db.collection("providers").deleteOne({ _id: fixtureId });
    }
});

test("dataset coordinate audit handles malformed points without bypassing storage safeguards", async () => {
    // $documents feeds transient input to the identical pipeline. The 2dsphere index
    // rejects many malformed points even with bypassDocumentValidation; no invalid
    // GeoJSON is inserted into a collection or its schema/index weakened.
    const cases = [
        ["absent", undefined], ["short", [1]], ["long", [1, 2, 3]],
        ["type", ["1", 2]], ["longitude", [181, 0]], ["latitude", [0, 91]],
        ["nan", [NaN, 0]], ["infinity", [0, Infinity]]
    ];
    for (const [label, coordinates] of cases) {
        const doc = coordinates === undefined ? {} : { location: { type: "Point", coordinates } };
        const [result] = await db.aggregate([{ $documents: [doc] }, ...qualityPipeline()]).toArray();
        assert.equal(result.total[0].count, 1, label);
        assert.equal(result.invalidCoordinates[0]?.count, 1, label);
    }
    const [valid] = await db.aggregate([{ $documents: [{ location: { type: "Point", coordinates: [-180, 90] } }] }, ...qualityPipeline()]).toArray();
    assert.deepEqual(valid.invalidCoordinates, []);
});

test("the provider schema and 2dsphere index reject malformed stored coordinates", async () => {
    const providers = db.collection("providers");
    const reference = await providers.findOne({ location: { $exists: true } });
    assert.ok(reference);
    for (const coordinates of [[1], [1, 2, 3], ["1", 2], [181, 0], [0, 91], [NaN, 0], [0, Infinity]]) {
        const fixtureId = new ObjectId();
        const doc = { ...reference, _id: fixtureId, userId: new ObjectId(), location: { type: "Point", coordinates } };
        try {
            await assert.rejects(providers.insertOne(doc));
            assert.equal(await providers.countDocuments({ _id: fixtureId }), 0);
        } finally { await providers.deleteOne({ _id: fixtureId }); }
    }
    for (const coordinates of [[NaN, 0], [0, Infinity]]) {
        const fixtureId = new ObjectId();
        try {
            const doc = { ...reference, _id: fixtureId, userId: new ObjectId(), location: { type: "Point", coordinates } };
            await assert.rejects(providers.insertOne(doc, { bypassDocumentValidation: true }));
        } finally { await providers.deleteOne({ _id: fixtureId }); }
    }
});

after(async () => {
    try {
        if (db) {
            assertSafe();
            const profiles = await db.collection("providers").find({ userId: { $in: users } }).project({ _id: 1 }).toArray();
            await db.collection("reviews").deleteMany({ providerId: { $in: profiles.map(item => item._id) } });
            await db.collection("providers").deleteMany({ userId: { $in: users } });
            await db.collection("refresh_tokens").deleteMany({ userId: { $in: users } });
            await db.collection("users").deleteMany({ _id: { $in: users } });
            if (professionIds.length) await db.collection("professions").deleteMany({ _id: { $in: professionIds } });
        }
    } finally { await closeDB(); }
});

test("admin profession creation validates roles, unique slug and normalized name", async () => {
    const name = `Profession ${randomUUID()}`;
    const slug = `admin-${randomUUID()}`;
    assert.equal((await request(app).get("/api/admin/professions")).statusCode, 401);
    assert.equal((await request(app).post("/api/admin/professions").set("Authorization", auth(2)).send({ name, slug })).statusCode, 403);
    assert.equal((await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({ name, slug: "Invalid Slug" })).statusCode, 400);
    const created = await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({ name, slug });
    assert.equal(created.statusCode, 201);
    professionId = created.body.data._id;
    professionIds.push(new ObjectId(professionId));
    assert.equal((await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({ name: name.toUpperCase(), slug: `other-${randomUUID()}` })).statusCode, 409);
    assert.equal((await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({ name: `  ${name.replace(" ", "  ")}  `, slug: `spaces-${randomUUID()}` })).statusCode, 409);
    assert.equal((await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({ name: `Other ${randomUUID()}`, slug })).statusCode, 409);
    const list = await request(app).get("/api/admin/professions").set("Authorization", auth(0));
    assert.ok(list.body.data.some(item => item._id === professionId));
});

test("index migration requires explicit confirmation and is idempotent in the test database", async () => {
    const script = path.resolve(__dirname, "../../../database/scripts/create-profession-name-index.js");
    const env = { ...process.env, NODE_ENV: "test", MONGODB_URI: "mongodb://127.0.0.1:27017", MONGODB_DB_NAME: "local_services_integration_test" };
    const rejected = spawnSync(process.execPath, [script], { env, encoding: "utf8", timeout: 30000 });
    assert.equal(rejected.status, 1);
    assert.doesNotMatch(rejected.stdout, /MongoDB connected/);
    const before = await db.collection("professions").indexes();
    const applied = spawnSync(process.execPath, [script, "--apply", "--confirm-database=local_services_integration_test"], { env, encoding: "utf8", timeout: 30000 });
    assert.equal(applied.status, 0, applied.stderr);
    assert.deepEqual(await db.collection("professions").indexes(), before);
});

test("concurrent profession creation cannot duplicate a normalized name", async () => {
    const name = `Unique Race ${randomUUID()}`;
    const bodies = [
        { name, slug: `unique-a-${randomUUID()}` },
        { name: name.toUpperCase(), slug: `unique-b-${randomUUID()}` }
    ];
    const responses = await Promise.all(bodies.map(body =>
        request(app).post("/api/admin/professions").set("Authorization", auth(0)).send(body)
    ));
    assert.deepEqual(responses.map(response => response.statusCode).sort(), [201, 409]);
    const id = responses.find(response => response.statusCode === 201).body.data._id;
    professionIds.push(new ObjectId(id));
    assert.equal((await request(app).delete(`/api/admin/professions/${id}`).set("Authorization", auth(0))).statusCode, 204);
});

test("profession name writes fail closed when the required index is missing", async () => {
    const originalIndexes = Collection.prototype.indexes;
    const candidateSlug = `missing-index-${randomUUID()}`;
    Collection.prototype.indexes = function (...args) {
        if (this.collectionName === "professions") return Promise.resolve([]);
        return originalIndexes.apply(this, args);
    };
    try {
        const response = await request(app).post("/api/admin/professions").set("Authorization", auth(0))
            .send({ name: `Missing Index ${randomUUID()}`, slug: candidateSlug });
        assert.equal(response.statusCode, 500);
    } finally {
        Collection.prototype.indexes = originalIndexes;
    }
    assert.equal(await db.collection("professions").findOne({ slug: candidateSlug }), null);
});

test("admin provider management validates owners, publication and filters", async () => {
    assert.equal((await request(app).post("/api/admin/providers").set("Authorization", auth(2)).send(profile())).statusCode, 403);
    assert.equal((await request(app).post("/api/admin/providers").set("Authorization", auth(0)).send(profile(users[2]))).statusCode, 404);
    const created = await request(app).post("/api/admin/providers").set("Authorization", auth(0)).send(profile());
    assert.equal(created.statusCode, 201);
    providerId = created.body.data._id;
    assert.equal((await request(app).post("/api/admin/providers").set("Authorization", auth(0)).send(profile())).statusCode, 409);
    const path = `/api/admin/providers/${providerId}`;
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({ fullName: "Edited" })).statusCode, 200);
    assert.equal((await request(app).patch(path).set("Authorization", auth(0)).send({ rating: { count: 10 } })).statusCode, 400);
    assert.equal((await request(app).patch(`${path}/publication`).set("Authorization", auth(0)).send({ isPublished: false })).statusCode, 200);
    assert.equal((await request(app).get(`/api/providers/${providerId}`)).statusCode, 404);
    const list = await request(app).get(`/api/admin/providers?status=unpublished&professionId=${professionId}`).set("Authorization", auth(0));
    assert.equal(list.statusCode, 200);
    assert.equal(list.body.pagination.total, 1);
    assert.equal((await request(app).patch(`${path}/publication`).set("Authorization", auth(0)).send({ isPublished: true })).statusCode, 200);
    assert.equal((await request(app).patch(`${path}/availability`).set("Authorization", auth(0)).send({ status: "busy" })).statusCode, 200);
});

test("profession rename synchronizes providers and used professions cannot be removed", async () => {
    const renamed = `Renamed ${randomUUID()}`;
    const response = await request(app).patch(`/api/admin/professions/${professionId}`).set("Authorization", auth(0)).send({ name: renamed });
    assert.equal(response.statusCode, 200);
    const stored = await db.collection("providers").findOne({ _id: new ObjectId(providerId) });
    assert.equal(stored.profession.name, renamed);
    assert.equal((await request(app).delete(`/api/admin/professions/${professionId}`).set("Authorization", auth(0))).statusCode, 409);
    assert.equal((await request(app).patch(`/api/admin/professions/${professionId}`).set("Authorization", auth(0)).send({ isActive: false })).statusCode, 200);
    assert.equal((await request(app).post("/api/admin/providers").set("Authorization", auth(0)).send(profile(users[3]))).statusCode, 400);
    const publicProfessions = await request(app).get("/api/professions");
    assert.ok(!publicProfessions.body.data.some(item => item._id === professionId));
    const inactive = await request(app).get("/api/admin/professions?active=false").set("Authorization", auth(0));
    assert.ok(inactive.body.data.some(item => item._id === professionId));
    const visible = await request(app).get(`/api/providers/${providerId}`);
    assert.equal(visible.statusCode, 200);
    assert.equal((await request(app).patch(`/api/admin/providers/${providerId}/publication`).set("Authorization", auth(0)).send({ isPublished: true })).statusCode, 400);
    assert.equal((await request(app).patch(`/api/admin/professions/${professionId}`).set("Authorization", auth(0)).send({ isActive: true })).statusCode, 200);
});

test("profession rename rolls back when provider synchronization fails", async () => {
    const before = await db.collection("professions").findOne({ _id: new ObjectId(professionId) });
    const updateMany = Collection.prototype.updateMany;
    Collection.prototype.updateMany = function (filter, update, options) {
        if (this.collectionName === "providers") throw new Error("Simulated synchronization failure");
        return updateMany.call(this, filter, update, options);
    };
    try {
        const response = await request(app).patch(`/api/admin/professions/${professionId}`).set("Authorization", auth(0))
            .send({ name: `Rollback ${randomUUID()}` });
        assert.equal(response.statusCode, 500);
    } finally { Collection.prototype.updateMany = updateMany; }
    const profession = await db.collection("professions").findOne({ _id: new ObjectId(professionId) });
    const provider = await db.collection("providers").findOne({ _id: new ObjectId(providerId) });
    assert.equal(profession.name, before.name);
    assert.equal(provider.profession.name, before.name);
});

test("deactivation revokes sessions, rejects tokens and prevents self-deactivation", async () => {
    await db.collection("users").updateOne({ _id: users[1] }, { $set: { "profile.privateNote": "must-not-leak" } });
    assert.equal((await request(app).get("/api/admin/users").set("Authorization", auth(2))).statusCode, 403);
    const usersList = await request(app).get("/api/admin/users?role=PROVIDER&isActive=true").set("Authorization", auth(0));
    assert.equal(usersList.statusCode, 200);
    assert.ok(usersList.body.data.every(user => user.role === "PROVIDER" && user.isActive));
    assert.equal(usersList.text.includes("passwordHash"), false);
    const login = await request(app).post("/api/auth/login").send({ email: emails[1], password: TEST_PASSWORD });
    assert.equal(login.statusCode, 200);
    const updateMany = Collection.prototype.updateMany;
    Collection.prototype.updateMany = function (filter, update, options) {
        if (this.collectionName === "refresh_tokens") throw new Error("Simulated session revocation failure");
        return updateMany.call(this, filter, update, options);
    };
    try {
        const failed = await request(app).patch(`/api/admin/users/${users[1]}/status`).set("Authorization", auth(0)).send({ isActive: false });
        assert.equal(failed.statusCode, 500);
    } finally { Collection.prototype.updateMany = updateMany; }
    assert.equal((await db.collection("users").findOne({ _id: users[1] })).isActive, true);
    assert.equal(await db.collection("refresh_tokens").countDocuments({ userId: users[1], revokedAt: null }), 1);
    assert.equal((await request(app).patch(`/api/admin/users/${users[0]}/status`).set("Authorization", auth(0)).send({ isActive: false })).statusCode, 403);
    assert.equal((await request(app).patch(`/api/admin/users/${users[1]}/status`).set("Authorization", auth(2)).send({ isActive: false })).statusCode, 403);
    const response = await request(app).patch(`/api/admin/users/${users[1]}/status`).set("Authorization", auth(0)).send({ isActive: false });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.user.isActive, false);
    assert.equal(Object.hasOwn(response.body.data.user, "passwordHash"), false);
    assert.equal(response.text.includes("must-not-leak"), false);
    assert.equal((await request(app).get("/api/users/me").set("Authorization", `Bearer ${login.body.data.accessToken}`)).statusCode, 401);
    assert.equal((await request(app).get(`/api/providers/${providerId}`)).statusCode, 404);
    assert.equal(await db.collection("refresh_tokens").countDocuments({ userId: users[1], revokedAt: null }), 0);
    const cookies = login.headers["set-cookie"];
    const refreshCookie = cookies.find(value => value.startsWith("refreshToken=")).split(";")[0];
    const csrfCookie = cookies.find(value => value.startsWith("csrfToken=")).split(";")[0];
    const refresh = await request(app).post("/api/auth/refresh")
        .set("Origin", "http://localhost:3000")
        .set("Cookie", `${refreshCookie}; ${csrfCookie}`)
        .set("x-csrf-token", csrfCookie.slice("csrfToken=".length)).send({});
    assert.equal(refresh.statusCode, 401);
    assert.equal((await request(app).patch(`/api/admin/users/${users[1]}/status`).set("Authorization", auth(0)).send({ isActive: true })).statusCode, 200);
    assert.equal((await request(app).get("/api/users/me").set("Authorization", `Bearer ${login.body.data.accessToken}`)).statusCode, 401);
    const oldRefresh = await request(app).post("/api/auth/refresh")
        .set("Origin", "http://localhost:3000")
        .set("Cookie", `${refreshCookie}; ${csrfCookie}`)
        .set("x-csrf-token", csrfCookie.slice("csrfToken=".length)).send({});
    assert.equal(oldRefresh.statusCode, 401);
    const freshLogin = await request(app).post("/api/auth/login").send({ email: emails[1], password: TEST_PASSWORD });
    assert.equal(freshLogin.statusCode, 200);
    assert.equal((await request(app).get("/api/users/me").set("Authorization", `Bearer ${freshLogin.body.data.accessToken}`)).statusCode, 200);
});

test("provider deletion rolls back on failure and races safely with review creation", async () => {
    const review = await request(app).post(`/api/providers/${providerId}/reviews`).set("Authorization", auth(2)).send({ score: 4, comment: "First" });
    assert.equal(review.statusCode, 201);
    const deleteMany = Collection.prototype.deleteMany;
    Collection.prototype.deleteMany = function (filter, options) {
        if (this.collectionName === "reviews") throw new Error("Simulated review deletion failure");
        return deleteMany.call(this, filter, options);
    };
    try {
        assert.equal((await request(app).delete(`/api/admin/providers/${providerId}`).set("Authorization", auth(0))).statusCode, 500);
    } finally { Collection.prototype.deleteMany = deleteMany; }
    assert.ok(await db.collection("providers").findOne({ _id: new ObjectId(providerId) }));
    assert.equal(await db.collection("reviews").countDocuments({ providerId: new ObjectId(providerId) }), 1);
    const [deleted, concurrentReview] = await Promise.all([
        request(app).delete(`/api/admin/providers/${providerId}`).set("Authorization", auth(0)),
        request(app).post(`/api/providers/${providerId}/reviews`).set("Authorization", auth(4)).send({ score: 5, comment: "Concurrent" })
    ]);
    assert.equal(deleted.statusCode, 204);
    assert.ok([201, 404].includes(concurrentReview.statusCode));
    assert.equal(await db.collection("reviews").countDocuments({ providerId: new ObjectId(providerId) }), 0);
    assert.equal(await db.collection("providers").findOne({ _id: new ObjectId(providerId) }), null);
    assert.ok(await db.collection("users").findOne({ _id: users[1] }));
    assert.equal((await request(app).delete(`/api/admin/professions/${professionId}`).set("Authorization", auth(0))).statusCode, 204);
});

test("account deactivation revokes a concurrently rotated refresh token", async () => {
    const login = await request(app).post("/api/auth/login").send({ email: emails[3], password: TEST_PASSWORD });
    assert.equal(login.statusCode, 200);
    const cookies = login.headers["set-cookie"];
    const refreshCookie = cookies.find(value => value.startsWith("refreshToken=")).split(";")[0];
    const csrfCookie = cookies.find(value => value.startsWith("csrfToken=")).split(";")[0];
    const [refresh, deactivated] = await Promise.all([
        request(app).post("/api/auth/refresh").set("Origin", "http://localhost:3000")
            .set("Cookie", `${refreshCookie}; ${csrfCookie}`)
            .set("x-csrf-token", csrfCookie.slice("csrfToken=".length)).send({}),
        request(app).patch(`/api/admin/users/${users[3]}/status`).set("Authorization", auth(0)).send({ isActive: false })
    ]);
    assert.equal(deactivated.statusCode, 200);
    assert.ok([200, 401].includes(refresh.statusCode));
    assert.equal(await db.collection("refresh_tokens").countDocuments({ userId: users[3], revokedAt: null }), 0);
    assert.equal((await request(app).patch(`/api/admin/users/${users[3]}/status`).set("Authorization", auth(0)).send({ isActive: true })).statusCode, 200);
    if (refresh.statusCode === 200) {
        const next = refresh.headers["set-cookie"];
        const nextRefresh = next.find(value => value.startsWith("refreshToken=")).split(";")[0];
        const nextCsrf = next.find(value => value.startsWith("csrfToken=")).split(";")[0];
        const reused = await request(app).post("/api/auth/refresh").set("Origin", "http://localhost:3000")
            .set("Cookie", `${nextRefresh}; ${nextCsrf}`)
            .set("x-csrf-token", nextCsrf.slice("csrfToken=".length)).send({});
        assert.equal(reused.statusCode, 401);
    }
});

test("profession rename races safely with profile creation", async () => {
    const originalName = `Original ${randomUUID()}`;
    const renamed = `Renamed ${randomUUID()}`;
    const created = await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({
        name: originalName, slug: `race-${randomUUID()}`
    });
    assert.equal(created.statusCode, 201);
    const raceId = created.body.data._id;
    professionIds.push(new ObjectId(raceId));
    const raceProfile = { ...profile(users[3]), professionId: raceId };
    const [provider, rename] = await Promise.all([
        request(app).post("/api/admin/providers").set("Authorization", auth(0)).send(raceProfile),
        request(app).patch(`/api/admin/professions/${raceId}`).set("Authorization", auth(0)).send({ name: renamed })
    ]);
    assert.equal(provider.statusCode, 201);
    assert.equal(rename.statusCode, 200);
    const stored = await db.collection("providers").findOne({ userId: users[3] });
    assert.equal(stored.profession.name, renamed);
    assert.equal((await request(app).delete(`/api/admin/providers/${stored._id}`).set("Authorization", auth(0))).statusCode, 204);
    assert.equal((await request(app).delete(`/api/admin/professions/${raceId}`).set("Authorization", auth(0))).statusCode, 204);
});

test("profession deletion racing a profile creation cannot leave an orphan", async () => {
    const created = await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({
        name: `Delete Race ${randomUUID()}`, slug: `delete-race-${randomUUID()}`
    });
    assert.equal(created.statusCode, 201);
    const raceId = created.body.data._id;
    professionIds.push(new ObjectId(raceId));
    const [provider, deleted] = await Promise.all([
        request(app).post("/api/admin/providers").set("Authorization", auth(0)).send({ ...profile(users[3]), professionId: raceId }),
        request(app).delete(`/api/admin/professions/${raceId}`).set("Authorization", auth(0))
    ]);
    assert.ok((provider.statusCode === 201 && deleted.statusCode === 409) ||
        (provider.statusCode === 400 && deleted.statusCode === 204));
    const stored = await db.collection("providers").findOne({ userId: users[3] });
    const profession = await db.collection("professions").findOne({ _id: new ObjectId(raceId) });
    if (stored) {
        assert.ok(profession);
        assert.equal((await request(app).delete(`/api/admin/providers/${stored._id}`).set("Authorization", auth(0))).statusCode, 204);
        assert.equal((await request(app).delete(`/api/admin/professions/${raceId}`).set("Authorization", auth(0))).statusCode, 204);
    } else {
        assert.equal(profession, null);
    }
});

test("profession deactivation racing profile creation prevents later use", async () => {
    const created = await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({
        name: `Inactive Race ${randomUUID()}`, slug: `inactive-race-${randomUUID()}`
    });
    assert.equal(created.statusCode, 201);
    const raceId = created.body.data._id;
    professionIds.push(new ObjectId(raceId));
    const [provider, deactivated] = await Promise.all([
        request(app).post("/api/admin/providers").set("Authorization", auth(0)).send({ ...profile(users[3]), professionId: raceId }),
        request(app).patch(`/api/admin/professions/${raceId}`).set("Authorization", auth(0)).send({ isActive: false })
    ]);
    assert.equal(deactivated.statusCode, 200);
    assert.ok([201, 400].includes(provider.statusCode));
    assert.equal((await request(app).post("/api/admin/providers").set("Authorization", auth(0)).send({ ...profile(users[3]), professionId: raceId })).statusCode, 400);
    const stored = await db.collection("providers").findOne({ userId: users[3] });
    if (stored) {
        assert.equal((await request(app).delete(`/api/admin/providers/${stored._id}`).set("Authorization", auth(0))).statusCode, 204);
    }
    assert.equal((await request(app).delete(`/api/admin/professions/${raceId}`).set("Authorization", auth(0))).statusCode, 204);
});

test("account deactivation serializes with concurrent login", async () => {
    const [login, deactivated] = await Promise.all([
        request(app).post("/api/auth/login").send({ email: emails[2], password: TEST_PASSWORD }),
        request(app).patch(`/api/admin/users/${users[2]}/status`).set("Authorization", auth(0)).send({ isActive: false })
    ]);
    assert.equal(deactivated.statusCode, 200);
    assert.ok([200, 401].includes(login.statusCode));
    assert.equal(await db.collection("refresh_tokens").countDocuments({ userId: users[2], revokedAt: null }), 0);
    if (login.statusCode === 200) {
        assert.equal((await request(app).get("/api/users/me").set("Authorization", `Bearer ${login.body.data.accessToken}`)).statusCode, 401);
    }
    assert.equal((await request(app).patch(`/api/admin/users/${users[2]}/status`).set("Authorization", auth(0)).send({ isActive: true })).statusCode, 200);
});

test("client deactivation and review creation serialize through the client account", async () => {
    const created = await request(app).post("/api/admin/professions").set("Authorization", auth(0)).send({
        name: `Client Race ${randomUUID()}`, slug: `client-race-${randomUUID()}`
    });
    assert.equal(created.statusCode, 201);
    const raceProfession = created.body.data._id;
    professionIds.push(new ObjectId(raceProfession));
    const provider = await request(app).post("/api/admin/providers").set("Authorization", auth(0))
        .send({ ...profile(users[3]), professionId: raceProfession });
    assert.equal(provider.statusCode, 201);
    const raceProvider = provider.body.data._id;
    const [review, deactivation] = await Promise.all([
        request(app).post(`/api/providers/${raceProvider}/reviews`).set("Authorization", auth(4)).send({ score: 5, comment: "Concurrent" }),
        request(app).patch(`/api/admin/users/${users[4]}/status`).set("Authorization", auth(0)).send({ isActive: false })
    ]);
    assert.equal(deactivation.statusCode, 200);
    assert.ok([201, 401].includes(review.statusCode));
    assert.equal((await request(app).post(`/api/providers/${raceProvider}/reviews`).set("Authorization", auth(4)).send({ score: 4, comment: "After" })).statusCode, 401);
    assert.equal((await request(app).delete(`/api/admin/providers/${raceProvider}`).set("Authorization", auth(0))).statusCode, 204);
    assert.equal(await db.collection("reviews").countDocuments({ providerId: new ObjectId(raceProvider) }), 0);
    assert.equal((await request(app).delete(`/api/admin/professions/${raceProfession}`).set("Authorization", auth(0))).statusCode, 204);
});

test("concurrent mutual administrator deactivation leaves an active administrator", async () => {
    const otherId = new ObjectId();
    const now = new Date();
    await db.collection("users").insertOne({
        _id: otherId, email: `${randomUUID()}@admin-test.invalid`, passwordHash: "test-hash",
        role: "ADMIN", profile: { firstName: "Other", lastName: "Admin" },
        isActive: true, createdAt: now, updatedAt: now
    });
    const otherToken = generateAccessToken({ _id: otherId, role: "ADMIN" });
    try {
        const [first, second] = await Promise.all([
            request(app).patch(`/api/admin/users/${otherId}/status`).set("Authorization", auth(0)).send({ isActive: false }),
            request(app).patch(`/api/admin/users/${users[0]}/status`).set("Authorization", `Bearer ${otherToken}`).send({ isActive: false })
        ]);
        assert.deepEqual([first.statusCode, second.statusCode].sort(), [200, 401]);
        assert.equal(await db.collection("users").countDocuments({ _id: { $in: [users[0], otherId] }, isActive: true, role: "ADMIN" }), 1);
    } finally {
        assertSafe();
        await db.collection("users").deleteOne({ _id: otherId });
    }
});
