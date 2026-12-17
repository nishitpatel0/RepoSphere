const express = require("express");
const mongoose = require("mongoose");
const Repository = require("../models/Repository");
const Commit = require("../models/Commit");

const router = express.Router();

const sendInviteEmailViaBrevo = async ({
  to,
  replyTo,
  subject,
  html,
}) => {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.SENDER_EMAIL;

  if (!apiKey || !senderEmail) {
    throw new Error(
      "Server missing BREVO_API_KEY or SENDER_EMAIL in environment variables"
    );
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "RepoSphere Workspace", email: senderEmail },
      to: [{ email: to }],
      replyTo: replyTo ? { email: replyTo } : undefined,
      subject,
      htmlContent: html,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to send email via Brevo");
  }
  return data;
};

const validateRepositoryData = (data, isUpdate = false) => {
  const errors = [];

  if (!isUpdate || data.name !== undefined) {
    if (typeof data.name !== "string" || !data.name.trim()) {
      errors.push("Repository name is required");
    } else {
      const name = data.name.trim();

      if (name.length < 3 || name.length > 80) {
        errors.push("Repository name must be between 3 and 80 characters");
      }

      if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
        errors.push(
          "Repository name can only contain letters, numbers, dots, hyphens and underscores"
        );
      }
    }
  }

  if (data.description !== undefined) {
    if (typeof data.description !== "string") {
      errors.push("Description must be a text value");
    } else if (data.description.trim().length > 300) {
      errors.push("Description cannot exceed 300 characters");
    }
  }

  if (data.language !== undefined) {
    if (typeof data.language !== "string") {
      errors.push("Language must be a text value");
    } else if (data.language.trim().length > 50) {
      errors.push("Language cannot exceed 50 characters");
    }
  }

  if (data.visibility !== undefined) {
    if (!["Public", "Private"].includes(data.visibility)) {
      errors.push("Visibility must be Public or Private");
    }
  }

  if (data.initializeReadme !== undefined) {
    if (typeof data.initializeReadme !== "boolean") {
      errors.push("Initialize README must be true or false");
    }
  }

  if (data.branches !== undefined) {
    if (!Array.isArray(data.branches) || data.branches.length === 0) {
      errors.push("At least one branch is required");
    }
  }

  return errors;
};

