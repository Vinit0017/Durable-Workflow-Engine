import prisma from "../config/db.config.js";
import { registerOrderFullfillment } from "../examples/order-fullfillment.js";
import { createEngine } from "../src/engine.js"

const engine = createEngine({db: prisma});
registerOrderFullfillment(engine);
export const worker = engine.createWorker();
export const dueRunPoller = engine.createDueRunPoller();

export default function instantiateEngine(req, _res, next){
    req.engine = engine;
    next();
}