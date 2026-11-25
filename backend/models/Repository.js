
const mongoose = require("mongoose");

const repositorySchema = new mongoose.Schema(
  {
    // Repository Name
    name: {
      type: String,
      required: true,
      trim: true,
    },

    // Repository Description
    description: {
      type: String,
      default: "",
      trim: true,
    },

    // Programming Language
    language: {
      type: String,
      default: "",
      trim: true,
    },

    // Repository Visibility
    visibility: {
      type: String,
      enum: ["Public", "Private"],
      default: "Public",
    },

    // Initialize README File
    initializeReadme: {
      type: Boolean,
      default: false,
    },

    // Repository Owner
    owner: {
      type: String,
      required: true,
    },

    // Repository Stars
    stars: {
      type: [String],
      default: [],
    },

    // Original Repository ID
    forkedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Repository",
      default: null,
    },

    // Users Who Forked This Repository
    forks: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Repository", repositorySchema);