const isDuplicateRepository = async (name, owner, excludeId = null) => {
  const filter = {
    owner,
    name: {
      $regex: new RegExp(
        `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i"
      ),
    },
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  return await Repository.findOne(filter);
};

const handleRepositoryError = (res, error, defaultMessage) => {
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
      message: "Repository with this name already exists",
    });
  }

  return res.status(500).json({
    message: defaultMessage,
    error: error.message,
  });
};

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

    if (typeof owner !== "string" || !owner.trim()) {
      return res.status(400).json({
        message: "Repository owner is required",
      });
    }

    const errors = validateRepositoryData(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    const cleanName = name.trim();

    const existingRepository = await isDuplicateRepository(
      cleanName,
      owner.trim()
    );

    if (existingRepository) {
      return res.status(409).json({
        message: "Repository with this name already exists",
      });
    }

    const repository = new Repository({
      name: cleanName,
      description:
        description !== undefined
          ? description.trim()
          : "No description added yet.",
      language: language ? language.trim() : "",
      visibility: visibility || "Public",
      initializeReadme:
        initializeReadme !== undefined ? initializeReadme : false,
      owner: owner.trim(),
    });

    await repository.save();

    return res.status(201).json({
      message: "Repository created successfully",
      repository,
    });
  } catch (error) {
    return handleRepositoryError(res, error, "Repository creation failed");
  }
});

router.get("/", async (req, res) => {
  try {
    const filter = req.query.owner ? { owner: req.query.owner } : {};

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

router.get("/dashboard-stats", async (req, res) => {
  try {
    const { owner, timeframe = "6M" } = req.query;

    if (!owner) {
      return res.status(400).json({ message: "Owner ID is required" });
    }

    const userRepos = await Repository.find({ owner });
    const repoIds = userRepos.map((repo) => repo._id);

    const totalRepos = userRepos.length;
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentReposCount = userRepos.filter(
      (r) => new Date(r.createdAt) >= sevenDaysAgo
    ).length;

    const totalCommits = await Commit.countDocuments({
      repository: { $in: repoIds },
    });

    const showcasedCount = userRepos.filter((r) => r.isShowcased).length;
    const totalStars = userRepos.reduce(
      (sum, r) => sum + (r.stars ? r.stars.length : 0),
      0
    );

    const uniqueContributors = new Set();
    userRepos.forEach((r) => {
      (r.stars || []).forEach((id) => {
        if (id !== owner) uniqueContributors.add(id);
      });
      (r.forks || []).forEach((id) => {
        if (id !== owner) uniqueContributors.add(id);
      });
      (r.collaborators || []).forEach((c) => {
        if (typeof c === "string" && c !== owner) {
          uniqueContributors.add(c);
        } else if (c && c.status === "accepted" && (c.userId || c.email)) {
          uniqueContributors.add(c.userId || c.email);
        }
      });
    });

    const now = new Date();
    let buckets = [];

    if (timeframe === "1D") {
      for (let i = 5; i >= 0; i--) {
        const end = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
        const start = new Date(end.getTime() - 4 * 60 * 60 * 1000);
        buckets.push({
          label: end.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
          start,
          end,
          count: 0,
        });
      }
    } else if (timeframe === "1W") {
      for (let i = 6; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(now.getDate() - i);
        const start = new Date(day.setHours(0, 0, 0, 0));
        const end = new Date(day.setHours(23, 59, 59, 999));
        buckets.push({
          label: start.toLocaleDateString("en-IN", { weekday: "short" }),
          start,
          end,
          count: 0,
        });
      }
    } else if (timeframe === "1M") {
      for (let i = 3; i >= 0; i--) {
        const end = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
        const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
        buckets.push({
          label: `Wk ${4 - i}`,
          start,
          end,
          count: 0,
        });
      }
    } else if (timeframe === "1Y") {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const start = new Date(d.getFullYear(), d.getMonth(), 1);
        const end = new Date(
          d.getFullYear(),
          d.getMonth() + 1,
          0,
          23,
          59,
          59,
          999
        );
        buckets.push({
          label: start.toLocaleDateString("en-IN", { month: "short" }),
          start,
          end,
          count: 0,
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const start = new Date(d.getFullYear(), d.getMonth(), 1);
        const end = new Date(
          d.getFullYear(),
          d.getMonth() + 1,
          0,
          23,
          59,
          59,
          999
        );
        buckets.push({
          label: start.toLocaleDateString("en-IN", { month: "short" }),
          start,
          end,
          count: 0,
        });
      }
    }

    const earliestDate = buckets[0].start;
    const commitsInRange = await Commit.find({
      repository: { $in: repoIds },
      createdAt: { $gte: earliestDate },
    });

    buckets.forEach((b) => {
      const cCount = commitsInRange.filter(
        (c) =>
          new Date(c.createdAt) >= b.start && new Date(c.createdAt) <= b.end
      ).length;

      const rCount = userRepos.filter(
        (r) =>
          new Date(r.createdAt) >= b.start && new Date(r.createdAt) <= b.end
      ).length;

      b.count = cCount + rCount;
    });

    const totalRangeActivity = buckets.reduce((sum, b) => sum + b.count, 0);
    const latestBucket = buckets[buckets.length - 1];
    const prevBucket = buckets[buckets.length - 2] || { count: 0 };

    let growthPercent = 0;
    if (prevBucket.count > 0) {
      growthPercent = Math.round(
        ((latestBucket.count - prevBucket.count) / prevBucket.count) * 100
      );
    } else if (latestBucket.count > 0) {
      growthPercent = 100;
    }

    return res.status(200).json({
      metrics: {
        totalRepos,
        recentReposCount,
        collaboratorsCount: uniqueContributors.size,
        totalCommits,
        showcasedCount,
        totalStars,
      },
      chart: {
        points: buckets.map((b) => ({ label: b.label, value: b.count })),
        totalRangeActivity,
        growthPercent,
        latestDate: now.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to load dashboard stats",
      error: error.message,
    });
  }
});

router.get("/showcase", async (req, res) => {
  try {
    const repositories = await Repository.find({
      visibility: "Public",
      isShowcased: true,
    }).sort({
      showcasedAt: -1,
    });

    res.status(200).json({
      message: "Showcase projects fetched successfully",
      repositories,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch showcase projects",
      error: error.message,
    });
  }
});

router.post("/:id/showcase", async (req, res) => {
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

    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    if (repository.owner !== userId) {
      return res.status(403).json({
        message: "You can only showcase your own repository",
      });
    }

    if (repository.visibility !== "Public") {
      return res.status(400).json({
        message: "Only public repositories can be showcased",
      });
    }

    if (repository.isShowcased) {
      return res.status(400).json({
        message: "Repository is already in Showcase",
      });
    }

    repository.isShowcased = true;
    repository.showcasedAt = new Date();

    await repository.save();

    res.status(200).json({
      message: "Repository added to Showcase successfully",
      repository,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to add repository to Showcase",
      error: error.message,
    });
  }
});

router.delete("/:id/showcase", async (req, res) => {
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

    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    if (repository.owner !== userId) {
      return res.status(403).json({
        message: "You can only remove your own repository",
      });
    }

    if (!repository.isShowcased) {
      return res.status(400).json({
        message: "Repository is not in Showcase",
      });
    }

    repository.isShowcased = false;
    repository.showcasedAt = null;

    await repository.save();

    res.status(200).json({
      message: "Repository removed from Showcase successfully",
      repository,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to remove repository from Showcase",
      error: error.message,
    });
  }
});

router.post("/:id/files/upload", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const { name, content, path, userId, userEmail, userName } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: "File name is required" });
    }

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).json({ message: "Repository not found" });
    }

    const isOwner = String(repository.owner) === String(userId);
    const cleanEmail = String(userEmail || "").trim().toLowerCase();
    const isAcceptedCollab = (repository.collaborators || []).some(
      (c) =>
        c.status === "accepted" &&
        ((c.email && c.email.toLowerCase() === cleanEmail) ||
          (c.userId && userId && String(c.userId) === String(userId)))
    );

    if (!isOwner && !isAcceptedCollab) {
      return res.status(403).json({ message: "No permission to upload files" });
    }

    if (isOwner) {
      if (!Array.isArray(repository.files)) {
        repository.files = [];
      }
      repository.files.push({
        name: String(name).trim(),
        content: content || "",
        path: path || String(name).trim(),
      });
      await repository.save();
      return res.status(200).json({
        message: "File added to repository",
        repository,
      });
    }

    if (!Array.isArray(repository.pendingFiles)) {
      repository.pendingFiles = [];
    }

    repository.pendingFiles.push({
      name: String(name).trim(),
      content: content || "",
      path: path || String(name).trim(),
      uploadedByEmail: cleanEmail,
      uploadedByName: userName || cleanEmail.split("@")[0] || "Collaborator",
      uploadedAt: new Date(),
      status: "pending",
    });

    await repository.save();

    return res.status(200).json({
      message: "File uploaded! Waiting for admin confirmation.",
      repository,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to upload file",
      error: error.message,
    });
  }
});

router.get("/:id/pending-files", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).json({ message: "Repository not found" });
    }

    return res.status(200).json({
      pendingFiles: repository.pendingFiles || [],
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch pending files",
      error: error.message,
    });
  }
});

router.patch("/:id/pending-files/:fileId/respond", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const { ownerId, action } = req.body;

    if (!["confirm", "reject"].includes(action)) {
      return res
        .status(400)
        .json({ message: "Action must be confirm or reject" });
    }

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).json({ message: "Repository not found" });
    }

    if (String(repository.owner) !== String(ownerId)) {
      return res
        .status(403)
        .json({ message: "Only admin/owner can confirm or reject files" });
    }

    if (!Array.isArray(repository.pendingFiles)) {
      repository.pendingFiles = [];
    }

    const index = repository.pendingFiles.findIndex(
      (f) => String(f._id) === String(req.params.fileId)
    );

    if (index === -1) {
      return res.status(404).json({ message: "Pending file not found" });
    }

    const pendingFile = repository.pendingFiles[index];

    if (action === "confirm") {
      if (!Array.isArray(repository.files)) {
        repository.files = [];
      }
      repository.files.push({
        name: pendingFile.name,
        content: pendingFile.content,
        path: pendingFile.path,
      });
    }

    repository.pendingFiles.splice(index, 1);
    await repository.save();

    return res.status(200).json({
      message:
        action === "confirm"
          ? "File confirmed and added to repository!"
          : "Pending file rejected and removed.",
      repository,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to process pending file",
      error: error.message,
    });
  }
});

router.post("/:id/collaborators/invite", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    if (!process.env.BREVO_API_KEY || !process.env.SENDER_EMAIL) {
      return res.status(500).json({
        message:
          "Server missing BREVO_API_KEY or SENDER_EMAIL in environment variables",
      });
    }

    const { emails, email, ownerId, ownerName, ownerEmail } = req.body;

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).json({ message: "Repository not found" });
    }

    if (String(repository.owner) !== String(ownerId)) {
      return res.status(403).json({
        message: "Only the repository owner can invite collaborators",
      });
    }

    const rawEmails = Array.isArray(emails)
      ? emails
      : String(email || "")
          .split(/[\s,;]+/)
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);

    const uniqueEmails = [...new Set(rawEmails)];

    if (uniqueEmails.length === 0) {
      return res
        .status(400)
        .json({ message: "Please enter at least one Gmail address" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalidEmails = uniqueEmails.filter((e) => !emailRegex.test(e));
    if (invalidEmails.length > 0) {
      return res.status(400).json({
        message: `Invalid email address(es): ${invalidEmails.join(", ")}`,
      });
    }

    if (
      ownerEmail &&
      uniqueEmails.includes(String(ownerEmail).trim().toLowerCase())
    ) {
      return res.status(400).json({
        message: "You cannot invite your own owner email address",
      });
    }

    if (!Array.isArray(repository.collaborators)) {
      repository.collaborators = [];
    }

    const backendBase = (
      process.env.BACKEND_URL || "https://reposphere-backend-hka2.onrender.com"
    ).replace(/\/$/, "");

    const sentList = [];
    const skippedList = [];

    for (const targetEmail of uniqueEmails) {
      const alreadyExists = repository.collaborators.some(
        (c) => (c.email || String(c)).toLowerCase() === targetEmail
      );

      if (alreadyExists) {
        skippedList.push(targetEmail);
        continue;
      }

      const targetName = targetEmail.split("@")[0];
      const acceptLink = `${backendBase}/api/repositories/${
        repository._id
      }/collaborators/accept-via-mail?email=${encodeURIComponent(targetEmail)}`;

      await sendInviteEmailViaBrevo({
        to: targetEmail,
        replyTo: ownerEmail,
        subject: `${ownerName || "A developer"} invited you to collaborate on "${
          repository.name
        }"`,
        html: `
          <div style="font-family:Arial,sans-serif;background:#0d0b14;color:#f4f4f6;padding:28px;border-radius:14px;max-width:520px;margin:auto;border:1px solid #2e244d;">
            <h2 style="color:#c084fc;margin-top:0;">RepoSphere Collaboration Invite</h2>
            <p style="font-size:14px;line-height:1.6;color:#d4d0e0;">
              <strong>${ownerName || "Repository Owner"}</strong> has invited you to collaborate on
              <strong style="color:#ffffff;">${repository.name}</strong> (${
          repository.language || "Project"
        }).
            </p>
            <p style="font-size:13px;color:#9e99b0;">
              Click the button below on your Mobile or PC to review and accept the invitation.
            </p>
            <div style="margin:26px 0;">
              <a href="${acceptLink}" style="background:#9333ea;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:bold;display:inline-block;">
                Open Collaboration Invitation
              </a>
            </div>
            <p style="font-size:11px;color:#7a758c;word-break:break-all;">
              Or copy this link into your browser:<br/>${acceptLink}
            </p>
          </div>
        `,
      });

      repository.collaborators.push({
        userId: "",
        email: targetEmail,
        name: targetName,
        status: "pending",
        invitedAt: new Date(),
      });

      sentList.push(targetEmail);
    }

    await repository.save();

    return res.status(200).json({
      message:
        sentList.length > 0
          ? `Invitation mail sent to: ${sentList.join(", ")}${
              skippedList.length > 0
                ? ` (Already invited: ${skippedList.join(", ")})`
                : ""
            }`
          : "All entered email addresses are already invited or collaborators.",
      repository,
    });
  } catch (error) {
    console.error("Brevo invite error:", error);
    return res.status(500).json({
      message: error.message || "Failed to send invitation email",
    });
  }
});

