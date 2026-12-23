/** @OnlyCurrentDoc */
const locales = ['Русский','English','Italiano','中文','Português','Français','Español','日本語'];
function onOpen() {
  const menu = SpreadsheetApp.getUi().createMenu('🌐 Language');
  locales.forEach((name,index) => menu.addItem(name,'language'+index));
  menu.addToUi();
}
function language0(){setLanguage(locales[0])}
function language1(){setLanguage(locales[1])}
function language2(){setLanguage(locales[2])}
function language3(){setLanguage(locales[3])}
function language4(){setLanguage(locales[4])}
function language5(){setLanguage(locales[5])}
function language6(){setLanguage(locales[6])}
function language7(){setLanguage(locales[7])}
function onEdit(e) {
  if (!e || !e.range) return;
  const r=e.range, sheet=r.getSheet(), name=sheet.getName();
  if (!['Calculator BOT','Calculator Weapons','Calculator Dragon'].includes(name)) return;
  if (name!=='Calculator Dragon' && r.getA1Notation()==='B1') {
    try { setLanguage(e.value); } finally { r.setFormula('=L10n!$A$1'); }
  } else if (r.getLastRow()>=3 && r.getColumn()<= (name==='Calculator BOT'?10:5)) {
    const dict=e.source.getSheetByName('L10n');
    if (dict) pinSelections(r,dict);
  }
}
function pinSelections(range,dict) {
  const name=range.getSheet().getName(), active=locales.indexOf(dict.getRange('A1').getValue());
  const labels=dict.getRange(4,1,dict.getLastRow()-3,11).getValues(), aliases=new Map();
  labels.forEach((row,index)=>{if(row[10]) aliases.set(row[10]+'|'+row[active+1],index+4)});
  const values=range.getValues(), formulas=range.getFormulas(), validation=range.getDataValidations();
  for(let i=0;i<values.length;i++) for(let j=0;j<values[i].length;j++) {
    const row=range.getRow()+i,col=range.getColumn()+j;
    if(!validation[i][j] || !values[i][j] || formulas[i][j] || row<3) continue;
    let kind='';
    if(name==='Calculator BOT') {
      if(row===3 && (col===1||col===8)) kind='bot';
      if(row>3 && (col===3||col===10)) kind='module';
    } else if(col<=5) kind=col===1?'weapon':'module';
    const key=aliases.get(kind+'|'+values[i][j]);
    if(key) range.getCell(i+1,j+1).setFormula('=L10n!$J$'+key);
  }
}
function setLanguage(name) {
  if(!locales.includes(name)) return;
  const lock=LockService.getDocumentLock();lock.waitLock(10000);
  try {
    const ss=SpreadsheetApp.getActive(), dict=ss.getSheetByName('L10n');
    if(!dict || dict.getRange('A1').getValue()===name) return;
    for(const title of ['Calculator BOT','Calculator Weapons','Calculator Dragon']) {
      const sh=ss.getSheetByName(title);
      pinSelections(sh.getRange(3,1,Math.max(1,sh.getLastRow()-2),title==='Calculator BOT'?10:5),dict);
    }
    dict.getRange('A1').setValue(name);
  } finally { lock.releaseLock(); }
}
