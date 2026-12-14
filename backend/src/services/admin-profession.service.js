const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");
const { id, invalid, object } = require("../validators/provider.validator");
const { transaction } = require("./provider.service");

function name(value) {
    if (typeof value !== "string") invalid("name");
    const normalized = value.normalize("NFC").trim().replace(/\s+/gu, " ");
    if (!normalized || normalized.length > 100) invalid("name");
    return normalized;
}

function slug(value) {
    if (typeof value !== "string" || value.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) invalid("slug");
    return value;
}

function duplicate(error) {
    if (error.code === 11000) throw createAppError("CONFLICT", 409, "Resource conflict");
    throw error;
}

async function ensureNameIndex() {
    const indexes = await getDB().collection("professions").indexes();
    const index = indexes.find(item => item.name === "idx_professions_name_unique");
    if (!index || !index.unique || index.sparse || index.partialFilterExpression || index.key?.name !== 1 ||
        Object.keys(index.key).length !== 1 || index.collation?.locale !== "fr" ||
        index.collation?.strength !== 2) {
        throw new Error("Required profession name index is missing or invalid");
    }
}

async function list(query) {
    if (Object.keys(query).some(key => key !== "active") ||
        (query.active !== undefined && !["true", "false"].includes(query.active))) invalid("active");
    const filter = query.active === undefined ? {} : { isActive: query.active === "true" };
    return getDB().collection("professions").find(filter)
        .project({ _id: 1, name: 1, slug: 1, isActive: 1, createdAt: 1 })
        .sort({ name: 1, _id: 1 }).toArray();
}

async function create(body) {
    object(body, "body", ["name", "slug"], ["name", "slug"]);
    const profession = { name: name(body.name), slug: slug(body.slug), isActive: true, createdAt: new Date() };
    await ensureNameIndex();
    try { await getDB().collection("professions").insertOne(profession); }
    catch (error) { duplicate(error); }
    return profession;
}

async function update(rawId, body) {
    const professionId = id(rawId);
    object(body, "body", ["name", "slug", "isActive"]);
    if (!Object.keys(body).length) invalid("body");
    const changes = {};
    if (body.name !== undefined) changes.name = name(body.name);
    if (body.slug !== undefined) changes.slug = slug(body.slug);
    if (body.isActive !== undefined) {
        if (typeof body.isActive !== "boolean") invalid("isActive");
        changes.isActive = body.isActive;
    }
    if (changes.name !== undefined) await ensureNameIndex();
    try {
        return await transaction(async session => {
            const updated = await getDB().collection("professions").findOneAndUpdate(
                { _id: professionId }, { $set: changes, $inc: { providerRevision: 1 } },
                { session, returnDocument: "after", projection: { _id: 1, name: 1, slug: 1, isActive: 1, createdAt: 1 } }
            );
            if (!updated) throw createAppError("NOT_FOUND", 404, "Resource not found");
            if (changes.name !== undefined) {
                await getDB().collection("providers").updateMany(
                    { "profession.id": professionId },
                    { $set: { "profession.name": changes.name, updatedAt: new Date() } },
                    { session }
                );
            }
            return updated;
        });
    } catch (error) { duplicate(error); }
}

async function remove(rawId) {
    const professionId = id(rawId);
    await transaction(async session => {
        const professions = getDB().collection("professions");
        const locked = await professions.findOneAndUpdate(
            { _id: professionId }, { $inc: { providerRevision: 1 } },
            { session, returnDocument: "after" }
        );
        if (!locked) throw createAppError("NOT_FOUND", 404, "Resource not found");
        const used = await getDB().collection("providers").findOne(
            { "profession.id": professionId }, { session, projection: { _id: 1 } }
        );
        if (used) throw createAppError("CONFLICT", 409, "Resource conflict");
        await professions.deleteOne({ _id: professionId }, { session });
    });
}

module.exports = { list, create, update, remove };
