(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const chartTips = window.fluviMerlegChartTips;
  const format = new Intl.NumberFormat("hu-HU", {useGrouping:"always"});
  const money = amount => `${format.format(amount)} Ft`;
  const previewParams = new URLSearchParams(location.search);
  const layoutDesigns = window.fluviLayoutDesigns;
  const design = layoutDesigns.find(previewParams.get("layout") ?? "original");
  const original = design?.id === "original";
  const requestedLayout = design?.layout ?? design?.id;
  const hybrid = layoutDesigns.isHybrid(requestedLayout);
  const centeredCategories = hybrid || original;
  const separatePanels = requestedLayout === "hybrid-panels";
  const demo = window.fluviBudgetDemo;
  const coral = "#f36553";
  const emerald = "#008d73";
  const amber = "#f6ae22";

  const shopping = {key:"shopping", name:"Vásárlás", icon:"bag", share:7, tone:coral, slice:"#92dfc7"};
  const home = {key:"home", name:"Lakhatás", icon:"house", share:42, tone:emerald, slice:"#008b73"};
  const utility = {key:"utilities", name:"Rezsi", icon:"bolt", share:23, tone:amber, slice:"#ffc754"};
  const transport = {key:"transport", name:"Közlekedés", icon:"bus", share:5, tone:coral, slice:"#668278"};
  const grocery = {key:"grocery", name:"Élelmiszer", icon:"bowl", share:13, tone:emerald, slice:"#f77865"};
  const other = {name:"Egyéb", share:10, slice:"#d9d4ce"};
  const categories = [shopping, home, utility, transport, grocery];
  if (hybrid) {
    const transit = window.fluviHeaderData.categories.find(entry => entry.id === "color_14").color;
    for (const category of categories) {
      const tone = demo.categories.find(entry => entry.key === category.key)?.color ?? transit;
      category.tone = tone;
      category.slice = tone;
    }
    other.slice = "#9daace";
  }
  const distribution = [home, utility, grocery, shopping, transport, other];
  const budgetTotals = {day:21650,month:621800,year:7461600,sum:9842000};
  const monthlyAllocations = new Map(categories.map(category => {
    const example = demo.categories.find(item => item.name === category.name);
    return [category, {color:category.slice,share:category.share,actual:example?.actual ?? 31000,limit:example?.limit ?? 45000}];
  }));
  const namedExpenses = [...monthlyAllocations.values()].reduce((total,item) => total+item.actual,0);
  monthlyAllocations.set(other,{color:other.slice,share:other.share,actual:budgetTotals.month-namedExpenses,limit:85000});
  const budgetShares = {
    day:{shopping:18,home:12,utilities:8,transport:15,grocery:37},
    year:{shopping:9,home:40,utilities:21,transport:8,grocery:14},
    sum:{shopping:10,home:38,utilities:19,transport:7,grocery:15}
  };
  const budgetAllocations = {month:monthlyAllocations};
  for (const [period,shares] of Object.entries(budgetShares)) {
    const total = budgetTotals[period];
    let remainingAmount = total;
    let remainingShare = 100;
    const allocations = new Map();
    for (const category of categories) {
      const share = shares[category.key];
      const actual = Math.round(total*share/100);
      const monthly = monthlyAllocations.get(category);
      allocations.set(category,{color:monthly.color,share,actual,limit:Math.ceil(actual*monthly.limit/monthly.actual)});
      remainingAmount -= actual;
      remainingShare -= share;
    }
    const monthlyOther = monthlyAllocations.get(other);
    allocations.set(other,{color:other.slice,share:remainingShare,actual:remainingAmount,
      limit:Math.ceil(remainingAmount*monthlyOther.limit/monthlyOther.actual)});
    budgetAllocations[period] = allocations;
  }
  const entries = {
    expense:[
      {day:31, category:grocery, partner:"Szupermarket", label:"Napi bevásárlás", amount:18450, icon:"basket", tone:coral},
      {day:29, category:home, partner:"Bérbeadó", label:"Lakbér", amount:210000},
      {day:28, category:utility, partner:"Áramszolgáltató", label:"Villanyszámla", amount:27600},
      {day:25, category:transport, partner:"Közlekedési társaság", label:"Havi bérlet", amount:9500},
      {day:24, category:grocery, partner:"Piaccsarnok", label:"Bevásárlás", amount:12980},
      {day:22, category:shopping, partner:"Ruházati üzlet", label:"Ruha", amount:24900},
      {day:20, category:utility, partner:"Gázszolgáltató", label:"Gázszámla", amount:14300},
      {day:18, category:home, partner:"Társasház", label:"Közös költség", amount:36000}
    ],
    income:[
      {day:28, category:{name:"Egyéb bevétel", icon:"plus", tone:emerald}, label:"Fluvi demo ghost", amount:25000},
      {day:10, category:{name:"Fizetés", icon:"plus", tone:emerald}, partner:"Munkáltató", label:"Havi munkabér", amount:698000}
    ]
  };
  const dining = {name:"Étkezés", icon:"bowl", tone:coral};
  const health = {name:"Egészség", icon:"plus", tone:coral};
  const monthlyViews = {
    budget:{title:"Havi kiadás", expenses:entries.expense},
    mind:{title:"Havi pontszám", score:80, caption:"Tudatos költés", expenses:[
      entries.expense[0],
      {day:29,category:transport,partner:"Közlekedési társaság",label:"Bérlet, tömegközlekedés",amount:9500},
      {day:27,category:{...dining,name:"Vendéglátás"},partner:"Subway",label:"Ebéd a városban",amount:6290},
      {day:26,category:shopping,partner:"Ruházati üzlet",label:"Ruházat, kiegészítők",amount:24990},
      {day:24,category:{name:"Szórakozás",icon:"list",tone:coral},label:"Mozi",amount:4800},
      {day:22,category:health,partner:"Gyógyszertár",label:"Gyógyszertár",amount:7890},
      {day:19,category:home,partner:"Társasház",label:"Rezsi (áram, víz)",amount:32650}
    ]},
    balance:{title:"Havi egyenleg", amount:`+${money(101200)}`, expenses:[
      entries.expense[0],
      {day:30,category:dining,partner:"Subway",label:"Ebéd, kávé",amount:6190},
      {day:29,category:transport,partner:"Közlekedési társaság",label:"Bérlet, tömegközlekedés",amount:9500},
      {day:28,category:home,partner:"Társasház",label:"Közös költség",amount:47800,tone:coral},
      {day:27,category:health,partner:"Gyógyszertár",label:"Gyógyszertár",amount:5290},
      {day:26,category:{name:"Sport",icon:"trend",tone:coral},label:"Edzőterem bérlet",amount:12900},
      {day:25,category:{name:"Oktatás",icon:"list",tone:coral},label:"Online kurzus",amount:8990},
      {day:24,category:{name:"Egyéb",icon:"bag",tone:coral},label:"Apró kiadás",amount:3200}
    ]}
  };
  const periods = {
    day:{title:"Napi",views:{budget:{},mind:{},balance:{}}},
    month:{title:"Havi",views:monthlyViews,income:entries.income,totals:{income:723000,expense:budgetTotals.month}},
    year:{title:"Éves",views:{budget:{},mind:{},balance:{title:"Éves nettó",amount:`+${money(1214400)}`}}},
    sum:{title:"Összesített",views:{budget:{},mind:{score:78,caption:"Tudatos költés hosszú távon"},balance:{amount:`+${money(1625000)}`}}}
  };
  const metricNames = {budget:"kiadás",mind:"pontszám",balance:"egyenleg"};
  const dailyBalance = window.fluviMerlegDailyBalance;
  const [credit, food, commute] = dailyBalance.events;
  const dailyExpense = -food.amount - commute.amount;
  Object.assign(periods.day.views.balance, {
    title:"Napi nettó", amount:`+${money(credit.amount - dailyExpense)}`, caption:"2026. május 15.",
    totals:{income:credit.amount,expense:dailyExpense},
    income:[{day:15,time:"09:00",category:{name:"Bevétel",icon:"plus",tone:emerald},label:"Demo jóváírás",amount:credit.amount}],
    expenses:[
      {day:15,time:"12:00",category:grocery,partner:"Szupermarket",label:"Napi bevásárlás",amount:-food.amount,icon:"basket",tone:coral},
      {day:15,time:"18:00",category:transport,partner:"Közlekedési társaság",label:"Utazás",amount:-commute.amount}
    ]
  });

  let selected = home;
  let partnerView = false;
  let direction = "expense";
  let expanded = true;
  let mode = "budget";
  const periodPicker = $("summary-period");
  const currentAllocations = () => budgetAllocations[periodPicker.value];
  const svgNS = "http://www.w3.org/2000/svg";
  const element = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  function icon(id) {
    const svg = document.createElementNS(svgNS, "svg");
    const use = document.createElementNS(svgNS, "use");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `#${id}`);
    svg.append(use);
    return svg;
  }

  const scores = [72,76,68,81,88,92,85,77,63,69,74,80,86,90,87,82,78,71,66,73,76,84,79,58,62,70,75,83,68,72,80];
  function dayColor(score) {
    const tint = score < 62 ? "#ff9280" : score < 70 ? "#ffd388" : "#27cba2";
    const strength = score < 70 ? 50 : 23 + (score - 70) * 1.65;
    return `color-mix(in srgb, ${tint} ${strength}%, #f9f8f2)`;
  }
  for (const [index, score] of scores.entries()) {
    const day = element("div", "calendar-day");
    day.style.setProperty("--score-background", dayColor(score));
    day.setAttribute("aria-label", `Május ${index + 1}.: ${score} pont`);
    chartTips.mark(day,`máj. ${index+1}.\n${score} pont`);
    day.append(element("small", "", `${index + 1}.`));
    $("mind-days").append(day);
  }

  const year = 2026;
  const dates = Array.from({length:365}, (_, index) => {
    const date = new Date(Date.UTC(year,0,index+1));
    const variation = Math.round(8*Math.sin(index*.14) + 4*Math.sin(index*1.72));
    const score = date.getUTCMonth() === 4 ? scores[date.getUTCDate()-1] : scores[(17*index)%scores.length] + variation + 4;
    return {date,score:Math.min(100,Math.max(0,score))};
  });
  periods.year.views.mind.score = Math.round(dates.reduce((sum,day) => sum + day.score,0)/dates.length);
  periods.year.views.mind.caption = "Következetes költési szokások";
  const yearOffset = (dates[0].date.getUTCDay()+6)%7;
  const calendar = [...Array(yearOffset).fill(null),...dates];
  const shortDate = new Intl.DateTimeFormat("hu-HU", {month:"short",day:"numeric",timeZone:"UTC"});
  const monthNames = ["JAN","FEB","MÁR","ÁPR","MÁJ","JÚN","JÚL","AUG","SZE","OKT","NOV","DEC"];
  for (const days of [calendar.slice(0,26*7),calendar.slice(26*7)]) {
    const strip = element("div", "year-strip");
    strip.style.setProperty("--columns", Math.ceil(days.length/7));
    const populated = days.filter(Boolean);
    const range = `${shortDate.format(populated[0].date)} – ${shortDate.format(populated.at(-1).date)}`;
    strip.setAttribute("role", "img");
    strip.setAttribute("aria-label", `${range}, ${populated.length} nap mintaértékei. A sorok hétfőtől vasárnapig futnak.`);
    const months = new Map();
    for (let start=0; start<days.length; start+=7) {
      const week = days.slice(start,start+7);
      const month = week.at(-1).date.getUTCMonth();
      if (!months.has(month)) months.set(month,[]);
      months.get(month).push(week);
    }
    for (const [month,weeks] of months) {
      const group = element("div", "year-month");
      group.style.setProperty("--weeks", weeks.length);
      const grid = element("div", "year-cells");
      for (const day of weeks.flat()) {
        const cell = element("i", "year-cell");
        if (day) {
          cell.dataset.date = day.date.toISOString().slice(0,10);
          chartTips.mark(cell,`${shortDate.format(day.date)}\n${day.score} pont`);
          cell.style.setProperty("--day-color", dayColor(day.score));
        }
        grid.append(cell);
      }
      group.append(element("h3","",monthNames[month]),grid);
      strip.append(group);
    }
    $("mind-year-strips").append(strip);
  }

  const balanceChart = $("balance-chart");
  const balanceMonth = 4;
  const balanceAverageVisible = {month:false,year:false,sum:false};
  const balanceAverageDescriptions = {
    month:"Az előző három hónap átlagos nettója napi ütemben",
    year:"Az előző három év azonos hónapjainak átlagos kumulált nettója",
    sum:"Az előző három év átlagos nettója éves ütemben"
  };
  const dailyClosingBalances = [0,8500,16300,11800,16800,24200,23100,26400,32900,42600,41100,
    52200,51200,57200,62400,65300,69000,64600,71900,68000,71800,71900,
    87100,83000,86400,90600,92600,99500,98000,98900,101200];
  function drawNetLine(chart,{values,ticks,xLabels,pointLabel,compactTicks = false,average}) {
    const width = chart.clientWidth;
    if (!width) return;
    const height = chart.clientHeight >= 60 ? chart.clientHeight : 148;
    chart.setAttribute("viewBox",`0 0 ${width} ${height}`);
    const plot = document.createElementNS(svgNS,"g");
    plot.setAttribute("class","balance-net-line");
    chart.replaceChildren(plot);
    const svg = (tag, attrs, parent = plot) => {
      const node = document.createElementNS(svgNS, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      parent.append(node);
      return node;
    };
    const label = (value, x, y, attrs = {}) => {
      svg("text", {x,y,...attrs}).textContent = value;
    };
    const left = 60;
    const right = width - 5;
    const top = 26;
    const bottom = height - 23;
    const min = ticks[0];
    const max = ticks.at(-1);
    const y = value => bottom - (bottom-top)*(value-min)/(max-min);
    const x = index => left + (right-left)*index/Math.max(1,values.length-1);
    const points = values.map((value,index)=>[x(index),y(value)]);
    const samples = values.map((value,index)=>({x:x(index),y:y(value),label:`${pointLabel(index)}\n${signedMoney(value)}`}));
    const zero = y(0);
    const end = points.at(-1);
    let path = `M${points[0].join(" ")}`;
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const point = points[index];
      const middleX = (previous[0] + point[0]) / 2;
      path += ` C${middleX} ${previous[1]} ${middleX} ${point[1]} ${point.join(" ")}`;
    }
    const gradientId = `${chart.id}-net-fill`;
    const gradient = svg("linearGradient", {id:gradientId,x1:"0%",y1:"0%",x2:"0%",y2:"100%"}, svg("defs", {}));
    svg("stop", {"stop-color":"#4bc6a5","stop-opacity":.41}, gradient);
    svg("stop", {offset:1,"stop-color":"#7adfca","stop-opacity":.14}, gradient);
    svg("path", {d:`${path} L${right} ${zero} H${left} Z`,fill:`url(#${gradientId})`});
    svg("path", {d:`M${left} ${top}V${bottom}M${left} ${zero}H${right}`,fill:"none",stroke:"#59635f","stroke-dasharray":"1.5 2"});
    for (const tick of ticks) {
      const axisY = y(tick);
      const text = tick === 0 ? "0 Ft" : compactTicks ? signedShort(tick) : signedMoney(tick).replace(/ Ft$/,"");
      svg("path", {d:`M${left-4} ${axisY}H${left}`,stroke:"#59635f"});
      label(text,left-7,axisY+4,{"text-anchor":"end"});
    }
    if (average) {
      const comparison = average.map((value,index)=>`${index ? "L" : "M"}${x(index)} ${y(value)}`).join(" ");
      svg("path",{d:comparison,class:"balance-average-line"});
      samples.push(...average.map((value,index)=>({x:x(index),y:y(value),label:`${pointLabel(index)} · Átlag\n${signedMoney(value)}`})));
    }
    svg("path", {d:path,fill:"none",stroke:emerald,"stroke-width":2.6});
    svg("circle", {cx:end[0],cy:end[1],r:3.7,fill:emerald});
    for (const [index,text] of xLabels) {
      if (index >= values.length) continue;
      label(text,x(index),bottom+17,{"text-anchor":index === values.length-1 ? "end" : "middle"});
    }
    chartTips.points(chart,samples,{baseline:zero,yAxis:left,bounds:{left:left-6,right:right+5,top:top-7,bottom:bottom+8}});
  }
  new ResizeObserver(drawMonthlyBalanceChart).observe(balanceChart);

  const annualExpenses = [548000,582000,645000,701000,621800,598000,647000,598000,685000,570000,682000,583800];
  const annualNet = [62000,178000,-30000,-85000,101200,148000,95000,230000,-108000,168000,272000,183200];
  const annualIncome = annualExpenses.map((amount,index) => amount + annualNet[index]);
  const sum = values => values.reduce((total, value) => total + value, 0);
  const runningTotals = values => {
    let total = 0;
    return values.map(value => total += value);
  };
  const annualClosingBalances = [0,...runningTotals(annualNet)];
  const balanceHistory = [
    {expense:1540000, net:120000},
    {expense:1950000, net:-95000},
    {expense:2185000, net:300000},
    {expense:2440000, net:-150000},
    {expense:3090000, net:410000},
    {expense:3650000, net:450000},
    {expense:4096000, monthlyNet:[-85000,-35000,12000,-70000,-15000,-40000,-25000,18000,-50000,32000,-38000,46000]},
    {expense:5223120, monthlyNet:[45000,90000,120000,-15000,100000,85000,110000,145000,50000,85000,130000,155000]},
    {expense:5969280, monthlyNet:[45000,63000,-31000,41000,76000,28000,95000,105000,-22000,54000,116000,80000]},
    {expense:sum(annualExpenses), monthlyNet:annualNet}
  ].map(({expense,monthlyNet,net = sum(monthlyNet)},index,array) => ({
    year:year-array.length+index+1,expense,income:expense+net,net,monthlyNet
  }));
  const yearlyNet = balanceHistory.map(entry => entry.net);
  const cumulative = runningTotals(yearlyNet);
  const priorThreeYears = balanceHistory.slice(-4,-1);
  const priorYearBalances = priorThreeYears.filter(entry=>entry.monthlyNet).map(({monthlyNet})=>runningTotals(monthlyNet));
  const priorMeanYear = priorThreeYears.length ? sum(priorThreeYears.map(({net})=>net))/priorThreeYears.length : 0;
  const priorMeanMonth = Math.round(sum(annualNet.slice(balanceMonth-3,balanceMonth))/3);
  const balanceAverage = {
    month:dailyClosingBalances.map((_,day)=>Math.round(priorMeanMonth*day/(dailyClosingBalances.length-1))),
    year:priorYearBalances.length ? [0,...annualNet.map((_,month)=>Math.round(sum(priorYearBalances.map(values=>values[month]))/priorYearBalances.length))] : undefined,
    sum:priorThreeYears.length ? [0,...yearlyNet.map((_,index)=>Math.round(priorMeanYear*(index+1)))] : undefined
  };
  const annualRecent = [
    {...entries.expense[0],month:12,day:12},
    {month:12,day:10,category:dining,partner:"Subway",label:"Ebéd, kávé",amount:6190},
    {month:12,day:5,category:transport,partner:"Közlekedési társaság",label:"Bérlet, tömegközlekedés",amount:9500}
  ];
  Object.assign(periods.year.views.balance,{totals:{income:sum(annualIncome),expense:sum(annualExpenses)},expenses:annualRecent});
  Object.assign(periods.year.views.mind,{
    totals:periods.year.views.balance.totals,
    expenses:[
      {month:12,day:20,category:shopping,partner:"Elektronikai üzlet",label:"Elektronikai üzlet",amount:421990},
      {month:12,day:5,category:home,partner:"Bérbeadó",label:"Lakbér",amount:260000},
      {month:12,day:3,category:grocery,partner:"Szupermarket",label:"Élelmiszerbolt",amount:24860}
    ]
  });
  Object.assign(periods.sum.views.balance,{
    title:"Összesített nettó", amount:`+${money(cumulative.at(-1))}`,
    totals:{income:sum(balanceHistory.map(entry => entry.income)),expense:sum(balanceHistory.map(entry => entry.expense))},
    expenses:annualRecent
  });

  const signedMoney = value => `${value < 0 ? "−" : value > 0 ? "+" : ""}${money(Math.abs(value))}`;
  const toDailyResults = (month, balances) => balances.map((closing,index) => ({
    date:new Date(Date.UTC(year,month,index+1)),
    value:closing-(balances[index-1] ?? 0)
  }));
  const monthlyDailyResults = toDailyResults(balanceMonth,dailyClosingBalances);
  const monthlyChartTitles = ["Egyenleg alakulása","Napi nettó","Bevételek és kiadások alakulása"];
  let monthlyChartPage = 0;

  function monthlyCashFlows() {
    const sharedVolume = periods.month.totals.expense - sum(monthlyDailyResults.map(day => Math.max(0,-day.value)));
    const totalWeight = sum(mayDailyCosts.slice(1));
    let weight = 0;
    let income = 0;
    let expense = 0;
    return monthlyDailyResults.map(({value},index) => {
      if (index > 0) weight += mayDailyCosts[index];
      income += Math.max(0,value);
      expense += Math.max(0,-value);
      const shared = Math.round(sharedVolume*weight/totalWeight);
      return {income:income+shared,expense:expense+shared};
    });
  }

  function drawMonthlyCashFlows(width,height) {
    const flows = monthlyCashFlows();
    const rows = [
      {label:"Bevétel (kumulált)",values:flows.map(day => day.income),color:emerald},
      {label:"Kiadás (kumulált)",values:flows.map(day => day.expense),color:coral}
    ];
    const ticks = [0,200000,400000,600000,800000];
    const left = 60;
    const right = width-74;
    const top = 36;
    const bottom = height-22;
    const x = index => left + (right-left)*index/(flows.length-1);
    const y = value => bottom - (bottom-top)*value/ticks.at(-1);
    const chart = balanceChart;
    chart.replaceChildren();
    chart.setAttribute("viewBox",`0 0 ${width} ${height}`);
    const svg = (tag,attrs,content) => {
      const node = document.createElementNS(svgNS,tag);
      for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
      if (content !== undefined) node.textContent = content;
      chart.append(node);
      return node;
    };
    const label = (value,px,py,attrs = {}) => svg("text",{x:px,y:py,...attrs},value);
    svg("path",{d:`M${left} ${top}V${bottom}H${right}`,stroke:"#819089","stroke-dasharray":"2 2"});
    for (const tick of ticks) {
      const baseline = y(tick);
      svg("path",{d:`M${left-4} ${baseline}H${left}`,stroke:"#819089"});
      label(tick ? format.format(tick) : "0 Ft",left-7,baseline+4,{"text-anchor":"end"});
    }
    for (const [index,day] of [[0,"1."],[14,"15."],[30,"31."]]) label(day,x(index),bottom+16,{"text-anchor":"middle"});
    for (const [index,{values,color,label:name}] of rows.entries()) {
      const legendY = 10 + index*14;
      svg("path",{d:`M${left} ${legendY}h16`,stroke:color,"stroke-width":2});
      label(name,left+22,legendY+3,{class:"balance-legend-label"});
      const line = values.map((value,point) => `${point ? "L" : "M"}${x(point)} ${y(value)}`).join(" ");
      svg("path",{d:line,fill:"none",stroke:color,"stroke-width":2.4});
      const end = values.at(-1);
      const endY = y(end);
      svg("circle",{cx:right,cy:endY,r:3.5,fill:color});
      label(money(end),right-6,endY+(index ? 18 : -6),{"text-anchor":"end",class:"balance-comparison-value",style:`fill:${color}`});
    }
    const endA = rows[0].values.at(-1);
    const endB = rows[1].values.at(-1);
    const difference = signedMoney(endA-endB);
    const edge = right+6;
    svg("path",{d:`M${edge} ${y(endA)}h3V${y(endB)}h-3`,stroke:"#59635f",fill:"none"});
    label(difference,edge+7,(y(endA)+y(endB))/2+4,{class:"balance-comparison-value"});
    const samples = rows.flatMap(({label:name,values})=>values.map((value,index)=>({
      x:x(index),y:y(value),label:`máj. ${index+1}. · ${name}\n${money(value)}`
    })));
    chartTips.points(chart,samples,{baseline:bottom,yAxis:left,bounds:{left:left-6,right:right+5,top:top-5,bottom:bottom+8}});
    return `${difference} eltérés`;
  }

  function updateBalanceAverageToggle(button,period,available) {
    button.hidden = !available;
    button.setAttribute("aria-pressed",String(balanceAverageVisible[period]));
    const description = balanceAverageDescriptions[period];
    button.title = description;
    button.setAttribute("aria-label",`Átlagvonal · ${description}`);
  }

  function drawMonthlyBalanceChart() {
    updateBalanceAverageToggle($("balance-month-average"),"month",monthlyChartPage === 0);
    const {clientWidth:width,clientHeight:height} = balanceChart;
    if (!width || height < 60) return;
    if (monthlyChartPage === 0) {
      balanceChart.setAttribute("aria-label","A májusi egyenleg 0 forintról 101 200 forintra nőtt.");
      drawNetLine(balanceChart,{values:dailyClosingBalances,ticks:[0,40000,80000,120000],
        xLabels:[[0,"1."],[14,"15."],[30,"31."]],pointLabel:index=>`máj. ${index+1}.`,
        average:balanceAverageVisible.month ? balanceAverage.month : undefined});
    } else if (monthlyChartPage === 1) {
      const values = monthlyDailyResults.map(day => day.value);
      const limit = Math.ceil(Math.max(...values.map(Math.abs))/10000)*10000;
      drawColumns(balanceChart,{
        labels:values.map((_,index) => [0,14,30].includes(index) ? `${index+1}.` : ""),
        series:[{values,color:emerald}],ticks:[-limit,-limit/2,0,limit/2,limit],net:true,
        barTitle:(value,index)=>`máj. ${index+1}.\n${signedMoney(value)}`
      });
      balanceChart.setAttribute("aria-label","Napi nettó egyenlegek május 1-től 31-ig");
    } else {
      const difference = drawMonthlyCashFlows(width,height);
      balanceChart.setAttribute("aria-label",`${monthlyChartTitles[monthlyChartPage]} · ${difference}`);
    }
  }

  function setViewToggleLabel(button, next, position = "") {
    button.querySelector("span").textContent = next;
    button.setAttribute("aria-label",`${position}Váltás erre: ${next}`);
  }

  function renderBalancePageDots(dots,active,count) {
    if (dots.childElementCount !== count) {
      dots.replaceChildren(...Array.from({length:count},()=>document.createElement("span")));
    }
    for (const [index,dot] of [...dots.children].entries()) dot.classList.toggle("active",index === active);
  }

  function mountBalanceChartSwitch(button, dots, showPage) {
    function step(offset) {
      chartTips.hide();
      showPage(offset);
    }
    button.addEventListener("click",() => step(1));
    button.addEventListener("keydown",event => {
      const offset = {ArrowLeft:-1,ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      step(offset);
    });
    return (next,active,count) => {
      setViewToggleLabel(button,next,`Grafikon ${active+1}/${count}. `);
      renderBalancePageDots(dots,active,count);
    };
  }

  function mountMonthlyBalanceChart() {
    function showPage(offset) {
      monthlyChartPage = (monthlyChartPage+offset+monthlyChartTitles.length)%monthlyChartTitles.length;
      $("balance-chart-title").textContent = monthlyChartTitles[monthlyChartPage];
      setNext(monthlyChartTitles[(monthlyChartPage+1)%monthlyChartTitles.length],monthlyChartPage,monthlyChartTitles.length);
      drawMonthlyBalanceChart();
    }
    const setNext = mountBalanceChartSwitch($("balance-month-chart-switch"),$("balance-month-chart-dots"),showPage);
    $("balance-month-average").addEventListener("click",()=>{
      balanceAverageVisible.month = !balanceAverageVisible.month;
      drawMonthlyBalanceChart();
    });
    showPage(0);
  }

  function sampleAnnualDailyResults() {
    return annualNet.flatMap((monthlyNet,month) => {
      if (month === balanceMonth) return monthlyDailyResults;
      const days = new Date(Date.UTC(year,month+1,0)).getUTCDate();
      const fluctuation = day => 22000*Math.sin(day*.71+month) + 8500*Math.sin(day*1.45-month*.33);
      const first = fluctuation(0);
      const last = fluctuation(days);
      // Remove the drift in each sample month so the closing balance matches the annual bars.
      const balances = Array.from({length:days},(_,index) => {
        const progress = (index+1)/days;
        const drift = first+(last-first)*progress;
        return Math.round(monthlyNet*progress+fluctuation(index+1)-drift);
      });
      return toDailyResults(month,balances);
    });
  }

  function mountBalanceSummary(scope,summaries) {
    const summary = $(`balance-${scope}-summary`);
    const overview = summary.firstElementChild;
    summary.append($("balance-summary-pages").content.cloneNode(true));
    const pages = [overview,...summary.querySelectorAll("[data-summary-page]")];
    const dots = element("div","balance-page-dots");
    dots.setAttribute("aria-hidden","true");
    summary.append(dots);
    for (const page of pages.slice(1)) page.id = `balance-${scope}-${page.dataset.summaryPage}`;
    const fields = new Map();
    for (const field of summary.querySelectorAll("[data-summary-field]")) {
      const name = field.dataset.summaryField;
      field.id = `balance-${scope}-${name}`;
      fields.set(name,field);
    }
    const yearPickers = summary.querySelector(".balance-year-comparison");
    const [currentYear,referenceYear] = yearPickers.querySelectorAll("select");
    const years = summaries.sum?.comparison.years;
    if (years?.length) {
      for (const {year} of [...years].reverse()) {
        currentYear.add(new Option(`${year}.`,year));
        referenceYear.add(new Option(`${year}.`,year));
      }
      referenceYear.selectedIndex = Math.min(1,years.length-1);
    }
    const renderValue = (name, value, favorable = 0) => {
      const target = fields.get(name);
      target.textContent = value;
      target.classList.toggle("balance-value-positive",favorable > 0);
      target.classList.toggle("balance-value-negative",favorable < 0);
    };
    const percent = new Intl.NumberFormat("hu-HU",{style:"percent",minimumFractionDigits:1,maximumFractionDigits:1});
    const signedPercent = new Intl.NumberFormat("hu-HU",{style:"percent",signDisplay:"exceptZero",minimumFractionDigits:1,maximumFractionDigits:1});
    function renderComparison(totals,comparison) {
      const chooseYears = Boolean(comparison.years?.length);
      fields.get("comparison").hidden = chooseYears;
      yearPickers.hidden = !chooseYears;
      renderValue("comparison",comparison.label);
      const selected = chooseYears ? comparison.years.find(entry=>entry.year === Number(currentYear.value)) : totals;
      const referenceTotals = chooseYears ? comparison.years.find(entry=>entry.year === Number(referenceYear.value)) : comparison.totals;
      const referenceCount = chooseYears ? 1 : comparison.count;
      if (chooseYears) yearPickers.setAttribute("aria-label",`A ${currentYear.value}. év a ${referenceYear.value}. évhez képest`);
      for (const [kind,direction] of [["income",1],["expense",-1]]) {
        const current = selected?.[kind];
        const reference = referenceCount ? referenceTotals?.[kind]/referenceCount : undefined;
        const rateField = fields.get(`${kind}-rate`);
        if (chooseYears && reference === 0) rateField.title = "A viszonyítási év értéke 0 Ft";
        else rateField.removeAttribute("title");
        if (!Number.isFinite(current) || !Number.isFinite(reference)) {
          renderValue(`${kind}-rate`,"—");
          renderValue(`${kind}-change`,"—");
          continue;
        }
        const delta = current-reference;
        let rate = "—";
        if (reference) {
          const change = delta/reference;
          const trend = delta < 0 ? "↓ " : delta > 0 ? "↑ " : "";
          rate = chooseYears ? signedPercent.format(change).replace(/^-/u,"−") : `${trend}${percent.format(Math.abs(change))}`;
        }
        renderValue(`${kind}-rate`,rate,delta*direction);
        renderValue(`${kind}-change`,signedMoney(Math.round(delta)),delta*direction);
      }
    }

    function renderStats({totals,comparison,average,divisor,unit,results,extremes = "Szélső napok",resultUnit = "nap"}) {
      const {income,expense} = totals;
      const net = income-expense;
      renderComparison(totals,comparison);
      renderValue("average-title",average);
      renderValue("average-income",divisor ? money(Math.round(income/divisor)) : "—",1);
      renderValue("average-expense",divisor ? money(Math.round(expense/divisor)) : "—",-1);
      renderValue("average-net",divisor ? `${signedMoney(Math.round(net/divisor))} / ${unit}` : "—",net);

      renderValue("extremes-title",extremes);
      renderValue("best-label",`Legjobb ${resultUnit}`);
      renderValue("worst-label",`Legrosszabb ${resultUnit}`);
      const best = results.reduce((best,result) => result.value > best.value ? result : best,results[0]);
      const worst = results.reduce((worst,result) => result.value < worst.value ? result : worst,results[0]);
      for (const [kind,result] of [["best",best],["worst",worst]]) {
        const time = fields.get(`${kind}-date`);
        time.textContent = result?.date ? shortDate.format(result.date) : result?.label ?? "—";
        if (result?.date) time.dateTime = result.date.toISOString().slice(0,10);
        else time.removeAttribute("datetime");
        renderValue(`${kind}-value`,result ? signedMoney(result.value) : "—",result?.value);
      }
    }

    const button = summary.querySelector(".balance-summary-switch");
    button.id = scope === "month" ? "balance-month-switch" : "balance-year-summary-switch";
    button.setAttribute("aria-controls",pages.map(page => page.id).join(" "));
    const activePages = new Map();
    let period = Object.keys(summaries)[0];
    yearPickers.addEventListener("change",()=>{
      const {totals,comparison} = summaries[period];
      renderComparison(totals,comparison);
    });
    function render() {
      const {comparison,average,extremes = "Szélső napok"} = summaries[period];
      const labels = ["Bevétel és kiadás",comparison.years ? comparison.label : "Átlaghoz képest",average,extremes];
      const index = activePages.get(period) ?? 0;
      pages.forEach((page,pageIndex) => {
        page.hidden = pageIndex !== index;
      });
      renderBalancePageDots(dots,index,pages.length);
      const next = labels[(index+1)%pages.length];
      button.setAttribute("aria-label",`${labels[index]}, ${index+1}/${pages.length}. Váltás erre: ${next}`);
      button.title = button.getAttribute("aria-label");
      button.setAttribute("aria-describedby",pages[index].id);
    }
    function showPage(offset) {
      const active = activePages.get(period) ?? 0;
      activePages.set(period,(active+offset+pages.length)%pages.length);
      render();
    }
    button.addEventListener("click",() => showPage(1));
    button.addEventListener("keydown",event => {
      const offset = {ArrowLeft:-1,ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      showPage(offset);
    });
    renderStats(summaries[period]);
    render();
    return nextPeriod => {
      if (period === nextPeriod) return;
      period = nextPeriod;
      renderStats(summaries[period]);
      render();
    };
  }

  const signedShort = value => {
    const n = Math.abs(value);
    const sign = value < 0 ? "−" : value > 0 ? "+" : "";
    const number = new Intl.NumberFormat("hu-HU", {maximumFractionDigits:2});
    return n >= 1000000 ? `${sign}${number.format(n/1000000)} M` : `${sign}${number.format(n/1000)} e`;
  };

  function makeBalancePlot(chart,{labels,ticks,net = false,yAxisLabels = true,gridLines = true,slotCount = labels.length,scroll}) {
    chart.replaceChildren();
    const standardWidth = 382;
    const left = yAxisLabels ? 60 : 8;
    const size = (standardWidth-5-left)/Math.max(1,scroll?.visibleSlots ?? slotCount);
    const right = left+size*slotCount;
    const width = right-(scroll ? left : 0)+(scroll?.total ? 0 : 5);
    if (scroll) {
      const totalWidth = scroll.total ? size+5 : 0;
      scroll.frame.style.setProperty("--balance-axis-width",`${100*left/standardWidth}%`);
      scroll.frame.style.setProperty("--balance-total-width",`${100*totalWidth/standardWidth}%`);
      chart.style.width = `${100*width/(standardWidth-left-totalWidth)}%`;
    }
    const height = chart.clientHeight >= 100 ? chart.clientHeight : 148;
    chart.setAttribute("viewBox",`${scroll ? left : 0} 0 ${width} ${height}`);
    if (scroll) {
      scroll.axis.replaceChildren();
      scroll.axis.style.height = `${height}px`;
      scroll.axis.setAttribute("viewBox",`0 0 ${left} ${height}`);
      if (scroll.total) {
        scroll.total.replaceChildren();
        scroll.total.style.height = `${height}px`;
        scroll.total.setAttribute("viewBox",`${right} 0 ${size+5} ${height}`);
      }
    }
    const top = 14;
    const bottom = height-21;
    const min = ticks[0];
    const max = ticks.at(-1);
    const y = value => bottom - (bottom-top)*(value-min)/(max-min);
    const x = index => left + size*(index+.5);
    const node = (tag, attrs, content, parent = chart) => {
      const shape = document.createElementNS(svgNS,tag);
      for (const [key,value] of Object.entries(attrs)) shape.setAttribute(key,value);
      if (content !== undefined) shape.textContent = content;
      parent.append(shape);
      return shape;
    };
    const axisX = scroll ? left-.5 : left;
    if (gridLines) node("path",{d:`M${axisX} ${top}V${bottom}`,stroke:"#9caaa2"},undefined,scroll?.axis);
    for (const tick of ticks) {
      const baseline = y(tick);
      const stroke = tick === 0 ? "#66726c" : "#dcded8";
      if (gridLines) {
        node("path",{d:`M${left-3} ${baseline}H${right}`,stroke});
        if (scroll) node("path",{d:`M${left-3} ${baseline}H${left}`,stroke},undefined,scroll.axis);
        if (scroll?.total) node("path",{d:`M${right} ${baseline}H${right+size}`,stroke},undefined,scroll.total);
      }
      if (yAxisLabels) {
        const label = net && tick ? `${signedShort(tick)} Ft` : money(tick);
        node("text",{x:left-6,y:baseline+3,"text-anchor":"end"},label,scroll?.axis);
      }
    }
    for (const [index,label] of labels.entries()) {
      if (label) node("text",{x:x(index),y:bottom+15,"text-anchor":"middle"},label,index === slotCount ? scroll?.total : undefined);
    }
    return {x,y,size,node,bounds:{left:left-4,right,top:top-5,bottom:bottom+8}};
  }

  function drawColumns(chart,{labels,series,ticks,net = false,barTitle,yAxisLabels,gridLines,slotCount,scroll}) {
    if (scroll) ticks = fitBalanceTicks(ticks,series.flatMap(({values})=>values));
    const {x,y,size,node,bounds} = makeBalancePlot(chart,{labels,ticks,net,yAxisLabels,gridLines,slotCount,scroll});
    const barWidth = size * .72 / series.length;
    const samples = [];
    for (const [column,{values,color}] of series.entries()) {
      for (const [index,value] of values.entries()) {
        if (!Number.isFinite(value)) continue;
        const end = y(value);
        const zero = y(0);
        const left = x(index)+(column-series.length/2)*barWidth+1;
        const label = barTitle(value,index,column);
        const target = value === 0 ? undefined : chartTips.bar(node("rect",{x:left,y:Math.min(zero,end),width:barWidth-2,
          height:Math.abs(zero-end),rx:1.6,fill:value < 0 ? coral : color}),label);
        samples.push({x:left+(barWidth-2)/2,y:end,label,target});
      }
    }
    if (scroll) samples.sort((first,second)=>first.x-second.x);
    chartTips.points(chart,samples,{bounds,viewport:scroll?.viewport});
  }

  let mindDay = 15;
  const alternateMind = {day:false,month:false,year:false,sum:false};
  const balanceChartPage = {year:0,sum:0};
  const dailyHours = [0,0,0,0,0,0,300,800,850,0,650,850,2450,1200,450,0,1250,2200,1400,3000,1700,900,450,0];
  const dayFormat = new Intl.DateTimeFormat("hu-HU", {year:"numeric",month:"long",day:"numeric",timeZone:"UTC"});
  const sampleWeek = [74,82,77,68,80,85,79];
  const mindDayScore = day => sampleWeek[day-11] ?? scores[day-1];
  const mayHourlyCosts = scores.map((_,index) => dailyHours.map(amount =>
    Math.round(amount*(1+.19*Math.sin((index+1-15)*.71)))
  ));
  // Place the larger sample expenses on three days to reconcile the hourly and monthly totals.
  const remainingSpending = budgetTotals.month - sum(mayHourlyCosts.map(sum));
  const earlyMonthExpense = Math.round(remainingSpending*.2);
  const midMonthExpense = Math.round(remainingSpending*.3);
  mayHourlyCosts[8][13] += earlyMonthExpense;
  mayHourlyCosts[18][10] += midMonthExpense;
  mayHourlyCosts[25][18] += remainingSpending - earlyMonthExpense - midMonthExpense;
  const mayDailyCosts = mayHourlyCosts.map(sum);
  const hourlyCosts = () => mayHourlyCosts[mindDay-1];
  const spendingTicks = (max,unit) => {
    const step = Math.max(unit,Math.ceil(max/(4*unit))*unit);
    return [0,step,2*step,3*step,4*step];
  };
  function drawMindRhythm(chart,{values,labels,unit,barTitle}) {
    const max = Math.max(...values);
    drawColumns(chart,{
      labels,series:[{values,color:emerald}],ticks:spendingTicks(max,unit),barTitle,
      yAxisLabels:false,gridLines:false
    });
  }

  function drawMindHours(values = hourlyCosts()) {
    drawMindRhythm($("mind-day-bars"),{
      values,unit:1000,
      labels:values.map((_,hour) => hour%4 === 0 || hour === 23 ? `${hour}` : ""),
      barTitle:(value,hour)=>`${hour}:00\n${money(value)}`
    });
  }

  function drawMindClock(values) {
    const peak = Math.max(...values);
    const hours = values.map((amount,hour) => ({
      hour,
      color:amount ? dayColor(100-Math.round(50*amount/peak)) : "var(--mind-clock-empty)",
      label:`${String(hour).padStart(2,"0")}:00–${String(hour+1).padStart(2,"0")}:00 · ${money(amount)}`
    }));
    const date = dayFormat.format(new Date(Date.UTC(year,4,mindDay)));
    window.fluviMindClock.render($("mind-day-clock"),hours,
      `${date} · Óránkénti költési hőtérkép. A nagyobb kiadás melegebb színt kap. ${hours.map(hour => hour.label).join("; ")}`);
  }

  function drawMindMonth() {
    const values = mayDailyCosts;
    const dateLabel = index => shortDate.format(new Date(Date.UTC(year,4,index+1)));
    drawMindRhythm($("mind-month-bars"),{
      values,unit:5000,
      labels:values.map((_,index) => {
        const day = index+1;
        return day === 1 || day === values.length || (day%5 === 0 && day < values.length-1) ? `${day}.` : "";
      }),
      barTitle:(value,index) => `${dateLabel(index)}\n${money(value)}`
    });
  }

  function drawMindDay() {
    const values = hourlyCosts();
    const total = sum(values);
    const score = mindDayScore(mindDay);
    Object.assign(periods.day.views.mind,{
      score, caption:score >= 85 ? "Tudatosan tervezett nap" : score >= 74 ? "Kiegyensúlyozott költés" : "Ma érdemes átnézni a kiadásokat", totals:{expense:total},
      expenses:[{...entries.expense[0],day:mindDay,amount:total}]
    });
    $("mind-day-back").disabled = mindDay === 1;
    $("mind-day-next").disabled = mindDay === 31;
    drawMindHours(values);
    drawMindClock(values);
  }

  function selectMindDay(day) {
    mindDay = Math.max(1,Math.min(31,day));
    drawMindDay();
    renderView();
  }

  const mindYears = [2024,2025,2026];
  const mindSumCosts = year => annualExpenses.map(value => Math.round(value * ({2024:.7,2025:.8,2026:1}[year])));
  const monthScore = (year,index) => scores[(index*3+year)%scores.length];
  function scoreCard(label, score, amount) {
    const card = element("div","month-score");
    card.style.background = dayColor(score);
    card.append(element("b","",label),element("span","",`${score} / 100`),element("strong","",money(amount)));
    chartTips.mark(card,`${label}\n${score} / 100 · ${money(amount)}`);
    return card;
  }
  function drawMindCards() {
    $("mind-year-cards").replaceChildren(...annualExpenses.map((amount,index) =>
      scoreCard(monthNames[index],monthScore(year,index),amount)));
    $("mind-sum-cards").replaceChildren(...mindYears.map(cardYear => {
      const score = Math.round(sum(monthNames.map((_,index) => monthScore(cardYear,index))) / monthNames.length);
      return scoreCard(String(cardYear),score,sum(mindSumCosts(cardYear)));
    }));
  }
  function drawMindMatrix() {
    const table = $("mind-month-matrix");
    const header = table.createTHead().insertRow();
    header.append(element("td"));
    for (const month of monthNames) {
      const item = element("th","",month[0]);
      item.scope = "col";
      item.setAttribute("aria-label",month);
      header.append(item);
    }
    const body = table.createTBody();
    for (const year of mindYears) {
      const row = body.insertRow();
      const date = element("th","",String(year));
      date.scope = "row";
      row.append(date);
      monthNames.forEach((month,index) => {
        const score = monthScore(year,index);
        const cell = row.insertCell();
        const tile = element("i");
        cell.setAttribute("aria-label",`${score} pont`);
        chartTips.mark(cell,`${year} · ${month}\n${score} pont`);
        tile.style.setProperty("--score-background",dayColor(score));
        cell.append(tile);
      });
    }
  }
  Object.assign(periods.sum.views.mind,{
    totals:{expense:sum(mindYears.flatMap(mindSumCosts))},expenses:annualRecent
  });

  function renderMindVariant(period) {
    const alternate = alternateMind[period];
    const views = {
      day:["Hőtérkép","Költési ritmus","mind-day-clock","mind-day-bars","Költési ritmus"],
      month:["Hőtérkép","Költési ritmus","mind-month-calendar","mind-month-bars","Költési ritmus"],
      year:["Hőtérkép","Havi kártyák","mind-year-calendar","mind-year-cards","Havi kártyák"],
      sum:["Hőtérkép","Évkártyák","mind-sum-history","mind-sum-cards","Évkártyák"]
    };
    const [mainTitle, alternateTitle, mainId, alternateId, alternateLabel] = views[period];
    const next = alternate ? mainTitle : alternateLabel;
    const button = $(`mind-${period}-switch`);
    setViewToggleLabel(button,next);
    button.setAttribute("aria-pressed",String(alternate));
    $(`mind-${period}-title`).textContent = alternate ? alternateTitle : mainTitle;
    $(mainId).toggleAttribute("hidden",alternate);
    $(alternateId).toggleAttribute("hidden",!alternate);
    if (period === "day" && alternate) drawMindHours();
    if (period === "month" && alternate) drawMindMonth();
  }

  function renderMindScale(daily) {
    const scale = $("mind-score-scale");
    scale.hidden = mode !== "mind";
    if (daily) {
      const {score} = periods.day.views.mind;
      scale.setAttribute("aria-label",`Napi pontszám: ${score} a 100-ból`);
    } else {
      scale.setAttribute("aria-label","Mind-pontszámskála 0-tól 100-ig");
    }
  }

  const monthlyBalanceLabels = monthNames.map(name => name[0]);
  const yearlyBalanceLabels = balanceHistory.map(entry => String(entry.year));
  const sumYearLabelCount = Math.min(5,yearlyBalanceLabels.length);
  const sumYearLabels = Array.from({length:sumYearLabelCount},(_,slot)=>{
    const index = Math.round(slot*(yearlyBalanceLabels.length-1)/Math.max(1,sumYearLabelCount-1));
    return [index+1,yearlyBalanceLabels[index]];
  });
  const sumBalanceYearSlots = 5;
  const balanceYearFrame = $("balance-year-plot");
  const balanceYearViewport = $("balance-year-scroll");
  const balanceYearAxis = $("balance-year-axis");
  const balanceYearTotal = $("balance-year-total");

  function fitBalanceTicks(ticks,values) {
    const min = Math.min(ticks[0],...values);
    const max = Math.max(ticks.at(-1),...values);
    if (min === ticks[0] && max === ticks.at(-1)) return ticks;
    const interval = ticks[1]-ticks[0];
    const step = interval*Math.ceil((max-min)/(interval*(ticks.length-1)));
    const first = Math.floor(min/step);
    const last = Math.ceil(max/step);
    return Array.from({length:last-first+1},(_,index)=>(first+index)*step);
  }

  function drawBalanceWaterfall(chart,{labels,values,ticks,slotCount = labels.length,totalLabel = "Összesen",scroll}) {
    const axisLabels = Array.from({length:slotCount},(_,index)=>labels[index]);
    axisLabels.push(totalLabel);
    const steps = [];
    let total = 0;
    for (const [index,value] of values.entries()) {
      if (!Number.isFinite(value)) continue;
      const start = total;
      total += value;
      steps.push({index,value,start,end:total,title:labels[index]});
    }
    if (steps.length) steps.push({index:slotCount,value:total,start:0,end:total,title:"Összesen"});
    if (scroll) ticks = fitBalanceTicks(ticks,steps.map(({end})=>end));
    const {x,y,size,node,bounds} = makeBalancePlot(chart,{labels:axisLabels,net:true,ticks,scroll,slotCount:slotCount+(scroll?.total ? 0 : 1)});
    const barWidth = size*.57;
    const samples = [];
    for (const [position,{index,value,start,end,title}] of steps.entries()) {
      const next = steps[position+1];
      if (next && !(scroll?.total && next.index === slotCount)) {
        node("path",{d:`M${x(index)+barWidth/2} ${y(end)}H${x(next.index)-barWidth/2}`,
          stroke:"#889c92","stroke-dasharray":"3 3"});
      }
      const top = y(Math.max(start,end));
      const label = `${title}\n${signedMoney(value)}`;
      const fixed = !next ? scroll?.total : undefined;
      const target = chartTips.bar(node("rect",{x:x(index)-barWidth/2,y:top,width:barWidth,
        height:Math.abs(y(end)-y(start)),rx:2,fill:!next ? "#005c4c" : value < 0 ? coral : emerald},undefined,fixed),label);
      const sample = {x:x(index),y:y(end),label,target};
      if (fixed) chartTips.points(fixed,[sample]);
      else samples.push(sample);
    }
    chartTips.points(chart,samples,{bounds,viewport:scroll?.viewport});
  }

  const balanceCharts = {
    year:[
      {title:"Nettó egyenleg alakulása",description:"Az év elejétől kumulált nettó egyenleg hónapról hónapra.",draw:chart=>drawNetLine(chart,{
        values:annualClosingBalances,ticks:[0,400000,800000,1200000,1600000],compactTicks:true,
        xLabels:[[0,"jan."],[3,"márc."],[6,"jún."],[9,"szept."],[12,"dec."]],pointLabel:index=>monthNames[index-1] ?? "Év eleje",
        average:balanceAverageVisible.year ? balanceAverage.year : undefined
      })},
      {title:"Havi bevétel és kiadás",legend:"Bevétel / Kiadás",draw:chart=>drawColumns(chart,{
        labels:monthlyBalanceLabels,series:[{values:annualIncome,color:emerald},{values:annualExpenses,color:coral}],
        ticks:[0,200000,400000,600000,800000,1000000],
        barTitle:(value,index,column)=>`${monthNames[index]} · ${column ? "Kiadás" : "Bevétel"}\n${money(value)}`
      })},
      {title:"Havi nettóegyenlegek",draw:chart=>drawColumns(chart,{
        labels:monthlyBalanceLabels,series:[{values:annualNet,color:emerald}],net:true,
        ticks:[-200000,-100000,0,100000,200000,300000],barTitle:(value,index)=>`${monthNames[index]}\n${signedMoney(value)}`
      })},
      {title:"Havi vízesés",description:"A hónapok hozzájárulása az éves nettó egyenleghez.",draw:chart=>drawBalanceWaterfall(chart,{
        labels:monthNames,values:annualNet,ticks:[0,400000,800000,1200000,1600000],totalLabel:"Össz."
      })}
    ],
    sum:[
      {title:"Összesített egyenleg alakulása",description:"Az évek során felhalmozott nettó egyenleg.",draw:chart=>{
        const values = [0,...cumulative];
        const average = balanceAverageVisible.sum ? balanceAverage.sum : undefined;
        const ticks = fitBalanceTicks([0,1000000,2000000,3000000,4000000],average ? values.concat(average) : values);
        drawNetLine(chart,{
          values,ticks,average,compactTicks:true,xLabels:sumYearLabels,
          pointLabel:index=>yearlyBalanceLabels[index-1] ?? "Kezdő egyenleg"
        });
      }},
      {title:"Éves bevétel és kiadás",legend:"Bevétel / Kiadás",draw:(chart,scroll)=>drawColumns(chart,{
        labels:yearlyBalanceLabels,slotCount:Math.max(sumBalanceYearSlots,yearlyBalanceLabels.length),scroll,
        series:[{values:balanceHistory.map(entry=>entry.income),color:emerald},{values:balanceHistory.map(entry=>entry.expense),color:coral}],
        ticks:[0,2000000,4000000,6000000,8000000,10000000],
        barTitle:(value,index,column)=>`${yearlyBalanceLabels[index]} · ${column ? "Kiadás" : "Bevétel"}\n${money(value)}`
      })},
      {title:"Éves nettó egyenlegek",draw:(chart,scroll)=>drawColumns(chart,{
        labels:yearlyBalanceLabels,slotCount:Math.max(sumBalanceYearSlots,yearlyBalanceLabels.length),scroll,series:[{values:yearlyNet,color:emerald}],net:true,
        ticks:[-500000,0,500000,1000000,1500000],
        barTitle:(value,index)=>`${yearlyBalanceLabels[index]}\n${signedMoney(value)}`
      })},
      {title:"Évenkénti vízesés",description:"Az egyes évek hozzájárulása az összesített nettóhoz.",fixedTotal:true,draw:(chart,scroll)=>drawBalanceWaterfall(chart,{
        labels:yearlyBalanceLabels,slotCount:Math.max(sumBalanceYearSlots,yearlyBalanceLabels.length),scroll,values:yearlyNet,
        ticks:[0,500000,1000000,1500000,2000000,2500000,3000000,3500000]
      })}
    ]
  };

  function drawBalancePeriod(period) {
    const allYears = period === "sum";
    const view = periods[period].views.balance;
    $("balance-year-income").textContent = money(view.totals.income);
    $("balance-year-expense").textContent = money(view.totals.expense);
    const netTotal = view.totals.income - view.totals.expense;
    const remaining = $("balance-year-gap");
    remaining.textContent = signedShort(netTotal);
    remaining.parentElement.title = `${netTotal >= 0 ? "+" : "−"}${money(Math.abs(netTotal))}`;
    $("balance-income-caption").textContent = allYears ? "Összes bevétel" : "Éves bevétel";
    $("balance-expense-caption").textContent = allYears ? "Összes kiadás" : "Éves kiadás";
    const totals = $("balance-year-totals");
    totals.style.setProperty("--expense-share", `${Math.min(100,100*view.totals.expense/view.totals.income)}%`);
    const pages = balanceCharts[period];
    const active = balanceChartPage[period];
    const {title,legend,description,fixedTotal,draw} = pages[active];
    $("balance-year-title").textContent = title;
    $("balance-year-legend").textContent = legend ?? "";
    $("balance-year-legend").hidden = !legend;
    updateBalanceAverageToggle($("balance-year-average"),period,active === 0 && Boolean(balanceAverage[period]));
    setNextAnnualChart(pages[(active+1)%pages.length].title,active,pages.length);
    const chart = $("balance-year-bars");
    const previousMax = balanceYearViewport.scrollWidth-balanceYearViewport.clientWidth;
    const scrollPosition = previousMax > 0 ? balanceYearViewport.scrollLeft/previousMax : 1;
    const scrollable = allYears && active !== 0 && balanceHistory.length > sumBalanceYearSlots;
    const scroll = scrollable ? {
      frame:balanceYearFrame,viewport:balanceYearViewport,axis:balanceYearAxis,
      total:fixedTotal ? balanceYearTotal : undefined,visibleSlots:sumBalanceYearSlots+(fixedTotal ? 1 : 0)
    } : undefined;
    balanceYearFrame.toggleAttribute("data-scrollable",scrollable);
    balanceYearAxis.toggleAttribute("hidden",!scrollable);
    balanceYearTotal.toggleAttribute("hidden",!scroll?.total);
    balanceYearViewport.tabIndex = scrollable ? 0 : -1;
    if (!scrollable) {
      chart.style.removeProperty("width");
      chart.removeAttribute("preserveAspectRatio");
    } else {
      chart.setAttribute("preserveAspectRatio","none");
    }
    chart.setAttribute("aria-label",description ?? title);
    draw(chart,scroll);
    if (scrollable) {
      balanceYearViewport.scrollLeft = scrollPosition*(balanceYearViewport.scrollWidth-balanceYearViewport.clientWidth);
    }
  }

  const categoryButtons = $("category-buttons");
  function centerCategory() {
    const center = categories.indexOf(selected);
    const order = categories.map((_,slot) => categories[(center + slot + categories.length - 2) % categories.length].button);
    if (categoryButtons.children[2] === selected.button) return;

    const focused = document.activeElement;
    const width = categoryButtons.clientWidth;
    const animate = width > 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const previousX = animate ? order.map(button => button.getBoundingClientRect().left) : [];
    for (const button of order) for (const animation of button.getAnimations()) animation.cancel();
    categoryButtons.replaceChildren(...order);
    if (categoryButtons.contains(focused)) focused.focus({preventScroll:true});

    if (animate) {
      const offsets = order.map((button,index) => previousX[index] - button.getBoundingClientRect().left);
      order.forEach((button,index) => {
        const offset = offsets[index];
        const frames = Math.abs(offset) > width * .55
          ? [{opacity:0},{opacity:1}]
          : [{transform:`translateX(${offset}px)`},{transform:"translateX(0)"}];
        button.animate(frames,{duration:220,easing:"ease-out"});
      });
    }
  }

  function choose(category) {
    selected = category;
    renderHeadline();
    for (const item of categories) item.button.setAttribute("aria-pressed", String(item === selected));
    if (centeredCategories) centerCategory();
    drawDistribution();
  }

  for (const category of categories) {
    const button = element("button", "category");
    button.type = "button";
    button.style.setProperty("--tone", category.tone);
    const ring = element("span", "category-ring");
    const core = element("span");
    core.append(icon(category.icon));
    ring.append(core);
    button.append(ring, element("span", "", category.name));
    button.addEventListener("click", () => choose(category));
    categoryButtons.append(button);
    category.button = button;
  }

  const partnerBack = $("merleg-partner-back");
  function setPartnerView(open) {
    partnerView = open;
    drawDistribution();
    (open ? partnerBack : $("merleg-legend").querySelector(".partner-arrow")).focus();
  }

  function drawExplodedDonut(chart, segments) {
    const surface = document.createElementNS(svgNS,"svg");
    surface.setAttribute("class","budget-donut-depth");
    surface.setAttribute("viewBox","0 0 170 135");
    surface.setAttribute("aria-hidden","true");
    function shape(tag, attrs, parent = surface) {
      const node = document.createElementNS(svgNS,tag);
      for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
      parent.append(node);
      return node;
    }

    const definitions = shape("defs",{});
    const shadow = shape("radialGradient",{id:"merleg-donut-shadow"},definitions);
    shape("stop",{"stop-color":"#27395e","stop-opacity":.2},shadow);
    shape("stop",{offset:"100%","stop-color":"#27395e","stop-opacity":0},shadow);
    shape("ellipse",{cx:85,cy:115,rx:75,ry:17,fill:"url(#merleg-donut-shadow)",stroke:"none"});

    const slices = segments.map(({color,start,share,active,label},index) => {
      const arc = `merleg-donut-arc-${index}`;
      const highlight = `merleg-donut-light-${index}`;
      const tilt = .75;
      const angle = 2 * Math.PI * (start + share / 2) / 100 - Math.PI / 2;
      const spread = active ? 9 : 6;
      shape("circle",{
        id:arc,r:54,fill:"none","stroke-width":28,"stroke-linecap":"butt",pathLength:100,
        "stroke-dasharray":`${share} ${100-share}`,"stroke-dashoffset":-start
      },definitions);
      const gradient = shape("linearGradient",{id:highlight,x1:"8%",y1:"3%",x2:"85%",y2:"100%"},definitions);
      shape("stop",{"stop-color":`color-mix(in srgb,${color} 68%,white)`},gradient);
      shape("stop",{offset:"58%","stop-color":color},gradient);
      shape("stop",{offset:"100%","stop-color":`color-mix(in srgb,${color} 80%,#243963)`},gradient);
      return {arc,highlight,color,tilt,label,x:85 + spread * Math.cos(angle),y:57 + spread * tilt * Math.sin(angle)};
    });

    // Build the sides from back to front before drawing the lit top faces.
    for (let depth = 11; depth >= 0; depth--) {
      for (const slice of slices) {
        const stroke = depth > 0 ? `color-mix(in srgb,${slice.color} 66%,#172449)` : `url(#${slice.highlight})`;
        chartTips.mark(shape("use",{
          href:`#${slice.arc}`,stroke,transform:`translate(${slice.x} ${slice.y + depth}) scale(1 ${slice.tilt}) rotate(-90)`
        }),slice.label);
      }
    }
    chart.querySelector(".budget-donut-depth")?.remove();
    chart.prepend(surface);
  }

  function drawDistribution() {
    const host = $("merleg-legend");
    const chart = $("merleg-donut");
    const allocations = currentAllocations();
    const total = partnerView ? allocations.get(selected).actual : budgetTotals[periodPicker.value];
    const parts = partnerView ? demo.partnerBreakdown(selected.key,total,selected.slice) : distribution;
    partnerBack.hidden = !partnerView;
    $("distribution-title").textContent = partnerView ? `${selected.name} · Partnerek` : "Kiadások megoszlása";
    chart.querySelector("strong").textContent = money(total);
    chartTips.mark(chart.querySelector("div"),`Összesen\n${money(total)}`);
    chart.setAttribute("aria-label",`${money(total)} összesen, ${partnerView ? "partnerek" : "kategóriák"} szerinti bontásban`);
    let cursor = 0;
    const segments = [];
    host.replaceChildren();
    for (const part of parts) {
      const {color,share,actual} = partnerView ? part : allocations.get(part);
      const label = `${part.name} · ${demo.spendShare(share)}\n${money(partnerView ? part.amount : actual)}`;
      segments.push({color,start:cursor,share,active:part === selected,label});
      cursor += share;
      const row = element("div","budget-legend-row");
      row.style.setProperty("--tone",color);
      const item = element(part.key ? "button" : "div","budget-legend-item");
      if (part.key) {
        item.type = "button";
        item.setAttribute("aria-pressed",String(part === selected));
        item.addEventListener("click",() => {
          choose(part);
          host.querySelector('[aria-pressed="true"]').focus();
        });
      } else if (partnerView) item.title = `${part.name} · ${money(part.amount)}`;
      item.append(element("i"),element("span","",part.name),element("b","",demo.spendShare(share)));
      if (partnerView) item.append(element("small","",money(part.amount)));
      row.append(item);
      if (part === selected) row.append(demo.partnerArrow(part.name,() => setPartnerView(true)));
      host.append(row);
    }
    if (hybrid) drawExplodedDonut(chart,segments);
    else {
      chart.style.background = `conic-gradient(${segments.map(({color,start,share}) => `${color} ${start}% ${start + share}%`).join(", ")})`;
      chartTips.bind(chart,event=>{
        const bounds = chart.getBoundingClientRect();
        const x = (event.clientX-bounds.left)/bounds.width-.5;
        const y = (event.clientY-bounds.top)/bounds.height-.5;
        const radius = Math.hypot(x,y);
        if (radius < .315 || radius > .5) return null;
        const position = (Math.atan2(x,-y)/Math.PI*50+100)%100;
        const segment = segments.find(({start,share})=>position >= start && position < start+share);
        return segment ? {label:segment.label,x:event.clientX,y:event.clientY} : null;
      });
    }
  }
  partnerBack.addEventListener("click",() => setPartnerView(false));

  function renderBudgetPeriod() {
    const allocations = currentAllocations();
    for (const category of categories) {
      category.button.style.setProperty("--progress",`${allocations.get(category).share}%`);
    }
    choose(selected);
  }

  function stepCategory(offset) {
    const index = (categories.indexOf(selected) + offset + categories.length) % categories.length;
    choose(categories[index]);
  }
  $("previous-category").addEventListener("click", () => stepCategory(-1));
  $("next-category").addEventListener("click", () => stepCategory(1));

  const search = $("search-items");
  const openSearch = $("open-search");
  const openFilterCatalog = $("open-filter-catalog");
  const toggleSnapshots = $("toggle-snapshots");
  const transactionCount = $("transaction-count");
  const transactionList = $("merleg-transactions");
  const filterBar = $("ledger-filter-bar");
  const filterChips = $("ledger-filter-chips");
  const filterOverflow = $("ledger-filter-overflow");
  const periodChips = $("ledger-period-chips");
  const periodOverflow = $("ledger-period-overflow");
  const filterMore = $("ledger-filter-more");
  const filterClear = $("ledger-filter-clear");
  const filterOptions = $("ledger-filter-options");
  const filterPartners = $("ledger-filter-partners");
  const filterDialog = $("ledger-filter-dialog");
  const filterDialogTitle = $("ledger-filter-dialog-title");
  const filterDialogClose = $("ledger-filter-dialog-close");
  const filterDialogList = $("ledger-filter-dialog-list");
  const filterSearch = $("ledger-filter-search");
  const catalogTabs = $("ledger-catalog-tabs");
  const queryTrigger = $("summary-query-trigger");
  const summaryPill = queryTrigger.parentElement;
  const periodQuery = original ? window.mountMerlegPeriodQuery(()=>{
    renderLedger();
    transactionList.scrollTop = 0;
  }) : null;
  const periodFolders = original ? window.mountMerlegPeriodFolders(periodQuery,element,icon,activateFolderSnapshots) : null;
  const categoryFilters = {income:new Map(),expense:new Map()};
  const filterKey = category => category.key ?? category.name;
  const inlineOptionLimit = 3;
  let filterOptionsView = null;
  let partnerCategoryKey = null;
  let filterDialogView;
  let filterItems = [];
  let filterCategories = new Map();

  function fitFilterChips(row, overflow, label) {
    overflow.hidden = true;
    if (row.hidden) return;
    const chips = [...row.querySelectorAll(".ledger-filter-chip")];
    for (const chip of chips) {
      chip.hidden = false;
      chip.style.removeProperty("max-width");
    }
    const available = row.clientWidth;
    const gap = parseFloat(getComputedStyle(row).columnGap);
    const widths = chips.map(chip=>chip.getBoundingClientRect().width);
    if (widths.reduce((width,total)=>width+total,0) + gap * (chips.length-1) <= available) return;

    overflow.textContent = `+${chips.length}`;
    overflow.hidden = false;
    let remaining = available - overflow.getBoundingClientRect().width;
    let shown = 0;
    for (const width of widths) {
      if (width + gap > remaining) break;
      remaining -= width + gap;
      shown++;
    }
    if (!shown && remaining - gap >= 52) {
      chips[0].style.maxWidth = `${remaining-gap}px`;
      shown = 1;
    }
    for (const chip of chips.slice(shown)) chip.hidden = true;
    const hiddenCount = chips.length-shown;
    overflow.textContent = `+${hiddenCount}`;
    overflow.setAttribute("aria-label",`${hiddenCount} további ${label}`);
  }

  function fitAllFilterChips() {
    fitFilterChips(periodChips,periodOverflow,"időszak");
    fitFilterChips(filterChips,filterOverflow,"aktív szűrő");
  }

  function fitCatalogOptions() {
    const browse = $("ledger-all-filter-pills");
    if (!browse) return;
    const gap = parseFloat(getComputedStyle(filterOptions).columnGap);
    let remaining = filterOptions.clientWidth - browse.getBoundingClientRect().width;
    for (const [index,chip] of [...filterOptions.querySelectorAll(".ledger-filter-chip")].entries()) {
      chip.hidden = false;
      chip.style.removeProperty("max-width");
      if (!index) chip.style.maxWidth = `${Math.max(0,remaining-gap)}px`;
      const width = chip.getBoundingClientRect().width + gap;
      chip.hidden = width > remaining;
      if (!chip.hidden) remaining -= width;
    }
  }

  function focusCategoryFilter(key) {
    if (filterDialog.open) {
      (filterDialogList.querySelector(".ledger-filter-close") ?? filterDialogClose).focus({preventScroll:true});
      return;
    }
    const active = [...filterChips.querySelectorAll(".ledger-filter-open")];
    const button = active.find(item=>item.parentElement.dataset.filterKind === "category" && item.parentElement.dataset.category === key);
    const visible = active.find(item=>!item.parentElement.hidden);
    const overflowButton = filterOverflow.hidden ? null : filterOverflow;
    const rowButton = transactionList.clientHeight > 0 ? transactionList.querySelector("button") : null;
    const target = button?.parentElement.hidden ? overflowButton : button;
    (target ?? visible ?? overflowButton ?? rowButton ?? openSearch).focus({preventScroll:true});
  }

  function findFilterOption(source, key, flow, partner) {
    return source && [...source.querySelectorAll(".ledger-filter-chip-option")].find(chip=>
      chip.dataset.category === key && chip.dataset.flow === flow && chip.dataset.partner === partner
    )?.querySelector(".ledger-filter-open");
  }

  function toggleCategoryFilter(category, source, flow = direction) {
    if (flow !== direction) selectDirection(flow);
    const key = filterKey(category);
    const filters = categoryFilters[direction];
    if (filters.has(key)) {
      filters.delete(key);
      if (partnerCategoryKey === key) partnerCategoryKey = null;
    } else filters.set(key,{category,partners:new Set()});
    renderLedger();
    transactionList.scrollTop = 0;
    if (source === filterDialogList) {
      (findFilterOption(source,key,flow) ?? filterSearch).focus({preventScroll:true});
    } else if (source === filterOptions && !filterOptions.hidden) {
      (filterOptions.querySelector(".ledger-filter-open") ?? $("ledger-all-filter-pills"))?.focus({preventScroll:true});
    } else focusCategoryFilter(key);
  }

  function filterChip(filter) {
    const {name,tone,kind = "category"} = filter;
    const chip = element("div","ledger-filter-chip ledger-filter-chip-active");
    chip.dataset.category = filterKey(filter);
    chip.dataset.filterKind = kind;
    chip.style.setProperty("--tone",tone);
    chip.append(element("span","",name));
    return chip;
  }

  function ledgerSnapshot(category, partner, flow = direction) {
    return {kind:partner === undefined ? "category" : "partner",direction:flow,
      category:{key:filterKey(category),name:category.name,tone:category.tone},partner};
  }

  function togglePartnerFilter(category, name, source, flow = direction) {
    if (flow !== direction) selectDirection(flow);
    const categoryKey = filterKey(category);
    const filters = categoryFilters[direction];
    const filter = filters.get(categoryKey) ?? {category,partners:new Set()};
    if (filter.partners.has(name)) filter.partners.delete(name);
    else filter.partners.add(name);
    filters.set(categoryKey,filter);
    renderLedger();
    transactionList.scrollTop = 0;
    const option = findFilterOption(source,categoryKey,flow,name);
    if (option) option.focus({preventScroll:true});
    else focusCategoryFilter(categoryKey);
  }

  function namesForPartnerFilter({category,partners}, items) {
    const key = filterKey(category);
    const names = new Set([...demo.partnerNames(category.key),...partners]);
    for (const item of items) {
      if (item.partner && filterKey(item.category) === key) names.add(item.partner);
    }
    return [...names];
  }

  function filterOption(category, source, selected, partner, flow = direction) {
    const snapshot = ledgerSnapshot(category,partner,flow);
    const name = partner ?? category.name;
    const chip = filterChip({key:filterKey(category),name,tone:category.tone,kind:snapshot.kind});
    chip.classList.add("ledger-filter-chip-option");
    chip.dataset.flow = flow;
    const open = element("button","ledger-filter-open",name);
    open.type = "button";
    open.title = name;
    if (source === filterDialogList || partner !== undefined) open.setAttribute("aria-pressed",String(selected));
    if (partner !== undefined) {
      chip.dataset.partner = partner;
      open.addEventListener("click",()=>togglePartnerFilter(category,partner,source,flow));
    } else if (selected && filterDialogView?.kind !== "catalog") {
      open.setAttribute("aria-disabled","true");
      open.setAttribute("aria-label",`${name}, aktív szűrő`);
    } else {
      open.setAttribute("aria-label",`${name} ${selected ? "eltávolítása" : "hozzáadása"}`);
      open.addEventListener("click",()=>toggleCategoryFilter(category,source,flow));
    }
    chip.replaceChildren(periodFolders.dragHandle(snapshot,source === filterDialogList),open);
    return chip;
  }

  function browseFilterButton(id,label,open) {
    const button = element("button","ledger-filter-action ledger-filter-browse",label);
    button.id = id;
    button.type = "button";
    button.setAttribute("aria-haspopup","dialog");
    button.setAttribute("aria-controls","ledger-filter-dialog");
    button.addEventListener("click",open);
    return button;
  }

  function renderFilterPartners(filters, items) {
    const filter = filters.get(partnerCategoryKey);
    const names = filter ? namesForPartnerFilter(filter,items) : [];
    const available = names.filter(name=>!filter.partners.has(name));
    const show = Boolean(filter) && (available.length > 0 || !names.length);
    for (const button of filterChips.querySelectorAll('[data-filter-kind="category"] .ledger-filter-open')) {
      button.setAttribute("aria-expanded",String(show && button.parentElement.dataset.category === partnerCategoryKey));
    }
    filterPartners.hidden = !show;
    filterPartners.replaceChildren();
    if (!show) return;
    const {category} = filter;
    filterPartners.setAttribute("aria-label",`${category.name} partnerei`);
    for (const name of available.slice(0,inlineOptionLimit)) {
      filterPartners.append(filterOption(category,filterPartners,false,name));
    }
    if (available.length > inlineOptionLimit) {
      filterPartners.append(browseFilterButton("ledger-all-partners",`Összes partner (${format.format(names.length)})`,
        ()=>showFilterDialog("partners",filterKey(category))));
    }
    if (!names.length) filterPartners.append(element("p","","Nincs partner a mintában."));
  }

  function filterCloseButton(name, remove) {
    const close = element("button","ledger-filter-close","×");
    close.type = "button";
    close.setAttribute("aria-label",`${name} szűrő törlése`);
    close.addEventListener("click",remove);
    return close;
  }

  function activeCategoryChip(category, filters, items, inDialog = false) {
    const key = filterKey(category);
    const chip = filterChip(category);
    const open = element("button","ledger-filter-open",category.name);
    open.type = "button";
    open.setAttribute("aria-controls",inDialog ? "ledger-filter-dialog-list" : "ledger-filter-partners");
    open.addEventListener("click",()=>{
      if (inDialog) {
        showFilterDialog("partners",key);
        return;
      }
      partnerCategoryKey = partnerCategoryKey === key ? null : key;
      renderFilterPartners(filters,items);
    });
    chip.replaceChildren(periodFolders.dragHandle(ledgerSnapshot(category),inDialog),open,
      filterCloseButton(category.name,()=>toggleCategoryFilter(category)));
    return chip;
  }

  function activePartnerChip(category,name,inDialog = false) {
    const key = filterKey(category);
    const chip = filterChip({key,name,tone:category.tone,kind:"partner"});
    chip.dataset.partner = name;
    chip.prepend(periodFolders.dragHandle(ledgerSnapshot(category,name),inDialog));
    chip.append(filterCloseButton(name,()=>togglePartnerFilter(category,name)));
    return chip;
  }

  function activePeriodChip(snapshot, inDialog = false) {
    const name = periodQuery.describe(snapshot);
    const chip = filterChip({name,tone:"var(--green)",kind:"period"});
    const open = element("button","ledger-filter-open");
    open.type = "button";
    open.title = name;
    open.setAttribute("aria-label",`${name} szerkesztése`);
    open.setAttribute("aria-haspopup","dialog");
    open.setAttribute("aria-controls","period-query-dialog");
    open.append(icon("cal"),element("span","",name));
    open.addEventListener("click",()=>periodQuery.open(periodPicker.value,snapshot));
    chip.replaceChildren(periodFolders.dragHandle({kind:"period",ranges:snapshot},inDialog),open,filterCloseButton(name,()=>{
      periodQuery.remove(snapshot);
      if (inDialog) focusCategoryFilter();
      else focusPeriodFilter();
    }));
    return chip;
  }

  function focusPeriodFilter() {
    const first = periodChips.querySelector(".ledger-filter-chip:not([hidden]) .ledger-filter-open");
    (periodOverflow.hidden ? first ?? queryTrigger : periodOverflow).focus({preventScroll:true});
  }

  const normalizeFilterName = value => value.toLocaleLowerCase("hu").normalize("NFD").replace(/\p{M}/gu,"");

  function buildFilterCatalog() {
    const catalog = {expense:new Map(),income:new Map()};
    function add(flow,category,partner) {
      const key = filterKey(category);
      const group = catalog[flow].get(key) ?? {category,partners:new Set(demo.partnerNames(category.key))};
      if (partner) group.partners.add(partner);
      catalog[flow].set(key,group);
    }
    for (const category of categories) add("expense",category);
    for (const {views,income} of Object.values(periods)) {
      for (const item of income ?? []) add("income",item.category,item.partner);
      for (const view of Object.values(views)) {
        for (const item of view.expenses ?? []) add("expense",item.category,item.partner);
        for (const item of view.income ?? []) add("income",item.category,item.partner);
      }
    }
    return catalog;
  }

  function renderFilterCatalog({catalog,catalogView,flows}, query) {
    for (const tab of catalogTabs.querySelectorAll("button")) {
      tab.setAttribute("aria-pressed",String(tab.dataset.catalogView === catalogView));
    }
    for (const flow of flows) {
      const section = element("div","ledger-catalog-section");
      const heading = element("h3","",flow === "income" ? "Bevétel" : "Kiadás");
      const active = categoryFilters[flow];
      if (catalogView === "categories") {
        const chips = element("div","ledger-catalog-chips");
        for (const [key,{category}] of catalog[flow]) {
          if (normalizeFilterName(category.name).includes(query)) {
            chips.append(filterOption(category,filterDialogList,active.has(key),undefined,flow));
          }
        }
        if (chips.childElementCount) section.append(chips);
      } else {
        for (const [key,{category,partners}] of catalog[flow]) {
          const chips = element("div","ledger-catalog-chips");
          for (const partner of partners) {
            if (normalizeFilterName(`${category.name} ${partner}`).includes(query)) {
              chips.append(filterOption(category,filterDialogList,active.get(key)?.partners.has(partner) ?? false,partner,flow));
            }
          }
          if (chips.childElementCount) section.append(element("h4","",category.name),chips);
        }
      }
      if (section.childElementCount) {
        section.prepend(heading);
        filterDialogList.append(section);
      }
    }
  }

  function renderFilterDialog() {
    const filters = categoryFilters[direction];
    const scrollTop = filterDialogList.scrollTop;
    filterDialogList.replaceChildren();
    if (filterDialogView.kind === "periods") {
      for (const snapshot of periodQuery.snapshots) filterDialogList.append(activePeriodChip(snapshot,true));
      if (!filterDialogList.firstElementChild) filterDialogList.append(element("p","","Nincs aktív időszak."));
    } else if (filterDialogView.kind === "active") {
      for (const {category,partners} of filters.values()) {
        filterDialogList.append(activeCategoryChip(category,filters,filterItems,true));
        for (const name of partners) filterDialogList.append(activePartnerChip(category,name,true));
      }
      if (!filterDialogList.firstElementChild) filterDialogList.append(element("p","","Nincs aktív szűrő."));
    } else {
      const query = normalizeFilterName(filterSearch.value.trim());
      if (filterDialogView.kind === "catalog") {
        renderFilterCatalog(filterDialogView,query);
      } else if (filterDialogView.kind === "categories") {
        for (const [key,category] of filterCategories) {
          if (normalizeFilterName(category.name).includes(query)) filterDialogList.append(filterOption(category,filterDialogList,filters.has(key)));
        }
      } else {
        const filter = filters.get(filterDialogView.key);
        if (filter) for (const name of namesForPartnerFilter(filter,filterItems)) {
          if (normalizeFilterName(name).includes(query)) filterDialogList.append(filterOption(filter.category,filterDialogList,filter.partners.has(name),name));
        }
      }
      if (!filterDialogList.firstElementChild) filterDialogList.append(element("p","","Nincs találat."));
    }
    filterDialogList.scrollTop = scrollTop;
  }

  function showFilterDialog(kind, key) {
    filterDialogView = {kind,key};
    if (kind === "catalog") {
      filterDialogView.catalog = buildFilterCatalog();
      filterDialogView.catalogView = "categories";
      filterDialogView.flows = [direction,direction === "expense" ? "income" : "expense"];
    }
    filterDialog.dataset.view = kind;
    catalogTabs.hidden = kind !== "catalog";
    filterSearch.hidden = kind === "active" || kind === "periods";
    filterSearch.value = "";
    const searchLabel = {catalog:"Keresés a szűrőpillek között",categories:"Keresés a kategóriák között",
      partners:"Keresés a partnerek között"}[kind] ?? "Keresés a szűrők között";
    filterSearch.placeholder = searchLabel;
    filterSearch.setAttribute("aria-label",searchLabel);
    filterDialogTitle.textContent = kind === "partners" ? `${categoryFilters[direction].get(key).category.name} partnerei`
      : {catalog:"Szűrőpillek",categories:"Összes kategória",active:"Aktív szűrők",periods:"Aktív időszakok"}[kind];
    renderFilterDialog();
    filterDialogList.scrollTop = 0;
    if (!filterDialog.open) filterDialog.showModal();
    (kind === "catalog" ? catalogTabs.firstElementChild : filterSearch.hidden ? filterDialogClose : filterSearch).focus({preventScroll:true});
  }

  function renderCategoryFilters(matching, filters, items) {
    filterItems = items;
    filterCategories = new Map(matching.map(({category})=>[filterKey(category),category]));
    const available = [...filterCategories].filter(([key])=>!filters.has(key));
    const hasFilters = filters.size > 0 || periodQuery.snapshots.length > 0;
    filterBar.hidden = !hasFilters;
    filterMore.hidden = !hasFilters || !available.length;
    filterClear.hidden = !hasFilters;
    filterChips.hidden = !filters.size;
    periodChips.hidden = !periodQuery.snapshots.length;
    if (filterMore.hidden && filterOptionsView === "quick") filterOptionsView = null;
    filterMore.setAttribute("aria-expanded",String(!expanded && filterOptionsView === "quick"));
    openFilterCatalog.setAttribute("aria-expanded",String(!expanded && filterOptionsView === "catalog"));
    filterOptions.hidden = !filterOptionsView;
    filterOptions.dataset.view = filterOptionsView ?? "";
    periodChips.replaceChildren(...periodQuery.snapshots.map(snapshot=>activePeriodChip(snapshot)),periodOverflow);
    filterChips.replaceChildren();
    for (const {category,partners} of filters.values()) {
      filterChips.append(activeCategoryChip(category,filters,items));
      for (const name of partners) filterChips.append(activePartnerChip(category,name));
    }
    filterChips.append(filterOverflow);
    fitAllFilterChips();
    renderFilterPartners(filters,items);
    if (filterDialog.open) renderFilterDialog();
    filterOptions.replaceChildren();
    if (filterOptionsView === "catalog") {
      const candidates = new Map(filterCategories);
      for (const [key,{category}] of buildFilterCatalog()[direction]) {
        if (!candidates.has(key)) candidates.set(key,category);
      }
      for (const [,category] of [...candidates].filter(([key])=>!filters.has(key)).slice(0,inlineOptionLimit)) {
        filterOptions.append(filterOption(category,filterOptions,false));
      }
      const browse = browseFilterButton("ledger-all-filter-pills","Összes",()=>showFilterDialog("catalog"));
      browse.setAttribute("aria-label","Összes szűrőpill");
      filterOptions.append(browse);
      fitCatalogOptions();
    } else if (filterOptionsView === "quick") {
      for (const [,category] of available.slice(0,inlineOptionLimit)) {
        filterOptions.append(filterOption(category,filterOptions,false));
      }
      if (available.length > inlineOptionLimit) {
        filterOptions.append(browseFilterButton("ledger-all-categories",`Összes kategória (${format.format(filterCategories.size)})`,
          ()=>showFilterDialog("categories")));
      }
    }
  }

  if (original) {
    openFilterCatalog.hidden = false;
    openFilterCatalog.addEventListener("click",()=>{
      filterOptionsView = !expanded && filterOptionsView === "catalog" ? null : "catalog";
      if (expanded) handle.click();
      else renderLedger();
    });
    for (const tab of catalogTabs.querySelectorAll("button")) {
      tab.addEventListener("click",()=>{
        filterDialogView.catalogView = tab.dataset.catalogView;
        renderFilterDialog();
        filterDialogList.scrollTop = 0;
      });
    }
    queryTrigger.hidden = false;
    queryTrigger.addEventListener("click",()=>periodQuery.open(periodPicker.value));
    $("period-query-dialog").addEventListener("close",()=>{
      if (filterDialog.open) focusCategoryFilter();
      else if (document.activeElement === document.body) queryTrigger.focus({preventScroll:true});
    });
    filterBar.before(transactionCount,search);
    const chipObserver = new ResizeObserver(fitAllFilterChips);
    chipObserver.observe(periodChips);
    chipObserver.observe(filterChips);
    new ResizeObserver(fitCatalogOptions).observe(filterOptions);
    periodOverflow.addEventListener("click",()=>showFilterDialog("periods"));
    filterOverflow.addEventListener("click",()=>showFilterDialog("active"));
    filterDialogClose.addEventListener("click",()=>filterDialog.close());
    filterDialog.addEventListener("keydown",event=>{
      if (event.key !== "Escape") return;
      event.preventDefault();
      filterDialog.close();
    });
    filterDialog.addEventListener("close",()=>{
      const {kind,key} = filterDialogView;
      if (kind === "catalog") {
        ($("ledger-all-filter-pills") ?? openFilterCatalog).focus({preventScroll:true});
        return;
      }
      if (kind === "periods") {
        focusPeriodFilter();
        return;
      }
      const browse = kind === "categories" ? $("ledger-all-categories")
        : kind === "partners" && partnerCategoryKey === key ? $("ledger-all-partners") : null;
      if (browse) browse.focus({preventScroll:true});
      else if (kind === "categories" && !filterMore.hidden) filterMore.focus({preventScroll:true});
      else if (!filterOverflow.hidden) filterOverflow.focus({preventScroll:true});
      else focusCategoryFilter(key);
    });
    filterSearch.addEventListener("input",()=>{
      renderFilterDialog();
      filterDialogList.scrollTop = 0;
    });
    filterMore.addEventListener("click",()=>{
      filterOptionsView = filterOptionsView === "quick" ? null : "quick";
      renderLedger();
    });
    filterClear.addEventListener("click",()=>{
      categoryFilters[direction].clear();
      partnerCategoryKey = null;
      if (periodQuery.snapshots.length) periodQuery.clear();
      else renderLedger();
      transactionList.scrollTop = 0;
      focusCategoryFilter();
    });
  }

  function activateFolderSnapshots(snapshots) {
    const directions = new Set();
    const dates = [];
    let activated = 0;
    for (const {kind,direction:flow,category,partner,ranges} of snapshots) {
      if (kind === "period") {
        dates.push(ranges);
        continue;
      }
      directions.add(flow);
      const filters = categoryFilters[flow];
      const key = filterKey(category);
      let filter = filters.get(key);
      if (!filter) {
        filter = {category,partners:new Set()};
        filters.set(key,filter);
        if (kind === "category") activated++;
      }
      if (kind === "partner" && !filter.partners.has(partner)) {
        filter.partners.add(partner);
        activated++;
      }
    }
    if (directions.size && !directions.has(direction)) {
      if (filterDialog.open) filterDialog.close();
      selectDirection(directions.values().next().value);
    }
    const dateCount = periodQuery.activate(dates);
    if (!dateCount) {
      renderLedger();
      transactionList.scrollTop = 0;
    }
    return activated + dateCount;
  }

  function customPeriodItems(income) {
    const byTransaction = new Map();
    for (const period of Object.values(periods)) {
      const view = period.views[mode];
      const entries = income ? view.income ?? period.income : view.expenses;
      for (const entry of entries ?? []) {
        const entryYear = entry.year ?? year;
        const entryMonth = entry.month ?? 5;
        if (!periodQuery.includes(entryYear,entryMonth,entry.day)) continue;
        const timestamp = Date.UTC(entryYear,entryMonth-1,entry.day);
        const key = JSON.stringify([timestamp,entry.time,filterKey(entry.category),entry.partner,entry.label,entry.amount]);
        byTransaction.set(key,{entry,timestamp});
      }
    }
    return [...byTransaction.values()].sort((a,b)=>b.timestamp-a.timestamp).map(({entry})=>entry);
  }

  function renderLedger() {
    const income = direction === "income";
    const periodKey = periodPicker.value;
    const period = periods[periodKey];
    const view = period.views[mode];
    const query = search.value.trim().toLocaleLowerCase("hu");
    const customPeriod = Boolean(periodQuery?.snapshots.length);
    const group = customPeriod ? customPeriodItems(income) : income ? (view?.income ?? period.income) : view?.expenses;
    const items = group ?? [];
    const matching = items.filter(item => `${item.category.name} ${item.label}`.toLocaleLowerCase("hu").includes(query));
    const filters = categoryFilters[direction];
    const rows = filters.size ? matching.filter(({category,partner})=>{
      const filter = filters.get(filterKey(category));
      return filter && (!filter.partners.size || filter.partners.has(partner));
    }) : matching;
    if (original) {
      summaryPill.toggleAttribute("data-custom-period",customPeriod);
      renderCategoryFilters(matching,filters,items);
    }
    transactionCount.textContent = `${format.format(rows.length)} tétel`;
    const totals = view?.totals ?? period.totals;
    const total = customPeriod || filters.size ? rows.reduce((sum,entry)=>sum+entry.amount,0)
      : mode === "budget" && !income ? budgetTotals[periodKey] : totals?.[direction];
    $("month-total").textContent = total === undefined ? "—" : money(total);
    transactionList.replaceChildren();
    if (!rows.length) transactionList.append(element("li", "empty", group ? "Nincs találat." : "Ehhez az időtávhoz még nincs tranzakciós mintaadat."));
    for (const entry of rows) {
      const row = element("li", "transaction");
      const date = new Date(Date.UTC(entry.year ?? year,(entry.month ?? 5)-1,entry.day));
      const day = element("time", "", customPeriod ? `${date.getUTCFullYear()}. ${shortDate.format(date)}` : entry.time ?? shortDate.format(date));
      day.dateTime = date.toISOString().slice(0,10) + (entry.time ? `T${entry.time}` : "");
      const mark = element(original ? "button" : "span", "transaction-mark");
      mark.style.setProperty("--tone", hybrid ? entry.category.tone : entry.tone ?? entry.category.tone);
      mark.append(icon(entry.icon ?? entry.category.icon));
      if (original) {
        mark.type = "button";
        mark.setAttribute("aria-label",`${entry.category.name} szűrő`);
        mark.setAttribute("aria-pressed",String(filters.has(filterKey(entry.category))));
        mark.setAttribute("aria-controls","merleg-transactions");
        mark.addEventListener("click",()=>toggleCategoryFilter(entry.category));
      }
      const copy = element("span", "transaction-text");
      copy.append(element("strong", "", entry.category.name), element("small", "", entry.label));
      const amount = element("strong", income ? "transaction-amount positive" : "transaction-amount", `${income ? "+" : "−"}${money(entry.amount)}`);
      row.append(day, mark, copy, amount);
      transactionList.append(row);
    }
  }

  const tabs = [...document.querySelectorAll("[data-ledger]")];
  function selectDirection(next) {
    direction = next;
    if (filterOptionsView === "quick") filterOptionsView = null;
    partnerCategoryKey = null;
    for (const tab of tabs) tab.setAttribute("aria-pressed",String(tab.dataset.ledger === direction));
  }

  for (const button of tabs) button.addEventListener("click", () => {
    selectDirection(button.dataset.ledger);
    renderLedger();
  });
  openSearch.addEventListener("click", () => {
    search.hidden = !search.hidden;
    openSearch.setAttribute("aria-expanded", String(!search.hidden));
    if (!search.hidden) search.focus();
    else {
      search.value = "";
      renderLedger();
    }
  });
  search.addEventListener("input", renderLedger);
  const modes = [...document.querySelectorAll("[role=tab][data-mode]")];
  const headlineModeSwitch = original || requestedLayout === "headline-icon";
  const compactMode = hybrid || headlineModeSwitch || requestedLayout === "brand-icon";
  const compactSwitch = $("compact-mode-switch");
  $("merleg").dataset.preset = design?.id ?? "original";
  if (requestedLayout !== "original" && layoutDesigns.find(requestedLayout)) $("merleg").dataset.layout = requestedLayout;
  if (hybrid || !$("merleg").hasAttribute("data-layout")) {
    document.querySelector(".summary-pill").before(document.querySelector(".ledger-tabs"));
  }
  if (!$("merleg").hasAttribute("data-layout")) {
    const ledger = document.querySelector(".ledger");
    const boundary = original ? transactionCount : document.querySelector(".ledger-heading");
    const observer = new ResizeObserver(() => {
      const bottom = original && !search.hidden
        ? search.getBoundingClientRect().bottom + parseFloat(getComputedStyle(search).marginBottom)
        : boundary.getBoundingClientRect().bottom;
      const height = bottom - ledger.getBoundingClientRect().top;
      $("merleg").style.setProperty("--ledger-preview-height", `${height}px`);
    });
    observer.observe(ledger);
    observer.observe(boundary);
    if (original) observer.observe(search);
  }
  if ([...periodPicker.options].some(option => option.value === previewParams.get("period"))) {
    periodPicker.value = previewParams.get("period");
  }
  if (hybrid) {
    $("merleg").dataset.skin = "hybrid";
    const header = document.querySelector(".top");
    layoutDesigns.mountHeaderColor(header, $("headline-indicator"), document.querySelector(".headline"));
    document.querySelector(".settings-icon").hidden = true;
    $("merleg-mode").setAttribute("role", "region");
    if (separatePanels) {
      const headingRow = document.querySelector(".ledger-heading");
      header.before(header.querySelector(".app-bar"));
      header.append($("merleg-toggle"));
      const logCard = element("div", "ledger-log-card");
      headingRow.before(logCard);
      logCard.append(headingRow, search, $("merleg-transactions"));
    }
  }
  if (compactMode) {
    modes[0].parentElement.hidden = true;
    compactSwitch.hidden = false;
    if (headlineModeSwitch) document.querySelector(".headline").append(compactSwitch);
    if (original) $("merleg-mode").setAttribute("role","region");
  }
  const panels = [...document.querySelectorAll("[data-mode-details]")];
  const activePanel = () => panels.find(panel => panel.dataset.modeDetails === mode && panel.dataset.periodDetails.split(" ").includes(periodPicker.value));

  function renderHeadline() {
    const period = periodPicker.value;
    const range = periods[period];
    const view = range.views[mode];
    let amount = view.amount;
    let caption = view.caption ?? "Mintaérték";
    let indicator;
    if (mode === "mind") {
      const {score} = view;
      amount = `${score} / 100`;
      indicator = {value:score,color:dayColor(score),label:"Mind-pontszám",text:`${score} pont a 100-ból`};
    } else if (mode === "balance") {
      const {income,expense} = view.totals ?? range.totals;
      if (income > 0) {
        const value = Math.max(0,Math.round(100*(income-expense)/income));
        const text = `${value}% megtartva`;
        indicator = {value,color:"var(--green)",label:"A bevételből megtartott hányad",text};
        caption = view.caption ?? text;
      }
    } else {
      amount = money(budgetTotals[period]);
      const spent = demo.renderLimitTrack($("merleg-limit-track"),[...currentAllocations().values()]);
      caption = `${demo.spendShare(spent)} elköltve`;
      indicator = {value:spent,label:"Elköltött keret",text:caption};
    }

    if (hybrid) $("merleg").style.setProperty("--header-tone",{budget:selected.tone,mind:"#12b69b",balance:"#3b9df5"}[mode]);
    $("mode-title").textContent = view.title ?? `${range.title} ${metricNames[mode]}`;
    $("mode-amount").textContent = amount;
    $("category-caption").textContent = caption;
    const meter = $("headline-indicator");
    meter.hidden = !indicator;
    if (indicator) {
      meter.setAttribute("aria-label",indicator.label);
      meter.setAttribute("aria-valuenow",indicator.value);
      meter.setAttribute("aria-valuetext",indicator.text);
      if (mode !== "budget") demo.renderProgressTrack($("merleg-limit-track"),[
        {value:indicator.value,color:indicator.color,opacity:1}
      ]);
    }
  }

  function renderView() {
    chartTips.hide();
    const period = periodPicker.value;
    const monthly = period === "month";
    const panel = activePanel();
    $("merleg").dataset.period = period;
    for (const candidate of panels) candidate.hidden = candidate !== panel;
    $("budget-categories").hidden = mode !== "budget";
    $("period-empty").hidden = Boolean(panel);
    const dailyMind = period === "day" && mode === "mind";
    const daily = period === "day";
    const day = dailyMind ? mindDay : 15;
    $("summary-date").hidden = !(monthly || daily || period === "year");
    $("mind-day-back").hidden = !dailyMind;
    $("mind-day-next").hidden = !dailyMind;
    $("summary-date-month").hidden = !(monthly || daily);
    $("summary-date-month").textContent = daily ? `MÁJ. ${day}.` : "MÁJ";
    $("summary-date-year").textContent = year;
    $("summary-date").setAttribute("aria-label",daily ? dayFormat.format(new Date(Date.UTC(year,4,day))) : monthly ? `${year}. május` : String(year));
    if (mode === "budget") renderBudgetPeriod();
    else renderHeadline();
    renderMindScale(dailyMind);
    if (mode === "mind") renderMindVariant(period);
    if (mode === "balance" && monthly) drawMonthlyBalanceChart();
    if (mode === "balance" && (period === "year" || period === "sum")) {
      setAnnualSummaryPeriod(period);
      drawBalancePeriod(period);
    }
    renderLedger();
  }

  function selectMode(next) {
    mode = next;
    document.title = `Mérleg · ${$(mode+"-tab").textContent}`;
    $("merleg").dataset.mode = mode;
    $("merleg-mode").setAttribute("aria-labelledby", compactMode ? "mode-title" : `${mode}-tab`);
    for (const button of modes) {
      const active = button.dataset.mode === mode;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    }
    if (compactMode) {
      const activeIndex = modes.findIndex(button => button.dataset.mode === mode);
      compactSwitch.querySelector("use").setAttribute("href",`#mode-${mode}`);
      compactSwitch.querySelectorAll(".compact-mode-dots i").forEach((dot,index) => {
        dot.classList.toggle("active",index === activeIndex);
      });
      compactSwitch.setAttribute("aria-label",`${modes[activeIndex].textContent} mód. Koppints vagy húzd oldalra a váltáshoz.`);
    }
    renderView();
  }
  periodPicker.addEventListener("change", renderView);
  for (const [direction,offset] of [["back",-1],["next",1]]) {
    $(`mind-day-${direction}`).addEventListener("click", () => selectMindDay(mindDay+offset));
  }
  for (const period of Object.keys(alternateMind)) {
    const toggle = () => {
      alternateMind[period] = !alternateMind[period];
      renderView();
    };
    $(`mind-${period}-switch`).addEventListener("click", toggle);
  }
  function stepBalanceChart(offset) {
    const period = periodPicker.value;
    const length = balanceCharts[period].length;
    balanceChartPage[period] = (balanceChartPage[period]+offset+length)%length;
    drawBalancePeriod(period);
  }
  const setNextAnnualChart = mountBalanceChartSwitch($("balance-year-switch"),$("balance-year-chart-dots"),stepBalanceChart);
  $("balance-year-average").addEventListener("click",()=>{
    const period = periodPicker.value;
    balanceAverageVisible[period] = !balanceAverageVisible[period];
    drawBalancePeriod(period);
  });
  new ResizeObserver(() => {
    const period = periodPicker.value;
    if (mode === "balance" && (period === "year" || period === "sum") && $("balance-year-bars").clientHeight >= 100) drawBalancePeriod(period);
  }).observe(balanceYearFrame);
  const mindPlotObserver = new ResizeObserver(entries => {
    if (mode !== "mind") return;
    const period = periodPicker.value;
    for (const {target,contentRect} of entries) {
      if (contentRect.height < 100) continue;
      if (period === "day" && target.id === "mind-day-bars") drawMindHours();
      if (period === "month" && target.id === "mind-month-bars") drawMindMonth();
    }
  });
  for (const id of ["mind-day-bars","mind-month-bars"]) mindPlotObserver.observe($(id));
  modes.forEach((button,index) => {
    button.addEventListener("click", () => selectMode(button.dataset.mode));
    button.addEventListener("keydown", event => {
      const offset = {ArrowLeft:-1,ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      const next = modes[(index + offset + modes.length) % modes.length];
      selectMode(next.dataset.mode);
      next.focus();
    });
  });
  if (compactMode) {
    const changeMode = offset => {
      const index = modes.findIndex(button => button.dataset.mode === mode);
      const next = modes[(index+offset+modes.length)%modes.length];
      selectMode(next.dataset.mode);
    };
    let pointer;
    let pointerHandled = false;
    compactSwitch.addEventListener("pointerdown",event => {
      if (event.button !== 0 || !event.isPrimary) return;
      pointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
      pointerHandled = false;
      compactSwitch.setPointerCapture(event.pointerId);
    });
    compactSwitch.addEventListener("pointerup",event => {
      if (pointer?.id !== event.pointerId) return;
      const deltaX = event.clientX-pointer.x;
      const deltaY = event.clientY-pointer.y;
      pointer = undefined;
      pointerHandled = true;
      if (Math.abs(deltaX) >= 20 && Math.abs(deltaX) > Math.abs(deltaY)*1.3) {
        changeMode(deltaX < 0 ? 1 : -1);
      } else if (Math.hypot(deltaX,deltaY) < 10) {
        changeMode(1);
      }
    });
    compactSwitch.addEventListener("lostpointercapture",() => { pointer = undefined; });
    compactSwitch.addEventListener("click",event => {
      if (!pointerHandled || event.detail === 0) changeMode(1);
      pointerHandled = false;
    });
    compactSwitch.addEventListener("keydown",event => {
      const offset = {ArrowLeft:-1,ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      changeMode(offset);
    });
  }
  const handle = $("merleg-toggle");
  function updateSnapshotToggle() {
    const visible = !expanded && !periodFolders.tray.hidden;
    const label = visible ? "Snapshotmappák elrejtése" : "Snapshotmappák megjelenítése";
    toggleSnapshots.setAttribute("aria-expanded",String(visible));
    toggleSnapshots.setAttribute("aria-label",label);
    toggleSnapshots.title = label;
    periodFolders.overflowTray.hidden = periodFolders.tray.hidden;
  }

  if (original) {
    toggleSnapshots.hidden = false;
    toggleSnapshots.addEventListener("click",()=>{
      periodFolders.tray.hidden = !expanded && !periodFolders.tray.hidden;
      if (expanded) handle.click();
      else updateSnapshotToggle();
    });
  }
  if (previewParams.get("collapsed") === "1") handle.setAttribute("aria-expanded","false");
  window.mountBudgetDisclosure(handle, $("merleg-expanded"), value => {
    expanded = value;
    chartTips.hide();
    if (original) {
      const filterControls = [filterBar,filterOptions,periodFolders.tray];
      if (value && filterControls.some(control=>control.contains(document.activeElement))) {
        handle.focus({preventScroll:true});
      }
      for (const control of filterControls) control.inert = value;
      updateSnapshotToggle();
    }
    renderLedger();
  });
  $("nav-analysis").addEventListener("click", () => {
    if (!expanded) handle.click();
  });
  drawMindDay();
  drawMindCards();
  drawMindMatrix();
  dailyBalance.mount(money,mountBalanceChartSwitch);
  const monthlyTotals = periods.month.totals;
  const historyTotals = periods.sum.views.balance.totals;
  const historyYears = balanceHistory.length;
  const historyMonths = sum(balanceHistory.map(({monthlyNet})=>monthlyNet?.length ?? monthNames.length));
  $("balance-month-income").textContent = money(monthlyTotals.income);
  $("balance-month-expense").textContent = money(monthlyTotals.expense);
  $("balance-month-net").textContent = signedMoney(monthlyTotals.income-monthlyTotals.expense);
  mountBalanceSummary("month",{
    month:{
      totals:monthlyTotals, comparison:{label:"Az összes hónap átlagához képest",totals:historyTotals,count:historyMonths}, average:"Napi átlag",
      divisor:monthlyDailyResults.length, unit:"nap", results:monthlyDailyResults
    }
  });
  const setAnnualSummaryPeriod = mountBalanceSummary("year",{
    year:{
      totals:periods.year.views.balance.totals,
      comparison:{label:"Az összes év átlagához képest",totals:historyTotals,count:historyYears}, average:"Havi átlag",
      divisor:annualIncome.length, unit:"hó", results:sampleAnnualDailyResults()
    },
    sum:{
      totals:historyTotals, average:"Éves átlag",
      comparison:{label:"Évek összehasonlítása",years:balanceHistory},
      divisor:historyYears, unit:"év", extremes:"Szélső évek", resultUnit:"év",
      results:balanceHistory.map(({year,net})=>({label:String(year),value:net}))
    }
  });
  mountMonthlyBalanceChart();
  const initialMode = modes.find(button => button.dataset.mode === previewParams.get("mode"));
  selectMode(initialMode ? initialMode.dataset.mode : mode);
})();
