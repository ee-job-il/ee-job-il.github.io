import {getDocumentProxy,extractText} from 'unpdf';
import {collectionFetch} from './collection-budget.mjs';
// Text-only extraction of small employer documents. Embedded scripts are never run.
export async function readJobPDF(url){
 const r=await collectionFetch(url,{signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('PDF HTTP '+r.status);
 const max=4_000_000;
 if(Number(r.headers.get('content-length'))>max)throw Error('PDF too large');
 const bytes=new Uint8Array(await r.arrayBuffer());
 if(bytes.length>max||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('Invalid employer PDF');
 const pdf=await getDocumentProxy(bytes,{isEvalSupported:false,maxImageSize:0});
 try{
  if(pdf.numPages>12)throw Error('Too many PDF pages');
  const {text}=await extractText(pdf,{mergePages:true});
  if(text.trim().length<100)throw Error('PDF has no readable job description');
  return text.trim();
 }finally{await pdf.loadingTask.destroy();}
}
