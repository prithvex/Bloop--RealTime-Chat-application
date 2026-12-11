import amqp from "amqplib";
let channel;
export const connectRabbitMQ = async () => {
    try {
        const connection = await amqp.connect({
            protocol: "amqp",
            hostname: process.env.RABBITMQ_HOST || "localhost",
            port: 5672,
            username: process.env.RABBITMQ_USERNAME || "admin",
            password: process.env.RABBITMQ_PASSWORD || "admin123",
        });
        channel = await connection.createChannel();
        console.log("🐰 Connected to Rabbit MQ");
    }
    catch (e) {
        console.log(`Failed to connect to RabbitMQ ${e}`);
    }
};
//publish this msg to queue 
export const publishToQueue = async (queueName, message) => {
    if (!channel) {
        console.log("Rabbit MQ channel is not initialized");
        return;
    }
    await channel.assertQueue(queueName, { durable: true });
    channel.sendToQueue(queueName, Buffer.from(JSON.stringify(message)), {
        persistent: true,
    });
};
//# sourceMappingURL=rabbitMq.js.map