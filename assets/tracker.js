'use strict';
const S = StepStats, $ = id => document.getElementById(id);
const DAY = {day:'numeric',month:'short'}, WEEK = {weekday:'short'};
const state = {raw:{}, data:null, month:'', view:'overview', compare:[], mode:'average', range:'month', from:'', to:'', logMonth:'all', page:0, records:'dates'};
const weekly = {start:null, period:'all', month:'', year:'', from:null, to:null};
const averages = {year:'', end:'', monthOpen:false, weekOpen:false};
const narrowChart = window.matchMedia?.('(max-width: 670px)');
const weekdayNames = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
// Calendar-month accents match Augis viewer/views.py, MONTH_BORDER_COLORS.
const monthColours = ['#25d2c8', '#0158f2', '#7d00ff', '#ff00ed', '#ff006d', '#1aff00', '#c1fe00', '#fee200', '#ffc500', '#ff5900', '#91c6bb', '#8e8e8e'];
const monthColour = date => monthColours[Number(date.slice(5,7))-1];
const monthStyle = date => `--month-colour:${monthColour(date)}`;
const monthDate = date => `<span class="month-date" style="${monthStyle(date)}">${S.dateName(date)}</span>`;
const paths = {
  steps:'M3 18h6v-5h5V8h7', average:'M3 17l5-6 5 3 7-9M16 5h4v4',
  fire:'M13 3c1 5-3 6-2 10 2-1 3-3 3-5 4 3 6 6 5 9a7 7 0 0 1-13-1c0-4 4-6 4-10 1 1 2 2 2 3 1-2 1-4 1-6Z',
  trophy:'M7 4h10v6a5 5 0 0 1-10 0ZM7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4M12 15v4M8 20h8',
  calendar:'M4 7h16v13H4ZM7 4v5M17 4v5M4 11h16',
  arrow:'M4 12h15m-5-5 5 5-5 5', left:'m14 6-6 6 6 6', right:'m9 6 6 6-6 6', bolt:'m13 2-9 12h7l-1 8 10-13h-8Z'
};
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const empty=msg=>`<p class="empty">${msg}</p>`;
const quiet=(action,label)=>`<button type="button" class="quiet" data-act="${action}">${label}</button>`;
const option=(value,label,active)=>`<option value="${value}" ${value===active?'selected':''}>${label}</option>`;
const val=n=>n==null?'—':S.fmt(n);
const link=(target,label)=>`<a class="linklike" href="#${target}">${label} ${icon('arrow')}</a>`;
const monthRows=()=>state.data.byMonth.get(state.month)||[];
const metric=(title,k,number,unit,detail,hero=false,art='')=>`<section class="card metric ${hero?'hero':''}">
  <div class="metric-title"><span class="metric-icon">${icon(k)}</span>${title}</div>
  <div><div class="metric-number">${number} <small>${unit}</small></div><div class="sub">${detail}</div></div>${art}</section>`;
