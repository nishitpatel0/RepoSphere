const mongoose = require("mongoose");

const collaboratorSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      default: "",
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Collaborator email is required"],
      trim: true,
      lowercase: true,
    },
    name: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted"],
      default: "pending",
    },
    invitedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const repositorySchema = new mongoose.Schema(
  {
    // Repository Name
    name: {
      type: String,
      required: [true, "Repository name is required"],
      trim: true,
      minlength: [3, "Repository name must be at least 3 characters"],
      maxlength: [80, "Repository name cannot exceed 80 characters"],
      match: [
        /^[a-zA-Z0-9._-]+$/,
        "Repository name contains invalid characters",
      ],
    },

    // Repository Description
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Description cannot exceed 300 characters"],
    },

    // Programming Language
    language: {
      type: String,
      default: "",
      trim: true,
      maxlength: [50, "Language cannot exceed 50 characters"],
    },

    // Repository Visibility
    visibility: {
      type: String,
      enum: {
        values: ["Public", "Private"],
        message: "Visibility must be Public or Private",
      },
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
      required: [true, "Repository owner is required"],
      trim: true,
    },

    // Repository Branches
    branches: {
      type: [String],
      default: ["main"],
    },

    // Repository Collaborators & Pending Invites
    collaborators: {
      type: [collaboratorSchema],
      default: [],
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

    // Student Project Showcase Status
    isShowcased: {
      type: Boolean,
      default: false,
    },

    // Date When Repository Was Added to Showcase
    showcasedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Repository", repositorySchema);