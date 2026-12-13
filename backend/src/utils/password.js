const argon2 = require("argon2");

async function hashPassword(password) {
    return await argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1
    });
}

async function verifyPassword(passwordHash, password) {
    return await argon2.verify(passwordHash, password);
}

module.exports = {
    hashPassword,
    verifyPassword
};