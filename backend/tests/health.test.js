const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const app = require("../src/app");
const database = require("../src/config/database");

after(async () => {
    await database.closeDB();
});

test("GET / should return HTTP 200", async () => {
    const response = await request(app).get("/");

    assert.equal(response.status, 200);
    assert.equal(response.body.status, "success");
    assert.equal(
        response.body.message,
        "Bienvenue sur l'API ServiceQrib !"
    );
});

test("GET /api/health should return 503 without database", async () => {
    const response = await request(app).get("/api/health");

    assert.equal(response.status, 503);
    assert.equal(response.body.status, "unhealthy");
    assert.equal(response.body.database, "unavailable");
});

test("GET /api/health should return 200 with available database", async (t) => {
    t.mock.method(database, "getDB", () => ({
        command: async () => ({ ok: 1 })
    }));

    const response = await request(app).get("/api/health");

    assert.equal(response.status, 200);
    assert.equal(response.body.status, "healthy");
    assert.equal(response.body.database, "connected");
    assert.equal(typeof response.body.uptime, "number");
});

test("GET /api/health should return 503 when ping fails", async (t) => {
    t.mock.method(database, "getDB", () => ({
        command: async () => {
            throw new Error("MongoDB unavailable");
        }
    }));

    const response = await request(app).get("/api/health");

    assert.equal(response.status, 503);
    assert.equal(response.body.status, "unhealthy");
    assert.equal(response.body.database, "unavailable");
});