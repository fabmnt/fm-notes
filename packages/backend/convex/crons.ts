import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("purge expired trash", { hours: 24 }, internal.trash.purgeExpired, {});

export default crons;
