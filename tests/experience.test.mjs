import {test} from 'node:test';import assert from 'node:assert/strict';import {experienceGroup} from '../scraper/lib/matching.mjs';
test('experience boundaries and unknown years remain distinct',()=>{for(const [job,expected] of [[{fit:'student',minYears:2},'student'],[{fit:'entry',minYears:0},'entry'],[{fit:'experienced',minYears:1},'oneTwo'],[{fit:'experienced',minYears:2},'oneTwo'],[{fit:'experienced',minYears:3},'threePlus'],[{fit:'experienced',minYears:null},'unspecified'],[{fit:'uncertain',minYears:null},'unknown']])assert.equal(experienceGroup(job),expected);});
import {classify} from '../scraper/lib/matching.mjs';
const base={title:'Logic Design Engineer',description:'Electrical engineering degree',detailComplete:true};
test('optional specialization in parentheses does not erase mandatory proven experience',()=>{
 const r=classify({...base,requirements:'ניסיון מוכח בפיתוח בדיקות J-tag/ Boundary Scan (יתרון לניסיון עם כלי ScanExpress/Corelis או מערכות מקבילות).'});
 assert.equal(r.fit,'experienced');assert.equal(r.minYears,null);
 assert.equal(classify({...base,requirements:'ניסיון בפיתוח FPGA (יתרון)'}).fit,'entry');
});
test('junior title does not override explicitly required professional experience',()=>{
 const r=classify({...base,title:'Junior Logic Design Engineer',requirements:'Proven professional experience in RTL design'});
 assert.equal(r.fit,'experienced');assert.equal(r.minYears,null);
});
test('Apple numeric experience variants are extracted',()=>{for(const [requirement,n] of [['8+ years of Logic Design experience',8],['3 plus years of experience in ASIC design',3],['Five years of experience in hardware',5],['3-5 years of RTL design experience',3]])assert.equal(classify({...base,requirements:requirement}).minYears,n);});
test('mandatory experience survives a separate optional clause',()=>assert.equal(classify({...base,requirements:'3 years of RTL design experience, Python knowledge is an advantage'}).minYears,3));
test('qualitative experience is distinguished from missing requirements',()=>{const r=classify({...base,requirements:'Experience in logic design'});assert.equal(r.fit,'experienced');assert.equal(r.minYears,null);});
test('preferred experience never invents mandatory years',()=>assert.equal(classify({...base,requirements:'Electrical engineering degree\nPreferred qualifications\n5 years of experience'}).minYears,null));
test('optional qualitative experience permits graduates under the optional-only policy',()=>assert.equal(classify({...base,requirements:'Experience with metasurfaces is an advantage.\nElectrical engineering degree'}).fit,'entry'));
test('a between-years range preserves the lower bound',()=>assert.equal(classify({...base,requirements:'Between 1 and 3 years of relevant experience'}).minYears,1));
test('optional experience headings never become a mandatory threshold',()=>assert.equal(classify({...base,title:'Junior FPGA Engineer',requirements:'Electrical engineering degree\nPreferred Experience\n8 years of FPGA design experience'}).minYears,null));

import {experienceGroups,experienceLabel} from '../scraper/lib/matching.mjs';
for(const [requirement,min,max,groups] of [
 ['0-1 years of experience in RTL',0,1,['entry','oneTwo']],
 ['0-3 years of experience in RTL',0,3,['entry','oneTwo','threePlus']],
 ['1-3 years of experience in RTL',1,3,['oneTwo','threePlus']],
 ['2-4 years of experience in RTL',2,4,['oneTwo','threePlus']],
 ['3-5 years of experience in RTL',3,5,['threePlus']],
 ['At least 1 year of experience in RTL',1,null,['oneTwo','threePlus']],
 ['Between 0 and 1 years of experience in RTL',0,1,['entry','oneTwo']],
 ['0 עד 2 שנות ניסיון',0,2,['entry','oneTwo']],
 ['ניסיון של 1-3 שנים',1,3,['oneTwo','threePlus']],
 ['Up to 2 years of experience in RTL',0,2,['entry','oneTwo']],
])test(`experience range membership: ${requirement}`,()=>{const r=classify({...base,requirements:requirement});assert.equal(r.minYears,min);assert.equal(r.maxYears,max);assert.deepEqual(experienceGroups(r),groups);assert.equal(experienceLabel(r),max===null?`${min}+ שנות ניסיון`:`${min}-${max} שנות ניסיון`);});
test('optional range never expands graduate eligibility',()=>{const r=classify({...base,title:'Junior Logic Design Engineer',requirements:'Preferred qualifications\n0-3 years of experience in RTL'});assert.equal(r.minYears,null);assert.equal(r.maxYears,null);assert.deepEqual(experienceGroups(r),['entry']);});
test('student and incomplete zero-range jobs are kept separate',()=>{assert.deepEqual(experienceGroups(classify({...base,title:'Student Logic Design Engineer',requirements:'0-3 years of experience in RTL'})),['student']);assert.deepEqual(experienceGroups(classify({...base,detailComplete:false,requirements:'0-1 years of experience in RTL'})),['blocked']);});
test('unknown and qualitative experience never invent numeric membership',()=>{assert.deepEqual(experienceGroups(classify(base)),['unknown']);assert.deepEqual(experienceGroups(classify({...base,requirements:'Experience in RTL'})),['unspecified']);});
test('conflicting mandatory ranges require review',()=>{const r=classify({...base,requirements:'0-1 years of experience in RTL\n3 years of experience in hardware'});assert.equal(r.fit,'uncertain');assert.deepEqual(experienceGroups(r),['unknown']);});

