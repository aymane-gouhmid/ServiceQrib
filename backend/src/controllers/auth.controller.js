const authService = require("../services/auth.service");

async function register(req, res, next) {
    try {
        const user = await authService.register(req.body);

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: user
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    register
};