export default function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed." }));
  }
  const sender = process.env.GMAIL_USER || "";
  const configured = Boolean(sender && process.env.GMAIL_APP_PASSWORD);
  res.statusCode = 200;
  return res.end(JSON.stringify({
    emailConfigured: configured,
    provider: "Gmail SMTP",
    sender: configured ? sender : "",
    setupRequired: !configured
  }));
}