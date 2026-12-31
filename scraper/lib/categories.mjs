export const categories=[
{id:'Physical Design',label:'תכנון פיזי ותזמונים',short:'PD / STA',description:'Physical Design, Backend, Place & Route, STA, Timing Closure',examples:['Physical Design Engineer','Static Timing Analysis Engineer (STA)'],patterns:[/physical design|backend design|back.end engineer|place.?and.?route|static timing|\bsta\b|timing (?:analysis|closure)/i]},
{id:'Logic Design',label:'תכנון דיגיטלי ושבבים',short:'RTL / ASIC / SoC',description:'RTL, ASIC, SoC, Digital Design, Microarchitecture',examples:['RTL Design Engineer','ASIC Design Engineer','SoC Design Engineer','Digital Design Engineer'],patterns:[/logic design|rtl|asic design|digital design|chip design|soc design|micro.?architect/i]},
{id:'Design Verification',label:'וריפיקציה ופורמל',short:'DV / Formal',description:'Design Verification, ASIC Verification, UVM, Formal, FPGA Verification',examples:['Design Verification Engineer','Formal Verification Engineer','FPGA Verification Engineer'],patterns:[/verification|\buvm\b|formal verification|\bdv\b/i]},
{id:'DFT',label:'תכנון לבדיקת שבבים',short:'DFT / ATPG',description:'DFT, ATPG, Scan, MBIST, BIST, Design for Test',examples:['DFT Engineer'],patterns:[/\bdft\b|\batpg\b|\bmbist\b|design.for.test|scan insertion/i]},
{id:'Analog / Mixed-Signal',label:'תכנון אנלוגי ומשולב',short:'Analog / Mixed-Signal',description:'Analog IC, Mixed-Signal, Circuit Design, ADC, DAC, PLL',examples:['Analog IC Design Engineer','Mixed-Signal Design Engineer'],patterns:[/analog.*(?:design|ic|circuit|engineer)|mixed.signal|circuit design|\badc\b|\bdac\b|\bpll\b/i]},
{id:'Board Design',label:'תכנון חומרה וכרטיסים',short:'Hardware / Board Design',description:'Hardware, Board Design, PCB Layout, Signal Integrity, Power Integrity, High-Speed',examples:['Hardware Design Engineer','Board Design Engineer','PCB Layout Engineer','Signal Integrity Engineer','Power Integrity Engineer','High-Speed Hardware Engineer','Embedded Hardware Engineer'],patterns:[/תכנון כרטיסים|פיתוח כרטיסים|תכן כרטיסים|חומרה|board design|pcb|schematic|hardware.*(?:design|engineer)|embedded hardware|signal integrity|power integrity|high.speed hardware|\bsi\/pi\b/i]},
{id:'Electronics Lab',label:'אלקטרוניקה: בדיקות, ייצור וטכנאים',short:'Electronics Test / Production',description:'Electronics technicians, board testing, hardware validation, NPI, production and quality',examples:['Electronics Technician','Board Test Engineer','Hardware Validation Engineer','NPI Engineer'],patterns:[]},
{id:'FPGA',label:'תכנון ופיתוח FPGA',short:'FPGA',description:'FPGA Design, FPGA Verification, Prototyping, Vivado, Quartus',examples:['FPGA Design Engineer','FPGA Verification Engineer','FPGA Prototyping Engineer'],patterns:[/fpga|vivado|quartus/i]},
{id:'Embedded',label:'מערכות משובצות וקושחה',short:'Embedded / Firmware',description:'Embedded Software, Firmware, Embedded Linux, BSP, Drivers, RTOS',examples:['Embedded Software Engineer','Firmware Engineer','Embedded Linux Engineer','BSP Engineer'],patterns:[/network operating systems?|\bsonic\b|embedded software|embedded linux|firmware|\brtos\b|\bbsp\b|device drivers?|embedded engineer/i]},
{id:'RF / Communications',label:'תקשורת, RF ועיבוד אותות',short:'RF / Wireless / DSP',description:'RF, Antenna, Communication Systems, Wireless, DSP, PHY, Modem',examples:['RF Engineer','Antenna Engineer','Communication Systems Engineer','Wireless Systems Engineer','DSP Engineer'],patterns:[/\brf\b|antennas?|radio frequency|wireless|communication systems?|\bdsp\b|signal processing|\bphy\b|modem/i]},
{id:'Control / Robotics',label:'בקרה, רובוטיקה ואוטומציה',short:'Control / Robotics',description:'Control Systems, Robotics, Automation, Motion Control, Mechatronics',examples:['Control Systems Engineer','Robotics Engineer','Automation Engineer','Motion Control Engineer','Mechatronics Engineer'],patterns:[/flight control|guidance engineer|control.{0,5}simulation|autonomous navigation|בקרת טיסה|הנחיה וניווט|control systems?|robotics?|automation engineer|motion control|mechatronic|servo|בקרה|רובוטיקה|אוטומציה/i]},
{id:'Power / Energy',label:'הספק, חשמל ואנרגיה',short:'Power / Energy',description:'Power Electronics, Electrical Power, Power Systems, Renewable Energy, Electrical Design',examples:['Power Electronics Engineer','Electrical Power Engineer','Power Systems Engineer','Renewable Energy Engineer','Electrical Design Engineer'],patterns:[/power (?:test|validation|supply|supplies|conversion)|dc.dc|ac.dc|ספקי כוח|אלקטרוניקת הספק|power electronics|electrical power|power systems?|renewable energy|electrical design|power engineer|הספק|חשמל.*תכנון|אנרגיה/i]},
{id:'Validation',label:'בדיקות, ולידציה ואינטגרציה',short:'Validation / Test',description:'Hardware Validation, System Integration, Test Development, Failure Analysis, Bring-up',examples:['Hardware Validation Engineer','System Integration Engineer','Test Development Engineer','Failure Analysis Engineer'],patterns:[/flight test|test specialist|lab technician|בדיקות חומרה|validation|post.silicon|test (?:development|engineer)|integration engineer|failure analysis|bring.up|בדיקות|אינטגרציה/i]},
{id:'Systems',label:'מערכות, אלגוריתמים וחיישנים',short:'Systems / Algorithms',description:'Systems Engineering, Algorithms, Sensor Systems, Sensor Fusion',examples:['Systems Engineer','Algorithm Engineer','Sensor Systems Engineer'],patterns:[/systems? engineering|systems? engineer|algorithm.*engineer|sensor systems?|sensor fusion|מהנדס.*מערכת|אלגוריתמ/i]},
{id:'Semiconductor Process',label:'תהליכים ומוצר בתעשיית השבבים',short:'Process / Product',description:'Semiconductor Process, Product Engineering, Yield, Device Engineering',examples:['Semiconductor Process Engineer','Product Engineer (Semiconductors)'],patterns:[/semiconductor process|process engineer|product engineer|yield engineer|device engineer|process integration/i]},
{id:'EDA / CAD',label:'כלי תכנון ואוטומציית שבבים',short:'EDA / CAD',description:'EDA, CAD, Design Automation, EDA Application Engineering, Methodology',examples:['EDA / CAD Engineer'],patterns:[/\beda\b|\bcad\b|design automation|design methodology|flow engineer/i]},
{id:'Optics / Electro-Optics',label:'אופטיקה ואלקטרואופטיקה',short:'Optics / Electro-Optics',description:'Optical Engineering, Electro-Optics, Photonics, Lasers, Optical Test',examples:['Optical Engineer','Electro-Optics Engineer','Photonics Engineer','Optical Test Engineer'],patterns:[/optical (?:engineer|design|test|system)|electro.optic|opto.mechanical|photonics|laser.*engineer|אופטיקה|אלקטרואופט|אלקטרו.אופט|פוטוניקה/i]},
{id:'System Integration',label:'אינטגרציה ושילוב מערכות',short:'System Integration',description:'System Integration, Integration and Test, Field Integration',examples:['System Integration Engineer','Integration and Test Engineer','Field Integration Engineer'],patterns:[/prototyping.{0,10}flight test|systems? integration|integration (?:and test |& test )?engineer|robotics.{0,8}integration|אינטגרציה|שילוב מערכות/i]},
{id:'Power Test',label:'בדיקות הספק וספקי כוח',short:'Power Test / Validation',description:'Power Electronics Test, Power Validation, Power Supply Test',examples:['Power Test Engineer','Power Validation Engineer','Power Electronics Test Engineer'],patterns:[/power.{0,25}(?:test|validation)|(?:test|validation).{0,25}(?:power supply|power electronics)|בדיקות.{0,20}(?:הספק|ספקי כוח)/i]},
{id:'Computer Vision / Navigation',label:'ראייה ממוחשבת, תפיסה וניווט',short:'Computer Vision / Navigation',description:'Computer Vision, Perception, Localization, SLAM, Navigation',examples:['Computer Vision Engineer','Perception Engineer','Navigation Engineer','Localization Engineer'],patterns:[/computer vision|perception engineer|localization engineer|navigation engineer|\bslam\b|ראייה ממוחשבת|ראיה ממוחשבת|אלגוריתמי ניווט/i]},
{id:'Post-Silicon',label:'בדיקות ואימות שבב לאחר ייצור',short:'Post-Silicon / Bring-up',description:'Silicon Validation, Silicon Bring-up, Characterization, Debug',examples:['Post-Silicon Validation Engineer','Silicon Bring-up Engineer','Silicon Characterization Engineer'],patterns:[/post[ .-]?silicon|silicon.{0,15}(?:validation|bring.up|characteri[sz]ation|debug)|(?:validation|bring.up|characteri[sz]ation).{0,15}silicon|אימות שבב|בדיקות שבב/i]},
];
// Hebrew engineering-services titles need the same precise domains as English.
categories.find(c=>c.id==='System Integration').patterns.push(/\b(?:systems?|uav|hardware|r&d) integrators?\b|אינטגרטור|אינטגרצי(?:ה|י?ת)|שילובים/i);
categories.find(c=>c.id==='Validation').patterns.push(/מבדק|בדיקות אוטומטיות|בדיקות מערכ/i);
categories.find(c=>c.id==='RF / Communications').patterns.push(/אנטנות|תאימות אלקטרו.?מגנטית|electromagnetic compatibility|\bEMC\b/i);
categories.find(c=>c.id==='Systems').patterns.push(/הנדסת מערכת|מהנדס[\/ת. ]*מערכת/i);
categories.find(c=>c.id==='Embedded').patterns.push(/\bembedded\b/i);
categories.find(c=>c.id==='RF / Communications').patterns.push(/עיבוד אותות/i);
// Titles worth reading even without the word "engineer": students, technicians, algorithm roles and chip/RF/hardware terms.
// Used on top of each connector's own title filter; the full ad then decides whether the job is listed.
const TECHNICAL_TITLE=/algorithm|אלגורית|\bstudents?\b|\bintern(?:s|ship)?\b|סטודנט|technician|טכנאי|הנדסאי|\b(?:RF|DSP|DFT|ASIC|SoC|VLSI|RTL|IC|HW|PCB|EMC|EMI|EDA|FW)\b|analog|antenna|radar|electro|silicon|\bchips?\b|embedded|photonic|\blaser|integrator|אינטגרטור|חומרה|קושחה|אנטנ|לייזר|מכ"מ/i;
export const isTechnicalTitle=title=>TECHNICAL_TITLE.test(title||'');
export const fieldIds=categories.map(c=>c.id);
export function categoryMatches(text){const matches=categories.filter(c=>c.patterns.some(re=>re.test(text))).map(c=>c.id);if(/(?:design|test|qa|quality|security|layout|\bcad\b|\bdata\b|software|verification|network|infrastructure).{0,25}automation|automation.{0,20}(?:test|qa|software)|(?:test|qa|data|בדיקות|בודק).{0,15}אוטומ/i.test(text)&&!/robotics?|motion control|industrial automation|control systems?|mechatronic|בקרה תעשייתית/i.test(text))return matches.filter(id=>id!=='Control / Robotics');return matches;}
// Titles that name a domain the general patterns miss. Titles only: in an ad's body these words prove little.
const TITLE_FIELDS=[
 ['Validation',/characteri[sz]ation/i],
 ['Validation',/quality automation/i],
 ['Control / Robotics',/\bGNC\b|guidance,? navigation/i],
 ['RF / Communications',/electronic warfare|\bEW\b|\bradar\b|לוחמה אלקטרונית/i],
 ['System Integration',/\bintegrators?\b/i],
 ['Power / Energy',/חי?שמול/],
 ['Systems',/מהנדס\S* מערכות(?! (?:בקרה|מידע|תקשורת|מחשוב))/],
];
// Hardware words in a title: the job is about electronics even when its other words sound like software or IT.
const HARDWARE_TITLE=/embedded|firmware|\bFW\b|hardware|\bHW\b|electr|silicon|\bchips?\b|\bSoC\b|\bVLSI\b|\bASIC\b|\bFPGA\b|\bRF|\bPCB\b|\bIC\b|serdes|\b[CGN]PU\b|wi-?fi|\bBT\b|bluetooth|\bBLE\b|cellular|wireless|real.?time|\bRT\b|drone|\bUAV\b|robot|autonom|radar|sensor|signal|image|imaging|camera|vision|video|audio|optic|laser|photon|analog|layout|telecom|kernel|drivers?\b|חומרה|אלקטרו|חי?שמ[ו]?ל|קושחה|משובצ|מכ"מ|לייזר/i;
export const isHardwareTitle=title=>HARDWARE_TITLE.test(title||'');
// Software, data, IT and office titles: a passing word in the ad's body does not make them electrical engineering jobs.
const SOFTWARE_TITLE=/software|\bSW\b|\bAI\b|\bML\b|machine learning|\bLLM\b|\bdata\b|network|infrastructure|\bcloud\b|python|security|vulnerability|solutions? engineer|configuration|release|deploy|compliance|audits?\b|design control/i;
const TECHNICAL_ROLE=/engineer|technician|algorithm|test|integrat|architect|physic|student|\bintern\b|developer|\bR&D\b|hardware|מהנדס|הנדסאי|טכנאי|חשמלאי|אינטגרטור|אינגרטור|אלגורית|סטודנט|מתכנ/i;
// Everyday Hebrew words (control, supplier/power, tests...) that appear in ads for buyers, machinists and planners too.
const GENERIC_HEBREW=/ה?הספק|בקרה|בקרת|אוטומציה|אנרגיה|בדיקות(?! חומרה)|אינטגרציה/g;
// Fields read from the ad's body, used only when the title names none.
function bodyFields(title,description,degree){
 const technical=TECHNICAL_ROLE.test(title)||isHardwareTitle(title);
 if(degree==='ee'&&technical)return categoryMatches(title+' '+description);
 // No electrical degree is asked for: the title itself has to be a technical, non-software role.
 if(degree!=='ee'&&(!technical||SOFTWARE_TITLE.test(title)&&!isHardwareTitle(title)&&!/student|\bintern\b|סטודנט/i.test(title)))return [];
 return categoryMatches(title+' '+description.replace(GENERIC_HEBREW,' '));
}
// ---- Hardware and board design ----
// Almost every ad in this industry says "hardware" somewhere, so that word alone proves nothing. The field is given by
// a title that names boards or electronics, or by an ad that describes board work itself.
const BOARD_TITLE=/\bboards?\b|\bPCBA?\b|schematic|\bSI\s?[\/&]\s?PI\b|signal (?:(?:and|&) power )?integrity|power integrity|\bpackage (?:layout|design)\b|כרטיסים|מעגלים (?:אלקטרוניים|מודפסים)/i;
const ELECTRONICS_TITLE=/hardware|\bHW\b|\bPWA\b|\bSMT\b|\belectronics?\b(?! warfare)|חומרה|אלקטרוניקה|אלקטרוני(?:ת|ים|ות)?(?![א-ת])/i;
const HARDWARE_ROLE=/engineer|technician|designer|practical|architect|expert|\blead|manager|director|integrator|tester|\bQA\b|student|\bintern\b|מהנדס|הנדסאי|הנדסת|טכנאי|בודק|אופרטור|עורכ|אינטגרטור|מתכנ|סטודנט|ראש|אחראי|\bQA\b/i;
// "Hardware" that means the chip itself, or software and quality work next to the hardware.
const CHIP_TITLE=/\bASIC\b|\bchips?\b|\bSoC\b|silicon|\b[CGN]PU\b|\bRTL\b|\bVLSI\b|emulation|verification|physical design|timing|deep learning|artificial intelligence|\bAI\b|\bML\b|machine learning|modell?ing|security|firmware|\bFW\b|software|\bSW\b|architect|camera HW|לוחמה|איכות/i;
const PLAIN_HARDWARE=/system hardware|hardware systems?|hardware (?:and|&) software|hardware engineer(?!ing)|מהנדס\S* חומרה/i;
const BOARD_EVIDENCE=[
 /\bboards?(?:[- ]level)? (?:design|layout|development|bring)|\b(?:design|develop)\w*(?: [\w,&\/-]+){0,4} (?:boards?|PCBA?s?)\b|\bPCBA? (?:design|layout)|(?:תכנון|פיתוח|תכן|עריכת)[^\n.]{0,25}(?:כרטיס|מעגלים (?:אלקטרוניים|מודפסים))/i,
 /schematic|סכמ(?:ה|ות) (?:חשמלי|אלקטרוני)/i,
 /\bPCBA?s?\b/i,
 /altium|or-?cad|\ballegro\b|xpedition|dxdesigner/i,
 /signal integrity|power integrity|\bSI\/PI\b/i,
];
function boardField(title,description,named){
 const evidence=BOARD_EVIDENCE.filter(re=>re.test(description)),designs=evidence.includes(BOARD_EVIDENCE[0]);
 const chip=CHIP_TITLE.test(title),software=SOFTWARE_TITLE.test(title)&&!isHardwareTitle(title);
 if(BOARD_TITLE.test(title)&&!(chip&&!/\b(?:boards?|PCBA?|package)\b|signal|כרטיסים/i.test(title)))return true;
 if(ELECTRONICS_TITLE.test(title)&&HARDWARE_ROLE.test(title))return !chip||PLAIN_HARDWARE.test(title)||designs&&evidence.length>=2;
 // New-product introduction is electronics work only where the ad says so.
 if(/\bNPI\b|new product introduction/i.test(title)&&!/תהליכי|process|installation|mechanical|optical/i.test(title)&&(evidence.length||/electronic|אלקטרוני/i.test(description)))return true;
 if(/interconnect|high.?speed/i.test(title)&&evidence.length>=2)return true;
 if(chip||software)return false;
 // The title names another field (RF, validation...): only an ad that is mostly about designing boards adds this one.
 return designs&&evidence.length>=(named?3:2);
}
// Soldering is electronics work where the ad speaks of boards.
const SOLDERING=/solder|מלחימ/i;
function titleFields(title,description){
 const found=categoryMatches(title).filter(id=>id!=='Board Design');
 for(const [id,re] of TITLE_FIELDS)if(re.test(title)&&!found.includes(id))found.push(id);
 if(boardField(title,description,found.length>0)||SOLDERING.test(title)&&/\bPCBA?\b|\bBGA\b|כרטיסים אלקטרוניים/i.test(description))found.push('Board Design');
 return found;
}
// The ad names no field except the word "hardware": a software job is not listed for it, a chip architect belongs with chip design.
function onlyHardwareWord(title,description,degree){
 // Office computer and phone support, not electronics.
 if(/\bPC\b|\bIT\b|מחשוב|סלולר|help ?desk/i.test(title))return [];
 if(!bodyFields(title,description,degree).includes('Board Design'))return [];
 if(/architect/i.test(title)&&isHardwareTitle(title))return ['Logic Design'];
 if(SOFTWARE_TITLE.test(title)&&!isHardwareTitle(title))return [];
 return [/\btest|\bATE\b|בדיק/i.test(title)?'Validation':'Board Design'];
}
// What a title says about the field although it is too general to list a job by itself.
const TITLE_HINTS=[
 ['Validation',/quality|\bQA\b|\btest|\bATE\b|debug|diagnostics|איכות|בודק|בדיק|צב["״']?ד/i],
 ['Embedded',/\bFW\b|real.?time|kernel|drivers?\b|system software|\bBT SW\b/i],
 ['Logic Design',/\bVLSI\b|\bASIC\b|\bSoC\b|\b[CGN]PU\b|\bchip\b/i],
 ['RF / Communications',/\bRFIC\b|wi-?fi|\bBT\b|bluetooth|physical layer/i],
 ['Computer Vision / Navigation',/deep learning|object perception|image processing|\bcamera system/i],
 ['System Integration',/integration/i],
 ['Optics / Electro-Optics',/laser|optic|camera|imaging/i],
 ['Systems',/system.{0,12}architect|system designer|algorithm/i],
 ['Power / Energy',/\bpower\b|electrical/i],
];
// An ad's body names many fields in passing ("you will work with the validation team"). The job belongs to the few it keeps
// coming back to: those on two lines or more, at most three. The strongest one always stays, so no job is lost.
function strongest(title,description,found){
 if(found.length<2)return found;
 const lines=description.split(/\n|(?<=[.;])\s+/),hits=id=>{const c=categories.find(x=>x.id===id);return lines.filter(l=>c.patterns.some(re=>re.test(l))).length+(TITLE_HINTS.some(([f,re])=>f===id&&re.test(title))?10:0);};
 const ranked=found.map(id=>({id,n:hits(id)})).sort((x,y)=>y.n-x.n);
 return ranked.filter((x,i)=>i===0||i<3&&x.n>=2).map(x=>x.id);
}
const ROLE=/engineer|technician|designer|practical|assembl|electrician|מהנדס|הנדסאי|טכנאי|חשמלאי|מתכנ/i;
function plainElectrical(title){
 if(!ROLE.test(title))return null;
 if(/electronic|אלקטרוני/i.test(title))return 'Board Design';
 return /electric|electro.?mechanic|חשמל/i.test(title)?'Power / Energy':null;
}
// A general engineering student job ("R&D Student") that asks for electrical engineering students but names no domain.
const generalStudent=(title,description,degree)=>degree==='ee'&&/student|\bintern\b|סטודנט/i.test(title)&&!SOFTWARE_TITLE.test(title)&&!/developer|מתכנת/i.test(title)&&/electrical engineering|electronics? engineering|הנדסת (?:ה)?(?:חשמל|אלקטרוניקה)/i.test(description);
// The hardware field is for the people who design the hardware: Hardware Engineer and Board Design Engineer. Technicians, testers,
// production, quality and project roles around the same boards have a field of their own.
const DESIGN_TITLE=/hardware (?:system |design |development )?engineer\b|\bHW (?:design )?engineer\b|board design(?:er)? engineer|מהנדס\S* (?:פיתוח )?חומרה/i;
const LAB_TITLE=/technician|practical|\btest(?:er|ing|s)?\b|validation|characteri[sz]ation|quality|reliability|\bQA\b|\bNPI\b|manufactur|production|integrat|operator|assembl|wiring|solder|\bSMT\b|\bPWA\b|\bATE\b|certification|configuration|sales|applications? engineer|application|customer|maintenance|sustaining|(?:program|project) manager|product engineer|הנדסאי|טכנאי|בודק|בדיקות|אופרטור|איכות|ייצור|אינטגרטור|מלחימ|מדידות|מבדק|פרויקט|רכיבים|ניסויים|צב\s*["״']?\s*ד/i;
const ALWAYS_LAB=/validation|characteri[sz]ation|\bquality\b|\bATE\b|failure analysis|\bNPI\b|test (?:and|&)|technician|practical|הנדסאי|טכנאי/i;
const designsHardware=title=>!ALWAYS_LAB.test(title)&&(!LAB_TITLE.test(title)||DESIGN_TITLE.test(title));
// Bringing products into production, testing or calibrating them, for people with an electrical degree or diploma, whose ad names no narrower field.
const PRODUCTION_ROLE=/\bNPI\b|new product introduction|production (?:quality )?(?:engineer|technician)|(?:testing|test) (?:engineer|technician)|calibration|equipment technician|field technician|טכנאי\S* (?:ציוד|בדיקות|שדה)|הנדסאי\S* ייצור|כיול/i;
const productionRole=(title,degree)=>degree==='ee'&&PRODUCTION_ROLE.test(title)&&!SOFTWARE_TITLE.test(title)&&!/mechanic|מכונ|מכאנ|composite|פירוטכנ/i.test(title);
export function roleFields(title,description,degree='ee'){
 const result=rawFields(title,description,degree);
 if(!result.fields.length&&productionRole(title,degree))return {...result,fields:['Electronics Lab'],fieldSource:'title'};
 return designsHardware(title)?result:{...result,fields:result.fields.map(id=>id==='Board Design'?'Electronics Lab':id)};
}
function rawFields(title,description,degree='ee'){const mentioned=categoryMatches(title+' '+description);let primary=titleFields(title,description);if(/\bqa\b|test automation/i.test(title)&&/electrical|electronics|hardware|silicon|asic|fpga|semiconductor|embedded|networking|הנדסת חשמל/i.test(title+' '+description)&&!primary.includes('Validation'))primary.push('Validation');// A plain "Electrical Engineer" / "Electronics Technician" names no narrower domain, but it is the core of this site.
if(!primary.length&&!mentioned.length){const plain=plainElectrical(title);if(plain)return {fields:[plain],relatedFields:[],fieldSource:'title'};}
if(!primary.length&&!mentioned.length&&generalStudent(title,description,degree))return {fields:['Systems'],relatedFields:[],fieldSource:'description'};
const body=()=>strongest(title,description,bodyFields(title,description,degree).filter(id=>id!=='Board Design'));
// "Electronics Engineer" is a wide title: the ad says what else the job is about.
if(primary.length===1&&primary[0]==='Board Design'&&!BOARD_TITLE.test(title)&&!/hardware|חומרה/i.test(title))return {fields:[...primary,...body()],relatedFields:[],fieldSource:'title'};
if(!primary.length){const found=body();return {fields:found.length?found:onlyHardwareWord(title,description,degree),relatedFields:[],fieldSource:'description'};};return {fields:primary,relatedFields:mentioned.filter(id=>!primary.includes(id)),fieldSource:'title'};}
export function normalizeFields(values=[]){const out=[];for(const v of values){const arr=v==='Analog / RF'?['Analog / Mixed-Signal','RF / Communications']:v==='Power / Control'?['Power / Energy','Control / Robotics']:[v];for(const x of arr)if(fieldIds.includes(x)&&!out.includes(x))out.push(x)}return out;}
