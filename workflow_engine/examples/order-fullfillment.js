import { setTimeout as delay } from "node:timers/promises";

export function registerOrderFullfillment(engine){
    engine.workflow("order-fulfillment", async({input, step}) =>{
        const charge = await step.run("charge", async() =>{
            await delay(50);
            return {
                chargeId: `ch_${input.orderId}`,
                amount: input.amount,
                chargedAt: new Date().toISOString(),
            };
        });

        const reservation = await step.run("reserve", async() =>{
            await delay(50);
            return {
                reservationId: `res_${input.orderId}`,
                items: input.items,
            };
        });

        const email = await step.run("email", async() =>{
            await delay(50);
            return {
                sentTo: input.email,
                status: "SENT",
            };
        });

        return {
            orderId: input.orderId,
            chargeId: charge.chargeId,
            reservationId: reservation.reservationId,
            emailStatus: email.status,
        };
    });
}