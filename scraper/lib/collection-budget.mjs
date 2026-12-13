import {AsyncLocalStorage} from 'node:async_hooks';

// One budget follows the entire collector, including delegated ATS requests.
// Separate concurrent sources never share a cancellation signal.
const context=new AsyncLocalStorage();
export const COLLECTION_BUDGET_MS=120000;
export async function withCollectionBudget(collect,timeoutMs=COLLECTION_BUDGET_MS){
 if(context.getStore())return collect();
 const controller=new AbortController();
 const error=new Error('איסוף המקור חרג ממגבלת הזמן. המידע הקודם נשמר ולא אושר מחדש.');
 error.name='SourceTimeoutError';
 let timer;
 try{
  return await context.run(controller.signal,()=>new Promise((resolve,reject)=>{
   timer=setTimeout(()=>{controller.abort(error);reject(error);},timeoutMs);
   Promise.resolve().then(collect).then(resolve,reject);
  }));
 }finally{
  clearTimeout(timer);
  // Also stop sibling requests if a collector rejects before Promise.all settles.
  if(!controller.signal.aborted)controller.abort(new DOMException('Collection ended','AbortError'));
 }
}
export function collectionFetch(input,options={}){
 const signal=context.getStore();
 if(!signal)return fetch(input,options);
 signal.throwIfAborted();
 return fetch(input,{...options,signal:options.signal?AbortSignal.any([signal,options.signal]):signal});
}
