import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../scraper/lib/matching.mjs';
const base={title:'Verification Engineer',description:'Bachelor of Electrical Engineering. UVM.',detailComplete:true};
test('a Junior title does not override mandatory years',()=>assert.equal(classify({...base,title:'Junior DV Engineer',description:base.description+'\n2+ years of experience in verification.'}).fit,'experienced'));
test('preferred years do not become mandatory',()=>assert.equal(classify({...base,title:'Junior DV Engineer',description:base.description+'\nPreferred qualifications\n2 years of relevant experience.'}).fit,'entry'));
test('explicit zero-based range accepts new graduates',()=>assert.equal(classify({...base,description:base.description+'\n0-4 years of software development experience.'}).fit,'entry'));
test('student vacancies are not graduate positions',()=>assert.equal(classify({...base,title:'Verification Student'}).fit,'student'));
test('senior positions remain experienced with missing details',()=>assert.equal(classify({...base,title:'Senior Verification Engineer',detailComplete:false}).fit,'experienced'));
test('unknown experience is not a promise of entry level',()=>assert.equal(classify(base).fit,'uncertain'));
test('partial Junior descriptions cannot claim fit',()=>assert.equal(classify({...base,title:'Junior DV Engineer',detailComplete:false}).fit,'uncertain'));
test('new grad positions without mandatory years',()=>assert.equal(classify({...base,title:'Graduate Verification Engineer'}).fit,'entry'));
test('apostrophe after years is handled',()=>assert.equal(classify({...base,description:base.description+"\n3 years' experience in hardware verification."}).minYears,3));
test('masters alternative does not override bachelor requirement',()=>assert.equal(classify({...base,description:base.description+"\nBachelor's degree and 5 years of experience.\nMaster's degree and 3 years of experience."}).minYears,5));
test('preferred embedded background can be an advantage',()=>assert.equal(classify({...base,title:'Junior Embedded Engineer',description:base.description+'\nAdvantage:\n2 years of experience with drivers.'}).fit,'entry'));
test('non-electrical Junior role is not confirmed fit',()=>assert.notEqual(classify({title:'Junior Software Engineer',description:'Computer Science degree. Embedded Linux.',detailComplete:true}).fit,'entry'));
test('mentoring junior engineers does not make a five-year professional services role entry level',()=>{const r=classify({...base,title:'Professional Services Engineer - Integrated Solutions',description:base.description+'\nSupport junior engineers.\nRequired Qualifications:\n5+ years in professional services, field engineering, or systems integration.'});assert.equal(r.fit,'experienced');assert.equal(r.minYears,5);});
test('mentioning junior colleagues alone does not prove graduate eligibility',()=>assert.equal(classify({...base,description:base.description+'\nSupport junior engineers.'}).fit,'uncertain'));
test('official graduate employment classification is retained without a Junior title',()=>assert.equal(classify({...base,title:'Physical Design Engineer',careerLevel:'graduate'}).fit,'entry'));

test('Hebrew mandatory experience excludes experienced defense jobs from graduates',()=>{const r=classify({title:'מהנדס מערכת',description:'תואר בהנדסת חשמל\n5 שנות ניסיון לפחות בפיתוח מערכות - חובה',detailComplete:true});assert.equal(r.fit,'experienced');assert.equal(r.minYears,5);});

test('Qualcomm recruiting junior engineers with employer degree typo is recognized',async()=>{const {default:jobs}=await import('./qualcomm-graduate-fixtures.json',{with:{type:'json'}});for(const job of jobs)assert.equal(classify(job).fit,'entry');});
test('supporting junior engineers is not recruiting junior engineers',()=>assert.equal(classify({...base,description:base.description+'\nSupport junior engineers.'}).fit,'uncertain'));
test('experience before a numeric range still excludes a Junior job from no-experience roles',()=>{const r=classify({...base,title:'Junior FPGA Engineer',description:base.description+'\nExperience in logic design of 1-2 years (Verilog).'});assert.equal(r.fit,'experienced');assert.equal(r.minYears,1);});
test('role classification separates a clear job title from supporting requirements',()=>{const r=classify({title:'STA Engineer',description:'Electrical engineering. RTL, UVM, FPGA, static timing analysis. 3 years of experience.',detailComplete:true});assert.deepEqual(r.fields,['Physical Design']);assert.ok(r.relatedFields.includes('FPGA'));assert.ok(r.relatedFields.includes('Design Verification'));});
test('graduate electrical degree abbreviations are recognized',()=>assert.equal(classify({title:'Junior FPGA Engineer',description:'B.Sc in EE. FPGA design.',detailComplete:true}).fit,'entry'));
test('an optional masters degree does not invalidate explicit no-experience eligibility',()=>assert.equal(classify({title:'Junior FPGA Engineer',description:'Electrical engineering. BSc or MSc in Electrical Engineering. No experience required.',detailComplete:true}).fit,'entry'));

