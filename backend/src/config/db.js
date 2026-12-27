import mongoose from "mongoose";

export function matchesDatabase(uri, expected) {
  // The driver resolves an omitted database name to "test". It still needs explicit approval.
  return Boolean(expected) && new mongoose.mongo.MongoClient(uri).db().databaseName === expected;
}

export default async function connectDB() {
  try {
    const uri = process.env.MongoDB_URI;
    if (process.env.NODE_ENV === "production" && !matchesDatabase(uri, process.env.EXPECTED_DB_NAME)) {
      console.error("MongoDB_URI must resolve to the explicitly configured EXPECTED_DB_NAME.");
      process.exit(1);
    }
    await mongoose.connect(uri);
    const cluster = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!cluster.setName && cluster.msg !== "isdbgrid") {
      console.error("MongoDB needs a replica set or sharded cluster for checkout and notifications.");
      process.exit(1);
    }
    // Wait for unique indexes before accepting writes.
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  } catch {
    console.error("Unable to connect to MongoDB or initialize indexes.");
    process.exit(1);
  }
}
