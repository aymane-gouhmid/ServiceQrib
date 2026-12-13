const { invalid, object } = require("./provider.validator");

function review(body) {
    object(body, "body", ["score", "comment"], ["score", "comment"]);
    if (!Number.isInteger(body.score) || body.score < 1 || body.score > 5) invalid("score");
    if (typeof body.comment !== "string" || !body.comment.trim() || body.comment.trim().length > 2000) invalid("comment");
    return { score: body.score, comment: body.comment.trim() };
}

function moderation(body) {
    object(body, "body", ["status"], ["status"]);
    if (!["published", "rejected"].includes(body.status)) invalid("status");
    return body.status;
}

module.exports = { review, moderation };
