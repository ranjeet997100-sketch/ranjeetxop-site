import { GoogleGenAI } from "@google/genai";

export const GEMINI_MODEL = "gemini-helium";

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured in server environment variables."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function extractJsonFromModelText<T>(rawText: string | null | undefined): T {
  if (!rawText || !rawText.trim()) {
    throw new Error("Model returned an empty response.");
  }

  let cleaned = rawText.trim();
  // Strip accidental markdown code fences if present
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }

  return JSON.parse(cleaned) as T;
}
