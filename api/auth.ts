import { getAdminUsername } from "./_lib/config.js";
import { verifyAdminPassword, signAuthToken } from "./_lib/security.js";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  const { type, username, password } = req.body || {};
  const adminUsername = getAdminUsername();

  const passwordValid = verifyAdminPassword(password);
  const usernameValid = !adminUsername || !username || username === adminUsername;

  if (passwordValid && usernameValid && type) {
    const token = signAuthToken(String(type));
    const isSuper = !adminUsername || username === adminUsername;
    return res.status(200).json({ success: true, role: type, token, isSuperAdmin: isSuper });
  }

  return res.status(401).json({ success: false, message: "Invalid credentials" });
}