test('company history cannot override the actual candidate range',()=>{const r=classify({...base,requirements:'Alma, a Sisram Medical company, is a global leader in medical-aesthetic technologies, with over 25 years of experience in energy-based devices\n3-5 years experience in R&D environment integration of multidisciplinary systems'});assert.equal(r.minYears,3);assert.equal(r.maxYears,5);assert.equal(r.experienceConflict,false);});

test('an optional zero range permits graduates without inventing mandatory years',()=>{const r=classify({...base,requirements:'0-1 years of experience in RTL - advantage'});assert.equal(r.fit,'entry');assert.equal(r.minYears,null);assert.deepEqual(experienceGroups(r),['entry']);});

test('live employer wording without the word experience preserves numeric years',()=>{
 for(const [line,min] of [['5+ years in software/hardware validation or verification.',5],['5+ years coding in higher-level languages: C, C++, or Java.',5],['5+ years of multidisciplinary systems R&D',5],['5+ years as a NPI or process engineer in a multidisciplinary production environment.',5],['עבודה בבקרת איכות לפחות שנתיים – חובה',2],['לפחות שנתיים בתכנות וייצור עיבוד שבבי במכונות - חובה',2]])assert.equal(classify({...base,requirements:line}).minYears,min,line);
});
test('RTL endpoints and overall versus specialty experience are not false conflicts',()=>{
 const rtl=classify({...base,requirements:'ניסיון תעסוקתי של 3-2 שנים בתפקיד דומה'});assert.equal(rtl.minYears,2);assert.equal(rtl.maxYears,3);assert.equal(rtl.experienceConflict,false);
 const scope=classify({...base,title:'Senior Staff Engineer',requirements:'15+ years of related professional experience.\n8-10 years of experience as an Optomechanics Engineer.'});assert.equal(scope.minYears,15);assert.equal(scope.experienceConflict,false);
});
test('nonbreaking spaces preserve optional-only graduate eligibility',()=>assert.equal(classify({...base,requirements:'Experience with\u00a0ROS2\u00a0– strong advantage'}).fit,'entry'));
test('required section before generic minimum qualifications remains mandatory',()=>{
 const r=classify({...base,title:'FPGA Engineer',requirements:'Required Qualifications\nUp to 3 years of experience in FPGA\nPreferred Qualifications\n5 years of experience in Python\nMinimum Qualifications:\nElectrical Engineering degree'});assert.equal(r.minYears,0);assert.equal(r.maxYears,3);
});
test('higher degree alternative does not become a universal five year requirement',()=>{
 const r=classify({...base,requirements:'BSc in Electrical Engineering and 5+ years of multidisciplinary systems R&D\nor higher degree (MSc & PhD), and then additional experience in multidisciplinary systems R&D is an advantage.'});assert.equal(r.minYears,null);assert.notEqual(r.fit,'entry');
});
test('junior recruitment in the role body is recognized independently of requirements field',()=>{
 const r=classify({...base,description:'We are looking for talented **graduate software engineers**. Electrical Engineering degree.',requirements:'Electrical engineering degree'});assert.equal(r.fit,'entry');
});

test('an empty trailing ATS Requirements heading cannot discard the actual job requirements',()=>{
 const r=classify({...base,description:'Electrical engineering degree\nRequired Skills & Experience:\n3 years of experience in FPGA\nRequirements'});assert.equal(r.minYears,3);
});
test('explicit no professional experience in job summary survives a later qualifications heading',()=>{
 const r=classify({...base,description:'We are looking for graduates. No prior professional experience is required.\nRequired Qualifications\nComputer Engineering degree. Strong C++ skills.'});assert.equal(r.fit,'entry');
});
