// Service-only provider. No public routes or external egress.
export default {async fetch(request,env){
 const u=new URL(request.url);
 if(u.hostname!=='atom-identity.invalid'||request.method!=='GET'||u.search||!/^\/identity-bank\/(?:manifest\.json|[a-f0-9]{64}\/[a-f0-9]{2}\.json)$/.test(u.pathname))return new Response('Not found',{status:404});
 return env.IDENTITY_ASSETS.fetch(new Request('https://atom-identity.invalid'+u.pathname,{method:'GET',headers:{Accept:'application/json'}}));
}};
