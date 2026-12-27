import mongoose from "mongoose";

export default async function connectDB() {
  try {
    const uri = process.env.MongoDB_URI;
    if (process.env.NODE_ENV === "production") {
      const target = new mongoose.mongo.MongoClient(uri).db().databaseName;
      if (target === "test" || target !== process.env.EXPECTED_DB_NAME) {
        throw new Error("Unexpected production database");
      }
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
