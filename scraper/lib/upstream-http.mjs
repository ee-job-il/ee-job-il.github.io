export function upstreamError(response,now=Date.now()){
 const error=new Error(`המקור החזיר HTTP ${response.status}`);
 const value=response.headers.get('Retry-After');
 const ms=value&&/^\d+$/.test(value.trim())?Number(value)*1000:null;
 const at=ms!==null?now+ms:Date.parse(value||'');
 if(Number.isFinite(at)&&at>now&&at<=8640000000000000)error.retryAt=new Date(at).toISOString();
 return error;
}
