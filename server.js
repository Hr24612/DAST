const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const querystring = require("querystring");

const PORT = Number(process.env.PORT || 3000);

const users = [
  { id: 1, username: "demo", password: "demo123", name: "Demo User", role: "customer", email: "demo@example.com" },
  { id: 2, username: "analyst", password: "scanner", name: "Security Analyst", role: "admin", email: "analyst@example.com" }
];

const orders = [
  { id: 1001, userId: 1, item: "Vintage lamp", total: "$48.00", notes: "Leave on porch" },
  { id: 1002, userId: 2, item: "Scanner license", total: "$499.00", notes: "Internal procurement" },
  { id: 1003, userId: 1, item: "Desk organizer", total: "$19.00", notes: "Gift wrap this one" }
];

const comments = [
  { id: 1, author: "Mina", body: "Love the new inventory dashboard." },
  { id: 2, author: "Leo", body: "Search is fast, but maybe too trusting." }
];

const sessions = new Map();

function send(response, statusCode, body, contentType = "text/html; charset=utf-8", headers = {}) {
  response.writeHead(statusCode, { "Content-Type": contentType, ...headers });
  response.end(body);
}

function redirect(response, location, headers = {}) {
  response.writeHead(302, { Location: location, ...headers });
  response.end();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseCookies(request) {
  const header = request.headers.cookie || "";
  return header.split(";").reduce((accumulator, part) => {
    const [key, ...rest] = part.trim().split("=");
    if (!key) {
      return accumulator;
    }
    accumulator[key] = decodeURIComponent(rest.join("="));
    return accumulator;
  }, {});
}

function getSessionUser(request) {
  const cookies = parseCookies(request);
  const sessionId = cookies.sessionId;
  if (!sessionId || !sessions.has(sessionId)) {
    return null;
  }

  const userId = sessions.get(sessionId);
  return users.find((user) => user.id === userId) || null;
}

function requireAuth(request, response) {
  const user = getSessionUser(request);
  if (!user) {
    redirect(response, "/login");
    return null;
  }
  return user;
}

function parseBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error("Body too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      const contentType = request.headers["content-type"] || "";
      if (contentType.includes("application/json")) {
        try {
          resolve(JSON.parse(raw || "{}"));
        } catch (error) {
          reject(error);
        }
        return;
      }

      if (contentType.includes("application/x-www-form-urlencoded")) {
        resolve(querystring.parse(raw));
        return;
      }

      resolve({ raw });
    });
    request.on("error", reject);
  });
}

