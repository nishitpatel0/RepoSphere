const express = require("express");
const mongoose = require("mongoose");
const Commit = require("../models/Commit");
const Repository = require("../models/Repository");
const File = require("../models/File");
const User = require("../models/User");

const router = express.Router();

const validateCommitData = (data) => {
  const errors = [];

  if (typeof data.message !== "string" || !data.message.trim()) {
    errors.push("Commit message is required");
  }

  if (!data.repository) {
    errors.push("Repository ID is required");
  } else if (!mongoose.isValidObjectId(data.repository)) {
    errors.push("Invalid repository ID");
  }

  if (!data.author && !data.email) {
    errors.push("Author ID is required");
  }

  if (data.files !== undefined) {
    if (!Array.isArray(data.files)) {
      errors.push("Files must be an array");
    } else if (
      !data.files.every((fileId) => mongoose.isValidObjectId(fileId))
    ) {
      errors.push("Invalid file ID");
    }
  }

  return errors;
};

router.post("/", async (req, res) => {
  try {
    const errors = validateCommitData(req.body || {});

    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    const { message, repository, author, email, username, files } = req.body;

    const existingRepository = await Repository.findById(repository);
    if (!existingRepository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    let existingAuthor = null;

    if (author && mongoose.isValidObjectId(author)) {
      existingAuthor = await User.findById(author);
    }

    if (!existingAuthor && author) {
      existingAuthor = await User.findOne({
        $or: [{ supabaseId: author }, { userId: author }, { uid: author }],
      });
    }

    if (!existingAuthor && email) {
      existingAuthor = await User.findOne({ email: email.toLowerCase() });
    }

    if (!existingAuthor && email) {
      const baseUsername = (username || email.split("@")[0]).trim();
      const uniqueUsername = `${baseUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
      try {
        existingAuthor = await User.create({
          username: uniqueUsername,
          email: email.toLowerCase(),
          password: "supabase_auth_user_placeholder",
          supabaseId: author || undefined,
        });
      } catch {
        existingAuthor = await User.findOne({ email: email.toLowerCase() });
      }
    }

    if (!existingAuthor) {
      existingAuthor = await User.findOne();
    }

    if (!existingAuthor) {
      return res.status(404).json({
        message: "Author not found in database",
      });
    }

    const fileIds = files || [];

    if (fileIds.length > 0) {
      const existingFiles = await File.find({
        _id: { $in: fileIds },
        repositoryId: repository,
      });

      if (existingFiles.length !== new Set(fileIds.map(String)).size) {
        return res.status(400).json({
          message:
            "One or more files are invalid or do not belong to this repository",
        });
      }
    }

    const commit = new Commit({
      message: message.trim(),
      repository,
      author: existingAuthor._id,
      files: fileIds,
    });

    await commit.save();

    const populatedCommit = await Commit.findById(commit._id)
      .populate("repository", "name description language")
      .populate("author", "username email")
      .populate("files");

    return res.status(201).json({
      message: "Commit created successfully",
      commit: populatedCommit,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: error.message,
      });
    }

    if (error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid data format",
      });
    }

    return res.status(500).json({
      message: error.message || "Commit creation failed",
      error: error.message,
    });
  }
});

router.get("/repository/:repositoryId", async (req, res) => {
  try {
    const { repositoryId } = req.params;

    if (!mongoose.isValidObjectId(repositoryId)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

    const repository = await Repository.findById(repositoryId);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    const commits = await Commit.find({
      repository: repositoryId,
    })
      .populate("author", "username email")
      .populate("files")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      message: "Repository commits fetched successfully",
      commits,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch commits",
      error: error.message,
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid commit ID",
      });
    }

    const commit = await Commit.findById(id)
      .populate("repository", "name description language")
      .populate("author", "username email")
      .populate("files");

    if (!commit) {
      return res.status(404).json({
        message: "Commit not found",
      });
    }

    return res.status(200).json({
      commit,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch commit",
      error: error.message,
    });
  }
});

module.exports = router;