const database = require("../config/database");

async function checkHealth(req, res) {
    try {
        const db = database.getDB();

        await db.command({ ping: 1 });

        res.status(200).json({
            status: "healthy",
            service: "ServiceQrib API",
            database: "connected",
            uptime: process.uptime(),
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(503).json({
            status: "unhealthy",
            service: "ServiceQrib API",
            database: "unavailable",
            timestamp: new Date().toISOString()
        });
    }
}

module.exports = { checkHealth };