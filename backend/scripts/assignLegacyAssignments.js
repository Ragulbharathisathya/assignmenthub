require("dotenv").config();
const mongoose = require("mongoose");
const Assignment = require("../models/Assignment");
const User = require("../models/User");

const run = async () => {
    const ownerEmail = process.env.LEGACY_ASSIGNMENT_OWNER_EMAIL?.trim().toLowerCase();
    if (!process.env.MONGO_URI || !ownerEmail) {
        throw new Error("Set MONGO_URI and LEGACY_ASSIGNMENT_OWNER_EMAIL before running this migration.");
    }

    await mongoose.connect(process.env.MONGO_URI);
    const owner = await User.findOne({ email: ownerEmail });
    if (!owner) throw new Error("No registered account matches LEGACY_ASSIGNMENT_OWNER_EMAIL.");

    const result = await Assignment.updateMany(
        { $or: [{ ownerId: { $exists: false } }, { ownerId: null }] },
        { $set: { ownerId: owner._id } }
    );
    console.log(`Assigned ${result.modifiedCount} legacy assignments to ${owner.email}.`);
};

run()
    .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(async () => mongoose.disconnect());
