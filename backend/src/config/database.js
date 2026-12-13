const { MongoClient } = require("mongodb");

let client;
let db;

async function connectDB() {
    if (db) {
        return db;
    }

    const uri = process.env.MONGODB_URI;
    const dbName = process.env.MONGODB_DB_NAME;

    if (!uri || !dbName) {
        throw new Error("Missing MongoDB configuration");
    }

    client = new MongoClient(uri);

    try {
        await client.connect();

        const database = client.db(dbName);

        await database.command({ ping: 1 });

        db = database;

        console.log(`MongoDB connected: ${dbName}`);

        return db;
    } catch (error) {
        await client.close();
        client = undefined;
        throw error;
    }
}

function getDB() {
    if (!db) {
        throw new Error("Database not initialized");
    }

    return db;
}

function getClient() {
    if (!client) {
        throw new Error("Database client not initialized");
    }

    return client;
}

async function closeDB() {
    if (client) {
        await client.close();

        client = undefined;
        db = undefined;

        console.log("MongoDB connection closed");
    }
}

module.exports = {
    connectDB,
    getDB,
    getClient,
    closeDB
};