router.get("/:id/collaborators/accept-via-mail", async (req, res) => {
  try {
    const { email } = req.query;
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (!mongoose.isValidObjectId(req.params.id) || !cleanEmail) {
      return res.status(400).send("<h2>Invalid Invitation Link</h2>");
    }

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).send("<h2>Repository not found</h2>");
    }

    const collab = (repository.collaborators || []).find(
      (c) => (c.email || String(c)).toLowerCase() === cleanEmail
    );

    if (!collab) {
      return res
        .status(404)
        .send("<h2>Invitation not found or cancelled by owner</h2>");
    }

    if (collab.status === "accepted") {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>RepoSphere — Already Accepted</title>
        </head>
        <body style="margin:0;background:#09080d;color:#f4f4f6;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;">
          <div style="background:#13111c;border:1px solid #9333ea;border-radius:16px;padding:30px;max-width:400px;width:100%;text-align:center;">
            <div style="font-size:44px;margin-bottom:10px;">✅</div>
            <h2 style="color:#c084fc;margin:0 0 10px;">Already Accepted!</h2>
            <p style="color:#d4d0e0;font-size:14px;line-height:1.6;">
              <strong>${cleanEmail}</strong> is already an active collaborator on <strong>${repository.name}</strong>.
            </p>
          </div>
        </body>
        </html>
      `);
    }

    return res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>RepoSphere — Accept Invitation</title>
      </head>
      <body style="margin:0;background:#09080d;color:#f4f4f6;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;">
        <div style="background:#13111c;border:1px solid #9333ea;border-radius:16px;padding:30px;max-width:410px;width:100%;text-align:center;">
          <div style="font-size:40px;margin-bottom:10px;">🤝</div>
          <h2 style="color:#c084fc;margin:0 0 10px;">Collaboration Invitation</h2>
          <p style="color:#d4d0e0;font-size:14px;line-height:1.6;">
            You have been invited as <strong>${cleanEmail}</strong> to collaborate on
            <strong style="color:#ffffff;">${repository.name}</strong> (${repository.language || "Project"}).
          </p>
          <form method="POST" action="/api/repositories/${repository._id}/collaborators/accept-via-mail" style="margin-top:24px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
            <input type="hidden" name="email" value="${cleanEmail}" />
            <button type="submit" name="action" value="accept" style="background:#9333ea;color:#ffffff;border:none;padding:12px 24px;border-radius:10px;font-size:15px;font-weight:bold;cursor:pointer;">
              ✓ Accept Invitation
            </button>
            <button type="submit" name="action" value="decline" style="background:#262136;color:#d4d0e0;border:1px solid #3f3759;padding:12px 20px;border-radius:10px;font-size:14px;cursor:pointer;">
              ✕ Decline
            </button>
          </form>
        </div>
      </body>
      </html>
    `);
  } catch (error) {
    return res
      .status(500)
      .send("<h2>Something went wrong while loading invite</h2>");
  }
});

