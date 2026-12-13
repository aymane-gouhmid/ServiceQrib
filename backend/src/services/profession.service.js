const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");

async function listProfessions(query) {
    if (Object.keys(query).some(key => key !== "active") ||
        (query.active !== undefined && !["true", "false"].includes(query.active))) {
        throw createAppError("VALIDATION_ERROR", 400, "Validation failed", [
            { field: "active", message: "Invalid profession filter" }
        ]);
    }

    return getDB().collection("professions")
        .find({ isActive: query.active !== "false" })
        .project({ _id: 1, name: 1, slug: 1, isActive: 1 })
        .sort({ name: 1, _id: 1 })
        .toArray();
}

module.exports = { listProfessions };