function pageTemplate(title, body, user) {
  return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta name="insight-app-sec-validation" content="6283b37e-0894-447d-8598-7dfa7145306b" />
      <title>${escapeHtml(title)}</title>
      <link rel="stylesheet" href="/public/styles.css" />
    </head>
    <body>
      <main class="shell">
        ${user ? `<div class="banner"><div><span class="pill">Authenticated</span> <span class="muted">Signed in as ${escapeHtml(user.username)}</span></div><form method="POST" action="/logout"><button type="submit">Log out</button></form></div>` : ""}
        ${body}
      </main>
      ${user ? '<script src="/public/app.js"></script>' : ""}
    </body>
  </html>`;
}

function renderLogin(errorMessage) {
  const errorBlock = errorMessage ? `<p class="error">${escapeHtml(errorMessage)}</p>` : "";
  return pageTemplate(
    "Sign In",
    `<section class="hero">
      <h1>Mercury Retail Portal</h1>
      <p class="muted">A small full-stack lab app with authenticated pages and intentionally vulnerable behavior for scanner validation.</p>
      <div class="login-grid">
        <div class="card">
          <h2>Login</h2>
          ${errorBlock}
          <form method="POST" action="/login">
            <label for="username">Username</label>
            <input id="username" name="username" value="demo" />
            <label for="password">Password</label>
            <input id="password" type="password" name="password" value="demo123" />
            <button type="submit">Enter Portal</button>
          </form>
        </div>
        <div class="card warning">
          <h2>Lab credentials</h2>
          <p><strong>demo</strong> / <strong>demo123</strong></p>
          <p><strong>analyst</strong> / <strong>scanner</strong></p>
          <p class="muted">All interesting routes are intentionally behind authentication so you can test authenticated crawling and attack replay.</p>
        </div>
      </div>
    </section>`
  );
}

function renderDashboard(user) {
  const commentHtml = comments
    .map((comment) => `<div class="comment"><strong>${escapeHtml(comment.author)}</strong><div>${comment.body}</div></div>`)
    .join("");

  return pageTemplate(
    "Portal Dashboard",
    `<section class="hero">
      <h1>Mercury Retail Portal</h1>
      <p class="muted">Use the dashboard widgets to drive authenticated traffic through both front-end interactions and back-end APIs.</p>
      <div class="dashboard-grid">
        <section class="card">
          <h3>My Profile</h3>
          <p class="muted">Loaded from <code>/api/me</code>.</p>
          <pre id="profile-result">Loading...</pre>
        </section>
        <section class="card">
          <h3>Order Lookup</h3>
          <p class="muted">Try order IDs like <code>1001</code> or <code>1002</code> after logging in.</p>
          <form id="order-form">
            <label for="orderId">Order ID</label>
            <input id="orderId" name="orderId" value="1001" />
            <button type="submit">Fetch Order</button>
          </form>
          <pre id="order-result">No request sent yet.</pre>
        </section>
        <section class="card">
          <h3>Search</h3>
          <p class="muted">Authenticated search page at <code>/search</code>.</p>
          <form method="GET" action="/search">
            <label for="q">Search query</label>
            <input id="q" name="q" value="lamp" />
            <button type="submit">Search</button>
          </form>
        </section>
        <section class="card">
          <h3>Leave a Comment</h3>
          <p class="muted">Posts to <code>/api/comments</code> and is rendered back into the dashboard.</p>
          <form id="comment-form">
            <label for="author">Author</label>
            <input id="author" name="author" value="${escapeHtml(user.name)}" />
            <label for="body">Comment</label>
            <textarea id="body" name="body">Scanner test note</textarea>
            <button type="submit">Post Comment</button>
          </form>
        </section>
        <section class="card">
          <h3>Quick Links</h3>
          <table class="table">
            <tr><th>Feature</th><th>Path</th></tr>
            <tr><td>Open redirect</td><td><a href="/redirect?next=https://example.org">/redirect?next=https://example.org</a></td></tr>
            <tr><td>Path traversal download</td><td><a href="/download?file=secret.txt">/download?file=secret.txt</a></td></tr>
            <tr><td>Verbose error</td><td><a href="/debug?message=debug+probe">/debug?message=debug+probe</a></td></tr>
          </table>
        </section>
        <section class="card">
          <h3>Team Wall</h3>
          <div class="comments">${commentHtml}</div>
        </section>
      </div>
    </section>`,
    user
  );
}

function renderSearchPage(user, query) {
  const catalog = [
    "vintage lamp",
    "desk organizer",
    "standing shelf",
    "scanner tray",
    "bronze clock"
  ];
  const matches = catalog.filter((item) => item.toLowerCase().includes(String(query || "").toLowerCase()));
  const list = matches.length ? matches.map((item) => `<li>${escapeHtml(item)}</li>`).join("") : "<li>No matches</li>";

  return pageTemplate(
    "Search",
    `<section class="hero">
      <h1>Search Results</h1>
      <form method="GET" action="/search">
        <label for="q">Search query</label>
        <input id="q" name="q" value="${escapeHtml(query || "")}" />
        <button type="submit">Run Search</button>
      </form>
      <div class="search-result">
        <p>You searched for: ${query || ""}</p>
        <ul>${list}</ul>
      </div>
      <p><a href="/app">Return to dashboard</a></p>
    </section>`,
    user
  );
}

function serveStatic(requestPath, response) {
  const filePath = path.join(__dirname, requestPath);

  if (!filePath.startsWith(path.join(__dirname, "public"))) {
    send(response, 403, "Forbidden", "text/plain; charset=utf-8");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      send(response, 404, "Not found", "text/plain; charset=utf-8");
      return;
    }

    const contentType = filePath.endsWith(".css")
      ? "text/css; charset=utf-8"
      : "application/javascript; charset=utf-8";
    send(response, 200, content, contentType);
  });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (pathname.startsWith("/public/")) {
      serveStatic(pathname, response);
      return;
    }

    if (pathname === "/") {
      const user = getSessionUser(request);
      redirect(response, user ? "/app" : "/login");
      return;
    }

    if (pathname === "/login" && request.method === "GET") {
      send(response, 200, renderLogin());
      return;
    }

    if (pathname === "/login" && request.method === "POST") {
      const body = await parseBody(request);
      const user = users.find((candidate) => candidate.username === body.username && candidate.password === body.password);

      if (!user) {
        send(response, 401, renderLogin("Invalid username or password."));
        return;
      }

      const sessionId = crypto.randomBytes(16).toString("hex");
      sessions.set(sessionId, user.id);
      redirect(response, "/app", {
        "Set-Cookie": `sessionId=${sessionId}; Path=/`
      });
      return;
    }

    if (pathname === "/logout" && request.method === "POST") {
      const cookies = parseCookies(request);
      if (cookies.sessionId) {
        sessions.delete(cookies.sessionId);
      }
      redirect(response, "/login", {
        "Set-Cookie": "sessionId=; Path=/; Max-Age=0"
      });
      return;
    }

    if (pathname === "/app" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      send(response, 200, renderDashboard(user));
      return;
    }

    if (pathname === "/search" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      send(response, 200, renderSearchPage(user, url.searchParams.get("q")));
      return;
    }

    if (pathname === "/redirect" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      redirect(response, url.searchParams.get("next") || "/app");
      return;
    }

    if (pathname === "/download" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      const requestedFile = url.searchParams.get("file") || "secret.txt";
      const resolvedPath = path.join(__dirname, requestedFile);

      fs.readFile(resolvedPath, (error, content) => {
        if (error) {
          send(response, 404, `Unable to read file: ${error.stack}`, "text/plain; charset=utf-8");
          return;
        }
        send(response, 200, content, "text/plain; charset=utf-8");
      });
      return;
    }

    if (pathname === "/debug" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      throw new Error(`Debug route forced failure. message=${url.searchParams.get("message") || "none"}`);
    }

    if (pathname === "/api/me" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      send(response, 200, JSON.stringify(user, null, 2), "application/json; charset=utf-8");
      return;
    }

    if (pathname === "/api/orders" && request.method === "GET") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      const orderId = Number(url.searchParams.get("id"));
      const order = orders.find((item) => item.id === orderId);
      if (!order) {
        send(response, 404, JSON.stringify({ error: "Order not found" }), "application/json; charset=utf-8");
        return;
      }

      send(response, 200, JSON.stringify({ requestedBy: user.username, order }, null, 2), "application/json; charset=utf-8");
      return;
    }

    if (pathname === "/api/comments" && request.method === "POST") {
      const user = requireAuth(request, response);
      if (!user) {
        return;
      }
      const body = await parseBody(request);
      comments.unshift({
        id: comments.length + 1,
        author: body.author || user.name,
        body: body.body || ""
      });
      send(response, 201, JSON.stringify({ ok: true }), "application/json; charset=utf-8");
      return;
    }

    send(response, 404, pageTemplate("Not Found", `<section class="hero"><h1>404</h1><p>Page not found.</p><p><a href="/app">Back to app</a></p></section>`, getSessionUser(request)));
  } catch (error) {
    send(response, 500, `${error.stack}`, "text/plain; charset=utf-8");
  }
}

const server = http.createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`DAST lab app listening on http://localhost:${PORT}`);
});