const head=(title,sub,extra='')=>`<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div>${extra}</div>`;
const cardHead=(title,sub='',extra='')=>`<div class="section-heading"><div><h2>${title}</h2>${sub?`<p class="caption">${sub}</p>`:''}</div>${extra}</div>`;
const select=(id,label,options)=>`<label class="control-label">${label}<select id="${id}">${options}</select></label>`;
function monthPicker(){
  const months=state.data.months, i=months.indexOf(state.month);
  return `<div class="month-picker" style="${monthStyle(state.month)}"><button class="icon-button" data-act="prev-month" aria-label="Previous month" ${i<=0?'disabled':''}>${icon('left')}</button>
  <select aria-label="Overview month" id="month">${[...months].reverse().map(m=>option(m,S.monthName(m),state.month)).join('')}</select>
  <button class="icon-button" data-act="next-month" aria-label="Next month" ${i>=months.length-1?'disabled':''}>${icon('right')}</button></div>`;
}
function spark(rows){
  if (rows.length<2) return '';
  const hi=Math.max(...rows.map(r=>r.steps),1);
  const points=rows.map((r,i)=>`${(i*185/(rows.length-1)).toFixed(1)},${(100-r.steps*77/hi).toFixed(1)}`).join(' ');
  return `<svg class="spark" preserveAspectRatio="none" viewBox="0 0 185 110" aria-hidden="true"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--month-colour)" stop-opacity=".45"/><stop offset="1" stop-color="var(--month-colour)" stop-opacity=".03"/></linearGradient></defs><polygon points="0,110 ${points} 185,110" fill="url(#fill)"/><polyline points="${points}" fill="none" stroke="var(--month-colour)" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
function logTable(rows, includeEdit=true){
  if (!rows.length) return empty('No entries for this period.');
  return `<div class="tablewrap"><table><thead><tr><th>Date</th><th>Day</th><th class="num">Steps</th><th class="num">Month avg</th>${includeEdit?'<th><span hidden>Action</span></th>':''}</tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${monthDate(r.date)}</td><td>${S.show(r.date,WEEK)}</td><td class="num emphasis">${S.fmt(r.steps)}</td><td class="num">${S.fmt(r.average)}</td>${includeEdit?`<td class="num"><button class="edit-link" data-edit="${r.date}" aria-label="Edit ${S.dateName(r.date)}">Edit</button></td>`:''}</tr>`).join('')}
  </tbody></table></div>`;
}
// Draw real calendar positions, including unlogged days, with breaks across missing values.
function chart(labels,series,{compact=false,days=false,aria='Step chart',defs='',pointUnit='',reference=null,monthly=false}={}){
  if (!labels.length||!series.some(s=>s.values.some(Number.isFinite))) return empty('No entries for this chart.');
  const w=compact?400:790,h=compact?212:reference!=null?190:255,L=43,R=reference!=null?21:9,T=monthly?20:12,B=27,pw=w-L-R,ph=h-T-B;
  const max=Math.max(1,...series.flatMap(s=>s.values).filter(Number.isFinite)), rough=max/4;
  const power=10**Math.floor(Math.log10(rough)), step=[1,2,2.5,5,10].map(x=>x*power).find(x=>x>=rough), ceil=Math.ceil(max/step)*step;
  const x=i=>L+(i+.5)*pw/labels.length, y=v=>T+ph-ph*v/ceil, bw=Math.max(.5,pw/labels.length*.72);
  let visual=defs ? `<defs>${defs}</defs>` : '';
  let barValues='';
  for(let a=0;a<=ceil;a+=step) visual+=`<line x1="${L}" x2="${w-R}" y1="${y(a)}" y2="${y(a)}" stroke="#dce4dc" stroke-dasharray="3 4"/><text x="${L-7}" y="${y(a)+4}" text-anchor="end">${a>=1000?(a/1000)+'k':a}</text>`;
  const indexLabels=new Set([0,labels.length-1]);
  if(monthly){labels.forEach((_,i)=>indexLabels.add(i));}
  else if(days && labels.length<=31){for(let i=4;i<labels.length-2;i+=5)indexLabels.add(i);}
  else {const count=compact?4:6;for(let n=1;n<count;n++)indexLabels.add(Math.round((labels.length-1)*n/count));}
  for(const i of indexLabels)visual+=`<text x="${x(i)}" y="${h-5}" text-anchor="middle">${labels[i].axis}</text>`;
  for(const s of series){
    if(s.type==='bar'){
      s.values.forEach((v,i)=>{
        if(v==null)return;
        // Divide a record bar equally between months that jointly hold the high.
        const colours=labels[i].colours||[s.colour], width=bw/colours.length;
        colours.forEach((colour,j)=>{visual+=`<rect x="${x(i)-bw/2+j*width}" y="${y(v)}" width="${width}" height="${T+ph-y(v)}" rx="${colours.length===1?Math.min(3,bw/3):0}" fill="${colour}"/>`;});
        if(monthly && !compact)barValues+=`<text class="bar-value" x="${x(i)}" y="${y(v)-5}" text-anchor="middle">${S.fmt(v)}</text>`;
      });
    }else{
      if(pointUnit)visual+='<g class="month-line">';
      let path='',start=true;
      s.values.forEach((v,i)=>{if(v==null){start=true;return;}path+=(start?'M':'L')+x(i).toFixed(2)+' '+y(v).toFixed(2)+' ';if(start && (i+1===s.values.length || s.values[i+1]==null))visual+=`<circle cx="${x(i)}" cy="${y(v)}" r="2.6" fill="${s.colour}"/>`;start=false;});
      visual+=`<path class="series-line" d="${path}" fill="none" stroke="${s.colour}" stroke-width="2.5" stroke-dasharray="${s.dash||'none'}" stroke-linejoin="round" stroke-linecap="round"/>`;
      if(pointUnit)visual+='</g>';
    }
  }
  if(reference!=null)visual+=`<line class="period-mean" x1="${L}" x2="${w-R}" y1="${y(reference)}" y2="${y(reference)}" stroke="#384a48" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  visual+=barValues;
  const readings=pointUnit ? null : labels.map((d,i)=>d.reading??[d.name,...series.filter(s=>s.values[i]!=null).map(s=>s.name+' '+S.fmt(s.values[i]))].join(' · '));
  const token=charts.push({readings,L,R,w,h,x,y,series,pointUnit,labels:labels.length,active:0})-1;
  const help=pointUnit?' Use up and down arrow keys to change month.':'';
  const marker=pointUnit?'<circle class="month-point" r="4" stroke="#193c32" stroke-width="1.5" visibility="hidden"/>':'';
  return `<div class="chartwrap${pointUnit?' month-comparison':''}" data-chart="${token}"><svg class="chart plot-hit" tabindex="0" role="img" aria-label="${aria}. Use left and right arrow keys to inspect values.${help}" viewBox="0 0 ${w} ${h}">${visual}<line class="cross" y1="${T}" y2="${T+ph}" stroke="#587465" visibility="hidden"/>${marker}</svg><div class="chart-tooltip"></div></div>`;
}
let charts=[];
function trendChart(){
  const {rows}=state.data;let first,last,month=state.month,selection=state.range;
  if(selection==='month'){first=month+'-01';last=S.dayIn(month,S.lastDay(month));}
  else if(selection==='year'){first=month.slice(0,4)+'-01-01';last=month.slice(0,4)+'-12-31';}
  else if(selection==='custom'){first=state.from;last=state.to;}
  else {first=rows[0]?.date;last=rows.at(-1)?.date;}
  const controls=select('trend-range','Chart period',[['month','Selected month'],['year','Selected year'],['all','All dates'],['custom','Custom range']].map(v=>option(...v,selection)).join(''));
  let inputs='',plot='',barKey='';
  if(selection==='custom')inputs=`<div class="controls"><label class="control-label">From<input type="date" id="from" value="${first}"></label><label class="control-label">To<input type="date" id="to" value="${last}"></label></div>`;
  if(!first||!last||first>last)plot=empty('Choose an end date on or after the start date.');
  else{
    // Limit overly wide user ranges to the recorded span, keeping full month/year calendar views.
    if(selection==='custom' && rows.length){first=first<rows[0].date?rows[0].date:first;last=last>rows.at(-1).date?rows.at(-1).date:last;}
    const dates=[];for(let d=first;d<=last;d=S.add(d,1))dates.push(d);
    const map=new Map(rows.map(r=>[r.date,r]));
    const short=dates.length<=31, multiYear=dates.length>365;
    const activeColours=[...new Set(dates.map(monthColour))];
    if(activeColours.length)barKey=activeColours.length===1?activeColours[0]:`linear-gradient(90deg, ${activeColours.join(', ')})`;
    const labels=dates.map(d=>({name:S.dateName(d),colours:[monthColour(d)],axis:short?S.dayOf(d):S.show(d,multiYear?{month:'short',year:'2-digit'}:DAY)}));
    plot=chart(labels,[{name:'Steps',type:'bar',values:dates.map(d=>map.get(d)?.steps??null)},{name:'Month avg',colour:'#384a48',dash:'6 4',values:dates.map(d=>map.get(d)?.average??null)}],{days:short,aria:'Daily steps and cumulative monthly average'});
  }
  return `<section class="card">${cardHead('Daily activity','',controls)}${inputs}<div class="legend"><span><i class="dot month-swatch" style="background:${barKey||'var(--line)'}"></i>Daily steps</span><span><i class="dash"></i>Month-to-date average</span></div>${plot}</section>`;
}
const keyRow=(k,label,n,detail)=>`<div class="key"><span class="key-icon">${icon(k)}</span><div><div class="small-label">${label}</div><strong>${n}</strong></div><span class="sub">${detail}</span></div>`;
function overview(){
  const d=state.data,rows=monthRows(),m=state.month,total=S.sum(rows),maximum=d.top[0],bm=d.bestMonth;
  const tracked=rows.length, count=d.recordCounts.get(m)||0;
  const leadingCounts=[...new Set(d.recordCounts.values())].sort((a,b)=>b-a).slice(0,3);
  const place=leadingCounts.indexOf(count)+1;
  const badge=place?`<span class="record-medal place-${place}">${ordinal(place)} place</span>`:'';
  const streakRows=d.streaks.filter(s=>s.threshold>=10000).map(s=>{
    const detail=s.ranges.length>1?`${s.ranges.length} tied streaks`:s.ranges.length?rangeName(s.ranges[0]):'—';
    return keyRow('fire',`Longest ${s.threshold/1000}k streak`,S.fmt(s.longest)+(s.longest===1?' day':' days'),detail);
  }).join('');
  const above=rows.filter(r=>r.steps>=20000).length;
  return head('Activity overview',`${S.monthName(m)} · ${tracked} logged ${tracked===1?'day':'days'}`,monthPicker())+
   `<div class="hero-row" style="${monthStyle(m)}">${metric('Total steps','steps',S.fmt(total),'','Across the selected month',true,spark(rows))}
   ${metric('Daily average','average',val(tracked?total/tracked:null),'steps','Per logged day')}
   ${metric('Date records','trophy',S.fmt(count),badge,'Day-of-month highs held')}</div>
   <div class="content-grid"><div class="column">${trendChart()}<section class="card">${cardHead('Daily log',S.monthName(m),link('log','View full log'))}${logTable(rows.slice(-5).reverse())}</section></div>
   <aside class="column"><section class="card">${cardHead('Personal records','All time',link('records','View all'))}
   ${keyRow('trophy','Best day',val(maximum?.steps),maximum?S.dateName(maximum.date):'—')}
   ${keyRow('calendar','Best month average',val(bm?d.monthsums.get(bm)/S.lastDay(bm):null),bm?S.monthName(bm,true):'—')}
   ${streakRows}</section>
   <section class="card">${cardHead('Month highlights',S.monthName(m))}
   ${keyRow('bolt','20k+ days',String(above),'of '+tracked+' logged')}
   ${keyRow('trophy','Best day this month',val(tracked?Math.max(...rows.map(r=>r.steps)):null),tracked?S.show(rows.reduce((a,b)=>a.steps>=b.steps?a:b).date,{weekday:'short',day:'numeric',month:'short'}):'—')}</section></aside></div>`;
}
function weekBounds(){
  const last=state.data.last||S.today();
  return {first:S.startOfWeek(state.data.rows[0]?.date||last),latest:S.startOfWeek(last)};
}
function selectedWeek(){
  const {first,latest}=weekBounds();
  if(!weekly.start || weekly.start>latest)return latest;
  return weekly.start<first ? first : weekly.start;
}
function weekdayRange(){
  const last=state.data.last||S.today();
  switch(weekly.period){
    case 'week':{
      const from=selectedWeek();
      return {from,to:S.add(from,6)};
    }
    case 'month':{
      const month=weekly.month||S.monthOf(last);
      return {from:month+'-01',to:S.dayIn(month,S.lastDay(month))};
    }
    case 'year':{
      const year=weekly.year||last.slice(0,4);
      return {from:year+'-01-01',to:year+'-12-31'};
    }
    case 'custom':return {from:weekly.from,to:weekly.to};
    default:return {from:state.data.rows[0]?.date||last,to:last};
  }
}
function stepBar(value,max,colour='var(--green)'){
  if(value==null)return '';
  const percent=max ? 100*value/max : 0;
  return `<span aria-hidden="true" class="step-bar"><i style="width:${percent}%;background:${colour}"></i></span>`;
}
function weekdayPanel(){
  const {from,to}=weekdayRange();
  const periods=[['all','All dates'],['week','Selected week'],['month','Calendar month'],['year','Calendar year'],['custom','Custom dates']];
  let controls=select('weekday-period','Period',periods.map(([key,name])=>option(key,name,weekly.period)).join(''));
  const months=[...state.data.months].reverse();
  if(weekly.period==='month'){
    controls+=select('weekday-month','Month',months.map(m=>option(m,S.monthName(m),from.slice(0,7))).join(''));
  }else if(weekly.period==='year'){
    const years=[...new Set(months.map(m=>m.slice(0,4)))];
    controls+=select('weekday-year','Year',years.map(y=>option(y,y,from.slice(0,4))).join(''));
  }else if(weekly.period==='custom'){
    controls+=`<label class="control-label">From<input id="weekday-from" type="date" value="${from||''}"></label>
      <label class="control-label">To<input id="weekday-to" type="date" value="${to||''}"></label>`;
  }
  let result;
  if(!from||!to)result=empty('Choose a start and end date.');
  else if(from>to)result=empty('Choose an end date on or after the start date.');
  else{
    const groups=S.weekdayAverages(state.data.rows,from,to);
    const max=Math.max(...groups.map(g=>g.average??0));
    const rows=groups.map(({count,average},i)=>`<tr><th scope="row">${weekdayNames[i]}</th>
      <td class="num">${count}</td><td class="num emphasis">${val(average)}${stepBar(average,max)}</td></tr>`).join('');
    result=`<p class="period-dates">${S.dateName(from)} – ${S.dateName(to)}</p>
      ${groups.some(g=>g.count)?'':empty('No entries in this period.')}
      <table class="week-table"><thead><tr><th>Weekday</th><th class="num">Logged days</th><th class="num">Average steps</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  return `<section class="card">${cardHead('Weekday averages','Each average uses the logged days for that weekday.')}
    <div class="controls">${controls}</div>${result}</section>`;
}
function weeklyPage(){
  if(!state.data.rows.length)return head('Weekly activity','Log a day to see your weeks and weekday averages.');
  const {first,latest}=weekBounds(), start=selectedWeek(), end=S.add(start,6);
  const picker=`<div class="week-picker">
    <button class="icon-button" data-act="prev-week" aria-label="Previous week" ${start===first?'disabled':''}>${icon('left')}</button>
    <label class="control-label">Jump to date<input type="date" id="week-date" min="${first}" max="${S.add(latest,6)}" value="${start}"></label>
    <button class="icon-button" data-act="next-week" aria-label="Next week" ${start===latest?'disabled':''}>${icon('right')}</button></div>`;
  const days=weekdayNames.map((name,i)=>{
    const date=S.add(start,i);
    return {name,date,steps:state.raw[date]??null};
  });
  const logged=days.filter(day=>day.steps!=null), total=S.sum(logged);
  const max=Math.max(0,...logged.map(day=>day.steps));
  const rows=days.map(({name,date,steps})=>`<tr><th scope="row">${name}</th><td>${monthDate(date)}</td>
    <td class="num emphasis">${val(steps)}${stepBar(steps,max,monthColour(date))}</td></tr>`).join('');
  return head('Weekly activity',rangeName({start,end}),picker)+`<div class="weekly-grid"><section class="card">
    ${cardHead('Week summary',logged.length+' of 7 days logged')}
    <dl class="week-totals"><div><dt>Total steps</dt><dd>${val(logged.length?total:null)}</dd></div>
    <div><dt>Daily average</dt><dd>${val(logged.length?total/logged.length:null)}</dd></div></dl>
    <table class="week-table"><thead><tr><th>Day</th><th>Date</th><th class="num">Steps</th></tr></thead><tbody>${rows}</tbody></table></section>
    ${weekdayPanel()}</div>`;
}
function averagePicker(key,choices,selected,format){
  const index=choices.indexOf(selected),year=key==='year';
  const period=year?'year':'month';
  const arrow=(delta,label,iconName)=>`<button class="icon-button" data-shift="${delta}" aria-label="${label} ${period}" ${choices[index+delta]?'':'disabled'}>${icon(iconName)}</button>`;
  return `<div class="month-picker average-picker">${arrow(-1,'Previous','left')}
    <select id="average-${key}" aria-label="${year?'Calendar year':'Six-month period'}">
      ${[...choices].reverse().map(v=>option(v,format(v),selected)).join('')}
    </select>${arrow(1,'Next','right')}</div>`;
}
function shortWeek({start,end}){
  if(start===end)return S.show(start,DAY);
  if(S.monthOf(start)===S.monthOf(end))return S.dayOf(start)+'–'+S.show(end,DAY);
  return S.show(start,DAY)+' – '+S.show(end,DAY);
}
function averagePanel(unit,from,to,picker){
  const monthly=unit==='month', title=monthly?'Monthly averages':'Weekly averages';
  const {groups,count,average}=S.periodAverages(state.data.rows,from,to,unit);
  const labels=groups.map(group=>{
    const {start,logged,days,average}=group;
    const name=monthly?S.monthName(S.monthOf(start),true):shortWeek(group);
    const axis=monthly?S.show(start,{month:'short'}).slice(0,3):S.show(start,DAY);
    const detail=logged?`${val(average)}/day · ${logged}/${days} days`:'No entries';
    return {axis,colours:[monthColour(start)],reading:`${name} · ${detail}`};
  });
  const plot=chart(labels,[{name:'Steps per day',type:'bar',values:groups.map(g=>g.average)}],{
    monthly,reference:average,compact:narrowChart?.matches,aria:title+' in steps per logged day'
  });
  const summary=count?`<i class="dash"></i> ${val(average)} steps/day · ${count} ${count===1?'day':'days'} logged`:'';
  const rows=groups.map(g=>{
    const name=monthly?S.monthName(S.monthOf(g.start)):rangeName(g);
    return `<tr><th scope="row"><span class="month-date" style="${monthStyle(g.start)}">${name}</span></th>
      <td class="num">${g.logged} / ${g.days}</td><td class="num">${val(g.logged?g.steps:null)}</td>
      <td class="num emphasis">${val(g.average)}</td></tr>`;
  }).join('');
  return `<section class="card average-panel">
    ${cardHead(title,summary,picker)}${plot}
    ${monthly?'':'<p class="caption">Weeks run Monday to Sunday. Only dates inside the selected six months count.</p>'}
    <details data-breakdown="${unit}" ${averages[unit+'Open']?'open':''}><summary>${monthly?'Monthly':'Weekly'} breakdown</summary>
      <div class="tablewrap" tabindex="0" aria-label="${title}"><table class="week-table">
        <thead><tr><th>${monthly?'Month':'Week'}</th><th class="num">Days logged</th><th class="num">Total steps</th><th class="num">Steps per day</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
    </details></section>`;
}
function averagesPage(){
  const heading=head('Averages','Steps per logged day. Missing days are skipped and logged zeros count.');
  const {months,last}=state.data;
  if(!last)return heading+empty('Log a day to see monthly and weekly averages.');
  const years=[...new Set(months.map(m=>m.slice(0,4)))];
  const ends=[months[0]];
  while(ends.at(-1)<months.at(-1))ends.push(S.shiftMonth(ends.at(-1),1));
  const year=years.includes(averages.year)?averages.year:years.at(-1);
  const end=ends.includes(averages.end)?averages.end:ends.at(-1);
  const yearPicker=averagePicker('year',years,year,y=>y);
  const endPicker=averagePicker('end',ends,end,m=>S.monthName(S.shiftMonth(m,-5),true)+' – '+S.monthName(m,true));
  return heading+`<div class="section-stack">
    ${averagePanel('month',year+'-01-01',year+'-12-31',yearPicker)}
    ${averagePanel('week',S.shiftMonth(end,-5)+'-01',S.dayIn(end,S.lastDay(end)),endPicker)}
  </div>`;
}
function dailyLog(){
  const d=state.data, rows=state.logMonth==='all'?d.rows:(d.byMonth.get(state.logMonth)||[]), reversed=[...rows].reverse(), pages=Math.max(1,Math.ceil(rows.length/31));
  state.page=Math.min(state.page,pages-1);
  const slice=reversed.slice(state.page*31,(state.page+1)*31);
  const options=option('all','All months',state.logMonth)+[...d.months].reverse().map(m=>option(m,S.monthName(m),state.logMonth)).join('');
  const downloads='<div class="actions downloads">'+quiet('portable','Download updated tracker')+quiet('export','Export CSV')+quiet('json','Site data (JSON)')+'</div>';
  const hint=!importedScript?(StepCloud.paired?'This browser saves entries to Cloudflare.':'Entries come from Cloudflare. Connect a browser to edit them.') : deviceStorage?'Edits are saved in this browser. Download an updated tracker to take them to another device.':'Browser storage is unavailable. Download an updated tracker to keep your edits.';
  return head('Daily log',`${S.fmt(d.rows.length)} recorded days${d.last?' · '+S.dateName(d.rows[0].date)+' – '+S.dateName(d.last):''}`,downloads)+
    legacyPanel()+`<section class="card">${cardHead('Step entries',hint,select('log-month','Show',options))}${logTable(slice)}
    <div class="table-footer"><span class="sub">${slice.length?`${state.page*31+1}–${state.page*31+slice.length} of ${rows.length} entries`:'0 entries'}</span>
    <div class="actions"><button class="quiet" data-act="prev-page" ${state.page===0?'disabled':''}>Previous</button><button class="quiet" data-act="next-page" ${state.page===pages-1?'disabled':''}>Next</button></div></div></section>`;
}

