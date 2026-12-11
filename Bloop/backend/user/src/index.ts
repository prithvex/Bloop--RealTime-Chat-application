import express from "express";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import { setServers } from "node:dns/promises";
import { createClient } from "redis";
import userRoutes from "./routes/user.js"
import { connectRabbitMQ } from "./config/rabbitMq.js";
import cors from "cors";

setServers(["1.1.1.1", "8.8.8.8"]);

dotenv.config(); // to read .env variables

connectDB(); // this ensures the connection of mogodb

// Rabbit MQ connection Here 
connectRabbitMQ();


// get the redis 
const redisUrl = process.env.REDIS_URI;

if (!redisUrl) {
  throw new Error("REDIS_URI is missing from .env");
}
export const redisClient = createClient({
  url: redisUrl,
});

//connect with the redis 
redisClient
    .connect()
    .then(()=> console.log("connected to redis"))
    .catch(console.error)


const app = express();

app.use(express.json());

app.use(cors());

app.use("/api/v1", userRoutes);

// Global JSON error handler (prevents HTML error pages)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("User service error:", err);
  res.status(err.status || 500).json({
    message: err.message || "Internal Server Error",
  });
});

const port = process.env.PORT || 5050;

app.listen(port, () => {
    console.log(`Server is Running on the port ${port}`)
})