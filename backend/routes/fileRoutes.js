
const express = require("express");
const mongoose = require("mongoose");
const File = require("../models/File");
const Repository = require("../models/Repository");

const router = express.Router();

const MAX_CONTENT_SIZE = 1048576;

// Validate File Data
const validateFileData = (data, isUpdate = false) => {
  const errors = [];

  if (!isUpdate || data.name !== undefined) {
    if (typeof data.name !== "string" || !data.name.trim()) {
      errors.push("File name is required");
    } else {
      const name = data.name.trim();

      if (name.length > 255) {
        errors.push("File name cannot exceed 255 characters");
      }

      if (
        /[\/\\\x00-\x1F]/.test(name) ||
        name === "." ||
        name === ".."
      ) {
        errors.push("Invalid file name");
      }
    }
  }

  if (data.path !== undefined) {
    if (typeof data.path !== "string") {
      errors.push("File path must be a text value");
    } else {
      const path = data.path.trim();

      if (path.length > 500) {
        errors.push("File path cannot exceed 500 characters");
      }

      if (
        path.startsWith("/") ||
        /[\\\x00-\x1F]/.test(path) ||
        path.split("/").some((part) => part === "..")
      ) {
        errors.push("Invalid file path");
      }
    }
  }

  if (data.content !== undefined) {
    if (typeof data.content !== "string") {
      errors.push("File content must be a text value");
    } else if (
      Buffer.byteLength(data.content, "utf8") > MAX_CONTENT_SIZE
    ) {
      errors.push("File content cannot exceed 1 MB");
    }
  }

  if (data.language !== undefined) {
    if (typeof data.language !== "string") {
      errors.push("Language must be a text value");
    } else if (data.language.trim().length > 50) {
      errors.push("Language cannot exceed 50 characters");
    }
  }

  return errors;
};

// Check Duplicate File
const findDuplicateFile = async (
  repositoryId,
  name,
  path,
  excludeId = null
) => {
  const escapedName = name.trim().replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

  const escapedPath = (path || "").trim().replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

  const filter = {
    repositoryId,
    name: { $regex: new RegExp(`^${escapedName}$`, "i") },
    path: { $regex: new RegExp(`^${escapedPath}$`, "i") },
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  return await File.findOne(filter);
};

// Handle File Errors
const handleFileError = (res, error, defaultMessage) => {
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

  if (error.code === 11000) {
    return res.status(409).json({
      message: "File already exists",
    });
  }

  return res.status(500).json({
    message: defaultMessage,
    error: error.message,
  });
};

// Get All Files of a Repository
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

    const files = await File.find({
      repositoryId,
    }).sort({ createdAt: -1 });

    return res.status(200).json(files);
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch files",
      error: error.message,
    });
  }
});

// Create File
router.post("/", async (req, res) => {
  try {
    const { repositoryId, name, path, content, language } = req.body;

    if (!repositoryId || !name) {
      return res.status(400).json({
        message: "Repository ID and file name are required",
      });
    }

    if (!mongoose.isValidObjectId(repositoryId)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

    const errors = validateFileData(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    // Check Whether Repository Exists
    const repository = await Repository.findById(repositoryId);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    const cleanName = name.trim();
    const cleanPath = path ? path.trim() : "";

    // Check Duplicate File
    const existingFile = await findDuplicateFile(
      repositoryId,
      cleanName,
      cleanPath
    );

    if (existingFile) {
      return res.status(409).json({
        message: "File already exists",
      });
    }

    const file = await File.create({
      repositoryId,
      name: cleanName,
      path: cleanPath,
      content: content !== undefined ? content : "",
      language: language ? language.trim() : "",
    });

    return res.status(201).json({
      message: "File created successfully",
      file,
    });
  } catch (error) {
    return handleFileError(
      res,
      error,
      "Failed to create file"
    );
  }
});

// Get Single File
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid file ID",
      });
    }

    const file = await File.findById(req.params.id);

    if (!file) {
      return res.status(404).json({
        message: "File not found",
      });
    }

    return res.status(200).json(file);
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch file",
      error: error.message,
    });
  }
});

// Update File
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid file ID",
      });
    }

    const file = await File.findById(req.params.id);

    if (!file) {
      return res.status(404).json({
        message: "File not found",
      });
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length === 0
    ) {
      return res.status(400).json({
        message: "At least one field is required to update",
      });
    }

    const errors = validateFileData(req.body, true);

    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    // Check Duplicate File Name and Path
    const updatedName =
      req.body.name !== undefined
        ? req.body.name.trim()
        : file.name;

    const updatedPath =
      req.body.path !== undefined
        ? req.body.path.trim()
        : file.path;

    if (
      req.body.name !== undefined ||
      req.body.path !== undefined
    ) {
      const existingFile = await findDuplicateFile(
        file.repositoryId,
        updatedName,
        updatedPath,
        file._id
      );

      if (existingFile) {
        return res.status(409).json({
          message: "File already exists",
        });
      }
    }

    if (req.body.name !== undefined) {
      file.name = updatedName;
    }

    if (req.body.path !== undefined) {
      file.path = updatedPath;
    }

    if (req.body.content !== undefined) {
      file.content = req.body.content;
    }

    if (req.body.language !== undefined) {
      file.language = req.body.language.trim();
    }

    await file.save();

    return res.status(200).json({
      message: "File updated successfully",
      file,
    });
  } catch (error) {
    return handleFileError(
      res,
      error,
      "Failed to update file"
    );
  }
});

// Delete File
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid file ID",
      });
    }

    const deletedFile = await File.findByIdAndDelete(
      req.params.id
    );

    if (!deletedFile) {
      return res.status(404).json({
        message: "File not found",
      });
    }

    return res.status(200).json({
      message: "File deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to delete file",
      error: error.message,
    });
  }
});

module.exports = router;
