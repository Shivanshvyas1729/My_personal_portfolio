import { getEmailJsConfig } from "./_lib/config.js";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  const { name, email, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const { serviceId, templateId, apiKey, privateKey } = getEmailJsConfig();
  if (!serviceId || !templateId || !apiKey) {
    const msg =
      "Contact email is not configured on the server yet (set EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, and EMAIL_API_KEY).";
    console.error("[/api/contact] Configuration missing:", {
      hasServiceId: Boolean(serviceId),
      hasTemplateId: Boolean(templateId),
      hasApiKey: Boolean(apiKey),
    });
    return res.status(503).json({
      success: false,
      message: msg,
    });
  }

  const payload = {
    service_id: serviceId,
    template_id: templateId,
    user_id: apiKey,
    ...(privateKey ? { accessToken: privateKey } : {}),
    template_params: {
      name,
      email,
      time: new Date().toLocaleString(),
      message,
    },
  };

  const requestOrigin =
    (typeof req.headers?.origin === "string" && req.headers.origin) ||
    (typeof req.headers?.host === "string" ? `https://${req.headers.host}` : undefined);

  try {
    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        ...(requestOrigin ? { Origin: requestOrigin } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      return res.status(200).json({ success: true });
    }

    const errorText = await response.text();
    console.error(`[/api/contact] EmailJS rejected request (HTTP ${response.status}):`, errorText);
    return res.status(response.status || 500).json({
      success: false,
      status: response.status,
      message: errorText || `EmailJS error (${response.status})`,
    });
  } catch (error: any) {
    console.error("[/api/contact] Network/fetch exception:", error);
    return res.status(500).json({ success: false, message: error?.message || "Unexpected server error" });
  }
}
