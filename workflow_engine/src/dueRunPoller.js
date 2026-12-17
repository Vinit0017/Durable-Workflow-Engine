import * as engineQueries from "../queries/workflow.queries.js";

export class DueRunPoller{
    constructor(engine, {intervalMs= 500} ={}){
        this.engine = engine;
        this.intervalMs = intervalMs;

        this.running = false;
        this.timer = null;
        this.inFlight = null;
    }

    start(){
        if(this.running)return;
        this.running = true;
        this.scheduleNext(0);
    }

    async stop(){
        if(!this.running)return;
        this.running = false;
        if(this.timer){
            clearTimeout(this.timer);
            this.timer = null;
        }
        if(this.inFlight) await this.inFlight;
    }

    scheduleNext(delaysMs = this.intervalMs){
        if(!this.running)return;
        this.timer = setTimeout(async() =>{
            try{
                await this.promoteDueRuns();
            }catch(err){
                console.error("DueRunPoller error", err);
            }finally{
                this.scheduleNext(this.intervalMs);
            }
        }, delaysMs);
        this.timer.unref?.();
    }

    async promoteDueRuns(){
        const now = new Date();
        const result = await engineQueries.updateManyWorkflowStatus("WAITING", now, "PENDING", null);
        return result.count;
    }
}