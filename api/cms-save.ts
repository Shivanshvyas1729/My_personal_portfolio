import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const { coreUpdateYamlSection } = await import("./_lib/cms-core.js");
    const { verifyAdminRequest } = await import("./_lib/security.js");

    if (req.method !== "POST") {
      return res.status(405).json({ message: "Method Not Allowed" });
    }

    const body = req.body || {};
    const auth = verifyAdminRequest(req.headers, body);
    if (!auth.ok) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized: invalid or expired admin session token",
        code: 401,
      });
    }

    const { filePath, sectionKey, newData, providedSha, isSafeMode, role, mode } = body;

    if (!filePath || !sectionKey || !newData) {
      return res.status(400).json({ 
        success: false, 
        error: "Missing required fields: filePath, sectionKey, newData",
        code: 400 
      });
    }

    const result = await coreUpdateYamlSection(
      role as any,
      filePath,
      sectionKey,
      newData,
      providedSha,
      !!isSafeMode,
      mode
    );

    return res.status(result.success ? 200 : (result.code || 500)).json(result);
  } catch (err: any) {
    console.error("CRITICAL ERROR in cms-save:", err);
    return res.status(500).json({ 
      success: false, 
      error: "Critical server error inside cms-save", 
      details: err.message,
      stack: err.stack 
    });
  }
}
