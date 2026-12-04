import hunter from "../src/api/hunter.js";
import industrialHunter from "../src/api/industrial-hunter.js";
import memory from "../src/api/memory.js";

const handlers = new Map([
  ["hunter", hunter],
  ["industrial-hunter", industrialHunter],
  ["memory", memory],
]);

export default function workshopRoute(req, res) {
  const handler = handlers.get(req.query?.workshopRoute);
  if (handler) return handler(req, res);
  res.statusCode = 404;
  res.end("Not found");
}
