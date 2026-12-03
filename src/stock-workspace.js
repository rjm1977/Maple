import {normaliseStockFocus} from "./commercial-loop.js";
import {matchStock,requirementsFromState} from "./supercharge.js";
import {validSite} from "./intelligence.js";
export function stockScreen(state,raw){
 const machine=normaliseStockFocus(raw);
 if(!machine)throw Error("Enter a stock name, positive capacity and lift height, and known power type.");
 const companies=new Set(state.companies.map(c=>c.id));
 const validDeals=new Set(state.opportunities.filter(o=>companies.has(o.companyId)&&validSite(state,o.companyId,o.siteId)).map(o=>o.id));
 return {machine,results:matchStock(machine,requirementsFromState(state).filter(r=>validDeals.has(r.id)))};
}
export function stockFocusPlan(state,raw){
 const next=structuredClone(state);
 if(raw===null){delete next.settings.stockFocus;return next;}
 next.settings.stockFocus=stockScreen(state,raw).machine;
 return next;
}
