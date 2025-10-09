import express from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import swaggerJSDoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import cors from "cors";

dotenv.config();

const app = express();
app.use(express.json());

app.use(
  cors({
    origin: "http://localhost:5173", // your Vite frontend
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// In-memory users
const users = [
  { username: "gokul", password: "12345", role: "admin" },
  { username: "adil", password: "67890", role: "user" },
];

// In-memory posts
const posts = [
  { username: "gokul", title: "Gokul's first post" },
  { username: "adil", title: "adil's secret blog" },
  { username: "gokul", title: "Gokul's second post" },
];

// In-memory storage for refresh tokens
let refreshTokens = [];

// Swagger setup
const swaggerOptions = {
  swaggerDefinition: {
    openapi: "3.0.0",
    info: {
      title: "JWT Auth API",
      version: "1.0.0",
      description: "API with JWT auth, standard claims, access tokens, and refresh tokens",
    },
    servers: [{ url: "http://localhost:3000" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  apis: ["./server.js"],
};

const swaggerSpec = swaggerJSDoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @swagger
 * /login:
 *   post:
 *     summary: Login and receive JWT and refresh token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: JWT access token and refresh token
 */
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const user = users.find((u) => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const now = Math.floor(Date.now() / 1000);

  // Access Token with claims
  const accessToken = jwt.sign(
    {
      iss: "MyAuthServer",        // Issuer
      sub: user.username,         // Subject (user)
      aud: "MyFrontendApp",       // Audience
      role: user.role,            // Custom claim
      iat: now,                   // Issued At
      nbf: now,                   // Not valid before now
    },
    process.env.ACCESS_KEY,
    { expiresIn: "1m", algorithm: "HS256" }
  );

  // Refresh Token with claims
  const refreshToken = jwt.sign(
    {
      iss: "MyAuthServer",
      sub: user.username,
      aud: "MyFrontendApp",
      role: user.role,
      iat: now,
      nbf: now,
    },
    process.env.REFRESH_KEY,
    { expiresIn: "7d", algorithm: "HS256" }
  );

  refreshTokens.push(refreshToken);

  res.json({ accessToken, refreshToken });
});

/**
 * @swagger
 * /token:
 *   post:
 *     summary: Generate a new access token using the last stored refresh token
 *     responses:
 *       200:
 *         description: New access token
 */
app.post("/token", (req, res) => {
  const token = refreshTokens[refreshTokens.length - 1];
  if (!token) return res.sendStatus(401);
  if (!refreshTokens.includes(token)) return res.sendStatus(403);

  jwt.verify(
    token,
    process.env.REFRESH_KEY,
    {
      algorithms: ["HS256"],
      issuer: "MyAuthServer",
      audience: "MyFrontendApp",
    },
    (err, user) => {
      if (err) return res.status(403).json({ message: "Invalid refresh token", error: err.message });

      const now = Math.floor(Date.now() / 1000);

      if (user.nbf && user.nbf > now) {
        return res.status(403).json({ message: "Refresh token not yet valid" });
      }

      const accessToken = jwt.sign(
        {
          iss: "MyAuthServer",
          sub: user.sub,
          aud: "MyFrontendApp",
          role: user.role,
          iat: now,
          nbf: now,
        },
        process.env.ACCESS_KEY,
        { expiresIn: "1m", algorithm: "HS256" }
      );

      res.json({ accessToken });
    }
  );
});

/**
 * @swagger
 * /posts:
 *   get:
 *     summary: Get posts for the logged-in user (admins see all)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of posts
 */
app.get("/posts", authenticateToken, (req, res) => {
  let userPosts;

  if (req.user.role === "admin") {
    userPosts = posts; // Admin sees everything
  } else {
    userPosts = posts.filter((post) => post.username === req.user.sub); // User sees only own
  }

  res.json(userPosts);
});

// Middleware to verify JWT with claims
function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) return res.sendStatus(401);

  jwt.verify(
    token,
    process.env.ACCESS_KEY,
    {
      algorithms: ["HS256"],
      issuer: "MyAuthServer",    // Verify `iss`
      audience: "MyFrontendApp", // Verify `aud`
    },
    (err, user) => {
      if (err) return res.status(403).json({ message: "Invalid token", error: err.message });

      const now = Math.floor(Date.now() / 1000);

      if (user.nbf && user.nbf > now) {
        return res.status(403).json({ message: "Token not yet valid (nbf)" });
      }

      if (user.exp && user.exp < now) {
        return res.status(403).json({ message: "Token has expired" });
      }

      req.user = user;
      next();
    }
  );
}

/**
 * @swagger
 * /logout:
 *   post:
 *     summary: Logout and invalidate refresh token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               token:
 *                 type: string
 *     responses:
 *       204:
 *         description: Successfully logged out
 */
app.post("/logout", (req, res) => {
  const { token } = req.body;
  refreshTokens = refreshTokens.filter((t) => t !== token);
  res.sendStatus(204);
});

console.log("http://localhost:3000/api-docs");
app.listen(3000, () => console.log("Server running at http://localhost:3000"));
