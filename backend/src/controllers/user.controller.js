const { getCurrentUser, updateCurrentUser, listCurrentReviews } = require("../services/user.service");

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

async function updateMe(req, res, next) {
    try { return res.json({ data: { user: await updateCurrentUser(req.auth.userId, req.body) } }); }
    catch (error) { return next(error); }
}

async function getMyReviews(req, res, next) {
    try { return res.json(await listCurrentReviews(req.auth.userId, req.query)); }
    catch (error) { return next(error); }
}

module.exports = { getMe, updateMe, getMyReviews };
