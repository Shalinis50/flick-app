import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY as string });

export const getAssistantResponse = async (prompt: string, history: { role: string, parts: { text: string }[] }[] = []) => {
  const model = "gemini-3-flash-preview";
  const chat = ai.chats.create({
    model,
    history,
    config: {
      systemInstruction: "You are Flick Assistant, a helpful AI for the Flick social media app. You help users with captions, conversation starters, and general questions about the app.",
    }
  });

  const response = await chat.sendMessage({ message: prompt });
  return response.text;
};

export const analyzeImage = async (base64Image: string, mimeType: string, customPrompt?: string) => {
  const model = "gemini-3-flash-preview";
  const prompt = customPrompt || "Analyze this image and detect objects, places, and labels. Return a comma-separated list of detected items.";
  
  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [
        { inlineData: { data: base64Image, mimeType } },
        { text: prompt }
      ]
    }
  });

  return response.text;
};

export default ai;