function comparison(){
  const d=state.data,months=state.compare,average=state.mode==='average';
  const dayLabels=Array.from({length:31},(_,i)=>({axis:i+1,name:'Day '+(i+1)}));
  const byCalendarMonth=new Map();
  for(const m of months){
    const key=m.slice(5);
    if(!byCalendarMonth.has(key))byCalendarMonth.set(key,[]);
    byCalendarMonth.get(key).push(m);
  }
  const patterns=['none','8 4','2 4','8 4 2 4','12 3'];
  const series=months.map(m=>{
    const map=new Map((d.byMonth.get(m)||[]).map(r=>[S.dayOf(r.date),r]));
    const values=dayLabels.map((_,j)=>map.get(j+1)?.[average?'average':'steps']??null);
    const years=byCalendarMonth.get(m.slice(5));
    const index=years.length-1-years.indexOf(m);
    const dash=patterns[index]||`${index+3} 3 2 3`;
    return {name:S.monthName(m,true),colour:monthColour(m),dash,values};
  });
  const monthChecks=[...d.months].reverse().map(m=>`<label style="${monthStyle(m)}"><input type="checkbox" data-compare="${m}" ${months.includes(m)?'checked':''}>${S.monthName(m,true)}</label>`).join('');
  const controls=`<div class="tabs" aria-label="Comparison metric"><button data-mode="average" aria-pressed="${average}" class="${average?'active':''}">Cumulative average</button><button data-mode="steps" aria-pressed="${!average}" class="${!average?'active':''}">Daily steps</button></div>`;
  const matrix=months.length?`<div class="tablewrap" tabindex="0" aria-label="Scrollable month comparison"><table class="matrix"><thead><tr><th>Day</th>${series.map(s=>`<th class="num month-heading" style="--month-colour:${s.colour}">${s.name}</th>`).join('')}${average?'':'<th class="num">All-time record</th>'}</tr></thead><tbody>${dayLabels.map((_,i)=>`<tr><td>${i+1}</td>${series.map((s,j)=>{
    const n=s.values[i],invalid=i+1>S.lastDay(months[j]),record=!average && n!=null && n===d.records[i][0]?.steps;
    return `<td class="num ${invalid?'invalid':record?'record':''}">${invalid?'':val(n)}</td>`;
  }).join('')}${average?'':`<td class="num emphasis">${val(d.records[i][0]?.steps)}</td>`}</tr>`).join('')}</tbody></table></div>`:empty('Select at least one month.');
  return head('Compare months','Compare the same day of each month across your step history.')+`<div class="section-stack"><section class="card">
    ${cardHead('Monthly comparison','',controls)}<details id="month-choices" ${state.choicesOpen?'open':''}><summary>Choose months (${months.length})</summary><div class="checks">${monthChecks}</div><div class="actions" style="margin-top:10px">${quiet('all-months','Select all')}${quiet('clear-months','Clear')}</div></details>
    ${chart(dayLabels,series,{days:true,pointUnit:average?'avg':'steps',aria:average?'Monthly cumulative averages':'Daily steps by month'})}
    <div class="comparison-legend">${series.map(s=>`<span><svg class="line-key" viewBox="0 0 26 8" aria-hidden="true"><path class="series-line" d="M2 4h22" stroke="${s.colour}" stroke-width="3" stroke-dasharray="${s.dash}" stroke-linecap="round"/></svg>${s.name}</span>`).join('')}</div></section>
    <section class="card">${cardHead(average?'Cumulative averages by day':'Raw step totals by day',average?'Average of recorded entries from the first of the month through each date.':'Highlighted values hold the all-time record for that day of the month.')}${matrix}</section></div>`;
}
function livePeriods(d){
  const m=d.bestMonth;
  return {
    week:S.bestWindow(d.rows,7,true), seven:S.bestWindow(d.rows,7),
    month:m?{month:m,average:d.monthsums.get(m)/S.lastDay(m)}:null,
    rolling:S.bestWindow(d.rows,31)
  };
}
const rangeName=r=>S.dateName(r.start)+' – '+S.dateName(r.end);
function ordinal(n){
  const suffix=n>=11 && n<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');
  return n+suffix;
}
// Anchor patterns to the calendar so a new winner never restyles older years.
const recordStyles=['Grid','Horizontal','Reverse diagonal','Vertical','Diagonal','Solid','Dots','Crosses'];
function recordStyle(year){
  const n=recordStyles.length;
  return recordStyles[((year-2021)%n+n)%n];
}

