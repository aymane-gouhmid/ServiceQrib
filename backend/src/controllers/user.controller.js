const { getCurrentUser } = require("../services/user.service");

async function getMe(req, res, next) {
    try {
        const user = await getCurrentUser(req.auth.userId);

        return res.status(200).json({
            data: {
                user
            }
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    getMe
};
