// Additive seed: never deletes, updates or restores existing documents.
// The development target additionally requires explicit flags and an unchanged baseline.
const { createHash } = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const { MongoClient, ObjectId, BSON } = require("../../backend/node_modules/mongodb");
const professions = require("../data/professions");
const { names, coordinates } = require("../data/khouribga");

const databaseName = "local_services_integration_test";
const deliveryTestDatabase = "serviceqrib_final_delivery_test";
const uri = "mongodb://127.0.0.1:27017";
const developmentDatabase = "local_services";
const developmentBaseline = {
    documents: "b94292e50f4236db0b044fd519dd5c2bea7b3556eb0b0fe17328d0788b556b03",
    indexes: "99eb155e5d94f1169d59b7bdd9ec04744b3afe9dc101b5cafc85932c69d7915d",
    options: "0f0b5f0a7301763b9b73135bba2134bb9cffeb58d8d7d7a76b3e6448467bb292"
};

function id(kind, index) {
    return new ObjectId(createHash("sha256").update(`serviceqrib-khouribga-${kind}-${index}`).digest("hex").slice(0, 24));
}

function expectedBaseline(args) {
    const prefixes = { documents: "--baseline-documents-sha256=", indexes: "--baseline-indexes-sha256=", options: "--baseline-options-sha256=" };
    const values = Object.fromEntries(Object.entries(prefixes).map(([key, prefix]) => {
        const matches = args.filter(arg => arg.startsWith(prefix));
        if (matches.length > 1) throw new Error(`Duplicate ${key} baseline`);
        return [key, matches[0]?.slice(prefix.length)];
    }));
    if (Object.values(values).every(value => value === undefined)) return developmentBaseline;
    if (!args.includes("--confirm-custom-baseline") || Object.values(values).some(value => !/^[0-9a-f]{64}$/.test(value || ""))) {
        throw new Error("Custom baseline requires explicit confirmation and all three SHA-256 values");
    }
    return values;
}

async function captureBaseline(db) {
    const hashes = { documents: createHash("sha256"), indexes: createHash("sha256"), options: createHash("sha256") };
    const collections = (await db.listCollections().toArray()).sort((a, b) => a.name.localeCompare(b.name));
    const fixtureIds = kind => Array.from({ length: names.length }, (_, index) => id(kind, index));
    const counts = {};
    for (const collection of collections) {
        const filter = collection.name === "users" ? { _id: { $nin: fixtureIds("user") } } :
            collection.name === "providers" ? { _id: { $nin: fixtureIds("provider") } } : {};
        const docs = await db.collection(collection.name).find(filter).sort({ _id: 1 }).toArray();
        const indexes = (await db.collection(collection.name).indexes()).sort((a, b) => a.name.localeCompare(b.name));
        counts[collection.name] = { documents: docs.length, indexes: indexes.length };
        hashes.documents.update(collection.name).update(BSON.EJSON.stringify(docs, { relaxed: false }));
        hashes.indexes.update(collection.name).update(BSON.EJSON.stringify(indexes, { relaxed: false }));
        hashes.options.update(collection.name).update(BSON.EJSON.stringify(collection.options, { relaxed: false }));
    }
    return { counts, documents: hashes.documents.digest("hex"), indexes: hashes.indexes.digest("hex"), options: hashes.options.digest("hex") };
}

function fixture(index, profession, now) {
    const userId = id("user", index), providerId = id("provider", index);
    const email = `khouribga.provider${String(index + 1).padStart(2, "0")}@serviceqrib.test`;
    const phone = `FICTIF-KH-${String(index + 1).padStart(2, "0")}`;
    return {
        user: { _id: userId, email, passwordHash: "!SEED_ACCOUNT_DISABLED!", role: "PROVIDER",
            profile: { firstName: names[index][0], lastName: names[index][1], phone },
            isActive: true, createdAt: now, updatedAt: now },
        provider: { _id: providerId, userId, fullName: names[index].join(" "),
            profession: { id: profession._id, name: profession.name },
            description: `Interventions de ${profession.name.toLowerCase()} à Khouribga et ses environs.`,
            contact: { phone, email }, location: { type: "Point", coordinates: coordinates(index) },
            address: { city: "Khouribga", region: "Béni Mellal-Khénifra" },
            rating: { average: null, count: 0 },
            availability: { status: ["available", "busy", "unavailable"][index % 3], updatedAt: now },
            isPublished: true, createdAt: now, updatedAt: now }
    };
}