function recordPattern(id,colour,style){
  const angles={'Diagonal':45,'Reverse diagonal':-45,'Horizontal':90};
  let marks='<rect width="2" height="7"/><rect x="2" width="1" height="7" fill="white"/>';
  if(style==='Dots')marks='<circle cx="3.5" cy="3.5" r="1.8"/>';
  if(style==='Grid')marks='<path d="M0 0H7V1.5H1.5V7H0Z"/>';
  if(style==='Crosses')marks='<path d="M1 3H3V1H4V3H6V4H4V6H3V4H1Z"/>';
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(${angles[style]??0})">
    <rect width="7" height="7" fill="${colour}"/><g fill="#172a26" opacity=".65">${marks}</g></pattern>`;
}

function recordPage(){
  const d=state.data,mode=state.records;
  const tabs=`<div class="tabs" aria-label="Record type">${[['dates','Date records'],['top','Top 30 days'],['periods','Periods & streaks']].map(([v,label])=>`<button data-records="${v}" aria-pressed="${mode===v}" class="${mode===v?'active':''}">${label}</button>`).join('')}</div>`;
  let contents='';
  if (mode==='dates'){
    const today=S.today();
    const newest=d.newestDateRecord;
    const badgeDate=newest && newest>=S.add(today,-30) && newest<=today ? newest : null;
    const setOn=({date})=>monthDate(date)+(date===badgeDate
      ? ' <span class="pill" title="Latest day-of-month record set in the last 31 days">New</span>' : '');
    const winnersTable=`<div class="tablewrap"><table><thead><tr><th>Day of month</th><th class="num">Record</th><th>Set on</th></tr></thead><tbody>${d.records.map((w,i)=>`<tr><td>${ordinal(i+1)}</td><td class="num emphasis">${val(w[0]?.steps)}</td><td>${w.map(setOn).join(', ')||'—'}</td></tr>`).join('')}</tbody></table></div>`;
    const fills=new Map();
    const years=new Set();
    function recordFill(year,colour){
      const style=recordStyle(year);
      if(style==='Solid')return colour;
      const id='record-'+year+'-'+colour.slice(1);
      if(!fills.has(id))fills.set(id,recordPattern(id,colour,style));
      return `url(#${id})`;
    }
    const labels=d.records.map((winners,i)=>({
      name:['Day '+(i+1),...winners.map(r=>S.dateName(r.date))].join(' · '),axis:i+1,
      colours:winners.map(({date})=>{
        const year=Number(date.slice(0,4));
        years.add(year);
        return recordFill(year,monthColour(date));
      })
    }));
    const legend=[...years].sort((a,b)=>a-b).map(year=>{
      const fill=recordFill(year,'#91a9a1');
      return `<span><svg width="26" height="18" aria-hidden="true"><rect width="26" height="18" rx="3" fill="${fill}"/></svg>${year} · ${recordStyle(year)}</span>`;
    }).join('');
    contents=`<div class="content-grid"><section class="card">${cardHead('Day-of-month records','Colour shows the Augis month. Pattern shows the year. Tied dates share a bar.') }
    ${legend ? `<div class="legend" role="group" aria-label="Record years">${legend}</div>` : ''}
    ${chart(labels,[{name:'Record',type:'bar',values:d.records.map(w=>w[0]?.steps??null)}],{days:true,aria:'All-time records by day of the month',defs:[...fills.values()].join('')})}${winnersTable}</section>
    <section class="card">${cardHead('Records by month','Tied dates credit each holder.')}<div class="record-list">${[...d.recordCounts].sort((a,b)=>b[1]-a[1]||b[0].localeCompare(a[0])).map(([m,n])=>`<div class="record-chip" style="${monthStyle(m)}"><strong>${n} ${n===1?'record':'records'}</strong><span class="sub">${S.monthName(m,true)}</span></div>`).join('')}</div></section></div>`;
  }else if(mode==='top'){
    const cutoff=d.top[29]?.steps??0;
    const ranked=d.top.filter(r=>r.steps>=cutoff);
    let rank=0;
    const rows=ranked.map((r,i)=>{
      if (!i || r.steps!==ranked[i-1].steps) rank=i+1;
      const label=r.historical?' <span class="visually-hidden">Set a new all-time high</span>':'';
      return `<tr${r.historical?' class="record-high"':''}><td class="rank">${rank}</td><td>${monthDate(r.date)}${label}</td><td>${S.show(r.date,WEEK)}</td><td class="num emphasis">${S.fmt(r.steps)}</td></tr>`;
    });
    contents=`<section class="card">${cardHead('All-time top 30','Highlighted days set a new all-time high.')}<div class="tablewrap"><table><thead><tr><th>Rank</th><th>Date</th><th>Day</th><th class="num">Steps</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>`;
  }else{
    const periods=livePeriods(d);
    const periodNames={week:'Calendar week (Mon–Sun)',seven:'Rolling 7 days',month:'Calendar month',rolling:'Rolling 31 days'};
    const periodRows=Object.entries(periodNames).map(([key,label])=>{
      const r=periods[key];
      const dates=r?(r.month?S.monthName(r.month):rangeName(r)):'—';
      return `<tr><td>${label}</td><td>${dates}</td><td class="num emphasis">${val(r?.average)}</td></tr>`;
    });
    const streakRows=d.streaks.map(s=>`<tr><td>${S.fmt(s.threshold)}+</td><td class="num emphasis">${s.longest}</td><td>${s.ranges.map(rangeName).join('<br>')||'—'}</td></tr>`);
    contents=`<section class="card">${cardHead('Best daily averages','Only complete periods with an entry for every day qualify.')}<div class="tablewrap"><table><thead><tr><th>Period</th><th>Dates</th><th class="num">Steps per day</th></tr></thead><tbody>${periodRows.join('')}</tbody></table></div></section>
    <section class="card">${cardHead('Longest streaks','Consecutive calendar days at or above each step count.')}<div class="tablewrap"><table><thead><tr><th>Daily steps</th><th class="num">Days</th><th>Dates</th></tr></thead><tbody>${streakRows.join('')}</tbody></table></div>
    ${keyRow('fire','10k streak at latest entry',S.fmt(d.run)+(d.run===1?' day':' days'),d.last?S.dateName(d.last):'—')}</section>`;
  }
  const sub=d.last?'Calculated from the daily log through '+S.dateName(d.last)+'.':'Add a daily entry to start tracking records.';
  return head('Personal records',sub)+`<div class="section-stack"><div>${tabs}</div>${contents}</div>`;
}
function updateData(raw){
  state.raw=raw;state.data=S.analyse(raw);
  const months=state.data.months, last=state.data.last||S.today();
  if (!months.includes(state.month))state.month=S.monthOf(last);
  if (weekly.month && !state.data.byMonth.has(weekly.month))weekly.month='';
  if (weekly.year && !months.some(m=>m.startsWith(weekly.year+'-')))weekly.year='';
  if (!state.from)state.from=state.month+'-01';
  if (!state.to)state.to=last;
  if (state.logMonth!=='all'&&!months.includes(state.logMonth))state.logMonth='all';
  state.compare=state.compare.filter(m=>months.includes(m));
}
// Follow the line between day ticks, but always report the actual daily value.
function nearestMonth(c,available,day,px,py){
  const dx=(px-c.x(day))/(c.x(1)-c.x(0));
  let best=null,distance=Infinity;
  for(const month of available){
    const value=month.values[day];
    const next=month.values[day+Math.sign(dx)];
    const lineY=next==null ? c.y(value) : c.y(value+(next-value)*Math.abs(dx));
    const gap=Math.abs(py-lineY);
    if(gap<=distance){best=month;distance=gap;}
  }
  return best;
}

