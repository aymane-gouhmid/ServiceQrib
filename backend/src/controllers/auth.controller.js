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

async function login(req, res, next) {
    try {
        const result = await authService.login(req.body);

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: result.user,
            accessToken: result.accessToken
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    register,
    login
};