async function verifyFixtures(db, session) {
    const options = session ? { session } : {};
    const allProfessions = await db.collection("professions").find({ slug: { $in: professions.map(p => p.slug) }, isActive: true }, options).toArray();
    if (allProfessions.length !== 10) throw new Error("Fixture conflict: ten active seed professions are required");
    const bySlug = new Map(allProfessions.map(p => [p.slug, p]));
    let present = 0;
    for (let index = 0; index < names.length; index++) {
        const expected = fixture(index, bySlug.get(professions[index % professions.length].slug), new Date(0));
        const user = await db.collection("users").findOne({ _id: expected.user._id }, options);
        const provider = await db.collection("providers").findOne({ _id: expected.provider._id }, options);
        if (!user && !provider) continue;
        if (!user || !provider) throw new Error(`Partial fixture ${index + 1}: missing ${user ? "provider" : "user"}`);
        present++;
        const fields = [
            ["user.email", user.email, expected.user.email], ["user.passwordHash", user.passwordHash, expected.user.passwordHash],
            ["user.role", user.role, expected.user.role], ["user.profile", user.profile, expected.user.profile],
            ["user.isActive", user.isActive, true], ["provider.userId", provider.userId, expected.provider.userId],
            ["provider.fullName", provider.fullName, expected.provider.fullName], ["provider.profession", provider.profession, expected.provider.profession],
            ["provider.description", provider.description, expected.provider.description], ["provider.contact", provider.contact, expected.provider.contact],
            ["provider.location", provider.location, expected.provider.location], ["provider.address", provider.address, expected.provider.address],
            ["provider.rating", provider.rating, expected.provider.rating], ["provider.availability.status", provider.availability?.status, expected.provider.availability.status],
            ["provider.isPublished", provider.isPublished, true]
        ];
        for (const [field, actual, wanted] of fields) {
            if (!isDeepStrictEqual(actual, wanted)) throw new Error(`Fixture conflict ${index + 1}: ${field}`);
        }
        for (const [field, value] of [["user.createdAt", user.createdAt], ["user.updatedAt", user.updatedAt],
            ["provider.createdAt", provider.createdAt], ["provider.updatedAt", provider.updatedAt],
            ["provider.availability.updatedAt", provider.availability?.updatedAt]]) {
            if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new Error(`Fixture conflict ${index + 1}: ${field}`);
        }
    }
    if (present !== 0 && present !== names.length) throw new Error(`Partial fixture set: ${present} of ${names.length} pairs`);
    return { present, bySlug };
}

async function addToDatabase(client, targetName) {
    const db = client.db(targetName);
    const session = client.startSession();
    try {
        let inserted = 0;
        await session.withTransaction(async () => {
            const { present, bySlug } = await verifyFixtures(db, session);
            if (present === names.length) { inserted = 0; return; }
            const now = new Date();
            inserted = 0;
            for (let index = 0; index < names.length; index++) {
                const profession = bySlug.get(professions[index % professions.length].slug);
                const { user, provider } = fixture(index, profession, now);
                // MongoDB sessions must not run parallel operations in a transaction.
                await db.collection("users").insertOne(user, { session });
                await db.collection("providers").insertOne(provider, { session });
                inserted++;
            }
        });
        return inserted;
    } finally {
        await session.endSession();
    }
}

// Exported helper is intentionally restricted to the isolated test database.
async function addKhouribga(client) { return addToDatabase(client, databaseName); }

async function main() {
    const testDatabase = process.env.MONGODB_DB_NAME;
    const testTarget = process.env.NODE_ENV === "test" &&
        (testDatabase === databaseName || (testDatabase === deliveryTestDatabase &&
            process.argv.includes("--confirm-isolated-delivery-test"))) &&
        process.argv.includes("--confirm-test-khouribga");
    const devEnvironment = process.env.NODE_ENV === "development" && process.env.MONGODB_DB_NAME === developmentDatabase;
    const inspectTarget = devEnvironment && process.argv.includes("--inspect-development-baseline");
    const checkTarget = devEnvironment && process.argv.includes("--check-development-khouribga");
    const devTarget = devEnvironment &&
        process.argv.includes("--confirm-development-khouribga") && process.argv.includes("--confirm-backup-and-maintenance");
    if (process.env.MONGODB_URI !== uri || (!testTarget && !devTarget && !checkTarget && !inspectTarget)) throw new Error("Refusing unconfirmed or unauthorized database target");
    const client = new MongoClient(uri);
    try {
        await client.connect();
        if (devTarget || checkTarget || inspectTarget) {
            const db = client.db(developmentDatabase);
            const hello = await db.admin().command({ hello: 1 });
            if (hello.setName !== "rs0" || !hello.isWritablePrimary) throw new Error("Expected writable rs0 primary");
            const baseline = await captureBaseline(db);
            if (inspectTarget) {
                console.log(JSON.stringify({ ...baseline, message: "Read-only baseline inspection; no writes performed." }));
                return;
            }
            const expectedCounts = { professions: { documents: 10, indexes: 3 }, providers: { documents: 80, indexes: 6 },
                refresh_tokens: { documents: 0, indexes: 3 }, reviews: { documents: 234, indexes: 3 }, users: { documents: 101, indexes: 2 } };
            if (JSON.stringify(baseline.counts) !== JSON.stringify(expectedCounts) ||
                Object.entries(expectedBaseline(process.argv)).some(([key, value]) => baseline[key] !== value)) {
                throw new Error("Development baseline differs; refusing migration");
            }
            const { present } = await verifyFixtures(db);
            if (checkTarget) {
                console.log(`Development baseline verified; validated fixture pairs: ${present}. No writes performed.`);
                return;
            }
        }
        console.log(`Khouribga fixtures inserted: ${await addToDatabase(client, testTarget ? testDatabase : developmentDatabase)}`);
    } finally { await client.close(); }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { addKhouribga, captureBaseline, expectedBaseline, verifyFixtures, id, databaseName, uri };