function bindChart(box,c){
  const svg=box.querySelector('svg'),tip=box.querySelector('.chart-tooltip'),line=box.querySelector('.cross');
  const marker=svg.querySelector('.month-point'),lines=svg.querySelectorAll('.month-line');
  const label=svg.getAttribute('aria-label');
  let selected=null;
  function hide(){
    tip.classList.remove('active');
    line.setAttribute('visibility','hidden');
    marker?.setAttribute('visibility','hidden');
    svg.classList.remove('inspecting');
    svg.setAttribute('aria-label',label);
  }
  function inspect(index,pointer=null,direction=0){
    const day=Math.max(0,Math.min(c.labels-1,index)),x=c.x(day);
    const previousDay=c.active;
    c.active=day;
    let text=c.readings?.[day],top=3;
    if(marker){
      const available=c.series.filter(s=>s.values[day]!=null);
      if(!available.length){hide();return;}
      const previous=selected;
      if(pointer)selected=nearestMonth(c,available,day,pointer.x,pointer.y);
      else {
        const current=available.indexOf(selected);
        selected=current<0 ? available.at(-1) : available[(current+direction+available.length)%available.length];
      }
      if(previous===selected && previousDay===day && tip.classList.contains('active'))return;
      const value=selected.values[day],y=c.y(value);
      text=`${day+1} ${selected.name} · ${S.fmt(value)} ${c.pointUnit}`;
      if(previous!==selected){
        lines[c.series.indexOf(previous)]?.classList.remove('selected-month');
        lines[c.series.indexOf(selected)].classList.add('selected-month');
      }
      svg.classList.add('inspecting');
      marker.setAttribute('cx',x);marker.setAttribute('cy',y);
      marker.setAttribute('fill',selected.colour);marker.setAttribute('visibility','visible');
      tip.style.setProperty('--month-colour',selected.colour);
      const pointY=y*svg.clientHeight/c.h;
      top=pointY<48 ? pointY+12 : pointY-42;
    }
    line.setAttribute('x1',x);line.setAttribute('x2',x);line.setAttribute('visibility','visible');
    tip.textContent=text;tip.classList.add('active');tip.style.top=top+'px';
    tip.style.left=Math.max(0,Math.min(box.clientWidth-tip.offsetWidth,x*box.clientWidth/c.w-tip.offsetWidth/2))+'px';
    svg.setAttribute('aria-label',text);
  }
  function point(e){
    const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*c.w,y=(e.clientY-r.top)/r.height*c.h;
    inspect(Math.floor((x-c.L)/(c.w-c.L-c.R)*c.labels),{x,y});
  }
  svg.onpointermove=point;
  const tap=marker || box.closest('.average-panel');
  if(tap)svg.onpointerdown=point;
  svg.onpointerleave=e=>{if(!tap || e.pointerType!=='touch')hide();};
  svg.onpointercancel=hide;svg.onblur=hide;svg.onfocus=()=>inspect(c.active);
  svg.onkeydown=e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();inspect(c.active+(e.key==='ArrowRight'?1:-1));}
    if(marker && (e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();inspect(c.active,null,e.key==='ArrowUp'?1:-1);}
    if(e.key==='Escape')hide();
  };
}

