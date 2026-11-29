// HTTPS (and WSS) in front of a loopback HTTP server, for the HTTPS-origin runs.
// Usage: node tls-proxy.mjs <listen-port> <target-port> <cert.pem> <key.pem>
// Adds X-Forwarded-Proto: https, as a real TLS front does. Logs nothing about requests.
import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodeHttps from "node:https";
import * as NodeNet from "node:net";

const [listenPort, targetPort, cert, key] = process.argv.slice(2);
const server = NodeHttps.createServer({
  cert: NodeFS.readFileSync(cert),
  key: NodeFS.readFileSync(key),
});

server.on("request", (request, response) => {
  const upstream = NodeHttp.request(
    {
      host: "127.0.0.1",
      port: Number(targetPort),
      method: request.method,
      path: request.url,
      headers: { ...request.headers, "x-forwarded-proto": "https" },
    },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    },
  );
  upstream.on("error", () => response.writeHead(502).end());
  request.pipe(upstream);
});

server.on("upgrade", (request, socket, head) => {
  const upstream = NodeNet.connect(Number(targetPort), "127.0.0.1", () => {
    const lines = [`${request.method} ${request.url} HTTP/1.1`];
    for (let i = 0; i < request.rawHeaders.length; i += 2) {
      lines.push(`${request.rawHeaders[i]}: ${request.rawHeaders[i + 1]}`);
    }
    lines.push("X-Forwarded-Proto: https", "", "");
    upstream.write(lines.join("\r\n"));
    upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  const drop = () => {
    socket.destroy();
    upstream.destroy();
  };
  upstream.on("error", drop);
  socket.on("error", drop);
});

server.listen(Number(listenPort), "127.0.0.1", () =>
  console.log(`tls proxy https://127.0.0.1:${listenPort} -> http://127.0.0.1:${targetPort}`),
);
