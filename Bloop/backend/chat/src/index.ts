import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js";
import chatRoutes from "./routes/chat.js"
import cors from "cors";
import { setServers } from "node:dns/promises";

setServers(["1.1.1.1", "8.8.8.8"]);

dotenv.config();

connectDB();

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/v1", chatRoutes);

// Global JSON error handler (prevents HTML error pages)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("Chat service error:", err);
    res.status(err.status || 500).json({
        message: err.message || "Internal Server Error",
    });
});

const port = process.env.PORT || 5002;

app.listen(port, () => {
    console.log(`Server is Running on port - ${port}`);
});