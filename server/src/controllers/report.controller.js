import mongoose from "mongoose";

import Bug from "../models/Bug.js";
import Report from "../models/Report.js";

import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import { removeFile } from "../services/imagekit.service.js";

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
  await getOwnedBug(req.params.bugId, req.user._id);

  const reports = await Report.find({
    bug: req.params.bugId,
    user: req.user._id,
  }).sort({ version: -1 });

  res.json({
    success: true,
    data: {
      reports,
    },
  });
});

export const latest = asyncHandler(async (req, res) => {
  await getOwnedBug(req.params.bugId, req.user._id);

  const report = await Report.findOne({
    bug: req.params.bugId,
    user: req.user._id,
  }).sort({ version: -1 });

  if (!report) {
    throw new ApiError(404, "No reports found.");
  }

  res.json({
    success: true,
    data: {
      report,
    },
  });
});

export const get = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.reportId)) {
    throw new ApiError(400, "Invalid report id.");
  }

  const report = await Report.findOne({
    _id: req.params.reportId,
    user: req.user._id,
  });

  if (!report) {
    throw new ApiError(404, "Report not found.");
  }

  res.json({
    success: true,
    data: {
      report,
    },
  });
});

export const destroy = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.reportId)) {
    throw new ApiError(400, "Invalid report id.");
  }

  const report = await Report.findOne({
    _id: req.params.reportId,
    user: req.user._id,
  });

  if (!report) {
    throw new ApiError(404, "Report not found.");
  }

  let warning = "";

  try {
    await removeFile(report.storedFile?.fileId);
  } catch (error) {
    console.error(
      `ImageKit report deletion failed for ${report._id}:`,
      error.message
    );

    warning =
      "The MongoDB report was deleted, but its ImageKit JSON file could not be removed.";
  }

  const bugId = report.bug;

  await report.deleteOne();

  const latestRemainingReport = await Report.findOne({
    bug: bugId,
    user: req.user._id,
  }).sort({ version: -1 });

  const bug = await Bug.findOne({
    _id: bugId,
    user: req.user._id,
  });

  if (bug) {
    if (latestRemainingReport) {
      bug.status = "completed";
      bug.latestSeverity =
        latestRemainingReport.reportData.classification.severity;
      bug.latestConfidence =
        latestRemainingReport.reportData.classification.confidence;
    } else {
      bug.status = "draft";
      bug.latestSeverity = "unknown";
      bug.latestConfidence = 0;
    }

    await bug.save();
  }

  res.json({
    success: true,
    data: {
      warning,
    },
  });
});