test('minimum qualifications after mixed preferred heading are still mandatory',()=>{const r=classify({...base,description:'Job Description/Preferred Qualifications\nRTL design\nMinimum Qualifications\nElectrical Engineering. 3 years of experience in verification.'});assert.equal(r.minYears,3);assert.equal(r.fit,'experienced');});
test('Hebrew spelled years are numeric requirements',()=>{const r=classify({...base,description:'הנדסת חשמל\nשנתיים ניסיון בשילוב מערכות - חובה'});assert.equal(r.minYears,2);});
test('Hebrew optional years permit graduates without a mandatory threshold',()=>{const r=classify({...base,description:'הנדסת חשמל\nשנתיים ניסיון בשילוב מערכות - יתרון'});assert.equal(r.fit,'entry');assert.equal(r.minYears,null);});
test('Amazon mentoring requirement is experience without invented years',()=>{const r=classify({...base,requirements:'Experience or strong interest in applying AI\nExperience mentoring other engineers'});assert.equal(r.fit,'experienced');assert.equal(r.minYears,null);});
test('a requirements list with only a degree and tools and no experience is open to graduates',()=>{const r=classify({...base,requirements:'B.Sc. in Electrical Engineering\nKnowledge of SystemVerilog'});assert.equal(r.fit,'entry');assert.match(r.reason,/רק תואר/);});
test('a requirements list with degree and experience in tools is not degree-only',()=>assert.notEqual(classify({...base,requirements:'B.Sc. in Electrical Engineering\nExperience with SystemVerilog'}).fit,'entry'));
test('experience listed under an Advantages header counts as optional',()=>assert.equal(classify({title:'System Engineer',description:'Requirements\nB.Sc. in Electrical Engineering\nStrong troubleshooting skills\nAdvantages\nAt least 3 years of hands-on experience with motion control',detailComplete:true}).fit,'entry'));
test('NVIDIA style "What we need to see" with years of expertise is experienced',()=>{const r=classify({title:'Verification Engineer',description:"What we need to see:\nBachelor's Degree in Electrical Engineering\n2+ years of hardware description language expertise and verification background required\nWays to stand out from the crowd:\nUVM",detailComplete:true});assert.equal(r.minYears,2);});

test('employer title evidence distinguishes explicit senior from experience years alone',()=>{const senior=classify({...base,title:'Senior Verification Engineer'});assert.equal(senior.careerStage,'senior');assert.ok(senior.classificationEvidence.includes('Senior Verification Engineer'));assert.equal(classify({...base,requirements:'5 years of experience in verification'}).careerStage,'experienced');});
test('Amazon Electrical Engineering Graduate title is explicit graduate evidence',()=>{const c=classify({...base,title:'Electrical Engineering Graduate'});assert.equal(c.fit,'entry');assert.equal(c.careerStage,'graduate');assert.ok(c.classificationEvidence.includes('Electrical Engineering Graduate'));});
test('new jobs use exactly the same fail-closed classifier as existing jobs',()=>{for(const extra of [{},{id:'new',isNew:true,firstSeenAt:new Date().toISOString()}]){const c=classify({...base,...extra});assert.equal(c.fit,'uncertain');assert.equal(c.careerStage,'uncertain');assert.ok(c.classificationVersion);}});
test('jobs that name only non-EE degrees are removed',()=>assert.equal(classify({title:'Embedded Software Engineer',description:'Requirements\nB.Sc. in Computer Science or Software Engineering\nC++ and embedded Linux',detailComplete:true}).fit,'irrelevant'));
test('jobs that accept EE among several degrees are kept',()=>assert.notEqual(classify({title:'Embedded Software Engineer',description:'Requirements\nB.Sc. in Computer Science or Electrical Engineering\nC++ and embedded Linux',detailComplete:true}).fit,'irrelevant'));
test('a generic engineering degree is kept',()=>assert.notEqual(classify({title:'Hardware Engineer',description:'דרישות\nתואר הנדסי B.Sc – חובה\nהכרת מעגלים אלקטרוניים',detailComplete:true}).fit,'irrelevant'));
test('jobs without any degree requirement are kept',()=>assert.notEqual(classify({title:'FPGA Engineer',description:'Requirements\nVHDL and Verilog\nLab debugging',detailComplete:true}).fit,'irrelevant'));

test('graduate title without a description is entry, from the title', () => {
  const r = classify({title: 'System Engineer – PhD Graduates', description: '', detailComplete: false});
  assert.equal(r.fit, 'entry');
});
test('employer graduate tag wins over "proven experience" wording', () => {
  const r = classify({id: 'nvidia:1', sourceId: 'nvidia', title: 'Physical Design Backend Engineer', location: 'Israel, Tel Aviv', careerLevel: 'graduate', detailComplete: true,
    description: 'What we need to see: B.SC./ M.SC. in Electrical Engineering/Computer Engineering or equivalent work experience. Proven experience in RTL2GDS flows and methodologies. Knowledge in physical design flows (PNR, STA).'});
  assert.equal(r.fit, 'entry');
});
