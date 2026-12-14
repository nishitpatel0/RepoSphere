
const mongoose = require("mongoose");

const fileSchema = new mongoose.Schema(
  {
    // Repository ID
    repositoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Repository",
      required: [true, "Repository ID is required"],
    },

    // File Name
    name: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
      minlength: [1, "File name cannot be empty"],
      maxlength: [255, "File name cannot exceed 255 characters"],
      validate: {
        validator: function (value) {
          return (
            typeof value === "string" &&
            value.trim() !== "" &&
            !/[\/\\\x00-\x1F]/.test(value) &&
            value !== "." &&
            value !== ".."
          );
        },
        message: "Invalid file name",
      },
    },

    // File Path
    path: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "File path cannot exceed 500 characters"],
    },

    // File Content
    content: {
      type: String,
      default: "",
      validate: {
        validator: function (value) {
          return typeof value === "string" && value.length <= 1048576;
        },
        message: "File content cannot exceed 1 MB",
      },
    },

    // Programming Language
    language: {
      type: String,
      default: "",
      trim: true,
      maxlength: [50, "Language cannot exceed 50 characters"],
    },
  },
  { timestamps: true }
);

// Prevent duplicate file names inside the same repository path
fileSchema.index(
  { repositoryId: 1, path: 1, name: 1 },
  { unique: true }
);

module.exports = mongoose.model("File", fileSchema);
