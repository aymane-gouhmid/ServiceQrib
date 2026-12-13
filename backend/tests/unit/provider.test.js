const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ObjectId } = require("mongodb");
const { profile } = require("../../src/validators/provider.validator");

function valid() {
    return { fullName: "Test User", professionId: new ObjectId().toHexString(), description: "Service", contact: { phone: "+212600000101" }, location: { type: "Point", coordinates: [-7.5, 33.5] } };
}

test("profile validator rejects malformed coordinates and unknown nested fields", () => {
    for (const coordinates of [[181, 0], [0, -91], ["0", 0], [0], [0, 0, 0], [NaN, 0]]) {
        assert.throws(() => profile({ ...valid(), location: { type: "Point", coordinates } }), { code: "VALIDATION_ERROR" });
    }
    assert.throws(() => profile({ ...valid(), contact: { phone: "+212600000101", private: true } }), { code: "VALIDATION_ERROR" });
});

test("profile validator rejects server-owned and empty fields", () => {
    for (const key of ["userId", "_id", "rating", "isPublished", "createdAt", "updatedAt", "availability"]) {
        assert.throws(() => profile({ ...valid(), [key]: {} }), { code: "VALIDATION_ERROR" });
    }
    assert.throws(() => profile({}, true), { code: "VALIDATION_ERROR" });
});

test("partial contact updates preserve other contact fields through dotted keys", () => {
    const result = profile({ contact: { email: " USER@EXAMPLE.COM " } }, true);
    assert.deepEqual(result, { "contact.email": "user@example.com" });
});
