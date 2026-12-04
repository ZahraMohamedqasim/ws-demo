const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer, WebSocket } = require("ws");

const server = http.createServer((req, res) => {
  fs.readFile(path.join(__dirname, "public", "index.html"), (err, data) => {
    if (err) { res.writeHead(500); return res.end("Error"); }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const users = new Map();

function broadcast(obj) {
  const data = JSON.stringify(obj);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  }
}

function sendUsers() {
  broadcast({ type: "users", users: [...users.values()] });
}
//take the request headers and store them in the request object for later use
wss.on("headers", (headers, req) => {
  req.handshakeResponse = [...headers];
});
//server sends a handshake message to the client with the request headers and the response headers
wss.on("connection", (ws, req) => {
  ws.send(JSON.stringify({
    type: "handshake",
    request: [
      "GET " + req.url + " HTTP/1.1",
      ...Object.entries(req.headers).map(([k, v]) => k + ": " + v)
    ],
    response: req.handshakeResponse || []
  }));

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === "join") {
      const name = String(msg.name || "").trim().slice(0, 20) || "Guest";
      users.set(ws, name);
      broadcast({ type: "system", text: name + " joined" });
      sendUsers();
    } else if (msg.type === "chat" && users.has(ws)) {
      const text = String(msg.text || "").trim().slice(0, 500);
      if (text) broadcast({ type: "chat", name: users.get(ws), text });
    } else if (msg.type === "ping") {
      ws.send(JSON.stringify({ type: "pong", t: msg.t }));
    }
  });

  ws.on("close", () => {
    const name = users.get(ws);
    users.delete(ws);
    if (name) {
      broadcast({ type: "system", text: name + " left" });
      sendUsers();
    }
  });
});

server.listen(3002, () => console.log("http://localhost:3002"));