const path = require("node:path");

const backendPath = path.resolve(__dirname, "../../backend");

require(require.resolve("dotenv", {
    paths: [backendPath]
})).config({
    path: path.join(backendPath, ".env")
});

const {
    connectDB,
    closeDB
} = require("../../backend/src/config/database");

const userSchema = require("../../backend/src/models/user.schema");
const professionSchema = require("../../backend/src/models/profession.schema");
const providerSchema = require("../../backend/src/models/provider.schema");
const reviewSchema = require("../../backend/src/models/review.schema");
const refreshTokenSchema = require("../../backend/src/models/refresh-token.schema");
const indexes = require("./indexes");

const collections = [
    { name: "users", validator: userSchema },
    { name: "professions", validator: professionSchema },
    { name: "providers", validator: providerSchema },
    { name: "reviews", validator: reviewSchema },
    { name: "refresh_tokens", validator: refreshTokenSchema }
];

async function initializeDatabase() {
    try {
        const db = await connectDB();

        console.log("Starting database initialization...");

        const existingCollections = await db
            .listCollections({}, { nameOnly: true })
            .toArray();

        const existingNames = new Set(
            existingCollections.map(collection => collection.name)
        );

        for (const collection of collections) {
            const options = {
                validator: collection.validator,
                validationLevel: "strict",
                validationAction: "error"
            };

            if (existingNames.has(collection.name)) {
                await db.command({
                    collMod: collection.name,
                    ...options
                });

                console.log(`Validator updated: ${collection.name}`);
            } else {
                await db.createCollection(
                    collection.name,
                    options
                );

                console.log(`Collection created: ${collection.name}`);
            }
        }
        console.log("Starting indexes creation...");

        for (const [collectionName, collectionIndexes] of Object.entries(indexes)) {
            const createdIndexes = await db
                .collection(collectionName)
                .createIndexes(collectionIndexes);

            console.log(
                `Indexes ensured for ${collectionName}: ${createdIndexes.join(", ")}`
            );
        }
        console.log("Database initialization completed successfully.");
    } catch (error) {
        console.error("Database initialization failed:", error.message);
        process.exitCode = 1;
    } finally {
        await closeDB();
    }
}

initializeDatabase();