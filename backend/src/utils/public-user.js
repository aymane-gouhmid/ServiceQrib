function toPublicUser(user) {
    return {
        _id: user._id,
        email: user.email,
        role: user.role,
        profile: user.profile,
        isActive: user.isActive,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
    };
}

module.exports = {
    toPublicUser
};
