import { GoogleGenAI } from "@google/genai";
import { AnalysisResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

let lastAiCall = 0;
let cachedOpinion = "";
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutos de cache

export async function getAiOpinion(analysis: AnalysisResult) {
  const now = Date.now();
  
  // Retorna cache se a última chamada foi recente
  if (cachedOpinion && (now - lastAiCall < CACHE_DURATION)) {
    return cachedOpinion;
  }

  try {
    const prompt = `
      As an expert crypto trading analyst, analyze the following technical data for BTC/USDT:
      - Current Price: $${analysis.indicators.price}
      - RSI (14): ${analysis.indicators.rsi.toFixed(2)}
      - Signal: ${analysis.signal}
      
      Provide a brief expert summary (max 2 sentences) and confirm if the signal is valid.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [{ parts: [{ text: prompt }] }],
    });

    cachedOpinion = response.text || "AI consultation currently unavailable.";
    lastAiCall = now;
    return cachedOpinion;
  } catch (error: any) {
    console.error("Gemini AI error:", error);
    
    // Se for erro de quota, informa o usuário gentilmente
    if (error?.message?.includes("429") || error?.status === 429) {
      return "AI Quota reached. Resting the AI module... (Analysis continues via indicators).";
    }
    
    return cachedOpinion || "Failed to get AI opinion.";
  }
}
