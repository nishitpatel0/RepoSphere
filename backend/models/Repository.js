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

const fileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      default: "",
    },
    path: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false }
);

const pendingFileSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  content: {
    type: String,
    default: "",
  },
  path: {
    type: String,
    default: "",
    trim: true,
  },
  uploadedByEmail: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
  },
  uploadedByName: {
    type: String,
    default: "",
    trim: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },
});

const repositorySchema = new mongoose.Schema(
  {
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

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Description cannot exceed 300 characters"],
    },

    language: {
      type: String,
      default: "",
      trim: true,
      maxlength: [50, "Language cannot exceed 50 characters"],
    },

    visibility: {
      type: String,
      enum: {
        values: ["Public", "Private"],
        message: "Visibility must be Public or Private",
      },
      default: "Public",
    },

    initializeReadme: {
      type: Boolean,
      default: false,
    },

    owner: {
      type: String,
      required: [true, "Repository owner is required"],
      trim: true,
    },

    branches: {
      type: [String],
      default: ["main"],
    },

    collaborators: {
      type: [collaboratorSchema],
      default: [],
    },

    files: {
      type: [fileSchema],
      default: [],
    },

    pendingFiles: {
      type: [pendingFileSchema],
      default: [],
    },

    stars: {
      type: [String],
      default: [],
    },

    forkedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Repository",
      default: null,
    },

    forks: {
      type: [String],
      default: [],
    },

    isShowcased: {
      type: Boolean,
      default: false,
    },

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