router.post(
  "/:id/collaborators/accept-via-mail",
  express.urlencoded({ extended: true }),
  async (req, res) => {
    try {
      const cleanEmail = String(req.body.email || "").trim().toLowerCase();
      const action = req.body.action || "accept";

      if (!mongoose.isValidObjectId(req.params.id) || !cleanEmail) {
        return res.status(400).send("<h2>Invalid Request</h2>");
      }

      const repository = await Repository.findById(req.params.id);
      if (!repository) {
        return res.status(404).send("<h2>Repository not found</h2>");
      }

      const index = (repository.collaborators || []).findIndex(
        (c) => (c.email || String(c)).toLowerCase() === cleanEmail
      );

      if (index === -1) {
        return res
          .status(404)
          .send("<h2>Invitation not found or already handled</h2>");
      }

      if (action === "decline") {
        repository.collaborators.splice(index, 1);
        await repository.save();

        return res.send(`
          <!DOCTYPE html>
          <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <title>RepoSphere — Invitation Declined</title>
          </head>
          <body style="margin:0;background:#09080d;color:#f4f4f6;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;">
            <div style="background:#13111c;border:1px solid #ef4444;border-radius:16px;padding:30px;max-width:400px;width:100%;text-align:center;">
              <div style="font-size:44px;margin-bottom:10px;">❌</div>
              <h2 style="color:#f87171;margin:0 0 10px;">Invitation Declined</h2>
              <p style="color:#d4d0e0;font-size:14px;line-height:1.6;">
                You have declined the collaboration invite for <strong>${repository.name}</strong>.
              </p>
            </div>
          </body>
          </html>
        `);
      }

      repository.collaborators[index].status = "accepted";
      await repository.save();

      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>RepoSphere — Invitation Accepted</title>
        </head>
        <body style="margin:0;background:#09080d;color:#f4f4f6;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;">
          <div style="background:#13111c;border:1px solid #9333ea;border-radius:16px;padding:30px;max-width:400px;width:100%;text-align:center;">
            <div style="font-size:44px;margin-bottom:10px;">✅</div>
            <h2 style="color:#c084fc;margin:0 0 10px;">Collaboration Accepted!</h2>
            <p style="color:#d4d0e0;font-size:14px;line-height:1.6;">
              <strong>${cleanEmail}</strong> is now an active collaborator on <strong>${repository.name}</strong>.
            </p>
            <p style="color:#9e99b0;font-size:13px;">
              Open RepoSphere on your PC/Laptop and log in with this Gmail to Push, Pull &amp; Edit code!
            </p>
          </div>
        </body>
        </html>
      `);
    } catch (error) {
      return res
        .status(500)
        .send("<h2>Something went wrong while processing your response</h2>");
    }
  }
);

router.patch("/:id/collaborators/respond", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const { email, userId, name, action } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (!["accept", "decline"].includes(action)) {
      return res
        .status(400)
        .json({ message: "Action must be accept or decline" });
    }

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).json({ message: "Repository not found" });
    }

    const index = (repository.collaborators || []).findIndex(
      (c) =>
        (c.userId && userId && String(c.userId) === String(userId)) ||
        (c.email && c.email.toLowerCase() === cleanEmail)
    );

    if (index === -1) {
      return res
        .status(404)
        .json({ message: "Collaboration invite not found or cancelled" });
    }

    if (action === "accept") {
      repository.collaborators[index].status = "accepted";
      if (userId) repository.collaborators[index].userId = userId;
      if (name) repository.collaborators[index].name = name;
    } else {
      repository.collaborators.splice(index, 1);
    }

    await repository.save();

    return res.status(200).json({
      message:
        action === "accept"
          ? "Collaboration accepted! Full Push & Pull access unlocked."
          : "Collaboration invitation declined.",
      repository,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to respond to collaboration request",
      error: error.message,
    });
  }
});

router.delete("/:id/collaborators", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const { email } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();

    const repository = await Repository.findById(req.params.id);
    if (!repository) {
      return res.status(404).json({ message: "Repository not found" });
    }

    repository.collaborators = (repository.collaborators || []).filter(
      (c) => (c.email || String(c)).toLowerCase() !== cleanEmail
    );

    await repository.save();

    return res.status(200).json({
      message: "Collaborator removed successfully",
      repository,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to remove collaborator",
      error: error.message,
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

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

router.post("/:id/star", async (req, res) => {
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

router.delete("/:id/star", async (req, res) => {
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

    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    repository.stars = repository.stars.filter((id) => id !== userId);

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

router.get("/:id/stars", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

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

    const originalRepository = await Repository.findById(req.params.id);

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

router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

    const repository = await Repository.findById(req.params.id);

    if (!repository) {
      return res.status(404).json({
        message: "Repository not found",
      });
    }

    const errors = validateRepositoryData(req.body, true);

    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({
        message: "At least one field is required to update",
      });
    }

    if (req.body.name !== undefined) {
      const cleanName = req.body.name.trim();

      const existingRepository = await isDuplicateRepository(
        cleanName,
        repository.owner,
        repository._id
      );

      if (existingRepository) {
        return res.status(409).json({
          message: "Repository with this name already exists",
        });
      }

      repository.name = cleanName;
    }

    if (req.body.description !== undefined) {
      repository.description = req.body.description.trim();
    }

    if (req.body.language !== undefined) {
      repository.language = req.body.language.trim();
    }

    if (req.body.visibility !== undefined) {
      repository.visibility = req.body.visibility;
    }

    if (req.body.initializeReadme !== undefined) {
      repository.initializeReadme = req.body.initializeReadme;
    }

    if (Array.isArray(req.body.branches) && req.body.branches.length > 0) {
      repository.branches = req.body.branches;
    }

    await repository.save();

    res.status(200).json({
      message: "Repository updated successfully",
      repository,
    });
  } catch (error) {
    return handleRepositoryError(res, error, "Repository update failed");
  }
});

router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid repository ID",
      });
    }

    const repository = await Repository.findByIdAndDelete(req.params.id);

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