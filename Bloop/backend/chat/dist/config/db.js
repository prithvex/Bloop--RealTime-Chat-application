import mongoose from "mongoose";
const connectDB = async () => {
    const url = process.env.MONGO_URI;
    if (!url) {
        throw new Error("MONGO_URI is not defined in env variable");
    }
    try {
        await mongoose.connect(url, {
            dbName: "ChatMicroserviceApp",
        });
        console.log(" Connected to mongodb Successfully");
    }
    catch (e) {
        console.log("Failed to connect to mongodb: ", e);
    }
};
export default connectDB;
//# sourceMappingURL=db.js.map