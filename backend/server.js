require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const repositoryRoutes = require("./routes/repositoryRoutes");
const testRoutes = require("./routes/testRoutes");
const fileRoutes = require("./routes/fileRoutes");
const commitRoutes = require("./routes/commitRoutes");
const healthRoutes = require("./routes/healthRoutes");

const app = express();

app.use(
  cors({
    origin: [
      "https://reposphere-frontend-rqww.onrender.com",
      "http://127.0.0.1:5173",
      process.env.FRONTEND_URL,
      /\.trycloudflare\.com$/,
    ].filter(Boolean),
    credentials: true,
  })
);
app.use(express.json({ limit: "5mb" }));

const UserProfileSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    avatarUrl: { type: String, default: "" },
  },
  { timestamps: true }
);

const UserProfileModel =
  mongoose.models.UserProfile ||
  mongoose.model("UserProfile", UserProfileSchema);

app.get("/", (_req, res) =>
  res.json({ message: "RepoSphere API is running" })
);

app.get("/api/health", (_req, res) =>
  res.json({ status: "ok" })
);

app.get("/api/user-avatar/:userId", async (req, res) => {
  try {
    const doc = await UserProfileModel.findOne({ userId: req.params.userId });
    res.json({ avatarUrl: doc?.avatarUrl || "" });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch avatar" });
  }
});

app.post("/api/user-avatar", async (req, res) => {
  try {
    const { userId, avatarUrl } = req.body;
    if (!userId || !avatarUrl) {
      return res.status(400).json({ message: "userId and avatarUrl required" });
    }
    const doc = await UserProfileModel.findOneAndUpdate(
      { userId },
      { avatarUrl },
      { upsert: true, new: true }
    );
    res.json({ avatarUrl: doc.avatarUrl });
  } catch (err) {
    res.status(500).json({ message: "Failed to save avatar" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/repositories", repositoryRoutes);
app.use("/api/test", testRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/commits", commitRoutes);

// Repository Health Score Routes
app.use("/api/health-score", healthRoutes);

const PORT = process.env.PORT || 5000;

const MONGO_URI =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/RepoSphere";

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("MongoDB connected successfully");

    app.listen(PORT, "0.0.0.0", () =>
      console.log(`RepoSphere backend running on http://localhost:${PORT}`)
    );
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });