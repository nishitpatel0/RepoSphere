
const express = require("express");
const mongoose = require("mongoose");
const Repository = require("../models/Repository");
const File = require("../models/File");
const Commit = require("../models/Commit");

const router = express.Router();

// Get Repository Health Score
router.get("/:repositoryId", async (req, res) => {
  try {
    const { repositoryId } = req.params;
    const { userId } = req.query;

    if (!mongoose.Types.ObjectId.isValid(repositoryId)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

    if (!userId) {
      return res.status(400).json({
        message: "User ID is required",
      });
    }

    // Find Repository
    const repository = await Repository.findById(repositoryId);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    // Check Repository Owner
    if (repository.owner !== userId) {
      return res.status(403).json({
        message: "You are not allowed to view this health score",
      });
    }

    // Fetch Repository Files
    const files = await File.find({
      repositoryId: repositoryId,
    });

    // Fetch Repository Commits
    const commits = await Commit.find({
      repository: repositoryId,
    });

    // README Score (25 Points)
    const hasReadme = files.some((file) => {
      const fileName = file.name.toLowerCase();
      const filePath = file.path.toLowerCase();

      return (
        fileName === "readme.md" ||
        fileName === "readme" ||
        filePath.endsWith("/readme.md") ||
        filePath.endsWith("/readme")
      );
    });

    const readmeScore = hasReadme ? 25 : 0;

    // Description Score (20 Points)
    const descriptionScore = repository.description?.trim() ? 20 : 0;

    // Activity Score (20 Points)
    let activityScore = 0;

    if (commits.length > 0) {
      const latestCommit = commits.reduce((latest, commit) => {
        return new Date(commit.createdAt) > new Date(latest.createdAt)
          ? commit
          : latest;
      });

      const daysSinceActivity =
        (Date.now() - new Date(latestCommit.createdAt).getTime()) /
        (1000 * 60 * 60 * 24);

      if (daysSinceActivity <= 7) {
        activityScore = 20;
      } else if (daysSinceActivity <= 30) {
        activityScore = 15;
      } else if (daysSinceActivity <= 90) {
        activityScore = 10;
      } else {
        activityScore = 5;
      }
    } else if (files.length > 0) {
      activityScore = 5;
    }

    // Stars Score (15 Points)
    const starCount = repository.stars?.length || 0;
    const starsScore = Math.min(starCount * 3, 15);

    // Profile Completion Score (20 Points)
    let profileScore = 0;

    const token = req.headers.authorization?.replace("Bearer ", "");

    if (token && process.env.SUPABASE_ANON_KEY) {
      const profileResponse = await fetch(
        "https://ejooxyhgoeimmceqhoko.supabase.co/auth/v1/user",
        {
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: process.env.SUPABASE_ANON_KEY,
          },
        }
      );

      if (profileResponse.ok) {
        const profile = await profileResponse.json();
        const metadata = profile.user_metadata || {};

        if (metadata.full_name || metadata.name) profileScore += 5;
        if (metadata.username) profileScore += 5;
        if (metadata.avatar_url) profileScore += 5;
        if (profile.email) profileScore += 5;
      }
    }

    // Calculate Total Health Score
    const totalScore =
      readmeScore +
      descriptionScore +
      activityScore +
      starsScore +
      profileScore;

    // Send Health Score Response
    res.json({
      repositoryId,
      repositoryName: repository.name,
      score: totalScore,
      total: 100,

      breakdown: {
        readme: readmeScore,
        description: descriptionScore,
        activity: activityScore,
        stars: starsScore,
        profile: profileScore,
      },

      details: {
        hasReadme,
        descriptionAdded: Boolean(repository.description?.trim()),
        totalCommits: commits.length,
        totalFiles: files.length,
        totalStars: starCount,
      },
    });
  } catch (error) {
    console.error("Health score error:", error);

    res.status(500).json({
      message: "Failed to calculate repository health score",
      error: error.message,
    });
  }
});

module.exports = router;
