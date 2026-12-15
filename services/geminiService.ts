import { GoogleGenerativeAI } from "@google/generative-ai";
import { GuiElement, McVersion, ProjectSettings } from "../types";
import { atLeast } from "./target";

export const analyzeGuiWithGemini = async (elements: GuiElement[], settings: ProjectSettings): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing. Please check your environment variables.");
  }

  const ai = new GoogleGenerativeAI(process.env.API_KEY || "");
  
  const elementSummary = elements.map(e => {
    let details = `Pos(${e.x},${e.y}), Size(${e.width}x${e.height})`;
    if (e.label) details += `, Label("${e.label}")`;
    if (e.borderRadius) details += `, Radius(${e.borderRadius})`;
    if (e.opacity) details += `, Opacity(${e.opacity})`;
    return `- ${e.type} (ID: ${e.variableName}): ${details}`;
  }).join('\n');

  const prompt = `
    You are an expert Minecraft Mod Developer.
    The user is working with: ${settings.loader} for version ${settings.version}.
    They have "Responsive layout" mode ${settings.responsive ? 'ENABLED' : 'DISABLED'}.
    
    GUI Elements:
    ${elementSummary}

    Please provide a technical review:
    1. **Implementation Details**: How to implement this in ${settings.loader}? 
       Use Mojang names (the generated code does) and focus on ${atLeast(settings.version, McVersion.V1_20_1) ? 'GuiGraphics' : 'PoseStack'}.
    2. **Responsiveness**: The user ${settings.responsive ? 'wants' : 'does NOT want'} the GUI to adapt to screen size. Review the logic for calculating X/Y positions based on \`this.width\` and \`this.height\`.
    3. **Modern Aesthetics**: If they used rounded corners or transparency, explain the specific GL calls (e.g. \`glBlendFunc\`) or shaders needed for ${settings.version}.
    
    Keep the tone helpful, technical and concise.
  `;

  try {
    // ai.models.generateContent is the @google/genai API; this project depends on @google/generative-ai.
    const result = await ai.getGenerativeModel({ model: 'gemini-2.5-flash' }).generateContent(prompt);
    return result.response.text() || "No response generated.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Failed to analyze the GUI. Please try again later.";
  }
};