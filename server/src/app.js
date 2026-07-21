import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import { env } from "./config/env.js";

import authRoutes from "./routes/auth.routes.js";
import bugRoutes from "./routes/bug.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import reportRoutes from "./routes/report.routes.js";

import { protect } from "./middleware/auth.middleware.js";
import {
  notFound,
  errorHandler,
} from "./middleware/error.middleware.js";

const app = express();

app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 250,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use(
  express.json({
    limit: "1mb",
  })
);

app.use(cookieParser());

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    data: {
      status: "ok",
    },
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/bugs", bugRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api", reportRoutes);

app.get("/api/system/models", protect, (req, res) => {
  res.json({
    success: true,
    data: {
      vision: {
        provider: env.VISION_PROVIDER,
        model: env.VISION_MODEL,
      },

      analysis: {
        provider: env.ANALYSIS_PROVIDER,
        model: env.ANALYSIS_MODEL,
      },

      reviewer: {
        provider: env.REVIEW_PROVIDER,
        model: env.REVIEW_MODEL,
      },
    },
  });
});

app.use(notFound);
app.use(errorHandler);

export default app;