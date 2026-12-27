(() => {
  'use strict';
  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d', { alpha: false });
  const menu = document.getElementById('menuScreen');
  const game = document.getElementById('gameScreen');
  const routes = [
    { from:'Dhaka', to:'Cumilla', place:'Comilla bypass', km:97, icon:'⌁', scene:'highway', line:'DHAKA — CUMILLA' },
    { from:'Cumilla', to:'Feni', place:'Feni town entrance', km:58, icon:'⌁', scene:'rural', line:'CUMILLA — FENI' },
    { from:'Feni', to:'Chattogram', place:'Sitakunda foothills', km:91, icon:'⌁', scene:'coastal', line:'FENI — CHATTOGRAM' },
    { from:'Dhaka', to:'Sylhet', place:'Brahmanbaria road', km:239, icon:'◈', scene:'green', line:'DHAKA — SYLHET' },
    { from:'Dhaka', to:"Cox's Bazar", place:'Chattogram coastal road', km:393, icon:'✧', scene:'coastal', line:'DHAKA — COX’S BAZAR' }
  ];
  const buses = ['Royal Intercity · AC','Hino RM2 · Executive','Scania Touring · Deluxe','Volvo B11R · Premium','Leyland Navigator · Classic'];
  let selectedRoute = 0, selectedBus = 0, cameraMode = 0, voiceEnabled = true, voiceVolume = 0.82;
  let running = false, paused = false, lastTime = 0, speed = 0, gear = 'D', distance = 0, fuel = 86, steer = 0, worldTime = 0, cameraNames = ['COCKPIT','REAR VIEW','FRONT VIEW','LEFT SIDE'];
  const keys = new Set();
  let audioBusy = false, lastTrafficCall = 0, toastUntil = 0;
  const $ = id => document.getElementById(id);
  const routeList = $('routeList');

  routes.forEach((r, i) => {
    const button = document.createElement('button');
    button.className = 'route-option' + (i === selectedRoute ? ' selected' : '');
    button.innerHTML = `<span class="route-symbol">${r.icon}</span><span class="route-names"><strong>${r.from} <span style="color:#c7ad70">→</span> ${r.to}</strong><small>${i === 0 ? 'Central highway · Rural plains' : i === 1 ? 'Village roads · Highway bazaar' : i === 2 ? 'Coastal approach · Hill country' : i === 3 ? 'Green countryside · River crossings' : 'Long-haul highway · Coastal scenery'}</small></span><span class="route-length">${r.km} KM</span>`;
    button.addEventListener('click', () => { selectedRoute = i; document.querySelectorAll('.route-option').forEach((b,j) => b.classList.toggle('selected',j===i)); });
    routeList.appendChild(button);
  });
  $('busChange').addEventListener('click', () => { selectedBus=(selectedBus+1)%buses.length; $('busName').textContent=buses[selectedBus]; });

  let width=0,height=0,dpr=1;
  function resize(){ dpr=Math.min(window.devicePixelRatio||1,1.7); width=window.innerWidth;height=window.innerHeight;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.width=width+'px';canvas.style.height=height+'px';ctx.setTransform(dpr,0,0,dpr,0,0); }
  window.addEventListener('resize',resize); resize();
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
  function line(x1,y1,x2,y2,color,w=1){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}

  function drawSky(w,h,horizon){
    const sky=ctx.createLinearGradient(0,0,0,horizon+50);sky.addColorStop(0,'#647d82');sky.addColorStop(.48,'#afc2b0');sky.addColorStop(1,'#e0cda2');ctx.fillStyle=sky;ctx.fillRect(0,0,w,horizon+20);
    const sunX=w*(.73+Math.sin(worldTime*.012)*.035),sunY=horizon*.34;
    const glow=ctx.createRadialGradient(sunX,sunY,4,sunX,sunY,w*.22);glow.addColorStop(0,'rgba(255,235,182,.62)');glow.addColorStop(.22,'rgba(255,229,176,.2)');glow.addColorStop(1,'rgba(255,229,176,0)');ctx.fillStyle=glow;ctx.fillRect(sunX-w*.22,sunY-w*.22,w*.44,w*.44);
    ctx.fillStyle='rgba(255,239,199,.87)';ctx.beginPath();ctx.arc(sunX,sunY,Math.max(10,w*.013),0,Math.PI*2);ctx.fill();
    // Soft monsoon clouds with layered translucent lobes.
    for(let i=0;i<7;i++){const x=((i*.213*w-worldTime*(2+i%3)+w*1.3)%(w*1.3))-w*.1,y=horizon*(.16+hash(i)*.35),s=.45+hash(i+9)*.7;ctx.fillStyle=`rgba(246,244,221,${.10+hash(i+3)*.13})`;ctx.beginPath();ctx.ellipse(x,y,42*s,9*s,0,0,Math.PI*2);ctx.ellipse(x+20*s,y-5*s,27*s,12*s,0,0,Math.PI*2);ctx.ellipse(x+43*s,y,35*s,8*s,0,0,Math.PI*2);ctx.fill();}
    // Distant tree-line and low Bangladesh floodplain.
    ctx.fillStyle='#748874';ctx.beginPath();ctx.moveTo(0,horizon*.83);for(let x=0;x<=w;x+=8){let n=hash(Math.floor(x/8)+Math.floor(worldTime*.015))*10;ctx.lineTo(x,horizon*.82-n);}ctx.lineTo(w,horizon+14);ctx.lineTo(0,horizon+14);ctx.fill();
    const land=ctx.createLinearGradient(0,horizon,0,h);land.addColorStop(0,'#789264');land.addColorStop(.22,'#638052');land.addColorStop(.52,'#596d44');land.addColorStop(1,'#565d3f');ctx.fillStyle=land;ctx.fillRect(0,horizon,w,h-horizon);
    // Distant paddy plots, dark green irrigation lines.
    for(let i=0;i<12;i++){let y=horizon+24+i*i*2.1;ctx.strokeStyle=`rgba(210,211,151,${.06+i*.006})`;ctx.lineWidth=1+i*.15;ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(w*.3,y-8,w*.62,y+12,w,y-4);ctx.stroke();}
  }
  function roadCurve(t){const d=distance*.022;return Math.sin(d+t*2.7)*width*.035*(t*t)+Math.sin(d*.47+t*6)*width*.009*t;}
  function yAt(t,horizon){return horizon+(height-horizon)*Math.pow(t,1.47);}
  function centerAt(t){return width*.5+roadCurve(t)-steer*width*.12*t*t;}
  function drawRoad(w,h,horizon){
    // Broad shoulder and road surface perspective trapezoids.
    const samples=42,leftEdge=[],rightEdge=[];for(let i=0;i<=samples;i++){const t=i/samples,half=w*(.018+t*.47),c=centerAt(t),y=yAt(t,horizon);leftEdge.push([c-half,y]);rightEdge.push([c+half,y]);}
    ctx.beginPath();ctx.moveTo(leftEdge[0][0],leftEdge[0][1]);for(let i=1;i<leftEdge.length;i++)ctx.lineTo(leftEdge[i][0],leftEdge[i][1]);for(let i=rightEdge.length-1;i>=0;i--)ctx.lineTo(rightEdge[i][0],rightEdge[i][1]);ctx.closePath();
    const asphalt=ctx.createLinearGradient(0,horizon,0,h);asphalt.addColorStop(0,'#77796b');asphalt.addColorStop(.35,'#595b53');asphalt.addColorStop(1,'#42433f');ctx.fillStyle=asphalt;ctx.fill();
    // Sandy shoulders, tar seams and uneven road edges.
    for(const side of [-1,1]){ctx.beginPath();for(let i=0;i<=samples;i++){const t=i/samples,c=centerAt(t),half=w*(.018+t*.47),x=c+side*(half+w*(.006+t*.027));if(i===0)ctx.moveTo(x,yAt(t,horizon));else ctx.lineTo(x,yAt(t,horizon));}for(let i=samples;i>=0;i--){const t=i/samples,c=centerAt(t),half=w*(.018+t*.47),x=c+side*(half-w*(.003+t*.009));ctx.lineTo(x,yAt(t,horizon));}ctx.closePath();ctx.fillStyle='#a89670';ctx.fill();}
    // Edge lines and a dashed center line with perspective.
    for(const side of [-1,1]){ctx.beginPath();for(let i=0;i<=samples;i++){const t=i/samples,x=centerAt(t)+side*w*(.018+t*.47);if(i===0)ctx.moveTo(x,yAt(t,horizon));else ctx.lineTo(x,yAt(t,horizon));}ctx.strokeStyle='rgba(235,225,184,.82)';ctx.lineWidth=1+w*.002;ctx.stroke();}
    const travel=(distance*.026)%0.22;for(let n=-1;n<7;n++){let t=((n*.19+travel)%1+1)%1;if(t<.018)continue;let t2=Math.min(1,t+.075);const c=centerAt((t+t2)/2),y1=yAt(t,horizon),y2=yAt(t2,horizon),stripe=w*(.001+t*.009);ctx.fillStyle='rgba(238,222,173,.78)';ctx.beginPath();ctx.moveTo(c-stripe,y1);ctx.lineTo(c+stripe,y1);ctx.lineTo(c+stripe*1.1,y2);ctx.lineTo(c-stripe*1.1,y2);ctx.fill();}
    // Cracks, patches and shallow potholes enter view as they approach.
    for(let i=0;i<10;i++){let t=((hash(i+Math.floor(distance*.25))*.88)+.1)%1;if(t<.2)continue;const x=centerAt(t)+(hash(i+55)-.5)*w*(.02+t*.6),y=yAt(t,horizon),sz=(1+t*4)*(.6+hash(i+99));if(hash(i+37)>.47){ctx.fillStyle='rgba(28,29,27,.23)';ctx.beginPath();ctx.ellipse(x,y,sz*2.8,sz*.65,hash(i)*.25,0,Math.PI*2);ctx.fill();}else{ctx.strokeStyle='rgba(207,197,158,.18)';ctx.lineWidth=sz*.3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+sz*2,y+sz*1.6);ctx.lineTo(x+sz*3,y+sz*1.3);ctx.stroke();}}
  }
  function tree(x,y,s,seed){
    if(s<1)return;const leaf=['#344c35','#405b3d','#506b45','#65764a'][Math.floor(hash(seed)*4)];
    ctx.fillStyle='rgba(29,34,23,.2)';ctx.beginPath();ctx.ellipse(x+s*.05,y,s*.45,s*.11,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#514b37';ctx.beginPath();ctx.moveTo(x-s*.08,y);ctx.lineTo(x-s*.035,y-s*.7);ctx.lineTo(x+s*.035,y-s*.7);ctx.lineTo(x+s*.12,y);ctx.fill();
    ctx.fillStyle=leaf;ctx.beginPath();ctx.arc(x,y-s*.8,s*.31,0,Math.PI*2);ctx.arc(x-s*.22,y-s*.66,s*.25,0,Math.PI*2);ctx.arc(x+s*.23,y-s*.68,s*.24,0,Math.PI*2);ctx.arc(x+s*.01,y-s*1.02,s*.24,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(199,204,142,.12)';ctx.beginPath();ctx.arc(x-s*.1,y-s*.95,s*.14,0,Math.PI*2);ctx.fill();
  }
  function house(x,y,s,seed){
    const colors=['#d1b68a','#c6c0a5','#af9976','#d5c8a5'];const body=colors[Math.floor(hash(seed)*colors.length)];
    ctx.fillStyle='rgba(27,31,23,.22)';ctx.fillRect(x-s*.58,y-s*.03,s*1.35,s*.12);
    ctx.fillStyle='#61513c';ctx.beginPath();ctx.moveTo(x-s*.58,y-s*.45);ctx.lineTo(x+s*.05,y-s*.86);ctx.lineTo(x+s*.65,y-s*.47);ctx.lineTo(x+s*.53,y-s*.41);ctx.lineTo(x-s*.48,y-s*.37);ctx.fill();
    ctx.fillStyle=body;ctx.fillRect(x-s*.46,y-s*.47,s*.98,s*.48);
    ctx.fillStyle='#4a4637';ctx.fillRect(x-s*.1,y-s*.31,s*.18,s*.31);
    ctx.fillStyle='#66716a';ctx.fillRect(x-s*.37,y-s*.38,s*.17,s*.14);ctx.fillRect(x+s*.2,y-s*.38,s*.15,s*.13);
    ctx.strokeStyle='rgba(54,54,43,.48)';ctx.lineWidth=Math.max(.5,s*.025);ctx.strokeRect(x-s*.37,y-s*.38,s*.17,s*.14);ctx.strokeRect(x+s*.2,y-s*.38,s*.15,s*.13);
    // Corrugated tin roof highlights.
    ctx.strokeStyle='rgba(219,205,164,.27)';ctx.lineWidth=Math.max(.5,s*.025);for(let i=0;i<5;i++){let xx=x-s*.45+i*s*.2;ctx.beginPath();ctx.moveTo(xx,y-s*.5);ctx.lineTo(xx+s*.43,y-s*.79);ctx.stroke();}
  }
  function roadSign(x,y,s,label){
    ctx.fillStyle='#68614b';ctx.fillRect(x-s*.035,y-s*.03,s*.07,s*.96);ctx.fillStyle='#315544';ctx.fillRect(x-s*.78,y-s*.74,s*1.58,s*.48);ctx.strokeStyle='#ddcf9f';ctx.lineWidth=Math.max(.7,s*.04);ctx.strokeRect(x-s*.78,y-s*.74,s*1.58,s*.48);ctx.fillStyle='#f1e5c4';ctx.textAlign='center';ctx.font=`${Math.max(5,s*.2)}px Arial`;ctx.fillText(label,x,y-s*.47);ctx.fillText('→',x+s*.5,y-s*.34);
  }
  function roadside(w,h,horizon){
    const seg=Math.floor(distance*.14);
    for(let i=0;i<21;i++){
      const seed=seg+i, t=.04+((i*.087+(distance*.018)%1)%1)*.94;if(t<.025)continue;
      const side=hash(seed+4)>.5?1:-1,x=centerAt(t)+side*w*(.045+t*(.54+hash(seed)*.17)),y=yAt(t,horizon),s=(.16+t*1.05)*Math.min(w/1000,1.4);
      if(s<.22)continue;
      const type=hash(seed+31);
      if(type<.60)tree(x,y,s* (type<.17?1.65:1),seed);
      else if(type<.77)house(x,y,s*1.12,seed);
      else if(type<.84)roadSign(x,y,s*1.1, routes[selectedRoute].to.toUpperCase());
      else if(type<.89){ // roadside tea stall with tin canopy
        ctx.fillStyle='#806d4c';ctx.fillRect(x-s*.42,y-s*.45,s*.86,s*.4);ctx.fillStyle='#a74230';ctx.fillRect(x-s*.52,y-s*.55,s*1.08,s*.12);ctx.fillStyle='#372e23';ctx.fillRect(x-s*.35,y-s*.27,s*.68,s*.22);ctx.fillStyle='#d9bc7a';ctx.fillRect(x-s*.2,y-s*.38,s*.13,s*.08);ctx.fillRect(x+s*.06,y-s*.38,s*.13,s*.08);
      }
    }
  }
  function distantTraffic(w,h,horizon){
    const t=((distance*.013)%1);for(let j=0;j<3;j++){let d=((j*.36+t)%1);if(d<.07)continue;const y=yAt(d,horizon),x=centerAt(d)+(j%2?1:-1)*w*(.014+d*.19),s=(.018+d*.04)*Math.min(w,1200);if(s<3)continue;
      ctx.fillStyle='rgba(20,22,19,.26)';ctx.beginPath();ctx.ellipse(x,y,s*1.25,s*.25,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=j%2?'#b9b3a0':'#7e4f3d';ctx.beginPath();ctx.moveTo(x-s,y);ctx.lineTo(x-s*.78,y-s*.53);ctx.lineTo(x+s*.65,y-s*.55);ctx.lineTo(x+s,y);ctx.fill();ctx.fillStyle='#53635d';ctx.fillRect(x-s*.55,y-s*.48,s*1.05,s*.24);ctx.fillStyle='#d9c17b';ctx.fillRect(x-s*.83,y-s*.14,s*.16,s*.06);ctx.fillRect(x+s*.67,y-s*.14,s*.16,s*.06);
    }
  }
  function roadsidePeople(w,h,horizon){
    // Tiny, grounded silhouettes bring scale and life to village markets.
    const seed=Math.floor(distance*.055);for(let i=0;i<4;i++){const d=((hash(seed+i+77)*.84+((distance*.008+i*.27)%1))%1);if(d<.55)continue;const side=hash(seed+i+91)>.5?1:-1,x=centerAt(d)+side*w*(.06+d*.52),y=yAt(d,horizon),s=(2+d*13)*Math.min(w/900,1.2);ctx.strokeStyle='#272e27';ctx.lineWidth=Math.max(1,s*.17);ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x,y-s*.34);ctx.moveTo(x,y-s*.66);ctx.lineTo(x-s*.26,y-s*.42);ctx.moveTo(x,y-s*.66);ctx.lineTo(x+s*.28,y-s*.44);ctx.moveTo(x,y-s*.34);ctx.lineTo(x-s*.2,y);ctx.moveTo(x,y-s*.34);ctx.lineTo(x+s*.22,y);ctx.stroke();ctx.fillStyle=hash(i+seed+4)>.5?'#a95c42':'#d1bb83';ctx.beginPath();ctx.arc(x,y-s*1.12,s*.19,0,Math.PI*2);ctx.fill();}
  }
  function drawCockpit(w,h){
    const top=h*.745;const dash=ctx.createLinearGradient(0,top,0,h);dash.addColorStop(0,'#343b34');dash.addColorStop(.24,'#1f2822');dash.addColorStop(1,'#111813');ctx.fillStyle=dash;ctx.beginPath();ctx.moveTo(0,top+h*.02);ctx.quadraticCurveTo(w*.5,top-h*.11,w,top+h*.02);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();
    // Interior windshield pillars and weather seals.
    const pillar=ctx.createLinearGradient(0,0,30,0);pillar.addColorStop(0,'#17201a');pillar.addColorStop(.55,'#445044');pillar.addColorStop(1,'#131a15');ctx.fillStyle=pillar;ctx.beginPath();ctx.moveTo(0,h*.13);ctx.lineTo(w*.045,h*.12);ctx.lineTo(w*.16,top+h*.04);ctx.lineTo(0,top+h*.11);ctx.fill();ctx.beginPath();ctx.moveTo(w,h*.13);ctx.lineTo(w*.955,h*.12);ctx.lineTo(w*.84,top+h*.04);ctx.lineTo(w,top+h*.11);ctx.fill();
    // Deep padded dashboard with stitched upper edge.
    ctx.strokeStyle='rgba(182,186,155,.31)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,top+h*.075);ctx.quadraticCurveTo(w*.5,top-h*.025,w,top+h*.075);ctx.stroke();
    // Instrument binnacle and glowing analogue gauges.
    ctx.fillStyle='#151d19';ctx.beginPath();ctx.roundRect(w*.37,top+h*.13,w*.26,h*.14,9);ctx.fill();ctx.strokeStyle='#657064';ctx.lineWidth=1;ctx.stroke();
    for(let i=0;i<3;i++){let x=w*(.412+i*.088),y=top+h*.2;ctx.fillStyle='#080c0a';ctx.beginPath();ctx.arc(x,y,h*.035,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#a9a27f';ctx.lineWidth=1.5;ctx.stroke();ctx.strokeStyle='#e0bc69';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(-2+i*.7)*h*.022,y+Math.sin(-2+i*.7)*h*.022);ctx.stroke();}
    // Steering wheel, perspective foreshortened.
    ctx.strokeStyle='#161b17';ctx.lineWidth=Math.max(8,w*.009);ctx.beginPath();ctx.ellipse(w*.5,top+h*.19,w*.087,h*.073,-.08,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#596158';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(w*.5,top+h*.19,w*.082,h*.067,-.08,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#242a24';ctx.lineWidth=Math.max(4,w*.005);for(const a of [0,2.1,4.2]){ctx.beginPath();ctx.moveTo(w*.5,top+h*.19);ctx.lineTo(w*.5+Math.cos(a)*w*.079,top+h*.19+Math.sin(a)*h*.062);ctx.stroke();}ctx.fillStyle='#ba9d5e';ctx.beginPath();ctx.arc(w*.5,top+h*.19,h*.019,0,Math.PI*2);ctx.fill();ctx.fillStyle='#243024';ctx.font=`bold ${Math.max(8,h*.013)}px Arial`;ctx.textAlign='center';ctx.fillText('R',w*.5,top+h*.195);
    // Right-hand ticket console, switches and gear lever.
    ctx.fillStyle='#242d25';ctx.beginPath();ctx.roundRect(w*.68,top+h*.105,w*.12,h*.14,5);ctx.fill();ctx.fillStyle='#d8c99e';ctx.font=`${Math.max(7,h*.009)}px Arial`;ctx.fillText('ROYAL',w*.74,top+h*.135);for(let i=0;i<4;i++){ctx.fillStyle=['#cb6044','#d4b866','#658a65','#84928c'][i];ctx.beginPath();ctx.arc(w*(.704+i*.024),top+h*.17,3,0,Math.PI*2);ctx.fill();}
    ctx.strokeStyle='#9d9b87';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(w*.64,top+h*.25);ctx.lineTo(w*.64,top+h*.19);ctx.stroke();ctx.fillStyle='#171b17';ctx.beginPath();ctx.arc(w*.64,top+h*.18,5,0,Math.PI*2);ctx.fill();
    // Upholstered lower dash panels.
    ctx.fillStyle='#171e19';ctx.fillRect(w*.15,h*.91,w*.7,h*.09);ctx.strokeStyle='rgba(190,185,151,.16)';ctx.beginPath();ctx.moveTo(w*.2,h*.92);ctx.lineTo(w*.8,h*.92);ctx.stroke();
  }
  function drawExteriorCamera(w,h,mode){
    // A coach silhouette, shaded panels, glass, trim, grille, wheels and lamps.
    const cx=w*.5,base=h*.88,bw=Math.min(w*.42,h*.63),bh=bw*.49,x=cx-bw*.5,y=base-bh;
    ctx.fillStyle='rgba(9,12,10,.38)';ctx.beginPath();ctx.ellipse(cx,base+bh*.04,bw*.62,bh*.12,0,0,Math.PI*2);ctx.fill();
    const body=ctx.createLinearGradient(x,y,x+bw,y+bh);body.addColorStop(0,'#d9c27e');body.addColorStop(.34,'#b89756');body.addColorStop(.72,'#816746');body.addColorStop(1,'#3c3d32');
    if(mode===1){ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(x+bw*.22,y);ctx.lineTo(x+bw*.82,y);ctx.lineTo(x+bw*.96,y+bh*.77);ctx.lineTo(x+bw*.07,y+bh*.77);ctx.lineTo(x+bw*.04,y+bh*.22);ctx.closePath();ctx.fill();for(let i=0;i<6;i++){let wx=x+bw*(.2+i*.105);ctx.fillStyle='#273a38';ctx.fillRect(wx,y+bh*.1,bw*.085,bh*.28);ctx.strokeStyle='rgba(236,218,163,.4)';ctx.strokeRect(wx,y+bh*.1,bw*.085,bh*.28);}ctx.fillStyle='#272b26';ctx.fillRect(x+bw*.03,y+bh*.76,bw*.94,bh*.11);for(let j=0;j<8;j++){ctx.strokeStyle='rgba(202,191,155,.35)';ctx.beginPath();ctx.moveTo(x+bw*.12,y+bh*(.79+j*.01));ctx.lineTo(x+bw*.86,y+bh*(.79+j*.01));ctx.stroke();}ctx.fillStyle='#e5d7ac';ctx.font=`bold ${bh*.1}px Georgia`;ctx.textAlign='center';ctx.fillText('ROYAL  •  BD',cx,y+bh*.58);ctx.fillStyle='#171c18';for(const wheel of [.24,.76]){ctx.beginPath();ctx.ellipse(x+bw*wheel,base,bw*.11,bh*.115,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#909082';ctx.lineWidth=3;ctx.stroke();}}
    else {ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(x+bw*.19,y+bh*.2);ctx.quadraticCurveTo(x+bw*.21,y,x+bw*.34,y);ctx.lineTo(x+bw*.72,y);ctx.quadraticCurveTo(x+bw*.84,y+bh*.02,x+bw*.87,y+bh*.2);ctx.lineTo(x+bw*.98,y+bh*.85);ctx.lineTo(x+bw*.02,y+bh*.85);ctx.closePath();ctx.fill();ctx.fillStyle='#263b39';ctx.beginPath();ctx.moveTo(x+bw*.29,y+bh*.06);ctx.lineTo(x+bw*.7,y+bh*.06);ctx.lineTo(x+bw*.81,y+bh*.37);ctx.lineTo(x+bw*.19,y+bh*.37);ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(228,218,186,.44)';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#1d2420';ctx.fillRect(x+bw*.08,y+bh*.57,bw*.84,bh*.2);for(let i=0;i<7;i++){ctx.strokeStyle='#70776b';ctx.beginPath();ctx.moveTo(x+bw*(.12+i*.11),y+bh*.59);ctx.lineTo(x+bw*(.12+i*.11),y+bh*.75);ctx.stroke();}ctx.fillStyle='#f2dd99';ctx.fillRect(x+bw*.07,y+bh*.43,bw*.11,bh*.06);ctx.fillRect(x+bw*.82,y+bh*.43,bw*.11,bh*.06);ctx.fillStyle='#9d4034';ctx.fillRect(x+bw*.09,y+bh*.79,bw*.12,bh*.04);ctx.fillRect(x+bw*.79,y+bh*.79,bw*.12,bh*.04);ctx.fillStyle='#252b25';ctx.fillRect(x+bw*.39,y+bh*.63,bw*.22,bh*.12);ctx.fillStyle='#e0d4b7';ctx.font=`bold ${bh*.08}px Arial`;ctx.textAlign='center';ctx.fillText('DHAKA  •  ROYAL',cx,y+bh*.7);ctx.fillStyle='#141a16';for(const wheel of [.18,.82]){ctx.beginPath();ctx.ellipse(x+bw*wheel,base-bh*.01,bw*.09,bh*.105,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#85867a';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#444a43';ctx.beginPath();ctx.arc(x+bw*wheel,base-bh*.01,bw*.035,0,Math.PI*2);ctx.fill();}}
  }
  function drawScene(){
    const w=width,h=height;if(!w||!h)return;const horizon=h*(width<650?.31:.34);
    drawSky(w,h,horizon);drawRoad(w,h,horizon);roadside(w,h,horizon);roadsidePeople(w,h,horizon);distantTraffic(w,h,horizon);
    // Lightweight atmospheric road haze.
    const haze=ctx.createLinearGradient(0,horizon-10,0,horizon+70);haze.addColorStop(0,'rgba(230,216,173,.18)');haze.addColorStop(1,'rgba(230,216,173,0)');ctx.fillStyle=haze;ctx.fillRect(0,horizon-10,w,80);
    if(running&&cameraMode===0)drawCockpit(w,h);else if(running)drawExteriorCamera(w,h,cameraMode);
    if(running&&$('lightLabel').textContent==='ON'){ctx.fillStyle='rgba(255,223,146,.06)';ctx.beginPath();ctx.moveTo(w*.46,h*.76);ctx.lineTo(w*.18,h);ctx.lineTo(w*.82,h);ctx.closePath();ctx.fill();}
    // Filmic vignette preserves contrast while leaving the road open.
    const vign=ctx.createRadialGradient(w*.5,h*.48,h*.16,w*.5,h*.48,h*.8);vign.addColorStop(.55,'rgba(8,13,10,0)');vign.addColorStop(1,'rgba(8,12,10,.4)');ctx.fillStyle=vign;ctx.fillRect(0,0,w,h);
  }

  function setObjective(text){$('objectiveText').textContent=text;toastUntil=performance.now()+4200;$('objective').classList.remove('hidden');}
  function speak(text){
    if(!voiceEnabled||!('speechSynthesis' in window)||audioBusy)return;
    window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang='bn-BD';utterance.volume=voiceVolume;utterance.rate=.9;utterance.pitch=.92;
    const voices=window.speechSynthesis.getVoices();const bengali=voices.filter(v=>/^bn(-|_)/i.test(v.lang)||/bangla|bengali/i.test(v.name));if(bengali.length)utterance.voice=bengali[0];else utterance.lang='bn-BD';
    audioBusy=true;utterance.onend=utterance.onerror=()=>{audioBusy=false;};window.speechSynthesis.speak(utterance);
    const cap=$('caption');cap.textContent=text;cap.classList.add('show');setTimeout(()=>cap.classList.remove('show'),3800);
  }
  if('speechSynthesis'in window)window.speechSynthesis.onvoiceschanged=()=>{};
  function startDrive(){menu.classList.add('hidden');game.classList.remove('hidden');running=true;paused=false;speed=0;distance=0;fuel=86;gear='D';steer=0;cameraMode=0;worldTime=0;lastTrafficCall=0;lastTime=performance.now();$('gear').textContent=gear;$('hudRoute').textContent=routes[selectedRoute].line;$('hudDestination').textContent=routes[selectedRoute].place;$('pauseOverlay').classList.add('hidden');$('cameraLabel').textContent=cameraNames[cameraMode];setObjective(`${routes[selectedRoute].from} to ${routes[selectedRoute].to} · Have a safe journey, driver.`);speak('ঠিক আছে, গাড়ি ছাড়ছি।');if(window.innerWidth<650)$('touchControls').style.display='flex';}
  function exitDrive(){running=false;paused=false;game.classList.add('hidden');menu.classList.remove('hidden');if('speechSynthesis'in window)window.speechSynthesis.cancel();}
  function shiftGear(){gear=gear==='D'?'N':gear==='N'?'R':'D';$('gear').textContent=gear;setObjective(gear==='D'?'Drive selected. Press ↑ to accelerate.':gear==='R'?'Reverse selected.':'Neutral selected.');}
  function changeCamera(){cameraMode=(cameraMode+1)%4;$('cameraLabel').textContent=cameraNames[cameraMode];setObjective(`${cameraNames[cameraMode]} camera`);}
  function setVoice(on){voiceEnabled=on;$('voiceLabel').textContent=on?'ON':'OFF';$('soundBtn').style.color=on?'#dedccb':'#8c8e81';if(!on&&'speechSynthesis'in window)window.speechSynthesis.cancel();}
  $('driveBtn').addEventListener('click',startDrive);$('backBtn').addEventListener('click',exitDrive);$('gearBtn').addEventListener('click',shiftGear);$('cameraBtn').addEventListener('click',changeCamera);
  $('lightsBtn').addEventListener('click',()=>{const on=$('lightLabel').textContent!=='ON';$('lightLabel').textContent=on?'ON':'OFF';setObjective(on?'Headlights on.':'Headlights off.');});
  $('voiceToggle').addEventListener('click',()=>setVoice(!voiceEnabled));
  $('soundBtn').addEventListener('click',()=>{if(!voiceEnabled){voiceVolume=.82;setVoice(true);}else if(voiceVolume>.7)voiceVolume=.53;else if(voiceVolume>.4)voiceVolume=.25;else setVoice(false);$('soundBtn').title=voiceEnabled?`Voice volume ${Math.round(voiceVolume*100)}%`:'Voice muted';});
  $('pauseBtn').addEventListener('click',()=>{paused=true;$('pauseOverlay').classList.remove('hidden');});$('resumeBtn').addEventListener('click',()=>{paused=false;$('pauseOverlay').classList.add('hidden');lastTime=performance.now();});$('quitBtn').addEventListener('click',exitDrive);
  $('fullscreenBtn').addEventListener('click',()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.();else document.exitFullscreen?.();});
  $('hornBtn').addEventListener('pointerdown',()=>{if(!running)return;setObjective('A friendly wave from the Royal coach.');try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){const ac=new AC(),o=ac.createOscillator(),g=ac.createGain();o.type='sawtooth';o.frequency.setValueAtTime(390,ac.currentTime);o.frequency.setValueAtTime(325,ac.currentTime+.15);g.gain.setValueAtTime(.0001,ac.currentTime);g.gain.exponentialRampToValueAtTime(.08,ac.currentTime+.03);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.42);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+.45);}}catch(e){}});
  $('hornBtn').addEventListener('keydown',e=>e.preventDefault());
  document.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();if(e.repeat)return;keys.add(e.key);if(e.key.toLowerCase()==='g')shiftGear();if(e.key.toLowerCase()==='c')changeCamera();if(e.key.toLowerCase()==='l')$('lightsBtn').click();if(e.key.toLowerCase()==='v')setVoice(!voiceEnabled);if(e.key==='Escape'&&running){if(paused){paused=false;$('pauseOverlay').classList.add('hidden');lastTime=performance.now();}else{$('pauseBtn').click();}}});
  document.addEventListener('keyup',e=>keys.delete(e.key));window.addEventListener('blur',()=>keys.clear());
  document.querySelectorAll('[data-key]').forEach(button=>{const key=button.dataset.key;button.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(key);button.setPointerCapture(e.pointerId);});button.addEventListener('pointerup',()=>keys.delete(key));button.addEventListener('pointercancel',()=>keys.delete(key));button.addEventListener('lostpointercapture',()=>keys.delete(key));});

  function update(dt){
    worldTime+=dt*12;if(!running||paused)return;
    const forward=keys.has('ArrowUp')||keys.has('w')||keys.has('W'),brake=keys.has('ArrowDown')||keys.has('s')||keys.has('S'),left=keys.has('ArrowLeft')||keys.has('a')||keys.has('A'),right=keys.has('ArrowRight')||keys.has('d')||keys.has('D');
    const max=gear==='R'?24:105;
    if(forward&&gear==='D')speed+=22*dt;else if(forward&&gear==='R')speed-=12*dt;else if(brake)speed-=35*dt;else speed-=3.2*dt;
    speed=clamp(speed,gear==='R'?-24:0,max);if(gear!=='R'&&speed<0)speed=0;
    steer+=(right?1:0)-(left?1:0);steer=clamp(steer,-1,1);if(!left&&!right)steer*=Math.max(0,1-dt*3.2);
    if(speed>5)distance+=speed*dt/3600;fuel=Math.max(0,fuel-speed*dt*.0004);
    if(Math.abs(steer)>.84&&speed>48){speed=Math.max(20,speed-22*dt);setObjective('Easy on the wheel, driver. Slow down for the bend.');}
    const km=Math.floor(distance*100);if(km>lastTrafficCall&&km%2===0&&km>0){lastTrafficCall=km;if(Math.random()<.2){const lineText=['ওস্তাদ, বামে প্লাস্টিক!','ওস্তাদ, ডানে গাড়ি!','সামনে জ্যাম দেখা যাচ্ছে।'];speak(lineText[Math.floor(Math.random()*lineText.length)]);}}
    $('speed').textContent=Math.round(Math.abs(speed));$('distance').innerHTML=`${distance.toFixed(1)} <small>KM</small>`;$('fuel').textContent=Math.round(fuel)+'%';$('fuelBar').style.width=fuel+'%';const pct=clamp(Math.abs(speed)/120,0,1);$('speedArc').style.strokeDashoffset=(132*(1-pct)).toFixed(1);$('needle').setAttribute('transform',`rotate(${-130+pct*260} 50 51)`);
    if(performance.now()>toastUntil)$('objective').classList.add('hidden');
  }
  function frame(t){const dt=Math.min(.05,(t-lastTime)/1000||0);lastTime=t;update(dt);drawScene();requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
})();
