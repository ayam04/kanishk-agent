import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";
import { google } from "@ai-sdk/google";
import type { LanguageModel } from "ai";

export type AIProvider = "anthropic" | "openai" | "google";

export function getAIProvider(): AIProvider {
  const provider = process.env.AI_PROVIDER?.toLowerCase() || "anthropic";

  if (provider === "openai" || provider === "google" || provider === "anthropic") {
    return provider;
  }

  console.warn(`Unknown AI_PROVIDER "${provider}", defaulting to anthropic`);
  return "anthropic";
}

const DEFAULT_MODELS = {
  anthropic: {
    default: "claude-sonnet-4-20250514",
    fast: "claude-haiku-3-20240307",
  },
  openai: {
    default: "gpt-4o",
    fast: "gpt-4o-mini",
  },
  google: {
    default: "gemini-1.5-pro",
    fast: "gemini-1.5-flash",
  },
} as const;

export function getModelName(speed: "default" | "fast" = "default"): string {
  const provider = getAIProvider();

  if (speed === "default" && process.env.AI_MODEL) {
    return process.env.AI_MODEL;
  }
  if (speed === "fast" && process.env.AI_MODEL_FAST) {
    return process.env.AI_MODEL_FAST;
  }

  return DEFAULT_MODELS[provider][speed];
}

export function getModel(speed: "default" | "fast" = "default"): LanguageModel {
  const provider = getAIProvider();
  const modelName = getModelName(speed);

  switch (provider) {
    case "anthropic":
      return anthropic(modelName);
    case "openai":
      return openai(modelName);
    case "google":
      return google(modelName);
    default:
      return anthropic(modelName);
  }
}

export function getProviderName(): string {
  const provider = getAIProvider();
  const names = {
    anthropic: "Anthropic Claude",
    openai: "OpenAI GPT-4",
    google: "Google Gemini",
  };
  return names[provider];
}

export function isProviderConfigured(): boolean {
  const provider = getAIProvider();

  switch (provider) {
    case "anthropic":
      return !!process.env.ANTHROPIC_API_KEY &&
             process.env.ANTHROPIC_API_KEY !== "YOUR_ANTHROPIC_API_KEY_HERE";
    case "openai":
      return !!process.env.OPENAI_API_KEY &&
             process.env.OPENAI_API_KEY !== "YOUR_OPENAI_API_KEY_HERE";
    case "google":
      return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY &&
             process.env.GOOGLE_GENERATIVE_AI_API_KEY !== "YOUR_GOOGLE_API_KEY_HERE";
    default:
      return false;
  }
}

export function getRequiredEnvVar(): string {
  const provider = getAIProvider();

  switch (provider) {
    case "anthropic":
      return "ANTHROPIC_API_KEY";
    case "openai":
      return "OPENAI_API_KEY";
    case "google":
      return "GOOGLE_GENERATIVE_AI_API_KEY";
    default:
      return "ANTHROPIC_API_KEY";
  }
}

export function getAIConfigSummary(): string {
  const provider = getProviderName();
  const model = getModelName("default");
  const configured = isProviderConfigured();

  return `Provider: ${provider} | Model: ${model} | Configured: ${configured ? "Yes" : "No (missing API key)"}`;
}
