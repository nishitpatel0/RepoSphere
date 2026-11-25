
const express = require("express");
const mongoose = require("mongoose");
const Repository = require("../models/Repository");

const router = express.Router();

// Create Repository
router.post("/", async (req, res) => {
  try {
    const {
      name,
      description,
      language,
      visibility,
      initializeReadme,
      owner,
    } = req.body;

    if (!name || !owner) {
      return res.status(400).json({
        message: "Repository name and owner are required",
      });
    }

    const existingRepository = await Repository.findOne({
      name,
      owner,
    });

    if (existingRepository) {
      return res.status(400).json({
        message: "Repository with this name already exists",
      });
    }

    const repository = new Repository({
      name,
      description,
      language,
      visibility,
      initializeReadme,
      owner,
    });

    await repository.save();

    res.status(201).json({
      message: "Repository created successfully",
      repository,
    });
  } catch (error) {
    res.status(500).json({
      message: "Repository creation failed",
      error: error.message,
    });
  }
});

// Get All Repositories
router.get("/", async (req, res) => {
  try {
    const filter = req.query.owner
      ? { owner: req.query.owner }
      : {};

    const repositories = await Repository.find(filter).sort({
      createdAt: -1,
    });

    res.status(200).json({
      repositories,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch repositories",
      error: error.message,
    });
  }
});

// Get Single Repository
router.get("/:id", async (req, res) => {
  try {
    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    res.status(200).json({
      repository,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch repository",
      error: error.message,
    });
  }
});

// Star Repository
router.post("/:id/star", async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        message: "User ID is required",
      });
    }

    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    if (repository.stars.includes(userId)) {
      return res.status(400).json({
        message: "Repository already starred",
      });
    }

    repository.stars.push(userId);

    await repository.save();

    res.status(200).json({
      message: "Repository starred successfully",
      starCount: repository.stars.length,
      starred: true,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to star repository",
      error: error.message,
    });
  }
});

// Unstar Repository
router.delete("/:id/star", async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        message: "User ID is required",
      });
    }

    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    repository.stars = repository.stars.filter(
      (id) => id !== userId
    );

    await repository.save();

    res.status(200).json({
      message: "Repository unstarred successfully",
      starCount: repository.stars.length,
      starred: false,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to unstar repository",
      error: error.message,
    });
  }
});

// Get Repository Stars
router.get("/:id/stars", async (req, res) => {
  try {
    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    res.status(200).json({
      starCount: repository.stars.length,
      stars: repository.stars,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch repository stars",
      error: error.message,
    });
  }
});

// Fork Repository
router.post("/:id/fork", async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        message: "User ID is required",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

    const originalRepository = await Repository.findById(
      req.params.id
    );

    if (!originalRepository) {
      return res.status(404).json({
        message: "Original repository not found",
      });
    }

    if (originalRepository.visibility !== "Public") {
      return res.status(403).json({
        message: "Only public repositories can be forked",
      });
    }

    if (originalRepository.owner === userId) {
      return res.status(400).json({
        message: "You cannot fork your own repository",
      });
    }

    const existingFork = await Repository.findOne({
      forkedFrom: originalRepository._id,
      owner: userId,
    });

    if (existingFork) {
      return res.status(400).json({
        message: "You have already forked this repository",
      });
    }

    const forkedRepository = new Repository({
      name: originalRepository.name,
      description: originalRepository.description,
      language: originalRepository.language,
      visibility: "Public",
      initializeReadme: originalRepository.initializeReadme,
      owner: userId,
      stars: [],
      forkedFrom: originalRepository._id,
    });

    await forkedRepository.save();

    originalRepository.forks.push(userId);
    await originalRepository.save();

    res.status(201).json({
      message: "Repository forked successfully",
      repository: forkedRepository,
    });
  } catch (error) {
    res.status(500).json({
      message: "Repository fork failed",
      error: error.message,
    });
  }
});

// Update Repository
router.put("/:id", async (req, res) => {
  try {
    const {
      name,
      description,
      language,
      visibility,
      initializeReadme,
    } = req.body;

    const repository = await Repository.findByIdAndUpdate(
      req.params.id,
      {
        name,
        description,
        language,
        visibility,
        initializeReadme,
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    res.status(200).json({
      message: "Repository updated successfully",
      repository,
    });
  } catch (error) {
    res.status(500).json({
      message: "Repository update failed",
      error: error.message,
    });
  }
});

// Delete Repository
router.delete("/:id", async (req, res) => {
  try {
    const repository = await Repository.findByIdAndDelete(
      req.params.id
    );

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    res.status(200).json({
      message: "Repository deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: "Repository deletion failed",
      error: error.message,
    });
  }
});

module.exports = router;