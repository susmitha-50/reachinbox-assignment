import { database } from "./database";
import { redisConnection } from "./redis";

async function checkConnections() {
  try {
    await database.query("SELECT 1");
    console.log("PostgreSQL connection: OK");

    await redisConnection.ping();
    console.log("Redis connection: OK");
  } catch (error) {
    console.error("Connection check failed:", error);
  } finally {
    await database.end();
    redisConnection.disconnect();
  }
}

checkConnections();