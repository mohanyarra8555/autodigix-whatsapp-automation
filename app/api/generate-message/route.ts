
import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is missing. Check your .env.local file." },
        { status: 500 }
      );
    }

    const body = await request.json();

    const {
      campaignType,
      businessName,
      services,
      targetAudience,
      language,
      instructions,
    } = body;

    if (!campaignType || !language) {
      return NextResponse.json(
        { error: "Campaign type and language are required." },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `
You are a professional WhatsApp marketing copywriter for Autodigix.

Business: ${businessName || "Autodigix"}
Campaign type: ${campaignType}
Services: ${services || "Digital and software services"}
Target audience: ${targetAudience || "Business owners"}
Language: ${language}
Additional instructions: ${instructions || "None"}

Write one engaging WhatsApp business promotional message.

Requirements:
- Use natural, professional language.
- Keep it concise and easy to read.
- Include a suitable call to action.
- Use a few relevant emojis.
- Do not invent discounts, offers, guarantees or claims.
- Return only the message, without explanations or quotation marks.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: prompt,
    });

    const message = response.text?.trim();

    if (!message) {
      return NextResponse.json(
        { error: "AI did not generate a message. Please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({ message });
  } catch (error) {
    console.error("Message generation error:", error);

    return NextResponse.json(
      { error: "Message generation failed. Please check the server terminal." },
      { status: 500 }
    );
  }
}
