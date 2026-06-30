import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Increase payload size limit for base64 images
  app.use(express.json({ limit: '10mb' }));

  // AI Route for severity checking
  app.post("/api/analyze-severity", async (req, res) => {
    try {
      const { title, description, locationAddress, imageBase64 } = req.body;
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      let prompt = `Analyze the severity of this infrastructure problem report:
Title: ${title}
Description: ${description}
Location: ${locationAddress || "Unknown"}`;

      if (imageBase64) {
         prompt += `\n\nA photo/video proof has been provided. Please carefully analyze the visual evidence to see if it needs an instant solution based on its severity. If it looks dangerous or urgent, elevate the severity to HIGH or CRITICAL.`;
      }

      prompt += `\n\nCRITICAL: Use Google Search to find highly accurate, verified public works department or relevant government authority contact information for the given location in India.
You MUST prioritize official government websites (.gov.in, .nic.in) or official municipal corporation sites. Do not hallucinate contact details. Never make up a number or email.

Return ONLY a JSON object with:
"severity": "LOW", "MEDIUM", "HIGH", or "CRITICAL"
"priority": an integer from 1 (highest) to 10 (lowest)
"department": which authority should handle this (e.g. "Public Works", "Water Supply", "Electricity Board", "Sanitation", "Traffic Police", "Other")
"authorizedPerson": The real name of the local government body, official, or department responsible for this location (e.g. "PWD Mumbai", "BBMP Commissioner")
"authorizedPersonContact": The real official contact number or email found via search for this department. If not found on an official site, provide a generic national helpline or 'Not available online'`;

      const contents: any[] = [];
      if (imageBase64) {
          const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9]+|video\/[a-zA-Z0-9]+);base64,(.+)$/);
          if (match) {
              contents.push({
                  inlineData: {
                      mimeType: match[1],
                      data: match[2]
                  }
              });
          }
      }
      contents.push({ text: prompt });

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents,
        config: {
          responseMimeType: "application/json",
          tools: [{ googleSearch: {} }],
          // @ts-ignore
          thinkingConfig: { thinkingLevel: "HIGH" }
        }
      });
      
      const text = response.text || "{}";
      const result = JSON.parse(text);
      res.json(result);
    } catch (error: any) {
      if (error?.status === 429 || error?.message?.includes("quota")) {
        console.warn("Gemini API quota exceeded. Using fallback response for severity analysis.");
      } else {
        console.error("Error analyzing severity:", error.message || error);
      }
      // Fallback response if the AI model fails (e.g. 503 high demand)
      res.json({
        severity: "MEDIUM",
        priority: 5,
        department: "General Administration",
        authorizedPerson: "Local Authority",
        authorizedPersonContact: "N/A"
      });
    }
  });

  // AI Route for Area Insights (Google Maps Grounding)
  app.post("/api/area-insights", async (req, res) => {
    try {
      const { locationAddress, lat, lng } = req.body;
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `Using Google Maps, analyze the surrounding area for the location: ${locationAddress} (Lat: ${lat}, Lng: ${lng}).
Identify if there are any critical facilities nearby (like hospitals, schools, major highways) that would make an infrastructure issue here more urgent.
Provide a short 2-3 sentence summary of the area context.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          tools: [{ googleMaps: {} }]
        }
      });
      
      let insights = response.text || "No insights available.";
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const urls: string[] = [];
      if (chunks) {
         chunks.forEach((chunk: any) => {
            if (chunk.web?.uri) urls.push(chunk.web.uri);
            if (chunk.maps?.uri) urls.push(chunk.maps.uri);
         });
      }
      
      res.json({ insights, urls: [...new Set(urls)] });
    } catch (error: any) {
      console.error("Error getting area insights:", error.message || error);
      res.json({ insights: "Area insights are currently unavailable.", urls: [] });
    }
  });

  // Mock sending email
  app.post("/api/send-receipt", (req, res) => {
    const { email, complaintId } = req.body;
    console.log(`Sending receipt email to ${email} for complaint ${complaintId}`);
    // Here we would actually send an email (e.g. using SendGrid or NodeMailer)
    res.json({ success: true, message: "Receipt sent successfully." });
  });

  // AI Route for ChatBot
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history } = req.body;
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const systemInstruction = `You are a helpful and professional Civic AI Assistant for a platform called "CivicConnect".
      Your goal is to help citizens with queries related to public infrastructure, government services, reporting issues, and finding local authority information. 
      Keep answers concise, friendly, and practical. Use formatting like bold and lists when appropriate. You can also use tools like Google Search to find current contact information for specific local authorities or departments if requested.`;

      const formattedHistory = history.map((msg: any) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      }));

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
            ...formattedHistory,
            { role: 'user', parts: [{ text: message }] }
        ],
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        }
      });
      
      const text = response.text || "I'm sorry, I couldn't process that request.";
      
      let sources = [];
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (chunks) {
        sources = chunks.map((chunk: any) => ({
          title: chunk.web?.title || chunk.web?.uri,
          uri: chunk.web?.uri
        })).filter((source: any) => source.uri);
      }

      res.json({ reply: text, sources });
    } catch (error: any) {
      console.error("Error in chat API:", error.message || error);
      
      let errorMessage = "An error occurred while communicating with the AI. Please try again.";
      if (error.message?.includes("API key")) {
        errorMessage = "The Gemini API key is missing or invalid. Please check the Settings > Secrets panel to set your API key.";
      } else if (error.message) {
        errorMessage = `Error: ${error.message}`;
      }
      
      res.json({ reply: errorMessage });
    }
  });

  // AI Route for Leaderboard Insights
  app.post("/api/leaderboard-insight", async (req, res) => {
    try {
      const { users } = req.body;
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const userSummary = users.slice(0, 5).map((u: any, i: number) => `${i + 1}. ${u.name} - ${u.points} pts`).join("\n");
      
      const prompt = `Analyze the following top 5 community contributors based on their points:
${userSummary}

Write a short, engaging, and encouraging 2-sentence summary praising the community's effort and highlighting the top contributor's impact. Make it feel rewarding and gamified.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt
      });
      
      res.json({ insight: response.text });
    } catch (error: any) {
      console.error("Error generating leaderboard insight:", error.message || error);
      res.json({ insight: "Keep up the great work! Every issue reported makes our community better." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

