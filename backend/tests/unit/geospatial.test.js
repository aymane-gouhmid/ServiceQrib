const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseNearbyQuery } = require("../../src/validators/search.validator");

test("nearby validation applies defaults in meters and preserves longitude latitude order", () => {
    const result = parseNearbyQuery({ longitude: "-9.5981", latitude: "30.4278" });
    assert.deepEqual(result, {
        longitude: -9.5981, latitude: 30.4278, radius: 10000,
        page: 1, limit: 20, match: {}
    });
});

test("nearby validation accepts coordinate and radius boundaries", () => {
    const result = parseNearbyQuery({ longitude: "-180", latitude: "90", radius: "100000" });
    assert.equal(result.longitude, -180);
    assert.equal(result.latitude, 90);
    assert.equal(result.radius, 100000);
});

test("nearby validation rejects malformed or ambiguous inputs", () => {
    const valid = { longitude: "0", latitude: "0" };
    const invalidQueries = [
        {}, { longitude: "0" }, { latitude: "0" },
        { ...valid, longitude: "181" }, { ...valid, latitude: "-91" },
        { ...valid, longitude: "" }, { ...valid, latitude: "NaN" },
        { ...valid, longitude: "Infinity" }, { ...valid, longitude: "0x10" },
        { ...valid, latitude: ["0", "1"] }, { ...valid, longitude: { $ne: null } },
        { ...valid, radius: "0" }, { ...valid, radius: "-1" },
        { ...valid, radius: "100001" }, { ...valid, radius: "abc" },
        { ...valid, radius: "Infinity" }, { ...valid, extra: "x" },
        { ...valid, page: "0" }, { ...valid, limit: "101" },
        { ...valid, professionId: "bad" }, { ...valid, availability: "free" },
        { ...valid, minRating: "0" }
    ];
    for (const query of invalidQueries) {
        assert.throws(() => parseNearbyQuery(query), { code: "VALIDATION_ERROR", statusCode: 400 });
    }
});