let game=null, liveHistory=null;
function gameScene(){
  return `<svg class="game-scene" viewBox="0 0 420 220" aria-hidden="true">
    <circle cx="302" cy="86" r="54" fill="var(--month-colour)" stroke="#ffffff24" stroke-width="14"/>
    <path d="M159 85q8-3 13 5q4-8 13-7m12-29q6-2 10 4q4-6 11-5" stroke="#d3edda" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path fill="#31665b" d="M45 220l112-90 26 6 47-43 67 51 83-45 40 21v100Z"/>
    <path fill="#518974" d="M88 220l65-54 19 4 58-77-13 48 64 59 74-53 65-4v77Z"/>
    <path fill="#194c43" d="M65 220l100-68 32 9 53-36 58 36 78-48 34 18v89Z"/>
    <path fill="#79ad80" d="M0 220Q62 186 179 176C263 169 289 123 355 123Q388 125 420 140V220Z"/>
    <path fill="#397960" d="M45 220Q240 194 313 154Q360 133 420 145V220Z"/>
    <path fill="none" d="M159 224C158 184 318 196 285 167S350 141 353 124" stroke="#effdc9" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 7"/>
    <path d="M353 124V77" stroke="white" stroke-width="3"/>
    <path d="M354 77l35 10-35 11Z" fill="#c2f584"/>
    <g fill="#103e36"><defs><path id="pine" d="M0 0l-11 24h5l-10 19h12v10h8V43h12L6 24h5Z"/></defs>
      <use href="#pine" transform="translate(391 134) scale(1.5)"/><use href="#pine" transform="translate(365 159)"/>
      <use href="#pine" transform="translate(119 145) scale(.9)"/><use href="#pine" transform="translate(100 162) scale(.6)"/>
      <path d="M0 220v-33q72-16 153 33Zm261 0q94-31 159-26v26Z"/>
    </g>
  </svg>`;
}
function guessPage(){
  const title=head('Guess That Step','How many steps did you walk on each date?');
  if(!game){
    if(importedScript)return title+`<p>Play with the latest Cloudflare records on <a href="https://2319bli.github.io/step-tracker/#guess">live StepTracker</a>.</p>`;
    if(!liveHistory)return title+empty('Connect to Cloudflare to start a game with live step counts.')+quiet('retry','Try again');
    game=StepGame.start(liveHistory,S.today());
    if(!game)return title+empty('The game needs at least one logged day before today.');
  }
  const {rounds,index,score}=game, round=rounds[index];
  const result=round?.result, total=rounds.length;
  let content;
  if(!round){
    const rows=rounds.map(({date,steps,result:r})=>`<tr><th scope="row">${monthDate(date)}</th>
      <td class="num">${val(r.value)}</td><td class="num">${val(steps)}</td><td class="num emphasis">${val(r.points)}</td></tr>`).join('');
    content=`<div class="game-finish"><div id="game-feedback">
        <p>${score===total*1000?'Perfect game!':'Final score'}</p><h2>${val(score)} <small>/ ${val(total*1000)}</small></h2></div>
        <button class="primary" aria-describedby="game-feedback">Play again ${icon('arrow')}</button></div>
      <div class="tablewrap"><table class="week-table" aria-label="Results by date"><thead><tr>
        <th>Date</th><th class="num">Guess</th><th class="num">Actual</th><th class="num">Points</th>
      </tr></thead><tbody>${rows}</tbody></table></div>`;
  }else{
    const {date,steps}=round;
    const progress=rounds.map((r,i)=>`<i class="${r.result?'done':i===index?'current':''}"></i>`).join('');
    const prompt=`<div class="game-progress"><span>Round ${index+1} of ${total}</span><div aria-hidden="true">${progress}</div>
        <strong>${val(score)} pts</strong></div>
      <div class="game-date" style="${monthStyle(date)}">${gameScene()}
        <h2 id="game-day"><span>${S.show(date,{weekday:'long'})}</span>${S.show(date,{day:'numeric',month:'long',year:'numeric'})}</h2>
      </div>`;
    if(result){
      const {value,difference,points}=result, error=Math.abs(difference);
      const feedback=error===0?'Spot on!':`${val(error)} ${error===1?'step':'steps'} too ${difference>0?'high':'low'}`;
      content=prompt+`<div class="game-result"><div id="game-feedback">
          <h3>${val(steps)} ${steps===1?'step':'steps'} <span>+${val(points)} pts</span></h3>
          <p>You guessed ${val(value)} · ${feedback}</p></div>
        <button class="primary" aria-describedby="game-feedback">${index+1===total?'See results':'Next day'} ${icon('arrow')}</button></div>`;
    }else{
      content=prompt+`<div class="game-entry"><label for="guess-input">Your guess</label>
        <div class="game-input"><input id="guess-input" type="text" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="Enter a number"
          aria-describedby="game-day guess-error" required><span>steps</span></div>
        <button class="primary">Check guess ${icon('arrow')}</button></div>
        <p class="error" id="guess-error" role="alert"></p>`;
    }
  }
  return `<div class="game-page">${title}<form id="guess-form" class="card">${content}</form>
    <p class="game-rules">An exact guess earns 1,000 points. Every 10 steps off costs a point, rounded up. Scores stop at zero.</p></div>`;
}
function render(){
  if (!state.data)return;
  showCloudStatus();
  state.view=location.hash.slice(1);
  const views={overview,weekly:weeklyPage,averages:averagesPage,log:dailyLog,compare:comparison,records:recordPage,guess:guessPage};
  if(!Object.hasOwn(views,state.view))state.view='overview';
  for(const a of document.querySelectorAll('nav a')){if(a.hash==='#'+state.view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  charts=[];
  // A background refresh must not reset the question or interrupt a typed guess.
  if(state.view==='guess' && $('guess-form'))return;
  $('main').innerHTML=views[state.view]();
  for(const box of document.querySelectorAll('[data-chart]'))bindChart(box,charts[+box.dataset.chart]);
  if($('month-choices'))$('month-choices').ontoggle=e=>{state.choicesOpen=e.target.open;};
  for(const details of document.querySelectorAll('[data-breakdown]')){
    details.ontoggle=()=>{averages[details.dataset.breakdown+'Open']=details.open;};
  }
}
narrowChart?.addEventListener('change',()=>{if(state.view==='averages')render();});
const importedScript=document.getElementById('imported-steps');
let published=null;
const localKey='steptracker.pages.v1.'+(importedScript?.dataset.snapshot||'public');
let memoryChanges={},deviceStorage=null;
try{deviceStorage=window.localStorage;deviceStorage.getItem(localKey);}catch{deviceStorage=null;}
function validHistory(data, allowDeletion=false){
  if(data===null || typeof data!=='object' || Array.isArray(data))return false;
  return Object.entries(data).every(([day,n])=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
    const date=S.parse(day);
    return Number.isFinite(+date) && S.iso(date)===day && ((allowDeletion && n===null) || (Number.isSafeInteger(n) && n>=0 && n<=2147483647));
  });
}
function localChanges(){
  if(!deviceStorage)return memoryChanges;
  const stored=deviceStorage.getItem(localKey);
  const changes=stored?JSON.parse(stored):{};
  if(!validHistory(changes,true))throw Error('Saved entries could not be read.');
  return changes;
}
function localData(){
  const raw={...published};
  for(const [date,n] of Object.entries(localChanges())){
    if(n===null)delete raw[date];else raw[date]=n;
  }
  return raw;
}
let cloudOnline=true, readVersion=0;
const cacheKey='steptracker.cloud.history.v1';
async function readData(){
  if(importedScript){
    published=JSON.parse(importedScript.textContent);
    if(!validHistory(published))throw Error('Invalid imported step history.');
    return localData();
  }
  const version=++readVersion;
  try{
    const data=await StepCloud.read();
    if(!validHistory(data))throw Error('Invalid cloud history.');
    if(version===readVersion){
      published=data;cloudOnline=true;liveHistory=data;
      try{deviceStorage?.setItem(cacheKey,JSON.stringify(data));}catch{}
    }
  }catch(error){
    if(version===readVersion){cloudOnline=false;liveHistory=null;}
    if(!published){
      let seed;
      try{seed=JSON.parse(deviceStorage?.getItem(cacheKey)||'null');}catch{}
      if(!validHistory(seed)){
        const fallback=await fetch('data/steps.json');if(!fallback.ok)throw error;
        seed=await fallback.json();if(!validHistory(seed))throw error;
      }
      if(!published)published=seed;
    }
  }
  return published;
}
function pending(){
  if(importedScript)return [];
  return Object.entries(localChanges()).sort(([a],[b])=>a.localeCompare(b));
}
function legacyPanel(){
  const old=pending();
  if(!old.length)return '';
  return '<section class="card legacy"><h2>Earlier browser edits</h2><p class="caption">Choose which totals to keep. A dash means no entry.</p><div class="tablewrap"><table><thead><tr><th>Date</th><th>Browser</th><th>Cloudflare</th><th>Use</th></tr></thead><tbody>'+old.map(([day,count])=>
    '<tr><td>'+S.dateName(day)+'</td><td>'+val(count)+'</td><td>'+val(published?.[day])+'</td><td><button class="quiet" data-legacy="'+day+'" data-use="browser">Browser</button> <button class="quiet" data-legacy="'+day+'" data-use="cloud">Cloudflare</button></td></tr>').join('')+'</tbody></table></div></section>';
}
function showCloudStatus(){
  const box=$('cloud-status');box.textContent='';
  if(importedScript){box.hidden=true;return;}
  if(!cloudOnline)box.textContent='Cloudflare is unavailable. Showing the last available step history. ';
  if(pending().length){
    const a=document.createElement('a');a.href='#log';a.textContent='Review earlier browser edits in Daily log.';box.append(a);
  }
  box.hidden=!box.textContent;
}
function toast(msg){$('toast').textContent=msg;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{$('toast').textContent='';},3200);}
let previous=null, confirming=false, busy=false;
function loadForm(){
  const date=$('entry-date').value;previous=state.raw[date]??null;confirming=false;
  $('entry-count').value=previous??'';$('remove').hidden=previous===null;$('remove').textContent='Remove entry';
  $('entry-hint').textContent=previous===null?'Add a daily total.':'This date already has an entry. Saving updates its total.';
  $('entry-error').textContent='';
}
let nextEdit;
async function edit(date){
  if(busy||!state.data)return;
  if(!importedScript && !StepCloud.paired){
    try{if(!await StepCloud.connected()){nextEdit={date};await openDevice();return;}}
    catch(err){toast(err.message);return;}
  }
  $('entry-date').max=S.today();$('entry-date').value=date||S.today();$('entry-date').disabled=!!date;
  $('dialog-title').textContent=date?'Edit steps':'Log steps';loadForm();$('entry-dialog').showModal();$('entry-count').focus();
}
async function persist(date,steps,expected){
  if(!importedScript){
    await StepCloud.save(date,steps,expected);cloudOnline=true;++readVersion;
    if(steps===null)delete published[date];else published[date]=steps;
    try{deviceStorage?.setItem(cacheKey,JSON.stringify(published));}catch{}
    return;
  }
  const write=()=>{
    const changes=localChanges();
    const actual=Object.hasOwn(changes,date)?changes[date]:(published[date]??null);
    if(actual!==expected && actual!==steps)throw Error('This entry changed in another window. Reopen it to use the latest count.');
    if(steps===(published[date]??null))delete changes[date];else changes[date]=steps;
    if(deviceStorage){try{deviceStorage.setItem(localKey,JSON.stringify(changes));}catch{deviceStorage=null;}}
    if(!deviceStorage)memoryChanges=changes;
  };
  if(navigator.locks)await navigator.locks.request(localKey,write);else write();
}
async function saveEntry(steps){
  if(busy)return;
  const date=$('entry-date').value;busy=true;$('save').disabled=true;$('remove').disabled=true;$('close').disabled=true;
  try{
    await persist(date,steps,previous);
    const raw={...state.raw};if(steps===null)delete raw[date];else raw[date]=steps;
    updateData(raw);if(steps!==null)state.month=S.monthOf(date);
    $('entry-dialog').close();render();toast(!importedScript?(steps===null?'Entry removed from Cloudflare.':'Steps saved to Cloudflare.'):!deviceStorage?'Updated for this session. Download an updated tracker from Daily log to keep it.':steps===null?'Entry removed.':'Steps saved.');
    try {updateData(await readData());render();} catch {}
  }catch(err){
    $('entry-error').textContent=err.message;
    try {updateData(await readData());render();} catch {}
  }finally{busy=false;$('save').disabled=false;$('remove').disabled=false;$('close').disabled=false;}
}
async function savePortable(){
  const copy=document.documentElement.cloneNode(true);
  if(!importedScript){
    const resources=[...copy.querySelectorAll('link[rel="stylesheet"],script[src]')];
    await Promise.all(resources.map(async element=>{
      const isScript=element.tagName==='SCRIPT';
      const response=await fetch(element.getAttribute(isScript?'src':'href'));
      if(!response.ok)throw Error('Could not download all tracker files. Try again.');
      const inline=document.createElement(isScript?'script':'style');
      inline.textContent=await response.text();
      element.replaceWith(inline);
    }));
    copy.querySelector('link[rel="icon"]')?.remove();
  }
  let seed=copy.querySelector('#imported-steps');
  if(!seed){
    seed=document.createElement('script');seed.id='imported-steps';seed.type='application/json';
    copy.querySelector('head').append(seed);
  }
  seed.textContent=JSON.stringify(state.raw);
  seed.dataset.snapshot=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  copy.querySelector('#main').innerHTML='<p class="loading" role="status">Loading your steps…</p>';
  copy.querySelector('#toast').textContent='';
  copy.querySelector('#entry-dialog').removeAttribute('open');
  copy.querySelector('#device-dialog').removeAttribute('open');
  copy.querySelector('#device-sql').textContent='';
  copy.querySelector('#cloud-status').textContent='';
  copy.querySelector('#cloud-status').hidden=true;
  const blob=new Blob(['<!doctype html>\n',copy.outerHTML],{type:'text/html;charset=utf-8'});
  downloadFile(blob,'StepTracker-'+(state.data.last||'entries')+'.html');
}
function downloadFile(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportData(){
  const rows=state.data.rows;
  const blob=new Blob(['Date,Steps,Month average\r\n'+rows.map(r=>[r.date,r.steps,r.average].join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
  downloadFile(blob,'StepTracker-'+(state.data.last||'entries')+'.csv');
}
$('add').onclick=()=>edit();$('close').onclick=()=>$('entry-dialog').close();$('entry-date').onchange=loadForm;
$('entry-dialog').oncancel=e=>{if(busy)e.preventDefault();};
$('entry-form').onsubmit=e=>{e.preventDefault();if($('entry-form').reportValidity())saveEntry(Number($('entry-count').value));};
$('remove').onclick=()=>{
  if(confirming){saveEntry(null);return;}
  confirming=true;$('remove').textContent='Confirm removal';$('entry-hint').textContent='Remove this entry from the log and recalculate the records?';
};
$('main').onsubmit=e=>{
  if(e.target!==$('guess-form') || !game)return;
  e.preventDefault();
  const round=game.rounds[game.index];
  if(!round)game=null;
  else if(round.result)game.index++;
  else if(!StepGame.guess(game,$('guess-input').value)){
    $('guess-error').textContent='Enter a whole number of steps, such as 0 or 8,500.';
    $('guess-input').focus();return;
  }
  $('main').innerHTML=guessPage();
  ($('guess-input') || $('main').querySelector('button'))?.focus();
};
$('main').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.form?.id==='guess-form')return;
  if(b.dataset.shift){
    const picker=b.parentElement.querySelector('select');
    picker.selectedIndex-=Number(b.dataset.shift);
    picker.dispatchEvent(new Event('change',{bubbles:true}));
    const next=$(picker.id).parentElement.querySelector(`[data-shift="${b.dataset.shift}"]`);
    if(!next.disabled)next.focus({preventScroll:true});
    return;
  }
  if(b.dataset.legacy){resolveLegacy(b).catch(err=>toast(err.message));return;}
  if(b.dataset.edit){edit(b.dataset.edit);return;}
  if(b.dataset.mode)state.mode=b.dataset.mode;
  if(b.dataset.records)state.records=b.dataset.records;
  const months=state.data?.months||[], i=months.indexOf(state.month);
  switch(b.dataset.act){
    case 'prev-week':weekly.start=S.add(selectedWeek(),-7);break;
    case 'next-week':{
      const next=S.add(selectedWeek(),7);
      weekly.start=next>=weekBounds().latest ? null : next;
      break;
    }
    case 'json':downloadFile(new Blob([JSON.stringify(Object.fromEntries(state.data.rows.map(r=>[r.date,r.steps])),null,2)+'\n'],{type:'application/json'}),'steps.json');return;
    case 'portable':savePortable().catch(()=>toast('Could not download the tracker. Please try again.'));return;case 'export':exportData();return;case 'retry':boot();return;
    case 'prev-month':state.month=months[i-1]||state.month;break;case 'next-month':state.month=months[i+1]||state.month;break;
    case 'prev-page':state.page=Math.max(0,state.page-1);break;case 'next-page':state.page++;break;
    case 'all-months':state.compare=[...months];state.choicesOpen=true;break;case 'clear-months':state.compare=[];state.choicesOpen=true;break;
  }
  render();
  if(b.dataset.act==='prev-week' || b.dataset.act==='next-week'){
    const button=document.querySelector(`[data-act="${b.dataset.act}"]`);
    (button.disabled ? $('week-date') : button).focus();
  }
};
$('main').onchange=e=>{
  const target=e.target;
  if(target.form?.id==='guess-form')return;
  if(target.id==='average-year')averages.year=target.value;
  if(target.id==='average-end')averages.end=target.value;
  if(target.id==='week-date' && target.value && target.validity.valid){
    const start=S.startOfWeek(target.value);
    weekly.start=start===weekBounds().latest ? null : start;
  }
  if(target.id==='weekday-period'){
    if(target.value==='custom' && weekly.from===null){
      const {from,to}=weekdayRange();
      weekly.from=from;weekly.to=to;
    }
    weekly.period=target.value;
  }
  if(target.id==='weekday-month')weekly.month=target.value;
  if(target.id==='weekday-year')weekly.year=target.value;
  if(target.id==='weekday-from')weekly.from=target.value;
  if(target.id==='weekday-to')weekly.to=target.value;
  if(target.id==='month')state.month=target.value;
  if(target.id==='log-month'){state.logMonth=target.value;state.page=0;}
  if(target.id==='trend-range')state.range=target.value;
  if(target.id==='from')state.from=target.value;
  if(target.id==='to')state.to=target.value;
  if(target.dataset.compare){const m=target.dataset.compare;state.compare=target.checked?[...state.compare,m].sort():state.compare.filter(x=>x!==m);state.choicesOpen=true;}
  const focusId=target.id,focusMonth=target.dataset.compare;render();
  if(focusId)$(focusId)?.focus();else if(focusMonth)document.querySelector('[data-compare="'+focusMonth+'"]')?.focus();
};
let approvalId=null;
const approveRoute=()=>location.hash.match(/^#approve\/([0-9a-f]{64})$/)?.[1]||null;
async function openDevice(target=null){
  approvalId=target;
  $('device-error').textContent='';
  $('device-title').textContent=target?'Approve another browser':'Connect this browser';
  $('device-action').textContent=target?'Approve browser':'Check connection';
  $('device-link-area').hidden=!!target;
  $('device-message').textContent=target?'Approve this request only if you opened the link from your other browser. That browser will be able to edit your public step log.':'Open this approval link on a browser you have already connected, then check the connection here.';
  if(!target){
    const id=await StepCloud.id();
    $('device-link').value='https://2319bli.github.io/step-tracker/#approve/'+id;
    $('device-sql').value="INSERT INTO step_devices(id) VALUES ('"+id+"') ON CONFLICT(id) DO NOTHING;";
  }
  if(!$('device-dialog').open)$('device-dialog').showModal();
}
function closeDevice(){
  $('device-dialog').close();approvalId=null;
  if(approveRoute())history.replaceState(null,'',location.pathname+'#overview');
}
$('device-close').onclick=()=>{nextEdit=null;closeDevice();};
$('device-dialog').oncancel=()=>{nextEdit=null;approvalId=null;if(approveRoute())history.replaceState(null,'',location.pathname+'#overview');};
$('copy-device').onclick=async()=>{try{await navigator.clipboard.writeText($('device-link').value);toast('Approval link copied.');}catch{$('device-link').select();}};
$('device-action').onclick=async()=>{
  const b=$('device-action');b.disabled=true;
  try{
    if(!await StepCloud.connected())throw Error(approvalId?'Open this approval link on a browser already connected to StepTracker.':'This browser is awaiting approval.');
    if(approvalId)await StepCloud.approve(approvalId);
    const label=approvalId?'Browser approved.':'This browser is connected.';closeDevice();render();toast(label);
    if(nextEdit){const {date}=nextEdit;nextEdit=null;await edit(date);}
  }catch(err){$('device-error').textContent=err.message;}finally{b.disabled=false;}
};
async function resolveLegacy(button){
  const date=button.dataset.legacy,old=localChanges();if(!Object.hasOwn(old,date))return;
  if(!StepCloud.paired && !await StepCloud.connected()){await openDevice();return;}
  const local=old[date],expected=published[date]??null;
  button.disabled=true;
  try{
    if(button.dataset.use==='browser')await persist(date,local,expected);
    const remaining=localChanges();
    if(remaining[date]===local){delete remaining[date];if(deviceStorage)deviceStorage.setItem(localKey,JSON.stringify(remaining));else memoryChanges=remaining;}
    toast('Browser edit reviewed.');
  }finally{updateData(await readData());render();}
}
async function showRoute(){
  if(location.hash==='#records/2026-11-14') history.replaceState(null,'','#records');
  render();window.scrollTo(0,0);
  if(!importedScript && approveRoute())await openDevice(approveRoute());
}
window.addEventListener('hashchange',()=>showRoute().catch(err=>toast(err.message)));
window.addEventListener('storage',e=>{if(published && e.key===localKey){updateData(importedScript?localData():published);render();}});
let lastRefresh=0;
async function refreshCloud(){
  if(importedScript||!state.data||busy||document.hidden||Date.now()-lastRefresh<10000)return;
  lastRefresh=Date.now();
  try{updateData(await readData());render();}catch{}
}
window.addEventListener('focus',refreshCloud);
document.addEventListener('visibilitychange',refreshCloud);
if(!importedScript)setInterval(refreshCloud,60000);
async function boot(){
  try{
    updateData(await readData());state.compare=state.data.months.slice(-3);
    await showRoute();
    if(!importedScript)StepCloud.connected().then(()=>render()).catch(()=>{});
  }
  catch(err){$('main').innerHTML=empty('Your step history could not be loaded.')+quiet('retry','Retry');$('main').querySelector('p').textContent=err.message;}
}
boot();
