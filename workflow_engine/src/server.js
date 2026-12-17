import "dotenv/config";
import { express, urlencoded } from "express";
import { errorHandler } from "../middleware/customErrorHandler";
import instantiateEngine, { dueRunPoller, worker } from "../middleware/instantiateEngine";
const app = express();

app.use(express.json());
app.use(urlencoded({extended:true}));
app.use(instantiateEngine);

app.use("/v1", runRouter);

app.use(errorHandler);

const PORT = process.env.PORT;
const server = app.listen(PORT, (err) =>{
    if(err) throw err;
    console.log(`Express is listening on port: ${PORT}`);
});

worker.start();
dueRunPoller.start();

async function shutdown(signal) {
    console.log(`Recieved shutdown signal ${signal}. Shutting down...`);
    await dueRunPoller.stop();
    await worker.stop();
    server.close(() =>{
        process.exit(0);
    });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));