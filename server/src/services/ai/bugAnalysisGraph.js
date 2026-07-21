import axios from "axios";
import {
  Annotation,
  END,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";

import { env } from "../../config/env.js";
import { createChatModel } from "./modelFactory.js";
import { invokeJson } from "./modelInvoker.js";
import {
  safety,
  synthesisPrompt,
  reviewPrompt,
} from "./prompts.js";

const GraphState = Annotation.Root({
  bug: Annotation(),

  imageEvidence: Annotation({
    default: () => [],
  }),

  textEvidence: Annotation({
    default: () => [],
  }),

  visualFindings: Annotation({
    default: () => ({}),
  }),

  textFindings: Annotation({
    default: () => ({}),
  }),

  draftReport: Annotation(),

  reviewResult: Annotation(),

  finalReport: Annotation(),

  revisionCount: Annotation({
    default: () => 0,
    reducer: (previous, next) => next,
  }),

  warnings: Annotation({
    default: () => [],
    reducer: (previous, next) => next,
  }),

  startedAt: Annotation(),
});

function getProviderKey(provider) {
  const keyMap = {
    google: "GOOGLE_API_KEY",
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    openrouter: "OPENROUTER_API_KEY",
    groq: "GROQ_API_KEY",
  };

  return process.env[keyMap[provider]];
}

function createConfiguredModel(provider, model) {
  return createChatModel({
    provider,
    model,
    temperature: env.AI_TEMPERATURE,
    apiKey: getProviderKey(provider),
  });
}

function redactSecrets(value) {
  return String(value)
    .replace(/Bearer\s+[\w.-]+/gi, "Bearer [REDACTED]")
    .replace(
      /(password|token|api[_-]?key|authorization|cookie)\s*[:=]\s*[^\s,]+/gi,
      "$1: [REDACTED]"
    )
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[REDACTED_JWT]");
}

function getMessageText(content) {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }

        if (item?.text) {
          return item.text;
        }

        return "";
      })
      .join("\n");
  }

  return String(content || "");
}

function clampConfidence(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return 40;
  }

  return Math.max(0, Math.min(100, numericValue));
}

function isValidEnum(value, allowedValues, fallback) {
  return allowedValues.includes(value) ? value : fallback;
}

async function validateInput(state) {
  const bug = state.bug;
  const validEvidence = (bug.evidence || []).filter(
    (evidence) =>
      evidence &&
      evidence.url &&
      evidence.fileId &&
      evidence.name
  );

  if (!bug.description && validEvidence.length === 0) {
    throw new Error(
      "Add a bug description or valid evidence before running analysis."
    );
  }

  return {
    bug,
    imageEvidence: validEvidence
      .filter((evidence) => evidence.fileType === "image")
      .slice(0, 3),

    textEvidence: validEvidence
      .filter((evidence) => evidence.fileType !== "image")
      .slice(0, 3),

    startedAt: Date.now(),
  };
}

async function analyseVisualEvidence(state) {
  if (state.imageEvidence.length === 0) {
    return {
      visualFindings: {
        findings: [],
        errorMessages: [],
        files: [],
      },
    };
  }

  const model = createConfiguredModel(
    env.VISION_PROVIDER,
    env.VISION_MODEL
  );

  const content = [
    {
      type: "text",
      text: `${safety}

Analyse only visible screenshot evidence.

Return concise JSON in exactly this format:
{
  "findings": ["visible factual observation"],
  "errorMessages": ["visible error message"]
}

Do not claim a root cause. Do not invent text or filenames.`,
    },

    ...state.imageEvidence.map((evidence) => ({
      type: "image_url",
      image_url: evidence.url,
    })),
  ];

  const response = await model.invoke([
    new HumanMessage({
      content,
    }),
  ]);

  return {
    visualFindings: {
      raw: redactSecrets(getMessageText(response.content)),
      files: state.imageEvidence.map((evidence) => evidence.name),
    },
  };
}

