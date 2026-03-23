import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";

const router = Router();

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

const SYSTEM_PROMPT = `You are a floor plan analysis expert. Given a floor plan image, extract the structural layout as JSON.

Return ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "walls": [
    { "x1": 0.1, "y1": 0.1, "x2": 0.5, "y2": 0.1 }
  ],
  "rooms": [
    { "label": "거실", "cx": 0.3, "cy": 0.4, "w": 0.4, "h": 0.3 }
  ],
  "imageWidthMm": 11000,
  "imageHeightMm": 7200
}

Rules:
- All coordinates are normalized 0.0–1.0 relative to the image bounding box of the floor plan (not the full image with dimension text around edges; find the inner floor plan boundary).
- "walls" are the structural walls/partitions. Represent each wall segment as a line from (x1,y1) to (x2,y2). Identify as many distinct wall segments as possible. Include outer walls (perimeter) and inner partition walls.
- "rooms" are labeled rooms. cx,cy is the center, w,h is approximate size, all normalized.
- "imageWidthMm" and "imageHeightMm" are the total floor plan dimensions in millimeters if visible in the image (read the dimension numbers). If not visible, estimate from typical apartment sizes.
- Be as accurate as possible. It's okay to have many wall segments (20–60 is fine).
- Do NOT include furniture, fixtures, or dimension lines as walls.`;

router.post("/extract-floor-plan", async (req, res) => {
  try {
    const { imageBase64, mediaType = "image/png" } = req.body as {
      imageBase64: string;
      mediaType?: string;
    };

    if (!imageBase64) {
      res.status(400).json({ error: "imageBase64 is required" });
      return;
    }

    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType as "image/png" | "image/jpeg" | "image/webp" | "image/gif",
                data: imageBase64,
              },
            },
            {
              type: "text",
              text: "Analyze this floor plan image and extract all wall segments and rooms as JSON. Focus on the structural walls only.",
            },
          ],
        },
      ],
    });

    const textContent = message.content.find((b) => b.type === "text");
    if (!textContent || textContent.type !== "text") {
      res.status(500).json({ error: "No text response from AI" });
      return;
    }

    let raw = textContent.text.trim();
    // Strip markdown code fences if present
    raw = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();

    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (err: unknown) {
    console.error("extract-floor-plan error:", err);
    const msg = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: msg });
  }
});

export default router;
