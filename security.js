import crypto from "crypto";

const COOKIE_NAME = "tracker_session";

function getSecret() {
  return process.env.SESSION_SECRET || "dev-only-change-me";
}

function sign(payloadB64) {
  return crypto.createHmac("sha256", getSecret()).update(payloadB64).digest("base64url");
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  return Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const idx = part.indexOf("=");
        return idx === -1 ? [part, ""] : [part.slice(0, idx), part.slice(idx + 1)];
      })
  );
}

export function applySecurity(app) {
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");

    const cookies = parseCookies(req);
    const raw = cookies[COOKIE_NAME];
    req.session = {};

    if (raw && raw.includes(".")) {
      const [payloadB64, sig] = raw.split(".");
      const expected = sign(payloadB64);
      const a = Buffer.from(sig || "");
      const b = Buffer.from(expected);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        try {
          req.session = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
        } catch {
          req.session = {};
        }
      }
    }

    res.setSessionUser = (user) => {
      const payloadB64 = Buffer.from(JSON.stringify({ user })).toString("base64url");
      const token = `${payloadB64}.${sign(payloadB64)}`;
      const attrs = [
        `${COOKIE_NAME}=${token}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        "Max-Age=28800",
      ];
      if (process.env.NODE_ENV === "production") attrs.push("Secure");
      res.setHeader("Set-Cookie", attrs.join("; "));
    };

    res.clearSessionUser = () => {
      res.setHeader("Set-Cookie", `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    };
    next();
  });
}

export function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.session?.user;
    if (!user) return res.status(401).json({ error: "Sign in required." });
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ error: "Insufficient permissions." });
    }
    next();
  };
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, "hex");
  return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}