async function analyseTextEvidence(state) {
  const fetchedFiles = [];

  for (const evidence of state.textEvidence) {
    try {
      const response = await axios.get(evidence.url, {
        timeout: 8000,
        responseType: "text",
        maxContentLength: 200000,
      });

      const content = redactSecrets(
        String(response.data || "").slice(0, 16000)
      );

      fetchedFiles.push({
        name: evidence.name,
        type: evidence.fileType,
        content,
      });
    } catch (error) {
      fetchedFiles.push({
        name: evidence.name,
        type: evidence.fileType,
        content: "[Unable to safely fetch this evidence file.]",
      });
    }
  }

  return {
    textFindings: {
      description: redactSecrets(state.bug.description || ""),
      expectedBehaviour: redactSecrets(
        state.bug.expectedBehaviour || ""
      ),
      actualBehaviour: redactSecrets(
        state.bug.actualBehaviour || ""
      ),
      environment: redactSecrets(state.bug.environment || ""),
      platform: redactSecrets(state.bug.platform || ""),
      applicationVersion: redactSecrets(
        state.bug.applicationVersion || ""
      ),
      files: fetchedFiles,
    },
  };
}

async function synthesizeReport(state) {
  const model = createConfiguredModel(
    env.ANALYSIS_PROVIDER,
    env.ANALYSIS_MODEL
  );

  const draftReport = await invokeJson(
    model,
    synthesisPrompt({
      bug: {
        title: state.bug.title,
        environment: state.bug.environment,
        platform: state.bug.platform,
        applicationVersion: state.bug.applicationVersion,
      },

      visualFindings: state.visualFindings,
      textFindings: state.textFindings,
    })
  );

  return {
    draftReport,
  };
}

async function reviewReport(state) {
  const model = createConfiguredModel(
    env.REVIEW_PROVIDER,
    env.REVIEW_MODEL
  );

  const reviewResult = await invokeJson(
    model,
    reviewPrompt(state.draftReport)
  );

  return {
    reviewResult: {
      approved: Boolean(reviewResult.approved),
      score: Number(reviewResult.score) || 0,
      issues: Array.isArray(reviewResult.issues)
        ? reviewResult.issues.map(String)
        : [],
      suggestedChanges: Array.isArray(reviewResult.suggestedChanges)
        ? reviewResult.suggestedChanges.map(String)
        : [],
    },
  };
}

async function reviseReport(state) {
  const model = createConfiguredModel(
    env.ANALYSIS_PROVIDER,
    env.ANALYSIS_MODEL
  );

  const revisedReport = await invokeJson(
    model,
    `${safety}

Revise the bug report below only where the reviewer identified problems.

Preserve evidence-backed content.
Return only the full JSON report object.
Do not add Markdown fences.

Reviewer issues:
${JSON.stringify(state.reviewResult.issues)}

Current report:
${JSON.stringify(state.draftReport)}`
  );

  return {
    draftReport: revisedReport,
    revisionCount: state.revisionCount + 1,
  };
}

function decideNextStep(state) {
  if (state.reviewResult?.approved) {
    return "finalize";
  }

  if (state.revisionCount < env.AI_MAX_REVISIONS) {
    return "revise";
  }

  return "finalize";
}

