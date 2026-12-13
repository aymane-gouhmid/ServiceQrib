const { test } = require("node:test");
const assert = require("node:assert/strict");
const { review, moderation } = require("../../src/validators/review.validator");

test("review validator trims comments and preserves integer scores", () => {
    assert.deepEqual(review({ score: 4, comment: "  Bon service  " }), { score: 4, comment: "Bon service" });
});

test("review validator rejects invalid scores, comments and server-owned fields", () => {
    const bodies = [
        {}, { score: "5", comment: "x" }, { score: 1.5, comment: "x" },
        { score: 0, comment: "x" }, { score: 6, comment: "x" },
        { score: 5, comment: " " }, { score: 5, comment: "x".repeat(2001) },
        { score: 5, comment: "x", clientId: "other" }, { score: 5, comment: "x", status: "published" },
        { score: { $gt: 0 }, comment: "x" }
    ];
    for (const body of bodies) assert.throws(() => review(body), { code: "VALIDATION_ERROR" });
});

test("moderation only accepts published or rejected with no extra fields", () => {
    assert.equal(moderation({ status: "published" }), "published");
    assert.equal(moderation({ status: "rejected" }), "rejected");
    for (const body of [{}, { status: "pending" }, { status: "published", score: 5 }]) {
        assert.throws(() => moderation(body), { code: "VALIDATION_ERROR" });
    }
});
