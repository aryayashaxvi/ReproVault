import mongoose from "mongoose";

import Bug from "../models/Bug.js";
import Report from "../models/Report.js";

import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";

import { removeFile } from "../services/imagekit.service.js";
import { analyseBug } from "../services/report.service.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getOwnedBug(bugId, userId) {
  if (!mongoose.isValidObjectId(bugId)) {
    throw new ApiError(400, "Invalid investigation id.");
  }

  const bug = await Bug.findOne({
    _id: bugId,
    user: userId,
  });

  if (!bug) {
    throw new ApiError(404, "Investigation not found.");
  }

  return bug;
}

export const list = asyncHandler(async (req, res) => {
  const {
    search = "",
    status,
    severity,
  } = req.query;

  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 50);

  const query = {
    user: req.user._id,
  };

  if (status) {
    query.status = status;
  }

  if (severity) {
    query.latestSeverity = severity;
  }

  if (search.trim()) {
    query.title = {
      $regex: escapeRegex(search.trim()),
      $options: "i",
    };
  }

  const [items, total] = await Promise.all([
    Bug.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),

    Bug.countDocuments(query),
  ]);

  res.json({
    success: true,
    data: {
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
    },
  });
});

export const create = asyncHandler(async (req, res) => {
  const {
    title,
    description = "",
    environment = "Other",
    expectedBehaviour = "",
    actualBehaviour = "",
    applicationVersion = "",
    platform = "",
  } = req.body;

  if (!title || !title.trim()) {
    throw new ApiError(400, "Investigation title is required.");
  }

  const bug = await Bug.create({
    user: req.user._id,
    title: title.trim(),
    description: description.trim(),
    environment,
    expectedBehaviour: expectedBehaviour.trim(),
    actualBehaviour: actualBehaviour.trim(),
    applicationVersion: applicationVersion.trim(),
    platform: platform.trim(),
  });

  res.status(201).json({
    success: true,
    data: {
      bug,
    },
  });
});

export const get = asyncHandler(async (req, res) => {
  const bug = await getOwnedBug(req.params.bugId, req.user._id);

  res.json({
    success: true,
    data: {
      bug,
    },
  });
});

export const update = asyncHandler(async (req, res) => {
  const bug = await getOwnedBug(req.params.bugId, req.user._id);

  const allowedFields = [
    "title",
    "description",
    "environment",
    "expectedBehaviour",
    "actualBehaviour",
    "applicationVersion",
    "platform",
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      bug[field] =
        typeof req.body[field] === "string"
          ? req.body[field].trim()
          : req.body[field];
    }
  }

  if (!bug.title) {
    throw new ApiError(400, "Investigation title is required.");
  }

  await bug.save();

  res.json({
    success: true,
    data: {
      bug,
    },
  });
});

export const addEvidence = asyncHandler(async (req, res) => {
  const bug = await getOwnedBug(req.params.bugId, req.user._id);

  const {
    fileId,
    name,
    url,
    thumbnailUrl = "",
    fileType,
    mimeType,
    size,
  } = req.body;

  if (bug.evidence.length >= 5) {
    throw new ApiError(
      400,
      "A maximum of 5 evidence files is allowed."
    );
  }

  const validFileTypes = ["image", "text", "json"];

  if (
    !fileId ||
    !name ||
    !url ||
    !validFileTypes.includes(fileType) ||
    Number(size) > 10 * 1024 * 1024
  ) {
    throw new ApiError(400, "Invalid evidence metadata.");
  }

  bug.evidence.push({
    fileId,
    name,
    url,
    thumbnailUrl,
    fileType,
    mimeType: mimeType || "application/octet-stream",
    size: Number(size),
    uploadedAt: new Date(),
  });

  await bug.save();

  res.status(201).json({
    success: true,
    data: {
      bug,
    },
  });
});

export const deleteEvidence = asyncHandler(async (req, res) => {
  const bug = await getOwnedBug(req.params.bugId, req.user._id);

  const evidence = bug.evidence.find(
    (item) => item.fileId === req.params.fileId
  );

  if (!evidence) {
    throw new ApiError(404, "Evidence file not found.");
  }

  let warning = "";

  try {
    await removeFile(evidence.fileId);
  } catch (error) {
    console.error(
      `ImageKit delete failed for evidence ${evidence.fileId}:`,
      error.message
    );

    warning =
      "The evidence entry was removed, but ImageKit file cleanup failed.";
  }

  bug.evidence = bug.evidence.filter(
    (item) => item.fileId !== evidence.fileId
  );

  await bug.save();

  res.json({
    success: true,
    data: {
      bug,
      warning,
    },
  });
});

export const destroy = asyncHandler(async (req, res) => {
  const bug = await getOwnedBug(req.params.bugId, req.user._id);

  const reports = await Report.find({
    bug: bug._id,
    user: req.user._id,
  });

  const filesToDelete = [
    ...bug.evidence,
    ...reports
      .map((report) => report.storedFile)
      .filter(Boolean),
  ];

  let failedDeletions = 0;

  for (const file of filesToDelete) {
    try {
      await removeFile(file.fileId);
    } catch (error) {
      failedDeletions += 1;

      console.error(
        `ImageKit delete failed for file ${file.fileId}:`,
        error.message
      );
    }
  }

  await Report.deleteMany({
    bug: bug._id,
    user: req.user._id,
  });

  await bug.deleteOne();

  res.json({
    success: true,
    data: {
      warning:
        failedDeletions > 0
          ? `${failedDeletions} ImageKit file(s) could not be deleted.`
          : null,
    },
  });
});

export const analyse = asyncHandler(async (req, res) => {
  const bug = await getOwnedBug(req.params.bugId, req.user._id);

  if (bug.status === "analysing") {
    throw new ApiError(
      409,
      "This investigation is already being analysed. Please wait for it to finish."
    );
  }

  if (!bug.description && bug.evidence.length === 0) {
    throw new ApiError(
      400,
      "Add a bug description or at least one evidence file before analysis."
    );
  }

  bug.status = "analysing";
  await bug.save();

  try {
    const report = await analyseBug(bug, req.user._id);

    bug.status = "completed";
    bug.latestSeverity =
      report.reportData.classification.severity;
    bug.latestConfidence =
      report.reportData.classification.confidence;

    await bug.save();

    res.json({
      success: true,
      data: {
        report,
      },
    });
  } catch (err) {
    console.error("\n===== AI ANALYSIS FAILED =====");
    console.error("Message:", err.message);

    if (err.response?.data) {
      console.error(
        "Provider response:",
        JSON.stringify(err.response.data, null, 2)
      );
    }

    console.error("==============================\n");

    bug.status = "failed";
    await bug.save();

    throw new ApiError(
      502,
      "Analysis could not be completed. Check the backend terminal for the provider error."
    );
  }
});