function finalizeReport(state) {
  const raw =
    state.draftReport &&
    typeof state.draftReport === "object"
      ? state.draftReport
      : {};

  const classification =
    raw.classification &&
    typeof raw.classification === "object"
      ? raw.classification
      : {};

  const review =
    state.reviewResult &&
    typeof state.reviewResult === "object"
      ? state.reviewResult
      : {};

  const finalReport = {
    title: String(
      raw.title || state.bug.title || "Bug investigation report"
    ),

    summary: String(
      raw.summary ||
        "The model returned an incomplete summary. Review the available evidence manually."
    ),

    classification: {
      severity: isValidEnum(
        classification.severity,
        ["low", "medium", "high", "critical"],
        "medium"
      ),

      priority: isValidEnum(
        classification.priority,
        ["low", "medium", "high", "urgent"],
        "medium"
      ),

      confidence: clampConfidence(classification.confidence),

      affectedComponent: String(
        classification.affectedComponent || "Unknown component"
      ),

      category: isValidEnum(
        classification.category,
        [
          "ui",
          "api",
          "authentication",
          "database",
          "performance",
          "security",
          "configuration",
          "unknown",
        ],
        "unknown"
      ),
    },

    behaviour: {
      expected: String(
        raw.behaviour?.expected ||
          state.bug.expectedBehaviour ||
          "Not specified"
      ),

      actual: String(
        raw.behaviour?.actual ||
          state.bug.actualBehaviour ||
          state.bug.description ||
          "Not specified"
      ),
    },

    reproductionSteps: Array.isArray(raw.reproductionSteps)
      ? raw.reproductionSteps.map((step, index) => ({
          step: Number(step.step) || index + 1,
          action: String(
            step.action || "Reproduce the reported issue"
          ),
          expectedResult: String(
            step.expectedResult ||
              state.bug.expectedBehaviour ||
              "Not specified"
          ),
          observedResult: String(
            step.observedResult ||
              state.bug.actualBehaviour ||
              "Not specified"
          ),
        }))
      : [],

    observations: Array.isArray(raw.observations)
      ? raw.observations.map((observation) => ({
          finding: String(
            observation.finding || "No observation supplied"
          ),

          evidenceFile: String(
            observation.evidenceFile || "user_description"
          ),

          evidenceType: isValidEnum(
            observation.evidenceType,
            ["image", "log", "json", "user_description"],
            "user_description"
          ),

          certainty:
            observation.certainty === "observed"
              ? "observed"
              : "inferred",
        }))
      : [],

    errorMessages: Array.isArray(raw.errorMessages)
      ? raw.errorMessages.map(String)
      : [],

    rootCauseHypotheses: Array.isArray(raw.rootCauseHypotheses)
      ? raw.rootCauseHypotheses.map((hypothesis) => ({
          hypothesis: String(
            hypothesis.hypothesis || "No hypothesis supplied"
          ),

          reasoning: String(
            hypothesis.reasoning || "Insufficient evidence"
          ),

          confidence: isValidEnum(
            hypothesis.confidence,
            ["low", "medium", "high"],
            "low"
          ),

          isConfirmed: false,
        }))
      : [],

    debuggingRecommendations: Array.isArray(
      raw.debuggingRecommendations
    )
      ? raw.debuggingRecommendations.map(
          (recommendation, index) => ({
            order: Number(recommendation.order) || index + 1,

            action: String(
              recommendation.action ||
                "Review the available evidence"
            ),

            reason: String(
              recommendation.reason ||
                "More investigation is required"
            ),
          })
        )
      : [],

    missingInformation: Array.isArray(raw.missingInformation)
      ? raw.missingInformation.map(String)
      : [],

    review: {
      approved: Boolean(review.approved),
      score: Number(review.score) || 0,
      warnings: Array.isArray(review.issues)
        ? review.issues.map(String)
        : [],
    },

    metadata: {
      generatedAt: new Date().toISOString(),
      reportVersion: 0,

      visionProvider: env.VISION_PROVIDER,
      visionModel: env.VISION_MODEL,

      analysisProvider: env.ANALYSIS_PROVIDER,
      analysisModel: env.ANALYSIS_MODEL,

      reviewProvider: env.REVIEW_PROVIDER,
      reviewModel: env.REVIEW_MODEL,
    },
  };

  return {
    finalReport,
    warnings: finalReport.review.warnings,
  };
}

export const analysisGraph = new StateGraph(GraphState)
  .addNode("validateInput", validateInput)
  .addNode("visualEvidence", analyseVisualEvidence)
  .addNode("analyseTextEvidence", analyseTextEvidence)
  .addNode("synthesizeReport", synthesizeReport)
  .addNode("reviewReport", reviewReport)
  .addNode("reviseReport", reviseReport)
  .addNode("finalizeReport", finalizeReport)

  .addEdge(START, "validateInput")
  .addEdge("validateInput", "visualEvidence")
  .addEdge("visualEvidence", "analyseTextEvidence")
  .addEdge("analyseTextEvidence", "synthesizeReport")
  .addEdge("synthesizeReport", "reviewReport")

  .addConditionalEdges("reviewReport", decideNextStep, {
    revise: "reviseReport",
    finalize: "finalizeReport",
  })

  .addEdge("reviseReport", "reviewReport")
  .addEdge("finalizeReport", END)

  .compile();