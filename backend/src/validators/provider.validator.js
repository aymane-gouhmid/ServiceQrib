const { ObjectId } = require("mongodb");
const { createAppError } = require("../utils/errors");

function invalid(field, message = "Invalid value") {
    throw createAppError("VALIDATION_ERROR", 400, "Validation failed", [{ field, message }]);
}

function object(value, field, allowed, required = []) {
    if (!value || typeof value !== "object" || Array.isArray(value)) invalid(field);
    if (Object.keys(value).some(key => !allowed.includes(key))) invalid(field, "Unknown field");
    if (required.some(key => !Object.hasOwn(value, key))) invalid(field, "Missing field");
}

function text(value, field, max) {
    if (typeof value !== "string" || !value.trim() || value.trim().length > max) invalid(field);
    return value.trim();
}

function id(value, field = "id") {
    if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) invalid(field);
    return new ObjectId(value);
}

function profile(body, partial = false) {
    const fields = ["fullName", "professionId", "description", "contact", "location", "address"];
    object(body, "body", fields, partial ? [] : fields.slice(0, 5));
    if (!Object.keys(body).length) invalid("body", "Body must not be empty");
    const result = {};
    if (body.fullName !== undefined) result.fullName = text(body.fullName, "fullName", 100);
    if (body.description !== undefined) result.description = text(body.description, "description", 2000);
    if (body.professionId !== undefined) result.professionId = id(body.professionId, "professionId");
    if (body.contact !== undefined) {
        object(body.contact, "contact", ["phone", "email"], partial ? [] : ["phone"]);
        if (!Object.keys(body.contact).length) invalid("contact");
        if (body.contact.phone !== undefined) {
            const phone = text(body.contact.phone, "contact.phone", 16);
            if (!/^\+?[0-9]{9,15}$/.test(phone)) invalid("contact.phone");
            result["contact.phone"] = phone;
        }
        if (body.contact.email !== undefined) {
            const email = text(body.contact.email, "contact.email", 254).toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid("contact.email");
            result["contact.email"] = email;
        }
    }
    if (body.location !== undefined) {
        object(body.location, "location", ["type", "coordinates"], ["type", "coordinates"]);
        const coords = body.location.coordinates;
        if (body.location.type !== "Point" || !Array.isArray(coords) || coords.length !== 2 ||
            !coords.every(Number.isFinite) || Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90) invalid("location");
        result.location = { type: "Point", coordinates: coords };
    }
    if (body.address !== undefined) {
        object(body.address, "address", ["city", "region"], ["city", "region"]);
        result.address = { city: text(body.address.city, "address.city", 100), region: text(body.address.region, "address.region", 100) };
    }
    return result;
}

module.exports = { invalid, object, id, profile };
