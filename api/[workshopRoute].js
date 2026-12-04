import hunter from "../src/api/hunter.js";
import industrialHunter from "../src/api/industrial-hunter.js";
import memory from "../src/api/memory.js";
import {createAtlasIntelligenceHandler} from "../scripts/atlas-intelligence-handler.mjs";

const atlasIntelligence=createAtlasIntelligenceHandler();
const previewAtlasIntelligence=(req,res)=>{
  if(process.env.VERCEL_ENV!=="preview"){res.statusCode=404;return res.end("Not found");}
  return atlasIntelligence(req,res);
};

const handlers = new Map([
  ["hunter", hunter],
  ["industrial-hunter", industrialHunter],
  ["memory", memory],
  ["atlas-intelligence", previewAtlasIntelligence],
]);

export default function workshopRoute(req, res) {
  const handler = handlers.get(req.query?.workshopRoute);
  if (handler) return handler(req, res);
  res.statusCode = 404;
  res.end("Not found");
}
