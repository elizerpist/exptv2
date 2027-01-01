(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const chartTips = window.fluviMerlegChartTips;
  const events = [
    {hour:9,amount:25000},
    {hour:12,amount:-12450},
    {hour:18,amount:-6000}
  ];
  const income = events[0].amount;
  const net = events.reduce((balance,event) => balance + event.amount, 0);
  const credit = "var(--daily-credit)";
  const debit = "var(--daily-debit)";
  const time = hour => `${String(hour).padStart(2,"0")}:00`;
  const compassChange = {income:12,expense:-8};
  const momentumWindows = ["Előző 30 nap","Utolsó 30 nap"].map((label,index) => ({
    label,
    levels:Array.from({length:30},(_,day) => 27 + 11*Math.sin(day*.58+index) + day*(index ? 1.65 : .55))
  }));
  const compassSummary = "Bevétel +12%, kiadás −8%. Stabil építkezés.";
  const signedPercent = value => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value)}%`;
  const changeLabel = ({income,expense}) => `Bevétel ${signedPercent(income)}\nKiadás ${signedPercent(expense)}`;

  function chart(label, height) {
    const add = (tag, attributes, value) => {
      const shape = document.createElementNS("http://www.w3.org/2000/svg",tag);
      for (const [key,setting] of Object.entries(attributes)) shape.setAttribute(key,setting);
      if (value !== undefined) shape.textContent = value;
      return shape;
    };
    const svg = add("svg",{viewBox:`0 0 382 ${height}`,class:"daily-plot",role:"img","aria-label":label});
    const draw = (tag, attributes, value, parent = svg) => parent.appendChild(add(tag,attributes,value));
    const text = (value,x,y,attributes = {}) => draw("text",{x,y,"text-anchor":"middle",...attributes},value);
    return {svg,draw,text};
  }

  function drawImpact() {
    const impact = document.createElement("span");
    impact.className = "daily-impact";
    impact.innerHTML = `
      <span class="impact-label">100 Ft bevételből megmarad <b>−4,0 százalékpont</b></span>
      <span class="impact-values">
        <span><strong>35 Ft</strong><small>Előtte</small></span>
        <span class="impact-arrow" aria-hidden="true">→</span>
        <span><strong>31 Ft</strong><small>Utána</small></span>
      </span>
      <span class="impact-scale" role="img" aria-label="100 forintból 65 forintot korábban is elköltöttél, 4 forinttal többet költesz, 31 forint marad.">
        <span class="impact-bracket">Eddig 35 Ft maradt</span>
        <span class="impact-segments"><span>65 Ft</span><span class="impact-loss"><b>−4 Ft</b></span><span>31 Ft</span></span>
      </span>
      <span class="impact-note">100 Ft bevételből 4 Ft-tal kevesebb marad.</span>`;
    const impactSteps = ["Előtte · 35 Ft maradt","Utána · 31 Ft marad"];
    impact.querySelectorAll(".impact-values > span:not(.impact-arrow)").forEach((item,index)=>chartTips.mark(item,impactSteps[index]));
    const segments = ["Korábbi kiadás · 65 Ft","Többletkiadás · 4 Ft","Megmarad · 31 Ft"];
    impact.querySelectorAll(".impact-segments > span").forEach((item,index)=>chartTips.mark(item,segments[index]));
    return impact;
  }

  function drawPath(money) {
    const signed = value => `${value < 0 ? "−" : "+"}${money(Math.abs(value))}`;
    const {svg,draw,text} = chart(`A napi pénzút 25 000 Ft bevételtől ${signed(net)} nettóig`,177);
    const baseline = 153;
    const y = value => baseline - value*(baseline-24)/income;
    for (let tick = 0; tick <= 25000; tick += 5000) {
      draw("path",{d:`M44 ${y(tick)}H378`,stroke:tick === 0 ? "#7d817c" : "#ded8d2"});
      text(tick ? `${tick / 1000} e Ft` : "0 Ft",39,y(tick)+3,{"text-anchor":"end"});
    }
    let running = 0;
    const samples = [];
    [...events,{amount:net}].forEach(({hour,amount},index) => {
      const previous = hour === undefined ? 0 : running;
      running = previous + amount;
      const x = 56 + index * 82;
      const top = y(Math.max(running,previous));
      const label = `${hour === undefined ? "Nettó" : time(hour)}\n${signed(amount)}`;
      const target = chartTips.bar(draw("rect",{x,y:top,width:52,height:Math.abs(y(running)-y(previous)),rx:3,fill:amount > 0 ? credit : debit}),label);
      samples.push({x:x+26,y:y(running),label,target});
      if (index < events.length) draw("path",{d:`M${x+52} ${y(running)}h30`,stroke:"#817a71","stroke-dasharray":"3 3"});
      text(hour === undefined ? "Nettó" : time(hour),x+26,baseline+18);
    });
    chartTips.points(svg,samples,{bounds:{left:44,right:378,top:19,bottom:baseline+8}});
    return svg;
  }

  function drawClock(money) {
    const {svg,draw,text} = chart(`Pénzóra. ${events.map(event => `${time(event.hour)} ${money(event.amount)}`).join(", ")}`,164);
    const center = [99,81];
    const radius = 62;
    const point = (hour,radius) => {
      const angle = hour * Math.PI / 12;
      return [center[0]+radius*Math.sin(angle),center[1]-radius*Math.cos(angle)];
    };
    draw("circle",{cx:center[0],cy:center[1],r:radius,fill:"#f4efe8",stroke:"#b8b2a7"});
    for (let hour=0; hour<24; hour++) {
      const length = hour%6 === 0 ? 7 : 4;
      draw("path",{d:`M${point(hour,radius-length).join(" ")}L${point(hour,radius).join(" ")}`,stroke:"#948f84"});
    }
    for (const hour of [0,6,12,18]) {
      const [x,y] = point(hour,radius+9);
      text(String(hour).padStart(2,"0"),x,y+3);
    }
    const samples = [];
    for (const [index,{hour,amount}] of events.entries()) {
      const tone = amount > 0 ? credit : debit;
      const end = point(hour,38+23*Math.abs(amount)/income);
      const label = `${time(hour)}\n${amount > 0 ? "+" : "−"}${money(Math.abs(amount))}`;
      chartTips.mark(draw("path",{d:`M${point(hour,29).join(" ")}L${end.join(" ")}`,stroke:tone,"stroke-width":7}),label);
      samples.push({x:end[0],y:end[1],label});
      const y = 50 + index*31;
      chartTips.mark(draw("circle",{cx:202,cy:y-3,r:4,fill:tone}),label);
      chartTips.mark(text(time(hour),216,y,{"text-anchor":"start"}),label);
      chartTips.mark(text(`${amount > 0 ? "+" : "−"}${money(Math.abs(amount))}`,371,y,{"text-anchor":"end","font-weight":800,
        fill:amount > 0 ? tone : "var(--daily-debit-text)"}),label);
    }
    const netLabel = `Napi nettó\n+${money(net)}`;
    chartTips.mark(draw("circle",{cx:center[0],cy:center[1],r:29,fill:"var(--paper)",stroke:"#ded8d2"}),netLabel);
    chartTips.mark(text(`+${money(net)}`,center[0],center[1]+4,{"font-weight":850,"font-size":12}),netLabel);
    samples.push({x:center[0],y:center[1],label:netLabel});
    chartTips.points(svg,samples,{axis:"nearest",bounds:{left:28,right:170,top:9,bottom:153}});
    return svg;
  }

  function drawCompass(round) {
    const {svg,draw,text} = chart(compassSummary,155);
    const x = 191, y = 77, halfWidth = round ? 63 : 111, halfHeight = round ? 55 : 53;
    const box = {x:x-halfWidth,y:y-halfHeight,width:2*halfWidth,height:2*halfHeight};
    const defs = draw("defs",{});
    const clip = draw("clipPath",{id:"daily-compass-clip"},undefined,defs);
    draw(round ? "ellipse" : "rect",round ? {cx:x,cy:y,rx:halfWidth,ry:halfHeight} : {...box,rx:8},undefined,clip);
    const field = draw("g",{"clip-path":"url(#daily-compass-clip)"});
    const quadrants = [
      {label:"Stabil építkezés",fill:"var(--compass-stable)",ink:"#006b58"},
      {label:"Növekedés",fill:"var(--compass-growth)"},
      {label:"Óvatosság",fill:"var(--compass-caution)"},
      {label:"Figyelem",fill:"var(--compass-attention)"}
    ];
    quadrants.forEach(({label,fill,ink},index) => {
      const right = index%2;
      const bottom = index >= 2;
      const tip = index === 0 ? `${label}\n${changeLabel(compassChange)}` : label;
      chartTips.mark(draw("rect",{x:right ? x : x-halfWidth,y:bottom ? y : y-halfHeight,width:halfWidth,height:halfHeight,fill},undefined,field),tip);
      const labelX = x+(right ? 1 : -1)*halfWidth/2;
      const labelY = y+(bottom ? 29 : -30);
      const style = {fill:ink ?? "var(--ink)","font-size":round ? 9 : 11,"font-weight":750};
      if (round && index === 0) {
        const stableX = x-halfWidth*.57;
        chartTips.mark(text("Stabil",stableX,y-13,style),tip);
        chartTips.mark(text("építkezés",stableX,y-3,style),tip);
      } else {
        chartTips.mark(text(label,labelX,labelY,style),tip);
      }
    });
    draw(round ? "ellipse" : "rect",round ? {cx:x,cy:y,rx:halfWidth,ry:halfHeight,fill:"none",stroke:"#a3afa5"} :
      {...box,rx:8,fill:"none",stroke:"#a3afa5"});
    draw("path",{d:`M${x-halfWidth} ${y}H${x+halfWidth} M${x} ${y-halfHeight}V${y+halfHeight}`,stroke:"#777f75"});
    text("Bevétel +",x,y-halfHeight-9,{"font-weight":750});
    text("Bevétel −",x,y+halfHeight+14);
    text("Kiadás −",x-halfWidth-7,y+4,{"text-anchor":"end"});
    text("Kiadás +",x+halfWidth+7,y+4,{"text-anchor":"start"});
    const marker = [x+halfWidth*compassChange.expense/30,y-halfHeight*compassChange.income/30];
    draw("path",{d:`M${x} ${marker[1]}H${marker[0]}V${y}`,stroke:credit,"stroke-dasharray":"2 3"});
    const currentLabel = `Stabil építkezés\n${changeLabel(compassChange)}`;
    chartTips.mark(draw("circle",{cx:marker[0],cy:marker[1],r:6,fill:credit,stroke:"white","stroke-width":2}),currentLabel);
    chartTips.points(svg,[{x:marker[0],y:marker[1],label:currentLabel}],{axis:"nearest",bounds:{left:x-halfWidth,right:x+halfWidth,top:y-halfHeight,bottom:y+halfHeight}});
    return svg;
  }

  function drawDirectionPlot(heading,history) {
    const {svg,draw,text} = chart(`${heading}. ${compassSummary}`,147);
    const x = 191, y = 72;
    const toPoint = ({expense,income}) => [x+expense*5.7,y-income*2.9];
    const marker = toPoint(compassChange);
    const currentLabel = `Aktuális pont\n${changeLabel(compassChange)}`;
    const samples = [{x:marker[0],y:marker[1],label:currentLabel}];
    draw("path",{d:`M77 ${y}H305 M${x} 22V124`,stroke:"#838f88",fill:"none"});
    draw("path",{d:"M86 42H296 M86 101H296 M134 24V119 M248 24V119",stroke:"#deded5","stroke-dasharray":"2 4",fill:"none"});
    text("Bevétel +",x,15,{"font-weight":750});
    text("Bevétel −",x,138,{fill:"#545961"});
    text("Kiadás −",17,y+4,{"text-anchor":"start",fill:"#545961"});
    text("Kiadás +",365,y+4,{"text-anchor":"end",fill:"#545961"});
    draw("path",{d:`M${marker[0]} ${y}V${marker[1]}H${x}`,stroke:credit,"stroke-dasharray":"3 3",fill:"none","stroke-opacity":.65});
    if (history) {
      const prior = [{income:-5,expense:7},{income:-1,expense:4},{income:3,expense:2},
        {income:5,expense:-4},{income:9,expense:-6}];
      const path = [...prior,compassChange].map(toPoint);
      draw("polyline",{points:path.map(point=>point.join(",")).join(" "),stroke:credit,
        "stroke-opacity":.58,"stroke-width":2.5,fill:"none",class:"daily-direction-path"});
      path.slice(0,-1).forEach(([cx,cy],index) => {
        const label = `Korábbi pont ${index+1}\n${changeLabel(prior[index])}`;
        chartTips.mark(draw("circle",{cx,cy,r:3.5,fill:credit,"fill-opacity":.25+index*.13,stroke:"var(--paper)"}),label);
        samples.push({x:cx,y:cy,label});
      });
    } else {
      const defs = draw("defs",{});
      const arrow = draw("marker",{id:"direction-arrow",viewBox:"0 0 8 8",markerWidth:5,markerHeight:5,refX:4,refY:4,orient:"auto"},undefined,defs);
      draw("path",{d:"M0 0 8 4 0 8Z",fill:credit},undefined,arrow);
      draw("path",{d:`M${x} ${y}L${marker.join(" ")}`,stroke:credit,"stroke-width":2.8,
        "marker-end":"url(#direction-arrow)",class:"daily-direction-vector"});
      draw("circle",{cx:x,cy:y,r:3,fill:"var(--paper)",stroke:"#707d73"});
    }
    chartTips.mark(draw("circle",{cx:marker[0],cy:marker[1],r:5.5,fill:credit,stroke:"var(--paper)","stroke-width":2}),currentLabel);
    chartTips.points(svg,samples,{axis:"nearest",bounds:{left:77,right:305,top:22,bottom:124}});
    return svg;
  }

  function drawDirectionAxes() {
    const {svg,draw,text} = chart(`Két tengely. ${compassSummary}`,142);
    const left = 90, right = 358, center = (left+right)/2;
    const x = value => center+value*(right-left)/40;
    const samples = [];
    draw("path",{d:`M${center} 18V117`,stroke:"#819089",fill:"none"});
    for (const [index,{label,value}] of [
      {label:"Bevétel",value:compassChange.income},{label:"Kiadás",value:compassChange.expense}
    ].entries()) {
      const y = 49+index*44;
      const end = x(value);
      const anchor = value < 0 ? "end" : "start";
      text(label,16,y+4,{"text-anchor":"start","font-weight":750});
      draw("path",{d:`M${left} ${y}H${right}`,stroke:"#dddcd4",fill:"none"});
      const tip = `${label}\n${signedPercent(value)}`;
      const target = chartTips.bar(draw("rect",{x:Math.min(center,end),y:y-4,width:Math.abs(end-center),height:8,rx:4,fill:credit,class:"daily-axis-value"}),tip);
      samples.push({x:end,y,label:tip,target});
      text(`${value < 0 ? "−" : "+"}${Math.abs(value)}%`,end+(value < 0 ? -6 : 6),y+4,
        {"text-anchor":anchor,fill:credit,"font-weight":800});
    }
    for (const [value,label] of [[-20,"−20%"],[0,"0"],[20,"+20%"]]) text(label,x(value),132,{fill:"#545961"});
    chartTips.points(svg,samples,{axis:"nearest",bounds:{left,right,top:24,bottom:117}});
    return svg;
  }

  function drawMomentum() {
    const host = $("momentum-periods");
    for (const {label,levels} of momentumWindows) {
      const period = document.createElement("div");
      period.className = "momentum-period";
      const strip = document.createElement("span");
      strip.className = "momentum-strip";
      strip.setAttribute("aria-hidden","true");
      for (const [index,level] of levels.entries()) {
        const tick = document.createElement("i");
        tick.style.height = `${level}%`;
        chartTips.mark(tick,`${label} · ${index+1}. nap\nMomentum: ${Math.round(level)}`);
        strip.append(tick);
      }
      chartTips.bind(strip,event=>{
        const bounds = strip.getBoundingClientRect();
        if (!bounds.width) return null;
        const index = Math.max(0,Math.min(levels.length-1,Math.floor((event.clientX-bounds.left)/bounds.width*levels.length)));
        return {label:strip.children[index].dataset.chartTip,x:event.clientX,y:event.clientY};
      });
      const caption = document.createElement("span");
      caption.textContent = label;
      period.append(strip,caption);
      host.append(period);
    }
  }

  function mount(money, mountChartSwitch) {
    const variants = [
      {heading:"Napi hatás",render:drawImpact},
      {heading:"A napi pénzút",render:() => drawPath(money)},
      {heading:"Pénzóra",render:() => drawClock(money)},
      {heading:"Pénzügyi iránytű · kör",render:() => drawCompass(true)},
      {heading:"Pénzügyi iránytű · mátrix",render:() => drawCompass(false)},
      {heading:"Irányvektor",render:() => drawDirectionPlot("Irányvektor",false)},
      {heading:"Két tengely",render:drawDirectionAxes},
      {heading:"Pénzügyi pálya",render:() => drawDirectionPlot("Pénzügyi pálya",true)}
    ];
    const button = $("balance-day-switch");
    const visual = $("balance-day-visual");
    let active = 0;
    drawMomentum();
    function showPage(offset) {
      active = (active+offset+variants.length)%variants.length;
      const {heading,render:draw} = variants[active];
      $("balance-day-title").textContent = heading;
      setNext(variants[(active+1)%variants.length].heading,active,variants.length);
      visual.replaceChildren(draw());
    }
    const setNext = mountChartSwitch(button,$("balance-day-chart-dots"),showPage);
    showPage(0);
  }

  window.fluviMerlegDailyBalance = {events,mount};
})();
