import{C as ne,P as V,an as xt,ao as bt,j as vt,Y as yt,_ as kt,Z as wt,V as ae,M as St,$ as Mt,G as $t,ap as At,e as It,ax as Lt,n as Tt,B as Et,a as Ge,D as Re,c as zt,ay as Ct,az as Dt,X as Je,aA as Pt,ar as Nt,aB as Fe,aC as we,aD as He}from"./700-D13WXz2E.js";let Bt=1.5,Gt=4,Se=1;const Me=.5;let $e=.008;class Rt{constructor(t,r=Math.random){this.data=t,this.random=r;const n=this.n=t.areas.length;this.S=Float64Array.from(t.areas,o=>o.pop),this.E=new Float64Array(n),this.I=new Float64Array(n),this.R=new Float64Array(n),this.reachedAt=new Float64Array(n).fill(-1),this.reachedFrom=new Int32Array(n).fill(-1),this.linkCarried=new Float64Array(t.links.length).fill(-1),this.pressure=new Float64Array(n),this.nb=t.areas.map(()=>[]),t.links.forEach(([o,a,s],i)=>{this.nb[o].push([a,s,i]),this.nb[a].push([o,s,i])})}n;S;E;I;R;hours=0;reachedAt;reachedFrom;linkCarried;reached=[];started=!1;nb;pressure;get day(){return this.hours/24}pop(t){return this.data.areas[t].pop}caught(t){return this.E[t]+this.I[t]+this.R[t]}totals(){let t=0,r=0,n=0;for(let o=0;o<this.n;o++)t+=this.caught(o),r+=this.I[o],this.reachedAt[o]>=0&&n++;return{caught:t,ill:r,areas:n}}start(t){this.started||(this.started=!0,this.seed(t,-1,-1,0))}seed(t,r,n,o){this.S[t]-=1,this.E[t]+=1,this.reachedAt[t]=this.day,this.reachedFrom[t]=r,n>=0&&(this.linkCarried[n]=this.hours),this.reached.push({day:this.day,area:t,from:r,commuters:o})}advance(t){for(let r=0;r<t;r++)this.step()}step(){const{n:t,S:r,E:n,I:o,R:a,nb:s,pressure:i}=this,l=1/24;for(let c=0;c<t;c++){const m=this.pop(c);let u=o[c];for(const[f,y]of s[c]){const S=y/2*Me*$e;u+=S*(o[f]/this.pop(f))-S*(o[c]/m)}i[c]=Math.max(0,u)/m}const d=1/Bt,h=1/Gt;for(let c=0;c<t;c++){if(n[c]+o[c]<1&&this.reachedAt[c]<0){let y=0;for(const[S,w]of s[c])y+=Se*l*(w/2)*Me*$e*(o[S]/this.pop(S));if(y>0&&this.random()<1-Math.exp(-y)){let S=this.random()*y,w=s[c][0];for(const F of s[c])if(S-=Se*l*(F[1]/2)*Me*$e*(o[F[0]]/this.pop(F[0])),S<=0){w=F;break}this.seed(c,w[0],w[2],w[1])}continue}const m=Math.min(r[c],Se*l*r[c]*i[c]),u=d*l*n[c],f=h*l*o[c];r[c]-=m,n[c]+=m-u,o[c]+=u-f,a[c]+=f}this.hours++}}const J=54.5,ye=-3,Ee=111.32*Math.cos(J*Math.PI/180),ze=110.57;class Ce{constructor(t,r=t.length){this.b=t,this.end=r}pos=0;varint(){let t=0,r=0,n;do n=this.b[this.pos++],t+=(n&127)*2**r,r+=7;while(n&128);return t}sub(){const t=this.varint(),r=new Ce(this.b,this.pos+t);return r.pos=this.pos,this.pos+=t,r}str(){const t=this.varint(),r=new TextDecoder().decode(this.b.subarray(this.pos,this.pos+t));return this.pos+=t,r}skip(t){t===0?this.varint():t===1?this.pos+=8:t===2?this.pos+=this.varint():t===5&&(this.pos+=4)}packed(){const t=this.sub(),r=[];for(;t.pos<t.end;)r.push(t.varint());return r}}function Ft(e){let t="";for(;e.pos<e.end;){const r=e.varint(),n=r>>3,o=r&7;if(n===1)t=e.str();else if(n===2)t=new DataView(e.b.buffer,e.b.byteOffset+e.pos,4).getFloat32(0,!0),e.pos+=4;else if(n===3)t=new DataView(e.b.buffer,e.b.byteOffset+e.pos,8).getFloat64(0,!0),e.pos+=8;else if(n===4||n===5)t=e.varint();else if(n===6){const a=e.varint();t=a%2?-(a+1)/2:a/2}else n===7?t=!!e.varint():e.skip(o)}return t}function Qe(e,t){const r=new Ce(e),n=[];for(;r.pos<r.end;){const o=r.varint();if(o>>3!==3){r.skip(o&7);continue}const a=r.sub(),s={name:"",extent:4096,keys:[],values:[],features:[]},i=[];for(;a.pos<a.end;){const l=a.varint(),d=l>>3;d===1?s.name=a.str():d===2?i.push(a.sub()):d===3?s.keys.push(a.str()):d===4?s.values.push(Ft(a.sub())):d===5?s.extent=a.varint():a.skip(l&7)}if(t.has(s.name)){for(const l of i){const d={type:0,tags:[],geom:[]};for(;l.pos<l.end;){const h=l.varint(),c=h>>3;c===2?d.tags=l.packed():c===3?d.type=l.varint():c===4?d.geom=l.packed():l.skip(h&7)}s.features.push(d)}n.push(s)}}return n}const _=(e,t,r)=>{for(let n=0;n<t.tags.length;n+=2)if(e.keys[t.tags[n]]===r)return e.values[t.tags[n+1]]};function Ht(e,t,r,n,o,a){const s=2**n;let i=0,l=0,d=0;const h=t.geom,c=(m,u)=>{const f=(o+m/r)/s*360-180,y=Math.atan(Math.sinh(Math.PI*(1-2*(a+u/r)/s)))*180/Math.PI;return[(f-ye)*Ee,(y-J)*ze]};for(;d<h.length;){const m=h[d]&7,u=h[d]>>3;if(d++,m===7){e.closePath();continue}for(let f=0;f<u;f++){const y=h[d++],S=h[d++];i+=y&1?-(y+1)/2:y/2,l+=S&1?-(S+1)/2:S/2;const[w,F]=c(i,l);m===1?e.moveTo(w,F):e.lineTo(w,F)}}}const Oe={motorway:0,trunk:1,primary:1,secondary:2,tertiary:2,minor:3,service:4,track:4,path:4},et=new Set(["building","park","landcover","water","waterway","transportation"]);function Ot(e,t,r,n){const o={buf:e,z:t,x:r,y:n,buildings:new Path2D,parks:new Path2D,water:new Path2D,waterways:new Path2D,roads:[0,1,2,3,4].map(()=>new Path2D),rail:new Path2D};for(const a of Qe(e,et))for(const s of a.features){let i;if(a.name==="building")i=o.buildings;else if(a.name==="park")i=o.parks;else if(a.name==="landcover")(_(a,s,"class")==="grass"||_(a,s,"class")==="wood")&&(i=o.parks);else if(a.name==="water")_(a,s,"class")!=="ocean"&&(i=o.water);else if(a.name==="waterway")i=o.waterways;else if(a.name==="transportation"){const l=String(_(a,s,"class")??"");l==="rail"||l==="transit"?i=o.rail:l in Oe&&s.type===2&&(i=o.roads[Oe[l]])}i&&Ht(i,s,a.extent,t,r,n)}return o}function Ut(e,t,r,n,o,a){const s=2**n,i=(o+e/r)/s*360-180,l=Math.atan(Math.sinh(Math.PI*(1-2*(a+t/r)/s)))*180/Math.PI;return[(i-ye)*Ee,(l-J)*ze]}function oe(e,t,r,n,o,a,s){const i=[];let l=[],d=0,h=0,c=0;const m=e.geom;for(;c<m.length;){const u=m[c]&7,f=m[c]>>3;if(c++,u!==7)for(let y=0;y<f;y++){const S=m[c++],w=m[c++];d+=S&1?-(S+1)/2:S/2,h+=w&1?-(w+1)/2:w/2,u===1&&(l.length>=4&&i.push(l),l=[]);const[F,gt]=Ut(d,h,t,r,n,o);l.push((F-a)*1e3,(gt-s)*1e3)}}return l.length>=4&&i.push(l),i}const tt=e=>{let t=0;for(let r=0,n=e.length-2;r<e.length;n=r,r+=2)t+=e[n]*e[r+1]-e[r]*e[n+1];return t/2};function Ue(e){const t=[];let r=0;for(const n of e){const o=tt(n);Math.abs(o)<1||(!t.length||Math.sign(o)===r?(r=Math.sign(o),t.push({outer:n,holes:[]})):t[t.length-1].holes.push(n))}return t}const Ye={motorway:["major",14],trunk:["major",12],primary:["major",11],secondary:["street",9],tertiary:["street",8],minor:["street",7],service:["service",4],track:["path",2.5],path:["path",2]};function Yt(e,t,r){const n={format:1,id:`${e.z}/${e.x}/${e.y}`,name:"",region:"",attribution:"",origin:{lat:J,lon:ye},bounds:{halfW:0,halfH:0},buildings:[],roads:[],areas:[],waterways:[],pois:[]};let o=0;for(const a of Qe(e.buf,et))for(const s of a.features){const i=String(_(a,s,"class")??"");if(a.name==="building"){if(Number(_(a,s,"render_min_height")??0)>0)continue;const l=Math.max(3,Number(_(a,s,"render_height")??8));for(const d of Ue(oe(s,a.extent,e.z,e.x,e.y,t,r)))n.buildings.push({id:o,osm:o*7919+e.x*31+e.y,kind:"other",h:l,area:Math.abs(tt(d.outer)),c:[d.outer[0],d.outer[1]],outer:d.outer,holes:d.holes.length?d.holes:void 0}),o++}else if(a.name==="park"||a.name==="landcover"&&(i==="grass"||i==="wood")||a.name==="water"&&i!=="ocean"){const l=a.name==="water"?"water":"park";for(const d of Ue(oe(s,a.extent,e.z,e.x,e.y,t,r)))n.areas.push({kind:l,pts:d.outer,holes:d.holes.length?d.holes:void 0})}else if(a.name==="waterway")for(const l of oe(s,a.extent,e.z,e.x,e.y,t,r))n.waterways.push({kind:i,w:i==="river"?14:5,pts:l});else if(a.name==="transportation"&&s.type===2&&i in Ye){const[l,d]=Ye[i];for(const h of oe(s,a.extent,e.z,e.x,e.y,t,r))n.roads.push({kind:l,w:d,pts:h})}}return n}const Wt=e=>40075*Math.cos(J*Math.PI/180)/2**e;function te(e,t,r){const n=2**r,o=e/Ee+ye,a=t/ze+J,s=Math.floor((o+180)/360*n),i=a*Math.PI/180,l=Math.floor((1-Math.log(Math.tan(i)+1/Math.cos(i))/Math.PI)/2*n);return[s,l]}class jt{url=null;tiles=new Map;order=[];active=0;queue=[];get(t,r,n){const o=`${t}/${r}/${n}`,a=this.tiles.get(o);return a===void 0?(this.tiles.set(o,"loading"),this.queue.push([t,r,n]),this.pump(),null):typeof a=="string"?null:a}peek(t,r,n){const o=this.tiles.get(`${t}/${r}/${n}`);return o&&typeof o!="string"?o:null}keepOnly(t){for(let r=this.queue.length-1;r>=0;r--){const[n,o,a]=this.queue[r],s=`${n}/${o}/${a}`;t.has(s)||(this.queue.splice(r,1),this.tiles.delete(s))}}pump(){for(;this.active<6&&this.queue.length;){const[t,r,n]=this.queue.pop();this.active++,this.load(t,r,n).finally(()=>{this.active--,this.pump()})}}async load(t,r,n){const o=`${t}/${r}/${n}`;try{this.url??=fetch("https://tiles.openfreemap.org/planet").then(s=>s.json()).then(s=>s.tiles[0]);const a=await fetch((await this.url).replace("{z}",String(t)).replace("{x}",String(r)).replace("{y}",String(n)));if(!a.ok)throw new Error(String(a.status));for(this.tiles.set(o,Ot(new Uint8Array(await a.arrayBuffer()),t,r,n)),this.order.push(o);this.order.length>160;)this.tiles.delete(this.order.shift())}catch{this.tiles.set(o,"failed")}}}const rt=3526848,pe=160,_t=.95,Xt=900,se=14,We=20;class Kt{constructor(t,r,n){this.area=r,this.key=n,this.lines=t.roads.filter(i=>i.kind!=="major"||i.w<12).map(i=>{const l=[0];for(let d=2;d<i.pts.length;d+=2)l.push(l[l.length-1]+Math.hypot(i.pts[d]-i.pts[d-2],i.pts[d+1]-i.pts[d-1]));return{pts:i.pts,cum:l}}).filter(i=>i.cum[i.cum.length-1]>20);const o=this.lines.length?Math.min(900,50+Math.floor(t.buildings.length/4)):0;this.pos=new Float32Array(o*3),this.col=new Float32Array(o*3),this.road=new Int32Array(o),this.seg=new Int32Array(o).fill(1),this.along=new Float32Array(o),this.dir=new Float32Array(o),this.luck=new Float32Array(o);const a=this.lines.reduce((i,l)=>i+l.cum[l.cum.length-1],0);for(let i=0;i<o;i++){let l=Math.random()*a,d=0;for(;d<this.lines.length-1&&l>this.lines[d].cum[this.lines[d].cum.length-1];)l-=this.lines[d].cum[this.lines[d].cum.length-1],d++;this.road[i]=d,this.along[i]=l,this.dir[i]=(Math.random()<.5?-1:1)*(.8+Math.random()*.6),this.luck[i]=Math.random()}const s=new Et;s.setAttribute("position",new Ge(this.pos,3).setUsage(Re)),s.setAttribute("color",new Ge(this.col,3).setUsage(Re)),this.points=new zt(s,new Ct({size:4,sizeAttenuation:!1,vertexColors:!0})),this.points.renderOrder=20,this.points.frustumCulled=!1}points;pos;col;road;seg;along;dir;luck;lines;shown=[-1,-1,-1];forced=-1;forcedSide=0;get count(){return this.road.length}state(t,r){if(t===this.forced)return this.forcedSide;const[n,o,a]=r.shares(this.area),s=this.luck[t];return s<n?0:s<n+o?1:s<a?2:-1}update(t,r){const n=this.road.length;for(let s=0;s<n;s++){const i=this.lines[this.road[s]],l=i.cum,d=l[l.length-1];let h=this.along[s]+this.dir[s]*t;(h<0||h>d)&&(this.dir[s]=-this.dir[s],h=Math.min(d,Math.max(0,h))),this.along[s]=h;let c=this.seg[s];for(;c<l.length-1&&l[c]<h;)c++;for(;c>1&&l[c-1]>h;)c--;this.seg[s]=c;const m=(h-l[c-1])/Math.max(.01,l[c]-l[c-1]),u=i.pts,f=(c-1)*2;this.pos[s*3]=u[f]+(u[f+2]-u[f])*m,this.pos[s*3+1]=1.6,this.pos[s*3+2]=-(u[f+1]+(u[f+3]-u[f+1])*m)}const o=this.points.geometry;o.attributes.position.needsUpdate=!0;const a=r.shares(this.area);(a[0]!==this.shown[0]||a[1]!==this.shown[1]||a[2]!==this.shown[2])&&(this.shown=a.slice(),this.recolour(r))}recolour(t){const r=[ie.sick,ie.sick2,ie.over,ie.healthy];for(let n=0;n<this.road.length;n++){const o=this.state(n,t),a=r[o<0?3:o];this.col[n*3]=a.r,this.col[n*3+1]=a.g,this.col[n*3+2]=a.b}this.points.geometry.attributes.color.needsUpdate=!0}}const ie={healthy:new ne(V.moving),sick:new ne(V.carrier),sick2:new ne(rt),over:new ne(V.inside)};class qt{constructor(t,r,n,o){this.canvas=t,this.tiles=r,this.people=n,this.areaAt=o,this.renderer=new xt({canvas:t,antialias:!0}),this.renderer.setClearColor(V.ground),this.scene.fog=new bt(V.background,2e3,8e3);const a=(s,i,l)=>{const d=new It(new Lt(s,i,40).rotateX(-Math.PI/2),new Tt({color:l,depthTest:!1,transparent:!0}));return d.renderOrder=30,d.visible=!1,this.scene.add(d),d};this.ring=a(5,7,16777215),this.pins=[a(9,12,V.carrier),a(9,12,rt)]}renderer;scene=new vt;camera=new yt(45,1,5,6e4);built=new Map;origin=null;ray=new kt;ground=new wt(new ae(0,1,0),0);yaw=0;tilt=0;active=!1;selected=null;ring;pins;pin(t,r){this.pins[t].at=r}screenOf(t,r,n,o){if(!this.origin)return null;const a=new ae((t-this.origin[0])*1e3,0,-(r-this.origin[1])*1e3).project(this.camera);return a.z>1?null:[(a.x+1)*.5*n,(1-a.y)*.5*o]}personAt(t,r,n,o){if(!this.active)return null;const a=new ae;let s=null,i=196;for(const l of this.built.values()){const d=l.dots,h=d.pos;for(let c=0;c<d.count;c++){if(a.set(h[c*3],h[c*3+1],h[c*3+2]).project(this.camera),a.z>1)continue;const m=(a.x+1)*.5*n-t,u=(1-a.y)*.5*o-r,f=m*m+u*u;f<i&&(i=f,s={key:l.key,i:c,area:d.area})}}return s}stateOf(t){const r=this.built.get(t.key);return r?r.dots.state(t.i,this.people):null}whereIs(t){const r=this.built.get(t.key);return!r||!this.origin?null:[this.origin[0]+r.dots.pos[t.i*3]/1e3,this.origin[1]-r.dots.pos[t.i*3+2]/1e3]}force(t,r){const n=this.built.get(t.key);n&&(n.dots.forced=t.i,n.dots.forcedSide=r,n.dots.recolour(this.people))}pitch(t){return Math.min(1.25,Math.max(0,_t*Math.min(1,Math.max(0,(t-pe)/(Xt-pe)))+this.tilt))}frame(t,r,n,o,a){if(this.active=t.s>=pe,this.canvas.hidden=!this.active,!this.active){this.yaw=0,this.tilt=0;return}(!this.origin||Math.hypot(t.cx-this.origin[0],t.cy-this.origin[1])>40)&&this.rebase(t.cx,t.cy);const[s,i]=this.origin;this.renderer.setPixelRatio(o),(this.canvas.width!==Math.round(r*o)||this.canvas.height!==Math.round(n*o))&&this.renderer.setSize(r,n,!1);const l=this.camera;l.aspect=r/n;const d=n/(2*Math.tan(St.degToRad(l.fov/2))*(t.s/1e3)),h=this.pitch(t.s),c=this.yaw,m=(t.cx-s)*1e3,u=-(t.cy-i)*1e3;l.position.set(m+d*Math.sin(h)*Math.sin(c),d*Math.cos(h),u+d*Math.sin(h)*Math.cos(c)),l.up.set(-Math.sin(c),0,-Math.cos(c)),l.lookAt(m,0,u),l.near=Math.max(2,d/50),l.far=d*12+4e3,l.updateProjectionMatrix();const f=this.scene.fog;f.near=d*1.4,f.far=d*4+1500,this.loadAround(t.cx,t.cy,d/1e3);for(const w of this.built.values())w.dots.update(a,this.people);const y=Math.max(1,d/900),S=this.selected&&this.built.get(this.selected.key);if(this.ring.visible=!!S,S){const w=this.selected.i;this.ring.position.set(S.dots.pos[w*3],2,S.dots.pos[w*3+2]),this.ring.scale.setScalar(y)}for(const w of this.pins)w.visible=!!w.at,w.at&&(w.position.set((w.at[0]-s)*1e3,2,-(w.at[1]-i)*1e3),w.scale.setScalar(y));this.renderer.render(this.scene,l)}groundAt(t,r,n,o){if(!this.origin)return null;this.ray.setFromCamera(new Mt(t/n*2-1,-(r/o)*2+1),this.camera);const a=this.ray.ray.intersectPlane(this.ground,new ae);return a?[this.origin[0]+a.x/1e3,this.origin[1]-a.z/1e3]:null}rebase(t,r){for(const n of this.built.values())this.drop(n);this.built.clear(),this.selected=null,this.origin=[t,r]}drop(t){this.scene.remove(t.group),t.group.traverse(r=>{const n=r;n.geometry?.dispose(),n.material?.dispose?.()})}loadAround(t,r,n){const o=Math.min(6,Math.max(1.2,n*1.6)),[a,s]=te(t-o,r+o,se),[i,l]=te(t+o,r-o,se),[d,h]=te(t,r,se),c=[];for(let f=a;f<=i;f++)for(let y=s;y<=l;y++)c.push([f,y,(f-d)**2+(y-h)**2]);c.sort((f,y)=>f[2]-y[2]);const m=new Set(c.slice(0,We).map(([f,y])=>`${f}/${y}`));for(const[f,y]of this.built)m.has(f)||(this.drop(y),this.built.delete(f),this.selected?.key===f&&(this.selected=null));let u=!1;for(const[f,y]of c.slice(0,We)){const S=`${f}/${y}`;if(this.built.has(S))continue;const w=this.tiles.get(se,f,y);!w||u||(this.build(S,w),u=!0)}}build(t,r){const[n,o]=this.origin,a=Yt(r,n,o),s=new $t;if(!a.buildings.length&&a.roads.length){const[u,f]=[a.roads[0].pts[0],a.roads[0].pts[1]];a.buildings.push({id:0,osm:0,kind:"other",h:.01,area:.01,c:[u,f],outer:[u,f,u+.1,f,u+.1,f+.1,u,f+.1]})}try{const u=new At(a);s.add(u.group),u.ground.visible=!1}catch(u){console.warn("Street tile not drawn",t,u)}const i=2**r.z,l=(r.x+.5)/i*360-180,d=Math.atan(Math.sinh(Math.PI*(1-2*(r.y+.5)/i)))*180/Math.PI,h=(l+3)*111.32*Math.cos(54.5*Math.PI/180),c=(d-54.5)*110.57,m=new Kt(a,Math.max(0,this.areaAt(h,c)),t);s.add(m.points),this.scene.add(s),this.built.set(t,{group:s,dots:m,key:t})}}const Vt=[0,2.4,4.8];class Zt{constructor(t){this.model=t}sides=1;me=0;speed=0;acc=0;firsts=[];get started(){return this.model.started}get hours(){return this.model.hours}active(t,r){return this.model.E[r]+this.model.I[r]}had(t,r){return this.model.R[r]}reachedAt(t,r){return this.model.reachedAt[r]}reachedFrom(t,r){return this.model.reachedFrom[r]}linkCarried(t,r){return this.model.linkCarried[r]}get firstCases(){for(let t=this.firsts.length;t<this.model.reached.length;t++)this.firsts.push({side:0,...this.model.reached[t]});return this.firsts}click(t){this.model.started||(this.model.start(t),this.speed=1)}setSpeed(t){this.speed=t}tick(t){if(!this.model.started||!this.speed)return;this.acc+=t*Vt[this.speed];const r=Math.floor(this.acc);r&&(this.model.advance(r),this.acc-=r)}}class nt{constructor(t){this.data=t;const r=t.areas.length,n=t.links.length;this.reachedAtArr=[new Float64Array(r).fill(-1),new Float64Array(r).fill(-1)],this.reachedFromArr=[new Int32Array(r).fill(-1),new Int32Array(r).fill(-1)],this.carried=[new Float64Array(n).fill(-1),new Float64Array(n).fill(-1)];let o=sessionStorage.getItem("poc.versus.id");throw o||(o=Math.random().toString(36).slice(2),sessionStorage.setItem("poc.versus.id",o)),this.id=o,new Error("Head to head needs the game server (the dev server).")}sides=2;me=-1;state=null;firstCases=[];reachedAtArr;reachedFromArr;carried;flights=[];flightsEnd=0;locked=new Set;error=null;id;send(t,r={}){}receive(t){if(t.full&&(this.clear(),this.flights=[],this.flightsEnd=t.flightsStart),t.reachedStart!==this.firstCases.length||t.flightsStart!==this.flightsEnd){this.send("hello");return}this.flights.push(...t.flights),this.flightsEnd+=t.flights.length,this.flights.length&&this.flights[0].land<t.hours-48&&(this.flights=this.flights.filter(r=>r.land>t.hours-48)),this.locked=new Set(t.locked);for(const r of t.reached)this.firstCases.push(r),this.reachedAtArr[r.side][r.area]=r.day,this.reachedFromArr[r.side][r.area]=r.from,r.link>=0&&(this.carried[r.side][r.link]=r.day*24);this.state=t}clear(){this.firstCases.length=0;for(const t of[0,1])this.reachedAtArr[t].fill(-1),this.reachedFromArr[t].fill(-1),this.carried[t].fill(-1)}get started(){return!!this.state&&(this.state.strains[0].placed||this.state.strains[1].placed)}get hours(){return this.state?.hours??0}get speed(){return this.state?.speed??0}active(t,r){return this.state?.active[t][r]??0}had(t,r){return this.state?.had[t][r]??0}reachedAt(t,r){return this.reachedAtArr[t][r]}reachedFrom(t,r){return this.reachedFromArr[t][r]}linkCarried(t,r){return this.carried[t][r]}click(){}place(t,r){this.me!==-1&&!this.state?.strains[this.me].placed&&this.send("place",{area:t,zero:r})}setSpeed(t){this.send("speed",{v:t})}buy(t){this.send("buy",{skill:t})}play(t,r=-1){this.send("play",{slot:t,area:r})}claim(t){this.send("claim",{event:t})}street(t,r){this.send("street",{act:t,area:r})}reset(){this.send("reset")}tick(){}}const U=[{code:"LHR",name:"Heathrow",lat:51.47,lon:-.454},{code:"LGW",name:"Gatwick",lat:51.153,lon:-.182},{code:"STN",name:"Stansted",lat:51.885,lon:.235},{code:"LTN",name:"Luton",lat:51.875,lon:-.368},{code:"LCY",name:"London City",lat:51.505,lon:.055},{code:"MAN",name:"Manchester",lat:53.354,lon:-2.275},{code:"BHX",name:"Birmingham",lat:52.454,lon:-1.748},{code:"BRS",name:"Bristol",lat:51.383,lon:-2.719},{code:"EDI",name:"Edinburgh",lat:55.95,lon:-3.373},{code:"GLA",name:"Glasgow",lat:55.872,lon:-4.433},{code:"ABZ",name:"Aberdeen",lat:57.202,lon:-2.198},{code:"INV",name:"Inverness",lat:57.542,lon:-4.048},{code:"BFS",name:"Belfast International",lat:54.658,lon:-6.216},{code:"BHD",name:"Belfast City",lat:54.618,lon:-5.873},{code:"LDY",name:"City of Derry",lat:55.043,lon:-7.161},{code:"NCL",name:"Newcastle",lat:55.037,lon:-1.692},{code:"LPL",name:"Liverpool",lat:53.334,lon:-2.85},{code:"EMA",name:"East Midlands",lat:52.831,lon:-1.328},{code:"LBA",name:"Leeds Bradford",lat:53.866,lon:-1.661},{code:"SOU",name:"Southampton",lat:50.95,lon:-1.357},{code:"EXT",name:"Exeter",lat:50.734,lon:-3.414},{code:"CWL",name:"Cardiff",lat:51.397,lon:-3.343},{code:"NQY",name:"Newquay",lat:50.441,lon:-5.006},{code:"NWI",name:"Norwich",lat:52.676,lon:1.283},{code:"DND",name:"Dundee",lat:56.452,lon:-3.026},{code:"SYY",name:"Stornoway",lat:58.216,lon:-6.331},{code:"KOI",name:"Kirkwall",lat:58.958,lon:-2.905},{code:"LSI",name:"Sumburgh",lat:59.879,lon:-1.296}],Jt=[["LHR","EDI",1250],["LHR","GLA",900],["LHR","ABZ",500],["LHR","BHD",700],["LHR","MAN",550],["LHR","NCL",400],["LHR","INV",150],["LGW","EDI",600],["LGW","GLA",500],["LGW","BFS",800],["LGW","INV",150],["LGW","NQY",100],["LGW","ABZ",100],["STN","EDI",600],["STN","GLA",400],["STN","BFS",350],["STN","ABZ",100],["LTN","EDI",500],["LTN","GLA",450],["LTN","BFS",550],["LTN","INV",100],["LTN","ABZ",100],["LCY","EDI",350],["LCY","GLA",100],["LCY","BHD",100],["LCY","DND",20],["BRS","EDI",400],["BRS","GLA",350],["BRS","BFS",400],["BRS","NCL",100],["BRS","INV",80],["BRS","ABZ",50],["BHX","EDI",350],["BHX","GLA",200],["BHX","BHD",200],["BHX","ABZ",100],["MAN","ABZ",150],["MAN","BHD",200],["MAN","EDI",50],["MAN","GLA",50],["MAN","SOU",100],["MAN","NQY",50],["LPL","BFS",400],["LPL","LDY",30],["NCL","BFS",150],["NCL","ABZ",50],["NCL","SOU",100],["SOU","EDI",200],["SOU","GLA",150],["SOU","BHD",200],["EMA","EDI",100],["EMA","BFS",150],["EMA","GLA",50],["LBA","BFS",100],["EXT","EDI",100],["EXT","GLA",80],["EXT","BHD",80],["EXT","NCL",50],["EXT","MAN",50],["CWL","EDI",50],["CWL","GLA",50],["CWL","BFS",50],["NWI","ABZ",50],["NWI","EDI",30],["BFS","EDI",250],["BFS","GLA",100],["BHD","EDI",150],["BHD","GLA",100],["BHD","ABZ",30],["LDY","GLA",20],["LDY","EDI",20],["ABZ","LSI",200],["ABZ","KOI",100],["EDI","KOI",50],["EDI","LSI",50],["GLA","SYY",100],["INV","SYY",50],["GLA","KOI",50],["INV","KOI",50],["INV","LSI",30]],Ae=(e,t)=>[(t+3)*111.32*Math.cos(54.5*Math.PI/180),(e-54.5)*110.57];function Qt(){const e=new Map(U.map((t,r)=>[t.code,r]));return Jt.map(([t,r,n])=>{const o=e.get(t),a=e.get(r),[s,i]=Ae(U[o].lat,U[o].lon),[l,d]=Ae(U[a].lat,U[a].lon),h=n*1e3/365/2,c=Math.max(1,Math.round(h/120)),m=(o*7+a*13)%10/10,u=Array.from({length:c},(f,y)=>6+(y+.5)*16/c+m*(16/c)*.5-16/c*.25);return{a:o,b:a,perDay:c,seats:Math.round(h/c),hours:.55+Math.hypot(l-s,d-i)/720,times:u}})}const b=e=>`${Math.round((e-1)*100)}%`,z=e=>t=>{t.local*=e},er={coughing:{desc:`Carriers cough: it spreads ${b(1.15)} faster in every area, but 10% more of them show it and get noticed.`,apply:e=>{e.local*=1.15,e.seen+=.1}},sneezing:{desc:`Passers-by in the street catch it: ${b(1.1)} faster spread in every area.`,apply:z(1.1)},deepcough:{desc:`Spreads through homes, offices and schools: ${b(1.12)} faster in every area, but another 10% show it.`,apply:e=>{e.local*=1.12,e.seen+=.1}},lingering:{desc:`Hangs in the air after a carrier leaves: ${b(1.15)} faster spread in every area.`,apply:z(1.15)},crowds:{desc:`The bigger the place, the more it spreads: ${b(1.3)} faster in areas of more than 250,000 people.`,apply:e=>{e.crowd*=1.3}},vents:{desc:`Travels through the shared air in blocks of flats: ${b(1.15)} faster in big places, and ${b(1.05)} faster everywhere.`,apply:e=>{e.crowd*=1.15,e.local*=1.05}},finedroplets:{desc:`Droplets so fine they hang everywhere: ${b(1.12)} faster spread in every area.`,apply:z(1.12)},carriages:{desc:`Packed trains and buses: commuters carry it to new areas ${b(1.3)} more often.`,apply:e=>{e.commute*=1.3}},aircon:{desc:`Shared air in offices, shops and planes: ${b(1.1)} faster spread in every area, and flights carry it ${b(1.3)} more often.`,apply:e=>{e.local*=1.1,e.air*=1.3}},airborne:{desc:`Fully airborne: ${b(1.3)} faster spread in every area, and flights carry it ${b(1.5)} more often.`,apply:e=>{e.local*=1.3,e.air*=1.5}},dirtyhands:{desc:`Handshakes and shared things: ${b(1.12)} faster spread in every area.`,apply:z(1.12)},surfaces:{desc:`Survives on door handles and counters: ${b(1.1)} faster spread in every area.`,apply:z(1.1)},sharedfood:{desc:`Cafés and pubs pass it round: ${b(1.12)} faster spread in every area.`,apply:z(1.12)},cash:{desc:`Every till becomes a hand-off: ${b(1.1)} faster spread in every area, and ${b(1.1)} more in big places.`,apply:e=>{e.local*=1.1,e.crowd*=1.1}},transport:{desc:`Caught on the bus and the train and taken home: commuters carry it to new areas ${b(1.5)} more often.`,apply:e=>{e.commute*=1.5}},takeaways:{desc:`Deliveries carry it to the door: ${b(1.1)} faster spread in every area.`,apply:z(1.1)},doorhandles:{desc:`Every door handle passes it on: ${b(1.1)} faster spread in every area.`,apply:z(1.1)},rail:{desc:`Packed rush-hour trains: commuters carry it to new areas ${b(1.6)} more often.`,apply:e=>{e.commute*=1.6}},apps:{desc:`Couriers on every doorstep: ${b(1.08)} faster spread in every area, and commuters carry it ${b(1.1)} more often.`,apply:e=>{e.local*=1.08,e.commute*=1.1}},water:{desc:"Gets into the water: in every area it has reached, a few healthy people catch it at home each day without meeting a carrier.",apply:e=>{e.water+=4e-5}},rats:{desc:"Rats carry it to nearby areas, up to 10 km away, without anyone travelling.",apply:e=>{e.nearKm=Math.max(e.nearKm,10)}},pigeons:{desc:"Pigeons drop it somewhere new: animals now carry it up to 25 km.",apply:e=>{e.nearKm=Math.max(e.nearKm,25)}},pets:{desc:`Dogs and cats pass it between homes: ${b(1.08)} faster spread in every area.`,apply:z(1.08)},fleas:{desc:`Fleas move it between animals and people: animals carry it to nearby areas ${b(1.5)} more often, and ${b(1.05)} faster spread everywhere.`,apply:e=>{e.near*=1.5,e.local*=1.05}},foxes:{desc:"Foxes roam at night: animals now carry it up to 40 km.",apply:e=>{e.nearKm=Math.max(e.nearKm,40)}},bins:{desc:"Bins become meeting points: animals carry it to nearby areas twice as often.",apply:e=>{e.near*=2}},sewers:{desc:`Rats run the sewers: animals carry it to nearby areas ${b(1.6)} more often.`,apply:e=>{e.near*=1.6}},nightraids:{desc:"Foxes raid further every night: animals carry it 15 km further.",apply:e=>{e.nearKm&&(e.nearKm+=15)}},strays:{desc:`Strays roam between homes: ${b(1.1)} faster spread in every area.`,apply:z(1.1)},speciesjump:{desc:"Passes freely between animals and people: animals carry it to nearby areas twice as often.",apply:e=>{e.near*=2}},slowonset:{desc:"Symptoms take longer to show: the authorities notice 20% fewer cases.",apply:e=>{e.hide*=.8}},mildcases:{desc:"Some ill people feel well enough to carry on: 40% of those who show it keep going out and passing it on.",apply:e=>{e.goOut+=.4}},cold:{desc:"People shrug it off as a cold: another 30% of those who show it keep going out, and 15% fewer cases are noticed.",apply:e=>{e.goOut+=.3,e.hide*=.85}},hardtotest:{desc:"Tests take longer to develop: 30% fewer cases noticed, and vaccine research 10% slower.",apply:e=>{e.hide*=.7,e.vaccine*=.9}},falseneg:{desc:"Tests come back clear: lockdowns against it are leakier, letting another 15% of its spread through.",apply:e=>{e.lockLeak+=.15}},scrambled:{desc:"Contact tracers lose the thread: an area needs half as many cases again before it locks down.",apply:e=>{e.lockAt*=1.5}},quietcarriers:{desc:"Even ill people rarely see a doctor: 40% fewer cases noticed.",apply:e=>{e.hide*=.6}},lostsystem:{desc:"Results go missing: lockdowns let another 10% of its spread through.",apply:e=>{e.lockLeak+=.1}},fakeaddress:{desc:"Contacts give the wrong details: an area needs 30% more cases before it locks down.",apply:e=>{e.lockAt*=1.3}},mutation:{desc:"Changes fast enough to undo vaccine work: knocks 15 points off its vaccine bar when bought, and research runs a quarter slower.",apply:e=>{e.knock+=15,e.vaccine*=.75}},restless:{desc:`Carriers pop out to the shops and cafés: ${b(1.08)} faster spread in every area.`,apply:z(1.08)},rushhour:{desc:`Weekday rush hours: commuters carry it to new areas ${b(1.3)} more often.`,apply:e=>{e.commute*=1.3}},schoolgate:{desc:`Packed school gates and classrooms: ${b(1.1)} faster spread in every area.`,apply:z(1.1)},nightowl:{desc:`Late nights out: ${b(1.15)} faster spread in big places.`,apply:e=>{e.crowd*=1.15}},matchday:{desc:`Weekends in the pub for the football: ${b(1.2)} faster spread in big places.`,apply:e=>{e.crowd*=1.2}},playdates:{desc:`Children visit each other after school: ${b(1.08)} faster spread in every area.`,apply:z(1.08)},lastorders:{desc:`One more for the road: ${b(1.08)} faster spread in every area, and 15% of those who show it still go out.`,apply:e=>{e.local*=1.08,e.goOut+=.15}},derby:{desc:`The big game packs every pub: ${b(1.2)} faster spread in big places, and commuters carry it ${b(1.15)} more often.`,apply:e=>{e.crowd*=1.2,e.commute*=1.15}},sleepovers:{desc:`Children stay over at friends' homes: ${b(1.08)} faster spread in every area.`,apply:z(1.08)},superspreader:{desc:`Carriers cannot sit still: ${b(1.25)} faster spread in every area, and ${b(1.15)} more in big places.`,apply:e=>{e.local*=1.25,e.crowd*=1.15}},toughshell:{desc:"Harder to study in the lab: vaccine research against it runs 8% slower.",apply:e=>{e.vaccine*=.92}},shrugsoff:{desc:"Treatment barely helps, so the authorities worry less: illness speeds up the vaccine half as much.",apply:e=>{e.vaxPressure*=.5}},slippery:{desc:"Hard to pin down: lockdowns let another 10% of its spread through.",apply:e=>{e.lockLeak+=.1}},shapeshifter:{desc:"Keeps changing its outer coat: vaccine research 15% slower.",apply:e=>{e.vaccine*=.85}},testdodger:{desc:"Hides from swabs: 25% fewer cases noticed.",apply:e=>{e.hide*=.75}},"fatigue-iso":{desc:"People get fed up of staying in: lockdowns let another 20% of its spread through.",apply:e=>{e.lockLeak+=.2}},antigendrift:{desc:"Drifts away from the vaccine: knocks 10 points off its vaccine bar when bought, and research runs 10% slower.",apply:e=>{e.knock+=10,e.vaccine*=.9}},quickrecovery:{desc:"People feel better fast: lockdowns against it end after 6 days instead of 10.",apply:e=>{e.lockDays=Math.min(e.lockDays,6)}},reopening:{desc:"Pressure to reopen: lockdowns against it end after 3 days.",apply:e=>{e.lockDays=Math.min(e.lockDays,3)}},vaccineescape:{desc:"Slips past the vaccine: knocks 20 points off its vaccine bar when bought, and research runs 30% slower.",apply:e=>{e.knock+=20,e.vaccine*=.7}},fever:{desc:"Carriers run a temperature: 12% more show it (and stay home and get noticed), but you earn a quarter of a point for every 20,000 people who fall ill.",apply:e=>{e.seen+=.12,e.illPoints+=.25}},rash:{desc:`Itching and scratching: ${b(1.1)} faster spread in every area, and 8% more show it.`,apply:e=>{e.local*=1.1,e.seen+=.08}},fatigue:{desc:`Exhausted people stay in together: ${b(1.08)} faster spread in every area, and more points for the people who fall ill.`,apply:e=>{e.local*=1.08,e.illPoints+=.15}},vomiting:{desc:`Messy: ${b(1.12)} faster spread in every area, and 10% more show it.`,apply:e=>{e.local*=1.12,e.seen+=.1}},delirium:{desc:"Confused people wander out: a quarter of those who show it keep going out and passing it on.",apply:e=>{e.goOut+=.25}},nightsweats:{desc:`Sleepless nights at home: ${b(1.08)} faster spread in every area.`,apply:z(1.08)},seizures:{desc:"Frightening symptoms: 10% more show it, and a quarter of a point more for every 20,000 who fall ill.",apply:e=>{e.seen+=.1,e.illPoints+=.25}},paranoia:{desc:"Ill people distrust doctors: 30% fewer cases noticed.",apply:e=>{e.hide*=.7}},insomnia:{desc:`Ill people roam at night: 15% of those who show it keep going out, and ${b(1.1)} faster spread in big places.`,apply:e=>{e.goOut+=.15,e.crowd*=1.1}},collapse:{desc:"The deadly late upgrade: a fifth of the people who show it die. Each 20,000 deaths earns a point, but deaths speed up the vaccine against it.",apply:e=>{e.deaths+=.2}}};function je(e,t){const r=Je.get(e);if(!r)return!1;const n=Pt.filter(([,o])=>o===r.index).map(([o])=>r.branch.skills[o].id);return!n.length||n.some(o=>t.has(o))}Dt.flatMap(e=>e.skills.map(t=>t.id));const R=["Red","Teal"],tr=120,ke=[{id:"tipoff",name:"Tip-off",target:!0,desc:"Report their cases in one of their areas: it locks down for 7 days."},{id:"muscle",name:"Muscle in",target:!0,desc:"In an area where you both have cases, your strain takes 40% of theirs."},{id:"ground",name:"Grounded",target:!1,desc:"Their strain can't board a plane anywhere for 3 days."},{id:"travelban",name:"Travel ban",target:!1,desc:"For 3 days their strain reaches new areas a third as often, by road, rail or air."},{id:"rumour",name:"Scare story",target:!1,desc:"The papers say their strain is deadly: for 5 days twice as many of their cases are noticed, so their areas lock down sooner."},{id:"leak",name:"Leaked sample",target:!1,desc:"Send a sample of theirs to the labs: their vaccine jumps 12 points."},{id:"strike",name:"Lab strike",target:!1,desc:"Research on the vaccine against you stops for 6 days."},{id:"coverup",name:"Cover-up",target:!1,desc:"Keep it in play: the next card they use against you does nothing."}],rr={festival:{name:"Festival",desc:"Thousands packed in: claim it and 400 people here catch your strain."},hotspot:{name:"Mutation hotspot",desc:"Claim it for 6 points."},flight:{name:"Packed flight",desc:"Get a carrier on board: 300 people catch your strain where it lands."},lab:{name:"Vaccine lab",desc:"Break in: research on the vaccine against you loses 15 points."}},nr={pub:{name:"Take them to the pub",cost:2,desc:"A crowded night out: 150 people here catch your strain."},report:{name:"Report them to a GP",cost:2,desc:"Contact tracers find a quarter of your rival's cases here."}},ar=`:root {\r
  --bg: #131b27;                       /* matches PALETTE.background: the lifted dark city */\r
  --panel: rgba(20, 28, 40, 0.92);\r
  --ink: #eef2f7;\r
  --sub: #9aa6b8;\r
  --faint: #6b7890;\r
  --line: #2f3a4f;\r
  --red: #ff4d3d;\r
  --red-soft: #ff8a70;\r
  --amber: #ffb03d;\r
  /* the quiet HUD: readouts on soft fades and floating cards, not boxes */\r
  --hud-fade: 19, 27, 39;              /* the background as r, g, b for the edge fades */\r
  --hud-hair: rgba(255, 255, 255, 0.12);\r
  --hud-card: rgba(24, 32, 46, 0.88);\r
  --hud-hover: rgba(255, 255, 255, 0.08);\r
  --hud-shadow: 0 10px 30px rgba(0, 0, 0, 0.35), 0 1px 3px rgba(0, 0, 0, 0.3);\r
  font-family: Inter, 'Segoe UI', system-ui, sans-serif;\r
  color: var(--ink);\r
  background: var(--bg);\r
}\r
\r
html, body { margin: 0; height: 100%; overflow: hidden; background: var(--bg); }\r
#app, #app canvas { position: fixed; inset: 0; display: block; }\r
\r
.panel {\r
  background: var(--panel);\r
  border: 1px solid var(--line);\r
  border-radius: 10px;\r
  padding: 8px 14px;\r
  user-select: none;\r
}\r
.stack { display: flex; flex-direction: column; gap: 2px; }\r
.label { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--sub); }\r
.num { font-family: 'Space Grotesk', 'Segoe UI', sans-serif; font-weight: 700; font-size: 20px; }\r
.sub { font-family: Inter, 'Segoe UI', sans-serif; font-weight: 500; font-size: 12px; color: var(--sub); }\r
\r
#topbar { position: fixed; top: 14px; left: 14px; right: 14px; display: flex; gap: 10px; align-items: stretch; pointer-events: none; }\r
/* A fixed bar: every panel keeps its width whatever its text says, digits are all one width,\r
   and a line that is too long is cut short, never wrapped. On a narrow screen they shrink together. */\r
#topbar > .panel { flex: 0 1 var(--w, 190px); min-width: 0; box-sizing: border-box; font-variant-numeric: tabular-nums; }\r
#topbar > .panel > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
#topbar > .panel:nth-child(1) { --w: 220px; }\r
#topbar > .panel:nth-child(2) { --w: 280px; }\r
#topbar > #points-panel { --w: 200px; }\r
#topbar > #infected-panel { --w: 300px; }\r
#topbar > .meter { --w: 220px; }\r
#topbar .meter .row { overflow: visible; }\r
\r
#controls { position: fixed; right: 14px; bottom: 100px; display: flex; gap: 8px; align-items: center; }\r
#speed { display: flex; gap: 8px; }\r
.speed-label { font-size: 12px; color: var(--sub); padding: 6px 10px; }\r
.ib {\r
  width: 44px; height: 44px; padding: 0; display: flex; align-items: center; justify-content: center;\r
  background: var(--panel); border: 1px solid var(--line); border-radius: 12px; color: var(--ink); cursor: pointer;\r
}\r
.ib:hover { border-color: #3a4a68; }\r
.ib.on { background: var(--red); border-color: var(--red); color: #1a0705; }\r
.ib:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }\r
\r
#hint { position: fixed; bottom: 52px; left: 14px; font-size: 12px; color: var(--sub); pointer-events: none; }\r
#attribution { position: fixed; bottom: 52px; right: 14px; font-size: 11px; color: var(--sub); max-width: 46ch; text-align: right; pointer-events: none; }\r
\r
/* ---- person card (left, under the top bar) */\r
#person-card {\r
  position: fixed; top: 104px; left: 14px; width: 300px; box-sizing: border-box; padding: 14px;\r
  display: flex; flex-direction: column; gap: 12px; max-height: calc(100vh - 270px); overflow-y: auto;\r
  font-size: 13px;\r
}\r
#person-card[hidden] { display: none; }\r
#person-card .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }\r
#person-card .name { font-family: 'Space Grotesk', 'Segoe UI', sans-serif; font-weight: 700; font-size: 20px; }\r
#person-card button { font: inherit; color: inherit; cursor: pointer; }\r
#person-card .x { width: 32px; height: 32px; border: 1px solid var(--line); border-radius: 8px; background: transparent; display: grid; place-items: center; flex: none; }\r
#person-card .lives {\r
  display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left;\r
  min-height: 52px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: transparent;\r
}\r
#person-card .lives:hover, #person-card .x:hover { border-color: #3a4a68; }\r
#person-card .lives > .stack { min-width: 0; }\r
#person-card .count { flex: none; display: flex; align-items: center; gap: 6px; white-space: nowrap; font-size: 12px; }\r
#person-card .count svg { transition: transform 0.15s; }\r
#person-card .count svg.open { transform: rotate(90deg); }\r
#person-card .members { display: flex; flex-direction: column; gap: 2px; margin-top: -6px; }\r
#person-card .member {\r
  display: flex; align-items: center; gap: 10px; text-align: left; padding: 7px 8px;\r
  border: 0; border-radius: 8px; background: transparent;\r
}\r
#person-card .member:hover { background: rgba(255, 255, 255, 0.05); }\r
#person-card .member.me { background: rgba(255, 255, 255, 0.07); }\r
#person-card .member .who { display: flex; flex-direction: column; gap: 1px; }\r
#person-card .dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }\r
#person-card .dot.moving { background: #c9d4e6; }\r
#person-card .dot.inside { background: #6b7890; }\r
#person-card .dot.away { border: 2px solid #6b7890; box-sizing: border-box; }\r
#person-card .routine { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--line); padding-top: 12px; }\r
#person-card ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }\r
#person-card li { display: flex; gap: 10px; color: var(--sub); }\r
#person-card li.now { color: var(--ink); }\r
#person-card li.now .t { color: var(--red); }\r
#person-card .t { font-variant-numeric: tabular-nums; flex: none; width: 40px; }\r
#person-card .actions { display: flex; gap: 8px; }\r
#person-card .btn {\r
  flex: 1; height: 44px; border: 1px solid var(--line); border-radius: 10px; background: transparent; font-weight: 600; font-size: 14px;\r
}\r
#person-card .btn.on, #person-card .btn.primary { background: var(--red); border-color: var(--red); color: #1a0705; }\r
#person-card .btn.primary { flex: 1.6; }\r
#person-card .status { font-size: 12px; color: var(--sub); }\r
#person-card .status.carrier { color: #ff8a70; }\r
#person-card .status.ill { color: #ffb070; }\r
#person-card .count.hot { color: #ff8a70; }\r
#person-card .dot.infected { background: var(--red); }\r
#person-card .pair { display: flex; gap: 10px; border-top: 1px solid var(--line); padding-top: 12px; }\r
#person-card .pair > .stack { flex: 1; min-width: 0; }\r
#person-card .link { padding: 0; border: 0; background: none; text-align: left; text-decoration: underline; text-decoration-color: #3a4a68; text-underline-offset: 3px; }\r
#person-card .link:hover { text-decoration-color: var(--red); }\r
\r
#person-card .profile { display: flex; flex-direction: column; gap: 5px; border-top: 1px solid var(--line); padding-top: 12px; }\r
#person-card .profile .row { display: flex; justify-content: space-between; gap: 12px; }\r
#person-card .profile .right { text-align: right; }\r
#person-card .lvl { font-weight: 700; padding: 0 8px; border-radius: 6px; }\r
#person-card .lvl.low { color: #9aa6b8; background: rgba(154, 166, 184, 0.12); }\r
#person-card .lvl.medium { color: #ffb03d; background: rgba(255, 176, 61, 0.12); }\r
#person-card .lvl.high { color: #ff6a4d; background: rgba(255, 77, 61, 0.15); }\r
\r
/* ---- infected counter and the patient-zero prompt */\r
.hot-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--red); margin-right: 8px; vertical-align: 2px; }\r
#infected-panel[hidden], #pz-prompt[hidden] { display: none; }\r
#pz-prompt {\r
  position: fixed; top: 96px; left: 50%; transform: translateX(-50%); pointer-events: none;\r
  border-color: rgba(255, 77, 61, 0.6); font-size: 13px; text-align: center;\r
}\r
\r
#loading {\r
  position: fixed; inset: 0; display: grid; place-items: center; z-index: 5; background: var(--bg);\r
  font-size: 14px; color: var(--sub); letter-spacing: 0.08em; text-transform: uppercase;\r
}\r
\r
@media (max-width: 900px) {\r
  #hint { display: none; }\r
}\r
\r
/* ---- skill tree button, news ticker, points pop-ups */\r
#skill-btn {\r
  position: fixed; left: 14px; bottom: 100px; height: 52px; padding: 0 22px; border: 0; border-radius: 12px;\r
  background: var(--red); color: #1a0705; font: 700 16px 'Space Grotesk', 'Segoe UI', sans-serif;\r
  display: flex; align-items: center; gap: 10px; cursor: pointer;\r
}\r
#skill-btn[hidden] { display: none; }\r
/* After "Keep looking" on the end screen: the way back to the results. */\r
#results-btn {\r
  position: fixed; left: 14px; bottom: 226px; height: 44px; padding: 0 18px; border: 1px solid var(--line); border-radius: 12px;\r
  background: rgba(14, 19, 29, 0.92); color: var(--ink); font: 600 15px Inter, 'Segoe UI', sans-serif; cursor: pointer;\r
}\r
#results-btn[hidden] { display: none; }\r
#results-btn:hover { border-color: #3a4a68; }\r
#results-btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }\r
#skill-btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }\r
#ticker {\r
  position: fixed; left: 0; right: 0; bottom: 0; height: 38px; box-sizing: border-box; border-radius: 0; border-width: 1px 0 0;\r
  display: flex; align-items: center; gap: 14px; padding: 0 14px; overflow: hidden; white-space: nowrap; font-size: 13px;\r
}\r
#ticker .tag { background: var(--red); color: #1a0705; font: 700 11px 'Space Grotesk', sans-serif; letter-spacing: 0.08em; padding: 3px 8px; border-radius: 4px; flex: none; }\r
#ticker-items { display: flex; gap: 14px; overflow: hidden; }\r
#ticker-items span { color: var(--sub); }\r
#ticker-items span:first-child { color: var(--ink); }\r
#ticker-items .pts { color: #ff8a70; font-weight: 700; margin-left: 6px; }\r
#toasts { position: fixed; top: 104px; right: 14px; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; pointer-events: none; }\r
.toast {\r
  background: var(--panel); border: 1px solid rgba(255, 77, 61, 0.6); border-radius: 10px; padding: 7px 12px; font-size: 13px;\r
  animation: toast 4s ease forwards;\r
}\r
.toast b { color: #ff8a70; margin-right: 6px; }\r
@keyframes toast { 0% { opacity: 0; transform: translateY(-6px); } 8% { opacity: 1; transform: none; } 80% { opacity: 1; } 100% { opacity: 0; } }\r
\r
/* ---- skill tree screen (from docs/mockups/SkillTree.dc.html) */\r
#skill-tree {\r
  position: fixed; inset: 0; z-index: 10; box-sizing: border-box; padding: 20px 24px; display: flex; flex-direction: column; gap: 18px;\r
  background-color: var(--bg); background-image: radial-gradient(#182132 1px, transparent 1px); background-size: 22px 22px;\r
}\r
#skill-tree[hidden] { display: none; }\r
#skill-tree button { font: inherit; color: inherit; cursor: pointer; }\r
#skill-tree .grow { flex: 1; }\r
.st-head { display: flex; align-items: center; gap: 12px; }\r
.st-head h1 { margin: 0; font: 700 26px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.st-head .pts { font: 700 26px 'Space Grotesk', 'Segoe UI', sans-serif; color: #ff8a70; }\r
.st-head .back { height: 36px; padding: 0 12px; display: flex; align-items: center; gap: 6px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); font-size: 12px !important; font-weight: 600 !important; }\r
.st-body { flex: 1; display: flex; gap: 24px; min-height: 0; }\r
.hubs { width: 200px; flex: none; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; }\r
.hub {\r
  min-height: 58px; padding: 8px 12px; border-radius: 12px; border: 2px solid var(--line); background: #0f141d; color: var(--sub) !important;\r
  display: flex; align-items: center; gap: 12px; text-align: left;\r
}\r
.hub.on { border-color: #ff6a4d; background: #1c1416; color: #ff8a70 !important; box-shadow: 0 0 24px rgba(255, 77, 61, 0.35); }\r
.hub-name { font: 700 16px 'Space Grotesk', 'Segoe UI', sans-serif; color: var(--ink); }\r
.tree-box { flex: 1; min-width: 0; border: 1px solid var(--line); border-radius: 16px; background: rgba(14, 19, 29, 0.6); padding: 18px 22px; display: flex; flex-direction: column; gap: 14px; overflow: auto; }\r
.tree-title { display: flex; align-items: baseline; gap: 10px; }\r
.tree-name { font: 700 20px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.tree { position: relative; width: 652px; height: 392px; align-self: center; margin: 24px 0; flex: none; }\r
.seg { position: absolute; border-radius: 1px; }\r
.node { position: absolute; width: 100px; display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; }\r
.tile { width: 64px; height: 64px; padding: 0; border-radius: 18px; border: 2px solid var(--line); background: #0f141d; color: #66728a !important; display: grid; place-items: center; outline: 2px solid transparent; outline-offset: 4px; }\r
.tile.owned { background: var(--red); border-color: #ff8a70; color: #1a0705 !important; box-shadow: 0 0 26px rgba(255, 77, 61, 0.55); }\r
.tile.buy { background: #1c1416; border-color: #ff6a4d; color: #ff8a70 !important; }\r
.tile.unavailable { border-style: dashed; opacity: 0.55; }\r
.tile.sel { outline-color: var(--ink); }\r
.node-name { font-size: 12px; font-weight: 600; }\r
.node-name.locked, .node-name.unavailable { color: var(--sub); }\r
.legend { display: flex; flex-wrap: wrap; gap: 18px; font-size: 11px; color: var(--sub); }\r
.legend span { display: flex; align-items: center; gap: 6px; }\r
.sw { display: inline-block; width: 12px; height: 12px; border-radius: 4px; box-sizing: border-box; }\r
.sw.owned { background: var(--red); }\r
.sw.buy { border: 2px solid #ff6a4d; }\r
.sw.locked { border: 2px solid var(--line); }\r
.sw.unavailable { border: 2px dashed var(--line); }\r
.detail { width: 270px; flex: none; box-sizing: border-box; padding: 18px; border: 1px solid var(--line); border-radius: 16px; background: rgba(14, 19, 29, 0.94); display: flex; flex-direction: column; gap: 14px; }\r
.d-head { display: flex; align-items: center; gap: 12px; }\r
.d-icon { width: 56px; height: 56px; flex: none; border-radius: 16px; border: 2px solid #ff6a4d; background: #1c1416; color: #ff8a70; display: grid; place-items: center; }\r
.d-name { font: 700 20px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.detail p { margin: 0; font-size: 13px; line-height: 1.5; }\r
.d-rows { display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--line); padding-top: 14px; font-size: 13px; }\r
.d-rows .row { display: flex; justify-content: space-between; gap: 10px; text-align: right; }\r
.buy-btn { min-height: 46px; padding: 8px 12px; border: 0; border-radius: 10px; background: var(--line); color: #c3cbd8 !important; font: 700 14px 'Space Grotesk', 'Segoe UI', sans-serif !important; }\r
.buy-btn.go { background: var(--red); color: #1a0705 !important; font-size: 15px !important; }\r
.buy-btn:disabled { cursor: default !important; }\r
#person-card .btn:disabled { opacity: 0.5; cursor: default; }\r
\r
/* ---- front end: main menu, map select, naming, settings, pause */\r
body.in-menu #abilities, body.in-menu #topbar, body.in-menu #controls, body.in-menu #hint, body.in-menu #ticker, body.in-menu #skill-btn,\r
body.in-menu #pz-prompt, body.in-menu #toasts, body.in-menu #person-card, body.in-menu #attribution { display: none !important; }\r
#hint.off { display: none; }\r
#gear { margin-left: auto; pointer-events: auto; height: auto; width: 52px; }\r
#menu {\r
  position: fixed; inset: 0; z-index: 20; display: grid; place-items: safe center; padding: 24px; box-sizing: border-box; overflow-y: auto;\r
  background: radial-gradient(ellipse at center, rgba(10, 14, 21, 0.55) 0%, rgba(10, 14, 21, 0.9) 70%);\r
}\r
#menu.in-game { background: rgba(10, 14, 21, 0.75); }\r
#menu[hidden], #menu.is-main[hidden] { display: none; }\r
#menu button { font: inherit; color: inherit; cursor: pointer; }\r
#menu h2 { margin: 0; font: 700 24px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.m-card {\r
  width: min(440px, 100%); box-sizing: border-box; padding: 28px; border-radius: 16px; border: 1px solid var(--line);\r
  background: rgba(14, 19, 29, 0.94); display: flex; flex-direction: column; gap: 16px;\r
}\r
.m-card.m-wide { width: min(760px, 100%); }\r
.m-main { align-items: stretch; text-align: center; }\r
.m-title { margin: 0; font: 700 44px/1.05 'Space Grotesk', 'Segoe UI', sans-serif; letter-spacing: -0.01em; }\r
.m-tag { margin: -6px 0 6px; color: var(--sub); font-size: 14px; }\r
.m-buttons { display: flex; flex-direction: column; gap: 10px; }\r
.m-btn {\r
  min-height: 52px; padding: 10px 18px; border-radius: 12px; border: 1px solid var(--line); background: #121825;\r
  font-weight: 600 !important; font-size: 16px !important; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;\r
}\r
.m-btn:hover:not(:disabled) { border-color: #3a4a68; }\r
.m-btn.primary { background: var(--red); border-color: var(--red); color: #1a0705 !important; font-family: 'Space Grotesk', 'Segoe UI', sans-serif !important; font-weight: 700 !important; }\r
.m-btn.small { min-height: 44px; font-size: 14px !important; padding: 6px 14px; flex: none; }\r
.m-btn.danger { color: #ff8a70 !important; }\r
.m-btn:disabled { opacity: 0.45; cursor: default !important; }\r
.m-btn:focus-visible, .m-map:focus-visible, .m-toggle:focus-visible, .m-seg button:focus-visible, .m-back:focus-visible, #menu input:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }\r
.m-sub { display: block; font-size: 12px; font-weight: 400; color: var(--sub); }\r
.m-btn.primary .m-sub { color: #3a0d08; }\r
.m-back { align-self: flex-start; height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: transparent; font-size: 12px !important; font-weight: 600 !important; display: flex; align-items: center; gap: 6px; }\r
.m-maps { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }\r
.m-map {\r
  min-height: 150px; padding: 16px; border-radius: 14px; border: 2px solid #ff6a4d; background: #1c1416; text-align: left;\r
  display: flex; flex-direction: column; gap: 6px; box-shadow: 0 0 24px rgba(255, 77, 61, 0.25);\r
}\r
.m-map.locked { border: 2px dashed var(--line); background: #0f141d; box-shadow: none; color: var(--sub); }\r
.m-map-name { font: 700 18px 'Space Grotesk', 'Segoe UI', sans-serif; display: flex; align-items: center; gap: 8px; }\r
.m-play { margin-top: auto; align-self: flex-start; background: var(--red); color: #1a0705; font-weight: 700; padding: 6px 14px; border-radius: 8px; }\r
.m-note { margin: 0; font-size: 12px; color: var(--sub); }\r
.m-label { font-size: 13px; color: var(--sub); }\r
.m-row { display: flex; gap: 8px; }\r
#menu input {\r
  flex: 1; min-width: 0; height: 48px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line); background: #0f141d;\r
  color: var(--ink); font: 600 17px 'Space Grotesk', 'Segoe UI', sans-serif;\r
}\r
.m-set { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 10px 0; border-top: 1px solid var(--line); font-size: 14px; }\r
.m-toggle { min-width: 64px; height: 36px; border-radius: 18px; border: 1px solid var(--line); background: #0f141d; font-weight: 700 !important; font-size: 13px !important; }\r
.m-toggle.on { background: var(--red); border-color: var(--red); color: #1a0705 !important; }\r
.m-seg { display: flex; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }\r
.m-seg button { width: 52px; height: 36px; border: 0; background: #0f141d; font-weight: 700 !important; font-size: 13px !important; }\r
.m-seg button.on { background: var(--red); color: #1a0705 !important; }\r
.m-credits { margin: 4px 0 0; font-size: 12px; color: var(--sub); line-height: 1.5; }\r
.m-msg { margin: 0; font-size: 13px; color: #ff8a70; }\r
#loading[hidden] { display: none; }\r
\r
/* ---- suspicion and vaccine meters, end screen */\r
.meter { width: 180px; gap: 6px !important; }\r
.meter .row { display: flex; justify-content: space-between; gap: 8px; }\r
.meter .val { color: var(--ink); letter-spacing: 0; text-transform: none; }\r
.bar { height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; }\r
.fill { height: 8px; border-radius: 4px; width: 0; transition: width 0.4s; }\r
.fill.amber { background: #e9a21f; }\r
.fill.blue { background: #3d8bff; }\r
.meter.alarm { border-color: rgba(233, 162, 31, 0.7); }\r
#suspicion-panel[hidden], #vaccine-panel[hidden] { display: none; }\r
#end { position: fixed; inset: 0; z-index: 25; display: grid; place-items: safe center; padding: 24px; box-sizing: border-box; overflow-y: auto; background: rgba(10, 14, 21, 0.8); }\r
#end[hidden] { display: none; }\r
#end button { font: inherit; color: inherit; cursor: pointer; }\r
.end-card { width: min(520px, 100%); box-sizing: border-box; padding: 28px; border-radius: 16px; border: 1px solid var(--line); background: rgba(14, 19, 29, 0.96); display: flex; flex-direction: column; gap: 14px; text-align: center; }\r
.end-card.won { border-color: rgba(255, 77, 61, 0.7); box-shadow: 0 0 40px rgba(255, 77, 61, 0.25); }\r
.end-card.lost { border-color: rgba(61, 139, 255, 0.6); }\r
.end-card h1 { margin: 0; font: 700 34px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.end-card p { margin: 0; color: var(--sub); font-size: 14px; }\r
.end-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; text-align: left; font-size: 13px; border-top: 1px solid var(--line); padding-top: 14px; }\r
.end-stats b { display: block; font: 700 18px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.end-actions { display: flex; gap: 10px; }\r
.end-actions .m-btn { flex: 1; }\r
#person-card .status.isolating { color: #7fb0ff; }\r
\r
/* ---- difficulty select and main-menu unlocks */\r
.m-diffs { display: flex; flex-direction: column; gap: 10px; }\r
.m-diff {\r
  display: flex; align-items: center; gap: 14px; text-align: left; padding: 14px 16px; border-radius: 12px;\r
  border: 2px solid var(--line); background: #0f141d;\r
}\r
.m-diff:not(:disabled):hover { border-color: #ff6a4d; }\r
.m-diff.on { border-color: #ff6a4d; background: #1c1416; }\r
.m-diff:disabled { opacity: 0.5; cursor: default !important; }\r
.m-diff .grow { flex: 1; }\r
.m-diff-name { font: 700 18px 'Space Grotesk', 'Segoe UI', sans-serif; display: flex; align-items: center; gap: 8px; }\r
.m-diff .x { font-size: 12px; color: #ff8a70; font-weight: 700; }\r
.m-unlock-pts { color: #ff8a70; font-weight: 700; }\r
\r
/* ---- end screen score */\r
.stars { display: flex; justify-content: center; gap: 8px; font-size: 34px; line-height: 1; }\r
.star { color: #2a3447; }\r
.star.on { color: #ffb03d; text-shadow: 0 0 18px rgba(255, 176, 61, 0.5); }\r
.tally { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--line); padding-top: 12px; text-align: left; font-size: 13px; }\r
.t-row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }\r
.t-row .sub { margin-left: 8px; }\r
.t-row b { font-variant-numeric: tabular-nums; }\r
.t-row.total { border-top: 1px solid var(--line); padding-top: 8px; margin-top: 2px; font-size: 16px; }\r
.t-row.total b { font: 700 22px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.best { margin-left: 8px; font-size: 11px; font-weight: 700; color: #1a0705; background: #ffb03d; border-radius: 4px; padding: 2px 6px; }\r
.earned { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 10px; border-radius: 10px; background: rgba(255, 77, 61, 0.08); }\r
.earned b { color: #ff8a70; font: 700 18px 'Space Grotesk', 'Segoe UI', sans-serif; }\r
.opened { font-weight: 700; color: #ffb03d; }\r
\r
/* ---- main menu: layout (its look is in the MAIN MENU block at the end) */\r
#menu.is-main { display: block; padding: 0; place-items: normal; }\r
.mm { position: relative; z-index: 1; width: 100%; height: 100%; display: flex; align-items: center; padding: 0 clamp(24px, 6vw, 96px); box-sizing: border-box; }\r
.mm-left { display: flex; flex-direction: column; }\r
.mm-foot { position: absolute; left: clamp(24px, 6vw, 96px); font-size: 11px; }\r
\r
/* the other menu screens pick up the same look */\r
.m-card { background: rgba(10, 14, 21, 0.86); backdrop-filter: blur(10px); border-color: rgba(255, 77, 61, 0.25); box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5); }\r
#menu h2 { font-size: 30px; letter-spacing: -0.02em; }\r
\r
/* ==== skill tree, restyled to match the main menu ==== */\r
#skill-tree {\r
  --c: #ff4d3d;\r
  background: radial-gradient(ellipse at 50% 40%, rgba(10, 14, 21, 0.72), rgba(6, 8, 13, 0.94) 75%) !important;\r
  backdrop-filter: blur(6px) saturate(0.8);\r
  padding: 22px 28px 26px !important;\r
}\r
#skill-tree::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: repeating-linear-gradient(0deg, rgba(255,255,255,0.02) 0 1px, transparent 1px 3px); }\r
#skill-tree > * { position: relative; }\r
#skill-tree .st-head { gap: 18px; align-items: center; }\r
#skill-tree .st-title { display: flex; flex-direction: column; gap: 2px; }\r
#skill-tree .st-kicker { font: 600 11px Inter, sans-serif; letter-spacing: 0.22em; text-transform: uppercase; color: color-mix(in srgb, var(--c) 80%, white); }\r
#skill-tree .st-head h1 { font: 700 34px/1 'Space Grotesk', sans-serif; letter-spacing: -0.02em; margin: 0; }\r
#skill-tree .st-points {\r
  display: flex; align-items: center; gap: 12px; padding: 8px 16px; border-radius: 14px;\r
  background: rgba(255, 77, 61, 0.08); border: 1px solid rgba(255, 77, 61, 0.35);\r
}\r
#skill-tree .st-points .pts { font: 700 30px/1 'Space Grotesk', sans-serif; color: #ff7a5c; text-shadow: 0 0 20px rgba(255, 77, 61, 0.5); }\r
#skill-tree .back { background: rgba(14, 19, 29, 0.7); }\r
\r
/* branch list */\r
#skill-tree .hubs { width: 220px; gap: 6px; }\r
#skill-tree .hub {\r
  min-height: 56px; padding: 8px 12px; border-radius: 12px; border: 1px solid #222b3b; background: rgba(15, 20, 29, 0.7);\r
  display: flex; align-items: center; gap: 12px; color: var(--sub) !important; transition: border-color .15s, background .15s, transform .15s;\r
}\r
#skill-tree .hub:hover { border-color: color-mix(in srgb, var(--c) 50%, transparent); transform: translateX(3px); }\r
#skill-tree .hub.on {\r
  border-color: var(--c); background: linear-gradient(90deg, color-mix(in srgb, var(--c) 22%, transparent), rgba(15, 20, 29, 0.7));\r
  box-shadow: 0 0 24px color-mix(in srgb, var(--c) 25%, transparent); color: var(--ink) !important;\r
}\r
#skill-tree .hub-icon { width: 36px; height: 36px; flex: none; border-radius: 10px; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }\r
#skill-tree .hub-text { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }\r
#skill-tree .hub-name { font: 700 15px 'Space Grotesk', sans-serif; color: var(--ink); }\r
#skill-tree .hub-bar { height: 4px; border-radius: 2px; background: #1e2636; overflow: hidden; }\r
#skill-tree .hub-bar span { display: block; height: 100%; background: var(--c); box-shadow: 0 0 8px var(--c); }\r
#skill-tree .hub-count { font: 700 12px 'Space Grotesk', sans-serif; color: var(--sub); font-variant-numeric: tabular-nums; }\r
\r
/* tree panel */\r
#skill-tree .tree-box {\r
  border: 1px solid color-mix(in srgb, var(--c) 25%, #222b3b); border-radius: 18px; padding: 16px 22px 14px;\r
  background: radial-gradient(ellipse at 30% 50%, color-mix(in srgb, var(--c) 7%, transparent), transparent 70%), rgba(11, 15, 23, 0.72);\r
}\r
#skill-tree .tree-title { display: flex; align-items: center; gap: 10px; }\r
#skill-tree .tree-swatch { width: 10px; height: 10px; border-radius: 3px; background: var(--c); box-shadow: 0 0 12px var(--c); }\r
#skill-tree .tree-name { font: 700 22px 'Space Grotesk', sans-serif; }\r
#skill-tree .tree-progress { font-size: 12px; color: var(--sub); }\r
#skill-tree .tree { margin: 34px 0 18px; }\r
#skill-tree .col-label { position: absolute; top: -28px; width: 100px; text-align: center; font: 700 11px 'Space Grotesk', sans-serif; letter-spacing: 0.2em; color: #3a465c; }\r
#skill-tree .lines { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }\r
#skill-tree .ln { fill: none; stroke: #263044; stroke-width: 2; }\r
#skill-tree .ln.lit { stroke: color-mix(in srgb, var(--c) 55%, transparent); stroke-width: 2.5; filter: drop-shadow(0 0 4px var(--c)); }\r
#skill-tree .ln.done { stroke: var(--c); }\r
#skill-tree .ln-flow { fill: none; stroke: #fff; stroke-width: 2; stroke-dasharray: 6 26; opacity: 0.7; animation: flow 1.6s linear infinite; }\r
@keyframes flow { to { stroke-dashoffset: -32; } }\r
\r
#skill-tree .node { z-index: 1; }\r
#skill-tree .tree.enter .node { animation: pop .45s cubic-bezier(.2, .8, .3, 1.3) both; }\r
@keyframes pop { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: none; } }\r
#skill-tree .tile {\r
  position: relative; width: 64px; height: 64px; border-radius: 50%; border: 2px solid #2a3447; background: #0d121b;\r
  color: #56627a !important; display: grid; place-items: center; outline: none; transition: transform .15s, box-shadow .15s;\r
}\r
#skill-tree .tile:hover { transform: scale(1.08); }\r
#skill-tree .tile.owned {\r
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--c) 85%, white), var(--c) 55%, color-mix(in srgb, var(--c) 60%, black));\r
  border-color: color-mix(in srgb, var(--c) 70%, white); color: #0b0f16 !important;\r
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 18%, transparent), 0 0 28px color-mix(in srgb, var(--c) 70%, transparent);\r
}\r
#skill-tree .tile.buy {\r
  border-color: var(--c); color: var(--c) !important; background: color-mix(in srgb, var(--c) 10%, #0d121b);\r
  animation: ready 2.2s ease-in-out infinite;\r
}\r
@keyframes ready { 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--c) 12%, transparent), 0 0 18px color-mix(in srgb, var(--c) 35%, transparent); } }\r
#skill-tree .tile.unavailable { border-style: dashed; opacity: 0.6; }\r
#skill-tree .tile.sel { box-shadow: 0 0 0 3px #0b0f16, 0 0 0 5px #eef2f7 !important; }\r
#skill-tree .tile.owned.sel { box-shadow: 0 0 0 3px #0b0f16, 0 0 0 5px #eef2f7, 0 0 28px var(--c) !important; }\r
#skill-tree .badge {\r
  position: absolute; right: -4px; bottom: -4px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;\r
  border: 2px solid #0b0f16;\r
}\r
#skill-tree .badge.ok { background: #eef2f7; color: #0b0f16; }\r
#skill-tree .badge.lock { background: #1a2130; color: #6b7890; }\r
#skill-tree .node-name { font: 600 12px Inter, sans-serif; margin-top: 2px; }\r
#skill-tree .node-name.owned { color: color-mix(in srgb, var(--c) 60%, white); }\r
#skill-tree .node-cost { font-size: 11px; color: var(--sub); }\r
#skill-tree .node-cost.buy { color: var(--c); font-weight: 700; }\r
\r
#skill-tree .legend .sw.owned { background: var(--c); }\r
#skill-tree .legend .sw.buy { border-color: var(--c); }\r
#skill-tree .sw { border-radius: 50%; }\r
\r
/* details */\r
#skill-tree .detail {\r
  width: 300px; border-radius: 18px; gap: 14px; padding: 22px;\r
  border: 1px solid color-mix(in srgb, var(--c) 30%, #222b3b);\r
  background: linear-gradient(180deg, color-mix(in srgb, var(--c) 10%, rgba(11, 15, 23, 0.94)), rgba(11, 15, 23, 0.94) 40%);\r
}\r
#skill-tree .d-icon {\r
  width: 84px; height: 84px; border-radius: 50%; display: grid; place-items: center; color: var(--c);\r
  border: 2px solid color-mix(in srgb, var(--c) 60%, transparent); background: color-mix(in srgb, var(--c) 12%, #0d121b);\r
  box-shadow: 0 0 40px color-mix(in srgb, var(--c) 35%, transparent);\r
}\r
#skill-tree .d-icon.owned { background: var(--c); color: #0b0f16; }\r
#skill-tree .d-titles { display: flex; flex-direction: column; gap: 4px; }\r
#skill-tree .d-name { font: 700 26px/1.05 'Space Grotesk', sans-serif; letter-spacing: -0.01em; }\r
#skill-tree .d-state { font-size: 12px; font-weight: 700; color: var(--sub); }\r
#skill-tree .d-state.owned, #skill-tree .d-state.buy { color: var(--c); }\r
#skill-tree .d-tags { display: flex; flex-wrap: wrap; gap: 6px; }\r
#skill-tree .tag { font: 600 11px Inter, sans-serif; padding: 3px 9px; border-radius: 999px; color: color-mix(in srgb, var(--c) 70%, white); background: color-mix(in srgb, var(--c) 14%, transparent); border: 1px solid color-mix(in srgb, var(--c) 30%, transparent); }\r
#skill-tree .detail p { font-size: 14px; line-height: 1.55; color: #cfd6e2; }\r
#skill-tree .d-rows .row { align-items: center; }\r
#skill-tree .chip { display: inline-flex; align-items: center; gap: 4px; font: 700 12px Inter, sans-serif; padding: 4px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.06); color: var(--ink); }\r
#skill-tree .chip.dim { color: var(--sub); }\r
#skill-tree .chip.have { color: color-mix(in srgb, var(--c) 70%, white); background: color-mix(in srgb, var(--c) 14%, transparent); }\r
#skill-tree .row.needs { align-items: flex-start; }\r
#skill-tree .needs-list { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; align-items: center; }\r
#skill-tree .or { font-size: 11px; color: var(--sub); }\r
#skill-tree .buy-btn { min-height: 52px; border-radius: 12px; display: flex; align-items: center; justify-content: center; gap: 8px; }\r
#skill-tree .buy-btn.go {\r
  background: linear-gradient(90deg, var(--c), color-mix(in srgb, var(--c) 70%, white)); color: #0b0f16 !important;\r
  box-shadow: 0 8px 30px color-mix(in srgb, var(--c) 40%, transparent); transition: transform .15s, box-shadow .15s;\r
}\r
#skill-tree .buy-btn.go:hover { transform: translateY(-2px); box-shadow: 0 12px 36px color-mix(in srgb, var(--c) 55%, transparent); }\r
#skill-tree .buy-btn.owned { background: color-mix(in srgb, var(--c) 18%, transparent); color: var(--c) !important; }\r
@media (prefers-reduced-motion: reduce) { #skill-tree *, #skill-tree .ln-flow { animation: none !important; } }\r
#skill-tree .tree-box { overflow: hidden; }\r
\r
.m-vol { display: flex; align-items: center; gap: 10px; }\r
.m-vol input[type=range] { width: 150px; accent-color: var(--red); }\r
.m-vol span { width: 40px; text-align: right; font-variant-numeric: tabular-nums; color: var(--sub); font-size: 13px; }\r
\r
/* ---- first-game tutorial */\r
body.tutorial #pz-prompt { display: none !important; }\r
#tutorial {\r
  position: fixed; z-index: 40; width: 360px; box-sizing: border-box; padding: 16px 18px 18px; border-radius: 14px;\r
  background: rgba(12, 16, 24, 0.97); border: 1px solid rgba(255, 77, 61, 0.55); box-shadow: 0 16px 50px rgba(0, 0, 0, 0.55), 0 0 30px rgba(255, 77, 61, 0.15);\r
  display: flex; flex-direction: column; gap: 8px; transition: left .25s ease, top .25s ease;\r
}\r
#tutorial.corner { left: 24px !important; top: auto !important; bottom: 24px; width: 240px; }\r
#tutorial.corner h3 { font-size: 17px; }\r
#tutorial.corner p { font-size: 13px; }\r
#tutorial.centre { left: 50% !important; top: 50% !important; transform: translate(-50%, -50%); width: 420px; }\r
#tutorial h3 { margin: 0; font: 700 20px 'Space Grotesk', sans-serif; }\r
#tutorial p { margin: 0; font-size: 14px; line-height: 1.5; color: #cfd6e2; }\r
#tutorial button { font: inherit; cursor: pointer; }\r
.tut-head { display: flex; justify-content: space-between; align-items: center; }\r
.tut-step { font: 700 11px Inter, sans-serif; letter-spacing: 0.18em; color: #ff8a70; }\r
.tut-skip { border: 0; background: none; color: var(--sub); font-size: 12px !important; text-decoration: underline; text-underline-offset: 3px; padding: 4px; }\r
.tut-skip:hover { color: var(--ink); }\r
.tut-next { align-self: flex-end; margin-top: 4px; height: 40px; padding: 0 18px; border: 0; border-radius: 10px; background: var(--red); color: #1a0705; font-weight: 700 !important; }\r
.tut-next:focus-visible, .tut-skip:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }\r
.tut-wait { align-self: flex-end; font-size: 12px; color: #ff8a70; animation: blink 1.4s steps(2) infinite; }\r
#tut-ring {\r
  position: fixed; z-index: 39; pointer-events: none; border-radius: 14px; border: 2px solid #ff6a4d;\r
  box-shadow: 0 0 0 9999px rgba(5, 7, 11, 0.35), 0 0 24px rgba(255, 77, 61, 0.6); animation: tutpulse 1.6s ease-in-out infinite;\r
  transition: left .25s ease, top .25s ease, width .25s ease, height .25s ease;\r
}\r
@keyframes tutpulse { 50% { border-color: #ffb03d; } }\r
@media (prefers-reduced-motion: reduce) { #tut-ring, .tut-wait { animation: none; } }\r
\r
/* the tree sits centred in its panel and is scaled to fit by SkillTree.fit() */\r
#skill-tree .tree-box { display: flex; flex-direction: column; }\r
#skill-tree .tree-title { margin-bottom: 8px; }\r
#skill-tree .tree { margin: 34px auto auto; }\r
#skill-tree .legend { margin-top: auto; }\r
#skill-tree .st-body { min-height: 0; }\r
#skill-tree .detail { overflow-y: auto; }\r
\r
.m-map.preview { border-color: #ffb03d; background: #1d1810; box-shadow: 0 0 24px rgba(255, 176, 61, 0.2); }\r
.m-map.preview .m-play { background: #ffb03d; }\r
.m-tag-preview { font: 700 10px Inter, sans-serif; letter-spacing: 0.12em; text-transform: uppercase; color: #1a1205; background: #ffb03d; padding: 2px 6px; border-radius: 4px; }\r
\r
.m-maps { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }\r
.m-won { font: 700 10px Inter, sans-serif; letter-spacing: 0.12em; text-transform: uppercase; color: #0b0f16; background: #5fd38d; padding: 2px 6px; border-radius: 4px; }\r
.m-card.m-wide { width: min(980px, 100%); }\r
\r
/* Map bests, challenges and starting diseases on the menu screens. */\r
.m-best { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--sub); }\r
.m-stars span { color: rgba(255, 255, 255, 0.18); }\r
.m-stars span.on { color: #ffc94d; }\r
.m-challenges { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }\r
.m-ch { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255, 255, 255, 0.03); }\r
.m-ch.done { border-color: rgba(95, 211, 141, 0.5); }\r
.m-ch-tick { width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--line); display: grid; place-items: center; font-size: 13px; color: #5fd38d; flex: none; }\r
.m-ch.done .m-ch-tick { border-color: #5fd38d; }\r
.m-strains { display: grid; gap: 8px; margin: 6px 0 16px; }\r
.m-strain { display: flex; flex-direction: column; gap: 3px; text-align: left; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255, 255, 255, 0.03); color: inherit; font: inherit; cursor: pointer; }\r
.m-strain:hover { border-color: rgba(255, 255, 255, 0.35); }\r
.m-strain.on { border-color: var(--hot, #ff4d3d); background: rgba(255, 77, 61, 0.1); }\r
\r
/* The ability bar: three actions on cooldowns, above the skill tree button. */\r
#abilities { position: fixed; left: 14px; bottom: 162px; display: flex; gap: 8px; }\r
#abilities[hidden] { display: none; }\r
.ab { display: flex; align-items: center; gap: 10px; height: 54px; width: 196px; padding: 0 12px; border: 1px solid var(--line); border-radius: 12px;\r
  background: rgba(14, 19, 29, 0.92); color: var(--ink); font: inherit; text-align: left; cursor: pointer; }\r
.ab:hover:not(:disabled) { border-color: #4a5d82; }\r
.ab:disabled { cursor: default; color: var(--sub); }\r
.ab:disabled .ab-key { opacity: 0.45; }\r
.ab.active { border-color: var(--red); box-shadow: 0 0 0 1px var(--red) inset; color: var(--ink); }\r
.ab:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }\r
.ab-key { flex: none; width: 26px; height: 26px; border-radius: 7px; border: 1px solid var(--line); display: grid; place-items: center; font: 700 13px 'Space Grotesk', sans-serif; }\r
.ab-text { display: flex; flex-direction: column; min-width: 0; }\r
.ab-name { font: 600 13px Inter, 'Segoe UI', sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
.ab-sub { font: 500 11px Inter, 'Segoe UI', sans-serif; color: var(--sub); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }\r
\r
/* End screen: what happened, and challenges completed. */\r
.recap { text-align: left; margin: 14px 0 4px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255, 255, 255, 0.03); }\r
.recap h3 { margin: 0 0 8px; font: 600 12px Inter, sans-serif; letter-spacing: 0.08em; text-transform: uppercase; color: var(--sub); }\r
.recap ol { list-style: none; margin: 0 0 10px; padding: 0; display: grid; gap: 4px; }\r
.recap li { display: flex; gap: 10px; font-size: 13px; }\r
.recap li .d { flex: none; width: 52px; color: var(--sub); font-variant-numeric: tabular-nums; }\r
.recap li.them .t { color: #8ec5ff; }\r
.recap li.end .t { font-weight: 600; }\r
.recap p { margin: 6px 0 0; font-size: 13px; line-height: 1.45; }\r
.recap p.tip { color: #ffc94d; }\r
.ch-done { display: block; margin-top: 4px; color: #5fd38d; font-weight: 600; }\r
\r
/* ---- phones and tablets: touch-sized controls, and a layout that fits a narrow screen. */\r
@media (pointer: coarse) {\r
  #hint { display: none; }\r
  #speed button, .ib { min-width: 48px; min-height: 48px; }\r
}\r
@media (max-width: 900px) {\r
  #topbar { gap: 6px; top: 8px; left: 8px; right: 8px; overflow-x: auto; scrollbar-width: none; pointer-events: auto; padding-right: 60px; }\r
  #topbar::-webkit-scrollbar { display: none; }\r
  #topbar > .panel { flex: 0 0 auto; width: var(--w, 190px); padding: 6px 10px; }\r
  #gear { position: fixed; top: 8px; right: 8px; height: 52px; background: var(--panel); }\r
  #person-card { left: 8px !important; right: 8px !important; top: auto !important; bottom: 8px !important; width: auto !important; max-height: 55vh !important; z-index: 12; }\r
  #abilities { left: 8px; right: 8px; bottom: 132px; }\r
  #abilities .ab { flex: 1 1 0; width: auto; min-width: 0; padding: 0 8px; }\r
  #abilities .ab-key { display: none; }\r
  #skill-btn { left: 8px; bottom: 72px; height: 48px; padding: 0 14px; font-size: 14px; }\r
  #results-btn { left: 8px; bottom: 194px; }\r
  #controls { right: 8px; bottom: 72px; }\r
  #controls .speed-label { display: none; }\r
  #ticker { left: 8px !important; right: 8px !important; bottom: 8px; }\r
  #attribution { bottom: 46px; right: 8px; font-size: 9px; max-width: 70vw; background: none; border: 0; padding: 0; }\r
  #pz-prompt { left: 8px !important; right: 8px !important; top: 96px !important; width: auto !important; transform: none !important; font-size: 13px; }\r
  #toasts { top: 150px !important; }\r
  #menu, #end { padding: 10px; }\r
  .mm { grid-template-columns: 1fr !important; }\r
  .mm-live { display: none !important; }\r
  .m-card { width: 100% !important; max-width: none !important; box-sizing: border-box; }\r
  .m-maps { grid-template-columns: 1fr !important; }\r
  .end-actions { flex-wrap: wrap; }\r
}\r
/* The recap's moments sit two abreast so the end card still fits a laptop screen. */\r
@media (min-width: 700px) { .recap ol { grid-template-columns: 1fr 1fr; column-gap: 18px; } }\r
\r
/* =====================================================================================\r
   QUIET HUD (from the forked session, in dark). The map is the game; the HUD reads like\r
   notes in its margins: no boxes, readouts straight on the map over soft fades at the top\r
   and bottom edges, split by hairlines. Only the red skill tree button keeps a solid shape.\r
   ===================================================================================== */\r
#topbar {\r
  top: 0; left: 0; right: 0; padding: 12px 18px 36px; gap: 0;\r
  background: linear-gradient(180deg, rgba(var(--hud-fade), 0.96) 0%, rgba(var(--hud-fade), 0.85) 58%, rgba(var(--hud-fade), 0) 100%);\r
}\r
#topbar > .panel { background: none; border: 0; border-radius: 0; padding: 0 18px; border-left: 1px solid var(--hud-hair); }\r
#topbar > .panel:first-child { border-left: 0; padding-left: 0; }\r
#topbar .label { font-size: 10px; font-weight: 600; }\r
#topbar .num { font-size: 22px; line-height: 1.1; }\r
#topbar .sub { font-size: 11px; }\r
#infected-panel .num { color: var(--red-soft); }\r
.hot-dot { width: 8px; height: 8px; vertical-align: 3px; box-shadow: 0 0 0 3px rgba(255, 77, 61, 0.22); }\r
#topbar .bar { height: 3px; background: var(--hud-hair); margin: 4px 0 2px; }\r
#topbar .fill { height: 3px; }\r
#topbar .meter.alarm { border-color: transparent; }\r
#topbar .meter.alarm .val { color: var(--amber); }\r
#gear { background: none; border: 0; width: 40px; height: 40px; border-radius: 50%; align-self: center; color: var(--sub); }\r
#gear:hover { background: var(--hud-hover); color: var(--ink); }\r
\r
/* bottom: the news fades into the map instead of sitting in a bar */\r
#ticker {\r
  height: 96px; align-items: flex-end; padding-bottom: 10px; pointer-events: none; border: 0;\r
  background: linear-gradient(0deg, rgba(var(--hud-fade), 0.96) 0%, rgba(var(--hud-fade), 0.82) 40%, rgba(var(--hud-fade), 0) 100%);\r
}\r
#ticker .tag { font-size: 10px; padding: 2px 7px; }\r
#ticker-items span:first-child { color: var(--ink); }\r
#hint, #attribution { background: none; border: 0; padding: 0; color: var(--faint); font-size: 11px; z-index: 2; }\r
#hint { bottom: 44px; left: 18px; }\r
#attribution { bottom: 12px; right: 18px; max-width: none; white-space: nowrap; font-size: 10px; }\r
\r
/* speed and view: quiet pill groups, the current choice filled */\r
#controls { bottom: 68px; right: 18px; gap: 8px; z-index: 2; }\r
#controls .speed-label { background: none; border: 0; padding: 0 4px; font: 700 14px 'Space Grotesk', sans-serif; color: var(--sub); }\r
#speed, #view { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--hud-card); box-shadow: var(--hud-shadow); }\r
#speed .ib { width: 36px; height: 36px; border: 0; border-radius: 50%; background: none; color: var(--sub); }\r
#speed .ib:hover { background: var(--hud-hover); color: var(--ink); }\r
#speed .ib.on { background: var(--red); color: #1a0705; }\r
#view button {\r
  display: flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border: 0; border-radius: 999px; background: none;\r
  font: 600 12px Inter, 'Segoe UI', sans-serif; color: var(--sub); cursor: pointer;\r
}\r
#view button:hover { background: var(--hud-hover); color: var(--ink); }\r
#view button.on { background: var(--ink); color: #131b27; }\r
#view button:focus-visible { outline: 2px solid var(--red); outline-offset: 1px; }\r
.vw-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }\r
.vw-all { background: conic-gradient(var(--red) 0 50%, var(--faint) 0 100%); }\r
.vw-infected { background: var(--red); }\r
.vw-healthy { background: var(--faint); }\r
\r
/* bottom left: abilities as small chips over the one red action */\r
#skill-btn { left: 18px; bottom: 68px; height: 44px; padding: 0 18px; border-radius: 999px; font-size: 15px; z-index: 2; }\r
#abilities { left: 18px; bottom: 122px; gap: 6px; z-index: 2; }\r
.ab { width: auto; max-width: 210px; height: 40px; padding: 0 14px 0 6px; gap: 8px; border: 0; border-radius: 999px; background: var(--hud-card); box-shadow: var(--hud-shadow); }\r
.ab:hover:not(:disabled) { box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.3), var(--hud-shadow); }\r
.ab:disabled { opacity: 0.7; }\r
.ab.active { box-shadow: 0 0 0 2px var(--red), var(--hud-shadow); }\r
.ab-key { width: 28px; height: 28px; border: 0; border-radius: 50%; background: var(--hud-hover); font-size: 13px; }\r
.ab-name { font-size: 12px; }\r
.ab-sub { font-size: 10.5px; }\r
#results-btn { left: 18px; bottom: 170px; border: 0; border-radius: 999px; background: var(--hud-card); box-shadow: var(--hud-shadow); z-index: 2; }\r
\r
/* things that need a container float as soft cards */\r
#person-card, #pz-prompt, .toast { background: var(--hud-card); border: 0; border-radius: 12px; box-shadow: var(--hud-shadow); }\r
#person-card { top: 92px; left: 18px; }\r
#person-card .x, #person-card .lives, #person-card .btn { border-color: var(--hud-hair); }\r
#person-card .btn.on, #person-card .btn.primary { border-color: transparent; }\r
#person-card .routine, #person-card .pair, #person-card .profile { border-top-color: var(--hud-hair); }\r
#pz-prompt { top: 84px; box-shadow: 0 0 0 1px rgba(255, 77, 61, 0.6), var(--hud-shadow); }\r
#toasts { top: 92px; right: 18px; }\r
.toast { padding: 8px 14px; }\r
\r
@media (max-width: 900px) {\r
  #topbar { padding: 8px 8px 26px; }\r
  #topbar > .panel { padding: 0 10px; }\r
  #gear { position: fixed; top: 6px; right: 6px; background: var(--hud-card); }\r
  #abilities { bottom: 120px; }\r
  #skill-btn, #controls { bottom: 52px; }\r
  #view button { padding: 0 9px; }\r
  #view button .vw-dot { display: none; }\r
}\r
\r
/* =====================================================================================\r
   MAIN MENU. The live outbreak is the picture: a light fade on the left for the words,\r
   no scanlines, grain, numbering or boxes. One New game button; the rest are plain links.\r
   ===================================================================================== */\r
#menu.is-main {\r
  background: linear-gradient(90deg, rgba(var(--hud-fade), 0.9) 0%, rgba(var(--hud-fade), 0.7) 26%, rgba(var(--hud-fade), 0) 52%);\r
}\r
#menu.is-main::before, #menu.is-main::after { content: none; }\r
.mm-left { width: min(480px, 100%); gap: 0; }\r
.mm-logo { margin: 0 0 18px; display: flex; align-items: flex-end; font: 700 clamp(56px, 8vw, 104px)/0.92 'Space Grotesk', sans-serif; letter-spacing: -0.035em; color: #f4f6fa; }\r
.mm-word { display: block; }\r
/* the full stop is patient zero: rings spread out from it, slowly */\r
.mm-spot { position: relative; flex: none; width: 0.17em; height: 0.17em; margin: 0 0 0.11em 0.06em; border-radius: 50%; background: var(--red); }\r
.mm-spot i { position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--red); opacity: 0; animation: spread 4.5s cubic-bezier(.2, .6, .3, 1) infinite; }\r
.mm-spot i:nth-child(2) { animation-delay: 1.5s; }\r
.mm-spot i:nth-child(3) { animation-delay: 3s; }\r
@keyframes spread { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(7); opacity: 0; } }\r
.mm-tag { margin: 0 0 30px; max-width: 34ch; color: #c3ccd9; font-size: 17px; line-height: 1.5; }\r
.mm-new {\r
  align-self: flex-start; height: 54px; padding: 0 30px; border: 0; border-radius: 10px; background: var(--red); color: #1a0705 !important;\r
  font: 700 19px 'Space Grotesk', sans-serif !important; transition: background 0.15s, transform 0.15s;\r
}\r
.mm-new:hover { background: #ff6352; transform: translateY(-1px); }\r
.mm-new:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }\r
.mm-links { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; margin-top: 22px; }\r
.mm-link {\r
  padding: 7px 0; border: 0; background: none; text-align: left; font: 600 17px Inter, sans-serif !important; color: #dde3ec !important;\r
  text-decoration: underline; text-decoration-color: transparent; text-underline-offset: 5px; transition: text-decoration-color 0.15s, color 0.15s;\r
}\r
.mm-link:hover:not(:disabled) { color: #fff !important; text-decoration-color: var(--red); }\r
.mm-link:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; border-radius: 2px; }\r
.mm-link:disabled { color: var(--faint) !important; cursor: default !important; }\r
.mm-note { margin-left: 8px; font-size: 13px; font-weight: 400; color: var(--sub); }\r
.mm-hot { color: var(--red-soft); font-weight: 600; }\r
\r
/* the outbreak behind the menu, captioned like a photo rather than boxed like a dashboard */\r
.mm-live {\r
  position: absolute; right: clamp(20px, 3vw, 44px); bottom: 26px; width: 300px; padding: 0; border: 0; border-radius: 0;\r
  background: none; box-shadow: none; backdrop-filter: none; text-align: right; display: block;\r
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8), 0 0 12px rgba(0, 0, 0, 0.6);\r
}\r
.mm-live p { margin: 0; }\r
.mm-live-place { font-size: 12px; color: var(--sub); font-variant-numeric: tabular-nums; }\r
.mm-live-count { margin: 4px 0 !important; font-size: 13px; color: #c3ccd9; }\r
.mm-live-count b { font: 700 24px 'Space Grotesk', sans-serif; color: var(--red-soft); font-variant-numeric: tabular-nums; margin-right: 4px; }\r
.mm-live-news { font-size: 12px; color: var(--sub); font-style: italic; }\r
.mm-foot { bottom: 26px; color: var(--faint); }\r
#menu.is-main .mm-logo, #menu.is-main .mm-tag, #menu.is-main .mm-new, #menu.is-main .mm-links { animation: none; }\r
@media (prefers-reduced-motion: reduce) { .mm-spot i { animation: none; } }\r
@media (max-width: 900px) { .mm-live { display: none; } .mm-logo { font-size: clamp(44px, 13vw, 80px); } }\r
#skill-tree::before { content: none; } /* no scanlines */\r
.mm-link { display: flex; align-items: baseline; max-width: 100%; white-space: nowrap; }\r
.mm-note { overflow: hidden; text-overflow: ellipsis; min-width: 0; }\r
#attribution { bottom: 44px; } /* above the news, not on it */\r
\r
/* ---- map events: threats to stop, cases to collect, crowds to stir (ui/MapEvents.ts) */\r
#events { position: fixed; inset: 0; z-index: 1; pointer-events: none; }\r
#events[hidden] { display: none; }\r
.ev { position: absolute; left: 0; top: 0; width: 0; height: 0; padding: 0; border: 0; background: none; color: var(--ink); font: inherit; cursor: pointer; pointer-events: none; }\r
.ev > * { pointer-events: auto; }\r
.ev-case > span {\r
  position: absolute; left: -15px; top: -15px; width: 30px; height: 30px; border-radius: 50%;\r
  display: grid; place-items: center; background: var(--red); color: #fff; font: 700 13px 'Space Grotesk', Inter, sans-serif;\r
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); transition: transform 0.12s ease-out;\r
}\r
.ev-case:hover > span { transform: scale(1.12); }\r
.ev-box {\r
  position: absolute; left: 0; bottom: 26px; transform: translateX(-50%);\r
  display: flex; align-items: flex-start; gap: 9px; width: max-content; max-width: 260px; padding: 9px 13px 9px 9px;\r
  border-radius: 12px; background: var(--hud-card); box-shadow: var(--hud-shadow); text-align: left;\r
  transition: background 0.12s;\r
}\r
.ev-card:hover .ev-box { background: rgba(34, 44, 62, 0.95); }\r
.ev-stem { position: absolute; left: -1px; bottom: 0; width: 2px; height: 26px; background: var(--ev-c); opacity: 0.7; }\r
.ev-stem::after { content: ''; position: absolute; left: -3px; bottom: -4px; width: 8px; height: 8px; border-radius: 50%; background: var(--ev-c); }\r
.ev-threat { --ev-c: #5cb8ff; }\r
.ev-chance { --ev-c: var(--red); }\r
.ev-clock { flex: none; margin-top: 1px; }\r
.ev-track { fill: none; stroke: var(--hud-hair); stroke-width: 2.5; }\r
.ev-left { fill: none; stroke: var(--ev-c); stroke-width: 2.5; stroke-linecap: round; }\r
.ev-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }\r
.ev-title { font-size: 13px; font-weight: 600; line-height: 1.3; }\r
.ev-sub { font-size: 12px; font-weight: 600; color: var(--ev-c); }\r
.ev-lands { font-size: 11px; color: var(--sub); }\r
.ev-card.short .ev-sub { color: var(--faint); }\r
.ev-card.short { cursor: default; }\r
/* Off screen: the marker waits at the edge, without its stem. */\r
.ev.edge .ev-stem { display: none; }\r
.ev-card.edge .ev-box { bottom: auto; top: 0; transform: translate(-50%, -50%); }\r
.ev.nope .ev-box, .ev.nope > span { animation: ev-nope 0.3s; }\r
@keyframes ev-nope { 25% { margin-left: -4px; } 75% { margin-left: 4px; } }\r
@media (max-width: 700px) { .ev-box { max-width: 200px; } .ev-lands { display: none; } }\r
\r
/* A cluster: its points in a red disc, with the time it has left as a ring round it. */\r
.ev-badge { position: relative; flex: none; width: 44px; height: 44px; display: grid; place-items: center; margin: -2px 0 -2px -2px; }\r
.ev-badge .ev-clock { position: absolute; inset: 0; margin: 0; }\r
.ev-badge b {\r
  width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center;\r
  background: var(--red); color: #fff; font: 700 14px 'Space Grotesk', Inter, sans-serif;\r
}\r
.ev-cluster .ev-box { align-items: center; }\r
.ev-cluster .ev-sub { color: var(--sub); font-weight: 500; }\r
.ev-card:hover .ev-badge b { transform: scale(1.08); }\r
.ev-badge b { transition: transform 0.12s ease-out; }\r
\r
/* Arriving: the stem grows up from the pin, then the card springs out of its top. The card is\r
   scaled round the point of its stem (left edge, bottom; top-left when pinned to a screen edge). */\r
.ev-box { transform-origin: 0 100%; }\r
.ev-card.edge .ev-box { transform-origin: 0 0; }\r
.ev-stem { transform-origin: 50% 100%; }\r
.ev-card .ev-stem { animation: ev-stem 0.18s ease-out backwards; }\r
.ev-card .ev-box { animation: ev-in 0.42s cubic-bezier(0.2, 0.9, 0.3, 1.25) 0.12s backwards; }\r
@keyframes ev-stem { from { transform: scaleY(0); } }\r
@keyframes ev-in { from { scale: 0.3; opacity: 0; } 60% { opacity: 1; } }\r
\r
/* Leaving: snapped up when clicked, sunk and faded when it runs out. */\r
.ev.ev-taken .ev-box { animation: ev-taken 0.3s ease-in forwards; }\r
.ev.ev-gone .ev-box { animation: ev-gone 0.35s ease-in forwards; }\r
.ev.ev-taken .ev-stem, .ev.ev-gone .ev-stem { animation: ev-fade 0.25s ease-in forwards; }\r
@keyframes ev-taken { 30% { scale: 1.1; opacity: 1; } to { scale: 0.6; opacity: 0; } }\r
@keyframes ev-gone { to { scale: 0.85; opacity: 0; translate: 0 8px; } }\r
@keyframes ev-fade { to { opacity: 0; } }\r
\r
/* Clicked: a ring and eight sparks thrown out from where it was. */\r
.ev-burst { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }\r
.ev-burst i { position: absolute; display: block; }\r
.ev-ring {\r
  left: -14px; top: -14px; width: 28px; height: 28px; border-radius: 50%;\r
  border: 3px solid var(--ev-c); animation: ev-ring 0.5s cubic-bezier(0.2, 0.7, 0.3, 1) forwards;\r
}\r
.ev-spark {\r
  left: -1.5px; top: -5px; width: 3px; height: 10px; border-radius: 2px; background: var(--ev-c);\r
  rotate: var(--a); animation: ev-spark 0.55s cubic-bezier(0.15, 0.8, 0.3, 1) forwards;\r
}\r
@keyframes ev-ring { from { scale: 0.6; opacity: 1; } to { scale: 3.2; opacity: 0; border-width: 1px; } }\r
@keyframes ev-spark { from { translate: 0 0; opacity: 1; } to { translate: calc(sin(var(--a)) * 44px) calc(cos(var(--a)) * -44px); opacity: 0; } }\r
\r
/* The points flying up into the total. */\r
.ev-fly {\r
  position: fixed; left: 0; top: 0; z-index: 50; pointer-events: none;\r
  font: 700 24px 'Space Grotesk', Inter, sans-serif; color: var(--red-soft);\r
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.55);\r
}\r
#points-panel.bump #points { animation: pts-bump 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.3); }\r
@keyframes pts-bump { 0% { color: var(--red-soft); translate: 0 -5px; } 100% { color: inherit; translate: 0 0; } }\r
#points { display: inline-block; }\r
\r
@media (prefers-reduced-motion: reduce) {\r
  .ev-card .ev-stem, .ev-card .ev-box, #points-panel.bump #points { animation: none; }\r
  .ev.ev-taken .ev-box, .ev.ev-gone .ev-box { animation: ev-fade 0.2s forwards; }\r
}\r
`,or=/#skill-tree|^\.(st-|hub|tree|lines|ln|col-label|node|tile|badge|legend|sw\b|detail|d-|tag|row|needs|chip|or\b|buy-btn)/;function at(e){if(e instanceof CSSStyleRule)return e.selectorText===":root"?`:root { ${[...e.style].filter(r=>r.startsWith("--")).map(r=>`${r}: ${e.style.getPropertyValue(r)};`).join(" ")} }`:e.selectorText.split(",").some(t=>or.test(t.trim()))?e.cssText:"";if(e instanceof CSSKeyframesRule)return e.cssText;if(e instanceof CSSMediaRule){const t=[...e.cssRules].map(at).join(`
`);return t?`@media ${e.conditionText} { ${t} }`:""}return""}function sr(){const e=new CSSStyleSheet;e.replaceSync(ar.replace(/@import[^;]+;/g,""));const t=new CSSStyleSheet;t.replaceSync([...e.cssRules].map(at).filter(Boolean).join(`
`)),document.adoptedStyleSheets=[...document.adoptedStyleSheets,t]}const _e=10,ir=25,C={park:"#1d3a2e",water:"#134a57",road:["#55657f","#465670","#3a495f","#2f3c50","#283446"],rail:"#3d4a5e",building:"#3a4a66",buildingEdge:"#4d6082",bg:"#131b27",ireland:"#182030",land:"#1f2939",edge:"#2f3a4f",border:"rgba(255,255,255,0.05)",link:"rgba(170,190,220,0.07)",dot:"#d3ddec",label:"#9aa6b8"},P=document.getElementById("uk"),p=P.getContext("2d"),T=e=>document.getElementById(e),Y=await(await fetch("/point-of-contact/uk/uk.json")).json(),Q=!!document.getElementById("vs-players"),v=Q?new nt(Y):new Zt(new Rt(Y)),g=v instanceof nt?v:null,k=Y.areas,Ie=["255, 77, 61","53, 208, 192"],O=["#ff4d3d","#35d0c0"],W=Q?[0,1]:[0];function Xe(e){let t=-1,r=0;for(const n of W){const o=v.active(n,e);o>r&&(r=o,t=n)}if(t===-1){for(const n of W)if(v.reachedAt(n,e)>=0)return n}return t}const ot=new Map;for(const[e,t]of[["Westminster & City of London","London"],["Birmingham","Birmingham"],["Manchester","Manchester"],["Leeds","Leeds"],["Liverpool","Liverpool"],["Newcastle upon Tyne","Newcastle"],["Bristol","Bristol"],["Sheffield","Sheffield"],["Nottingham","Nottingham"],["Glasgow City","Glasgow"],["City of Edinburgh","Edinburgh"],["Aberdeen City","Aberdeen"],["Cardiff","Cardiff"],["Belfast","Belfast"],["Plymouth","Plymouth"],["Southampton","Southampton"],["Norwich","Norwich"],["Highland","Highlands"],["Kingston upon Hull","Hull"],["Swansea","Swansea"],["Derry","Derry"]]){const r=Y.areas.findIndex(n=>n.name===e);r>=0&&ot.set(r,t)}const st=e=>{const t=new Path2D;for(let r=0;r<e.length;r+=2)(r?t.lineTo:t.moveTo).call(t,e[r],e[r+1]);return t.closePath(),t},Le=new Path2D,it=new Path2D;for(const e of Y.land)(e.uk?Le:it).addPath(st(e.pts));const Z=Y.outlines.map(e=>{const t=new Path2D;for(const r of e)t.addPath(st(r));return e.length?t:null}),lt=new Path2D;for(const e of Z)e&&lt.addPath(e);const lr=Y.outlines.map(e=>{const t=[1/0,1/0,-1/0,-1/0];for(const r of e)for(let n=0;n<r.length;n+=2)t[0]=Math.min(t[0],r[n]),t[1]=Math.min(t[1],r[n+1]),t[2]=Math.max(t[2],r[n]),t[3]=Math.max(t[3],r[n+1]);return t});function dt(e,t){p.setTransform(1,0,0,1,0,0);for(let r=0;r<Z.length;r++){const n=Z[r],o=lr[r];if(n&&e>=o[0]&&e<=o[2]&&t>=o[1]&&t<=o[3]&&p.isPointInPath(n,e,t))return r}return-1}let A=0,I=0,E=1;const x={cx:-30,cy:-60,s:1};function pt(){E=Math.min(window.devicePixelRatio,2),A=window.innerWidth,I=window.innerHeight,P.width=A*E,P.height=I*E,P.style.width=`${A}px`,P.style.height=`${I}px`}function dr(){x.cx=-70,x.cy=-80,x.s=Math.min(A/760,I/1120)}const B=e=>A/2+(e-x.cx)*x.s,G=e=>I/2-(e-x.cy)*x.s,fe=e=>x.cx+(e-A/2)/x.s,ue=e=>x.cy-(e-I/2)/x.s,De=()=>p.setTransform(x.s*E,0,0,-x.s*E,(A/2-x.cx*x.s)*E,(I/2+x.cy*x.s)*E);pt();dr();window.addEventListener("resize",()=>{pt()});let H=null,D=-1;const j=()=>x.s>=pe;P.addEventListener("contextmenu",e=>e.preventDefault());P.addEventListener("pointerdown",e=>{H={x:e.clientX,y:e.clientY,moved:0,turn:e.button===2},P.setPointerCapture(e.pointerId)});P.addEventListener("pointermove",e=>{if(H){const t=e.clientX-H.x,r=e.clientY-H.y;if(H.moved+=Math.abs(t)+Math.abs(r),j()&&M)if(H.turn)M.yaw+=t*.005,M.tilt=Math.min(.6,Math.max(-.9,M.tilt+r*.004));else{const n=M.yaw,o=1/Math.max(.35,Math.cos(M.pitch(x.s)));x.cx-=(t*Math.cos(n)-r*o*Math.sin(n))/x.s,x.cy-=(t*Math.sin(n)-r*o*Math.cos(n))/x.s}else x.cx-=t/x.s,x.cy+=r/x.s;H.x=e.clientX,H.y=e.clientY}D=ct(e.clientX,e.clientY),hr(e.clientX,e.clientY)});P.addEventListener("pointerup",e=>{const t=H&&H.moved<6;if(H=null,!t)return;if(ge(),j()&&M){const n=M.personAt(e.clientX,e.clientY,A,I);if(n){gr(n,e.clientX,e.clientY);return}}const r=ct(e.clientX,e.clientY);if(!(r<0)){if(v.me!==-1&&!Pe()){j()||pr(r);return}g&&N>=0&&(g.play(N,r),N=-1,xe="")}});const Pe=()=>g?!!(g.me!==-1&&g.state?.strains[g.me].placed):v.started;let $=null;function pr(e){$={from:{...x},to:{cx:k[e].x,cy:k[e].y,s:320},t:0}}function cr(e){if(!$)return;$.t=Math.min(1,$.t+e/1.4);const t=$.t<.5?2*$.t*$.t:1-(-2*$.t+2)**2/2;x.cx=$.from.cx+($.to.cx-$.from.cx)*t,x.cy=$.from.cy+($.to.cy-$.from.cy)*t,x.s=Math.exp(Math.log($.from.s)+(Math.log($.to.s)-Math.log($.from.s))*t),$.t>=1&&($=null)}P.addEventListener("pointerdown",()=>{$=null});P.addEventListener("pointerleave",()=>{D=-1,T("uk-tip").hidden=!0});P.addEventListener("wheel",e=>{e.preventDefault();const t=fe(e.clientX),r=ue(e.clientY),n=j();$=null,x.s=Math.min(4e3,Math.max(.3,x.s*Math.exp(-e.deltaY*.0015))),n||(x.cx=t-(e.clientX-A/2)/x.s,x.cy=r+(e.clientY-I/2)/x.s)},{passive:!1});function ct(e,t){if(j()){const a=M?.groundAt(e,t,A,I);return a?Ne(a[0],a[1]):-1}const r=dt(fe(e),ue(t));if(r>=0)return r;let n=-1,o=784;return k.forEach((a,s)=>{const i=(B(a.x)-e)**2+(G(a.y)-t)**2;i<o&&(o=i,n=s)}),n}const le=new Map;function Ne(e,t){const r=Math.round(e*4)*1e5+Math.round(t*4),n=le.get(r);if(n!==void 0)return n;let o=dt(e,t);if(o<0){let a=1/0;k.forEach((s,i)=>{const l=(s.x-e)**2+(s.y-t)**2;l<a&&(a=l,o=i)})}return le.size>5e4&&le.clear(),le.set(r,o),o}const X=e=>Math.round(e).toLocaleString();function hr(e,t){const r=T("uk-tip");if(D<0){r.hidden=!0;return}const n=k[D],o=W.map(h=>{const c=v.reachedAt(h,D),m=v.reachedFrom(h,D);if(c<0)return"";const u=Q?`${R[h]}: `:"";return`<span style="color:${O[h]}">${u}${X(v.active(h,D)+v.had(h,D))} caught it · ${X(v.active(h,D))} have it now</span><span>First case on day ${Math.floor(c)+1}${m>=0?`, from ${L(k[m].name)}`:""}</span>`}).join(""),a=v.me!==-1&&!Pe(),s=g?.locked.has(D)?"<span>Locked down</span>":"",i=g&&N>=0&&g.me!==-1&&v.active(1-g.me,D)>=1?"<span>Click to play your card here</span>":"",l=g?.state?.cities.find(h=>h.area===D),d=l?`<span>${l.capital?"Capital":"City"}: ${l.holder===-1?"nobody holds it yet":`held by ${R[l.holder]}`}</span>`:"";r.innerHTML=`<b>${L(n.name)}</b><span>${X(n.pop)} people</span>${o||(a?"<span>Click to zoom in and pick someone</span>":"<span>No cases yet</span>")}${d}${s}${i}`,r.hidden=!1,r.style.transform=`translate(${Math.min(e+16,A-250)}px, ${Math.min(t+16,I-110)}px)`}function ht(e){let t=2166136261;for(const i of`${e.key}#${e.i}`)t=Math.imul(t^i.charCodeAt(0),16777619);const r=()=>(t=Math.imul(t^t>>>15,2246822507),t=Math.imul(t^t>>>13,3266489909),((t^=t>>>16)>>>0)/4294967296),n=16+Math.floor(r()*70),o=(n>60&&r()<.6?Fe:we)[Math.floor(r()*(n>60?Fe.length:we.length))]??we[0],a=He[Math.floor(r()*He.length)],s=n<19?["Sixth-former","Apprentice","Shop assistant"]:n>66?["Retired","Retired","Volunteer"]:fr;return{name:`${o} ${a}`,age:n,job:s[Math.floor(r()*s.length)]}}const fr=["Nurse","Bus driver","Teacher","Barista","Electrician","Office worker","Delivery driver","Chef","Student","Care worker","Builder","Shop manager","Accountant","Cleaner","Hairdresser","Software developer","Warehouse worker","Pharmacist","Taxi driver","Solicitor"],ur=e=>e===-1?"Healthy":e===2?"Has had it":Q?`Has ${R[e]}`:"Has it";let me=null;function mr(e,t,r){e.hidden=!1,e.style.transform=`translate(${Math.min(t+18,A-e.offsetWidth-12)}px, ${Math.min(Math.max(r-30,90),I-e.offsetHeight-12)}px)`}function gr(e,t,r){if(!M)return;M.selected=e,me=e;const n=ht(e),o=T("uk-person"),a=v.me!==-1&&!Pe(),s=M.stateOf(e)??-1;let i="";if(g&&g.me!==-1&&g.started&&g.state){const l=g.me,d=g.state.strains[l],h=(d.street[e.area]??0)-g.hours,c=s===1-l?"report":s===-1?"pub":null;if(c){const m=nr[c],u=h>0?"You acted here today already":d.points<m.cost?`Needs ${m.cost} points`:c==="pub"&&v.active(l,e.area)<1?"Your strain is not in this area yet":"";i=`<button class="pc-go" data-act="${c}" ${u?"disabled":""}>${m.name} · ${m.cost} pts</button><span class="pc-why">${u||m.desc}</span>`}}o.innerHTML=`<b>${L(n.name)}</b><span>${n.age} · ${L(n.job)}</span><span>${L(k[e.area].name)}</span>
    <span class="pc-state" style="${s===0||s===1?`color:${O[s]}`:""}">${ur(s)}</span>
    ${a?`<button class="pc-go" data-go>Make ${L(n.name.split(" ")[0])} patient zero</button>`:i}`,mr(o,t,r)}T("uk-person").addEventListener("click",e=>{if(!me||!M)return;const t=e.target,r=me,n=t.closest("[data-act]")?.dataset.act;if(n&&g){g.street(n,r.area),ge();return}if(!t.closest("[data-go]"))return;const o=ht(r),a=M.whereIs(r);if(g){if(g.me===-1)return;g.place(r.area,{name:o.name,x:a?.[0]??k[r.area].x,y:a?.[1]??k[r.area].y}),M.force(r,g.me)}else v.click(r.area),M.force(r,0);ge()});function ge(){T("uk-person").hidden=!0,me=null,M&&(M.selected=null)}window.addEventListener("keydown",e=>{e.key==="Escape"&&(ge(),N=-1)});let N=-1,xe="";function xr(){const e=document.getElementById("vs-cards");if(!e||!g)return;const t=g.me===-1?null:g.state?.strains[g.me];if(e.hidden=!t||!g.started||g.state?.winner!==null,!t)return;const r=JSON.stringify([t.hand,t.shield,N,Math.floor((t.until.nextCard-g.hours)/24)]);if(r===xe)return;xe=r;const n=Math.max(0,Math.ceil((t.until.nextCard-g.hours)/24));e.innerHTML=t.hand.map((o,a)=>{const s=ke.find(i=>i.id===o);return`<button class="vs-card${N===a?" aim":""}" data-slot="${a}"><b>${L(s.name)}</b><span>${L(s.desc)}</span>${s.target?"<small>Pick one of their areas</small>":""}</button>`}).join("")+`<p class="vs-hand">${t.shield?"Cover-up ready · ":""}${t.hand.length<3?`New card in ${n} day${n===1?"":"s"}`:"Hand full"}</p>`}document.getElementById("vs-cards")?.addEventListener("click",e=>{const t=e.target.closest("[data-slot]");if(!t||!g||g.me===-1||!g.state)return;const r=Number(t.dataset.slot),n=g.state.strains[g.me].hand[r],o=ke.find(a=>a.id===n);if(o){if(o.target){N=N===r?-1:r,xe="";return}g.play(r),N=-1}});const K=new Map;function br(){const e=document.getElementById("vs-events");if(!e||!g?.state)return;const t=g.hours,r=new Set;for(const n of g.state.events){const o=n.by===-1&&n.until>t,a=n.by!==-1&&K.has(n.id)&&!K.get(n.id).dataset.gone;if(!o&&!a)continue;r.add(n.id);let s=K.get(n.id);if(!s){s=document.createElement("button"),s.className="vs-ev",s.dataset.ev=String(n.id);const h=rr[n.kind],c=n.kind==="flight"?`${U[re[n.route].a].name} to ${U[re[n.route].b].name}`:k[n.area].name;s.innerHTML=`<b>${L(h.name)}</b><span>${L(c)}</span><small>${L(h.desc)}</small><i></i>`,e.appendChild(s),K.set(n.id,s)}if(o)s.querySelector("i").style.width=`${Math.max(0,(n.until-t)/48*100)}%`;else if(!s.classList.contains("taken")){const h=s;s.classList.add("taken"),setTimeout(()=>{h.dataset.gone="1"},1600),s.style.setProperty("--side",O[n.by]),s.querySelector("small").textContent=n.by===g.me?"Yours":`${R[n.by]} got it`}const i=k[n.area];let l,d;if(j()&&M){const h=M.screenOf(i.x,i.y,A,I);l=h?h[0]:A/2,d=h?h[1]:I/2}else l=B(i.x),d=G(i.y);l=Math.min(A-120,Math.max(120,l)),d=Math.min(I-200,Math.max(130,d)),s.style.transform=`translate(${l}px, ${d}px) translate(-50%, -100%)`}for(const[n,o]of K)r.has(n)||(o.remove(),K.delete(n))}document.getElementById("vs-events")?.addEventListener("click",e=>{const t=e.target.closest("[data-ev]");t&&g&&!t.classList.contains("taken")&&g.claim(Number(t.dataset.ev))});const Be=T("uk-speed");["Pause","1×","2×"].forEach((e,t)=>{const r=document.createElement("button");r.textContent=e,r.addEventListener("click",()=>v.setSpeed(t)),Be.appendChild(r)});window.addEventListener("keydown",e=>{e.code==="Space"&&(e.preventDefault(),v.setSpeed(v.speed?0:1)),(e.key==="1"||e.key==="2")&&v.setSpeed(Number(e.key))});let q=0;function vr(){const e=T("uk-feed"),t=v.firstCases;for(t.length<q&&(q=0,e.innerHTML="");q<t.length;q++){const n=t[q],o=k[n.area];if(q>12&&o.pop<25e4&&n.from>=0)continue;const a=document.createElement("li"),s=Q?`<b style="color:${O[n.side]}">${R[n.side]}</b> `:"",i=n.from<0&&g?g.state?.strains[n.side].zero:null;for(a.innerHTML=n.from<0?`<span class="d">Day ${Math.floor(n.day)+1}</span>${s}Patient zero${i?` ${L(i.name)}`:""}, ${L(o.name)}`:n.via==="air"?`<span class="d">Day ${Math.floor(n.day)+1}</span>${s}${L(o.name)}, flown in from ${L(k[n.from].name)}`:n.via==="animals"?`<span class="d">Day ${Math.floor(n.day)+1}</span>${s}${L(o.name)}, carried by animals from ${L(k[n.from].name)}`:`<span class="d">Day ${Math.floor(n.day)+1}</span>${s}${L(o.name)}, from ${L(k[n.from].name)} <span class="c">${X(n.commuters)} commute between them</span>`,e.prepend(a);e.children.length>5;)e.lastElementChild.remove()}const r=g?.state?.moves??[];for(r.length<ee&&(ee=0);ee<r.length;ee++){const n=r[ee],o=document.createElement("li"),a=R[1-n.side],s=n.area>=0?L(k[n.area].name):"",i={tipoff:`tipped off the authorities: ${s} locks down`,muscle:`muscled in on ${a} in ${s}`,ground:`grounded ${a}'s flights`,travelban:`got a travel ban on ${a}`,rumour:`ran a scare story about ${a}`,leak:`leaked a sample of ${a} to the labs`,strike:"called a lab strike: vaccine research against them stops",coverup:"has a cover-up ready","event:festival":`took the festival in ${s}`,"event:hotspot":`took the mutation hotspot in ${s}`,"event:flight":`got a carrier on the flight to ${s}`,"event:lab":`broke into the vaccine lab in ${s}`,"street:pub":`took someone to the pub in ${s}`,"street:report":`reported one of ${a}'s carriers in ${s}`},l=ke.find(h=>h.id===n.id)?.name??n.id,d=n.blocked?`played ${l}, but ${a}'s cover-up stopped it`:i[n.id]??n.id;for(o.className="move",o.innerHTML=`<span class="d">Day ${Math.floor(n.day)+1}</span><b style="color:${O[n.side]}">${R[n.side]}</b> ${d}`,e.prepend(o);e.children.length>5;)e.lastElementChild.remove()}}let ee=0;function ft(){if(p.setTransform(E,0,0,E,0,0),p.fillStyle=C.bg,p.fillRect(0,0,A,I),j())return;De(),p.fillStyle=C.ireland,p.fill(it),p.fillStyle=C.land,p.fill(Le);const e=Math.min(1,Math.max(0,(x.s-_e)/(ir-_e)));e>0&&kr(e);for(let a=0;a<Z.length;a++){const s=Z[a];if(!s)continue;const i=Xe(a);for(const l of W.slice().sort(d=>d===i?1:-1)){if(v.reachedAt(l,a)<0)continue;const d=(v.active(l,a)+v.had(l,a))/k[a].pop;p.fillStyle=`rgba(${Ie[l]}, ${((.06+.5*Math.min(1,d*1.6))*(1-.55*e)*(l===i?1:.6)).toFixed(3)})`,p.fill(s)}}if(p.lineWidth=1/x.s,p.strokeStyle=C.border,p.stroke(lt),p.strokeStyle=C.edge,p.stroke(Le),g?.locked.size){p.setLineDash([5/x.s,4/x.s]),p.lineWidth=1.3/x.s,p.strokeStyle="rgba(238, 242, 247, 0.5)";for(const a of g.locked){const s=Z[a];s&&p.stroke(s)}p.setLineDash([])}p.setTransform(E,0,0,E,0,0);const t=Math.min(1,Math.max(0,1-(x.s-40)/120));if(t<=0)return;p.globalAlpha=t,p.lineCap="round",p.strokeStyle=C.link,p.lineWidth=1,p.beginPath();for(const[a,s,i]of Y.links)i>=3e3&&(p.moveTo(B(k[a].x),G(k[a].y)),p.lineTo(B(k[s].x),G(k[s].y)));p.stroke(),p.globalCompositeOperation="lighter";for(const a of W)Y.links.forEach(([s,i],l)=>{const d=v.linkCarried(a,l);if(d<0)return;const h=Math.exp(-(v.hours-d)/48);p.strokeStyle=`rgba(${Ie[a]}, ${(.35+.65*h).toFixed(3)})`,p.lineWidth=1.2+2*h,p.beginPath(),p.moveTo(B(k[s].x),G(k[s].y)),p.lineTo(B(k[i].x),G(k[i].y)),p.stroke()});p.globalCompositeOperation="source-over";const r=Math.min(2.5,Math.max(.7,Math.sqrt(x.s/.9)));if(k.forEach((a,s)=>{const i=B(a.x),l=G(a.y);if(i<-20||l<-20||i>A+20||l>I+20)return;const d=(1.3+Math.sqrt(a.pop)/330)*r,h=Xe(s),c=h!==-1;if(p.beginPath(),p.arc(i,l,d,0,Math.PI*2),p.fillStyle=c?O[h]:C.dot,p.globalAlpha=(c?1:.45)*t,p.fill(),p.globalAlpha=t,c){const m=Math.min(1,v.active(h,s)/a.pop*12);m>.02&&(p.beginPath(),p.arc(i,l,d*.55*m+.6,0,Math.PI*2),p.fillStyle="#ffd2c8",p.fill())}s===D&&(p.beginPath(),p.arc(i,l,d+4,0,Math.PI*2),p.strokeStyle="#fff",p.lineWidth=1.5,p.stroke())}),g?.state)for(const a of g.state.cities){const s=k[a.area],i=B(s.x),l=G(s.y),d=(6+Math.sqrt(s.pop)/220)*r;p.globalAlpha=t,p.strokeStyle=a.holder===-1?"rgba(238, 242, 247, 0.55)":O[a.holder],p.lineWidth=1.6,p.strokeRect(i-d,l-d,d*2,d*2),a.capital&&p.strokeRect(i-d-3.5,l-d-3.5,d*2+7,d*2+7)}p.globalAlpha=t;const n=x.s>4;p.font="500 12px Inter, system-ui, sans-serif",p.fillStyle=C.label,p.textBaseline="middle";const o=[];for(const a of yr){const s=k[a],i=n?s.name:ot.get(a);if(!i)continue;const l=B(s.x)+6+Math.sqrt(s.pop)/330*r,d=G(s.y);if(l<0||d<0||l>A||d>I)continue;const h=[l-2,d-8,l+p.measureText(i).width+2,d+8];o.some(c=>h[0]<c[2]&&h[2]>c[0]&&h[1]<c[3]&&h[3]>c[1])||(o.push(h),p.fillText(i,l,d))}p.globalAlpha=1}const yr=k.map((e,t)=>t).sort((e,t)=>k[t].pop-k[e].pop),ce=new jt;function kr(e){const t=Math.min(14,Math.max(8,Math.round(Math.log2(Wt(0)*x.s/512)))),[r,n]=te(fe(0),ue(0),t),[o,a]=te(fe(A),ue(I),t),s=[],i=new Set,l=new Set;for(let c=r;c<=o;c++)for(let m=n;m<=a;m++){i.add(`${t}/${c}/${m}`);let u=ce.get(t,c,m);for(let f=1;!u&&f<=4&&t-f>=8;f++)u=ce.peek(t-f,c>>f,m>>f);u&&!l.has(u)&&(l.add(u),s.push(u))}if(ce.keepOnly(i),!s.length)return;De(),p.globalAlpha=e;const d=1/x.s;p.fillStyle=C.park;for(const c of s)p.fill(c.parks);p.fillStyle=C.water;for(const c of s)p.fill(c.water);p.strokeStyle=C.water,p.lineWidth=2*d;for(const c of s)p.stroke(c.waterways);p.lineCap="round",p.lineJoin="round";const h=[2.6,2,1.5,1.1,.7];for(let c=4;c>=0;c--)if(!(c===4&&x.s<300||c===3&&x.s<60)){p.strokeStyle=C.road[c],p.lineWidth=h[c]*d*Math.min(3,Math.max(1,x.s/400));for(const m of s)p.stroke(m.roads[c])}p.strokeStyle=C.rail,p.lineWidth=1*d,p.setLineDash([4*d,3*d]);for(const c of s)p.stroke(c.rail);if(p.setLineDash([]),x.s>=150){p.fillStyle=C.building;for(const c of s)p.fill(c.buildings);if(x.s>=900){p.strokeStyle=C.buildingEdge,p.lineWidth=.8*d;for(const c of s)p.stroke(c.buildings)}}p.globalAlpha=1}const re=Qt(),be=U.map(e=>Ae(e.lat,e.lon)),Ke=be.map(([e,t])=>Ne(e,t));function Te(e,t,r){const[n,o]=be[e],[a,s]=be[t],i=(n+a)/2-(s-o)*.12,l=(o+s)/2+(a-n)*.12,d=1-r,h=d*d*n+2*d*r*i+r*r*a,c=d*d*o+2*d*r*l+r*r*s,m=2*d*(i-n)+2*r*(a-i),u=2*d*(l-o)+2*r*(s-l);return[h,c,Math.atan2(-u,m)]}function wr(e,t,r,n,o){p.save(),p.translate(e,t),p.rotate(r),p.beginPath(),p.moveTo(n,0),p.lineTo(-n*.2,-n*.9),p.lineTo(-n*.35,-n*.9),p.lineTo(-n*.05,-n*.12),p.lineTo(-n*.7,-n*.12),p.lineTo(-n*.95,-n*.45),p.lineTo(-n,-n*.45),p.lineTo(-n*.85,0),p.lineTo(-n,n*.45),p.lineTo(-n*.95,n*.45),p.lineTo(-n*.7,n*.12),p.lineTo(-n*.05,n*.12),p.lineTo(-n*.35,n*.9),p.lineTo(-n*.2,n*.9),p.closePath(),p.fillStyle=o,p.fill(),p.restore()}const he=new Path2D;for(const e of re)for(let t=0;t<=1.001;t+=.1){const[r,n]=Te(e.a,e.b,t);(t?he.lineTo:he.moveTo).call(he,r,n)}let de=new Map,qe=null,Ve=-1;function Sr(){const e=g?.flights;if(!e)return de;if(e!==qe||e.length!==Ve){de=new Map;for(const t of e)de.set(`${t.route}|${+t.back}|${Math.round(t.depart*100)}`,t.side);qe=e,Ve=e.length}return de}function Mr(){if(j())return;p.setTransform(E,0,0,E,0,0);const e=v.hours,t=Math.min(1,Math.max(0,1-(x.s-60)/120));if(t<=0)return;De(),p.lineWidth=1/x.s,p.strokeStyle=`rgba(170, 190, 220, ${.05*t})`,p.stroke(he),p.setTransform(E,0,0,E,0,0);const r=Sr(),n=v.firstCases;for(let i=n.length-1;i>=0;i--){const l=n[i];if(e-l.day*24>48)break;if(l.via!=="air"||l.route===void 0||l.route<0)continue;const d=re[l.route],h=Math.exp(-(e-l.day*24)/16),c=Ke[d.b]===l.area;p.strokeStyle=`rgba(${Ie[l.side]}, ${(.3+.6*h)*t})`,p.lineWidth=1.2+1.5*h,p.beginPath();for(let m=0;m<=1.001;m+=.1){const[u,f]=Te(c?d.a:d.b,c?d.b:d.a,m);(m?p.lineTo:p.moveTo).call(p,B(u),G(f))}p.stroke()}const o=Math.min(1.6,Math.max(.8,Math.sqrt(x.s/1.2)));p.font="600 10px Inter, system-ui, sans-serif",p.textBaseline="middle",be.forEach(([i,l],d)=>{const h=B(i),c=G(l),m=2.6*o;p.globalAlpha=t,p.fillStyle="#131b27",p.strokeStyle="#aab8cc",p.lineWidth=1.2,p.beginPath(),p.rect(h-m,c-m,m*2,m*2),p.fill(),p.stroke(),x.s>4.5&&(p.fillStyle="#aab8cc",p.fillText(`${U[d].name} airport`,h+m+4,c+12))});const a=x.s>3,s=Math.floor(e/24);re.forEach((i,l)=>{for(const d of i.times)for(const h of[s-1,s]){const c=h*24+d,m=(e-c)/i.hours;if(!(m<0||m>1))for(const u of[!1,!0]){const f=r.get(`${l}|${+u}|${Math.round(c*100)}`),y=f!==void 0&&v.reachedAt(f,Ke[u?i.a:i.b])<0;if(!y&&!a)continue;const[S,w,F]=Te(u?i.b:i.a,u?i.a:i.b,m);p.globalAlpha=t*(y?1:.5),wr(B(S),G(w),F,y?6.5*o:4*o,y||f!==void 0?O[f]:"#c9d4e4")}}}),p.globalAlpha=1}let ve="";function $r(){const e=Math.floor(v.hours/24);if(g){Ar(g,e);return}const t=v.model,r=t.totals(),n=`${e}|${Math.round(r.caught)}|${r.areas}|${v.speed}`;n!==ve&&(ve=n,T("uk-prompt").hidden=v.started,T("uk-day").textContent=`Day ${e+1}`,T("uk-caught").textContent=X(r.caught),T("uk-ill").textContent=r.caught?`${X(r.ill)} ill now · ${(100*r.caught/629e5).toFixed(r.caught<629e3?2:0)}% of the UK`:"Nobody yet",T("uk-areas").textContent=String(r.areas),[...Be.children].forEach((o,a)=>o.classList.toggle("on",a===v.speed)))}function Ar(e,t){const r=e.state;if(!r)return;const n=e.me,o=JSON.stringify([t,r.speed,r.winner,r.players,n,N,r.strains.map(i=>[i.placed,i.points,i.held,i.cities,Math.round(i.score),Math.round(i.caught/1e3),i.owned.length,Math.floor(i.vaccine),Math.round(i.vaccinated*100),i.until])]);if(o!==ve){ve=o,T("uk-day").textContent=`Day ${t+1} of ${tr}`,T("vs-players").innerHTML=W.map(u=>{const f=r.strains[u],y=u===n?"You":r.players[u]?"Rival":"Waiting for a player",S=f.vaccine>=100?`Vaccine out: ${Math.round(f.vaccinated*100)}% protected`:`Vaccine ${Math.floor(f.vaccine)}%`;return`<div class="vs-side" style="--side:${O[u]}">
        <span class="uk-label"><i class="vs-chip"></i>${R[u]} · ${y}</span>
        <span class="uk-num">${Math.round(f.score).toLocaleString()}<small> territory</small></span>
        <span class="uk-sub">${f.placed?`${f.held} area${f.held===1?"":"s"} · ${f.cities} cit${f.cities===1?"y":"ies"} · ${X(f.caught)} caught it`:"Picking patient zero"}</span>
        <span class="vs-vac"><i style="width:${Math.min(100,f.vaccine)}%"></i></span><span class="uk-sub">${S}</span>
        ${Ir(f,e.hours)}
      </div>`}).join("");const i=T("uk-prompt"),l=n!==-1&&r.strains[n].placed,d=n!==-1&&r.strains[1-n].placed,h=N>=0&&n!==-1?ke.find(u=>u.id===r.strains[n].hand[N]):null;i.hidden=!h&&(r.winner!==null||l&&d||n===-1&&r.strains[0].placed&&r.strains[1].placed),i.textContent=h?`Click one of ${R[1-n]}'s areas to play ${h.name}. Esc to cancel.`:n===-1?"Two players are already in: you are watching.":l?`Waiting for ${R[1-n]} to pick their patient zero. The clock starts when you both have.`:`You are ${R[n]}. Zoom in on a town and click a person to make them patient zero.`;const c=T("vs-skills");c.hidden=n===-1,n!==-1&&(c.innerHTML=`<span>Skill tree</span><b>${r.strains[n].points}</b><small>points</small>`),ut.refresh();const m=T("vs-banner");if(m.hidden=r.winner===null,r.winner!==null){const u=r.winner==="draw"?"A draw":r.winner===n?"You win":`${R[r.winner]} wins`;m.innerHTML=`<b>${u}</b><span>Territory: Red ${Math.round(r.strains[0].score).toLocaleString()}, Teal ${Math.round(r.strains[1].score).toLocaleString()}</span><button id="vs-again">New game</button>`,T("vs-again").addEventListener("click",()=>e.reset())}[...Be.children].forEach((u,f)=>u.classList.toggle("on",f===r.speed));for(const u of W){const f=r.strains[u].zero;M?.pin(u,f?[f.x,f.y]:null)}}const a=T("vs-error"),s=!!e.error&&performance.now()-e.error.at<3e3;a.hidden=!s,s&&(a.textContent=e.error.msg)}function Ir(e,t){const r=a=>(e.until[a]??0)>t,n=a=>Math.ceil((e.until[a]-t)/24),o=[["grounded","Grounded"],["travelban","Travel ban"],["rumour","Scare story"],["strike","Lab strike"]].filter(([a])=>r(a)).map(([a,s])=>`${s} ${n(a)}d`);return o.length?`<span class="uk-sub vs-fx">${o.join(" · ")}</span>`:""}const ut=g?new Nt:{refresh(){}};if(g){sr();const e=ut,t=()=>g.me===-1?null:g.state?.strains[g.me]??null;T("vs-skills").addEventListener("click",()=>e.openWith({title:"Skill tree",pointsLabel:"Points to spend",inGame:!0,points:()=>t()?.points??0,owned:r=>!!t()?.owned.includes(r),reachable:r=>je(r,new Set(t()?.owned??[])),unavailable:()=>!1,why:r=>{const n=t(),o=Je.get(r)?.skill;return!n||!o?"You are watching":n.owned.includes(r)?"Already evolved":n.placed?je(r,new Set(n.owned))?n.points<o.cost?`Needs ${o.cost-n.points} more points`:null:"Needs a skill before it":"Pick your patient zero first"},cost:r=>r.cost,costText:r=>`${r.cost} points`,buyText:r=>`Evolve for ${r.cost} points`,ownedText:"Owned",buy:r=>g.buy(r),desc:r=>er[r.id]?.desc??r.desc,legend:[["owned","Owned"],["buy","Can evolve"],["locked","Needs a skill before it"]]}))}let M=null;const Lr={shares:e=>{const t=k[e].pop,r=v.active(0,e)/t,n=Q?v.active(1,e)/t:0,o=W.reduce((a,s)=>a+v.active(s,e)+v.had(s,e),0)/t;return[r,n,o]}};let Ze=performance.now();function mt(e){requestAnimationFrame(mt);const t=Math.min(.1,(e-Ze)/1e3);Ze=e,v.tick(t),M??=new qt(document.getElementById("uk3d"),ce,Lr,Ne),cr(t),M.frame(x,A,I,E,t*2.2),ft(),Mr(),g&&(xr(),br()),vr(),$r()}requestAnimationFrame(mt);Object.assign(window,{__uk:{game:v,model:v.model,view:x,draw:ft,street:()=>M,size:()=>({w:A,h:I,dpr:E})}});function L(e){return e.replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}
