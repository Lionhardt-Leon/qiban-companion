(()=>{var Dg=Object.defineProperty;var Fg=(i,e,t)=>()=>{if(t)throw t[0];try{return i&&(e=i(i=0)),e}catch(n){throw t=[n],n}};var Og=(i,e)=>{for(var t in e)Dg(i,t,{get:e[t],enumerable:!0})};var Bf={};Og(Bf,{AsyncCompress:()=>qg,AsyncDecompress:()=>$g,AsyncDeflate:()=>Ef,AsyncGunzip:()=>Af,AsyncGzip:()=>qg,AsyncInflate:()=>mu,AsyncUnzipInflate:()=>o0,AsyncUnzlib:()=>Cf,AsyncZipDeflate:()=>n0,AsyncZlib:()=>Zg,Compress:()=>tu,DecodeUTF8:()=>Qg,Decompress:()=>su,Deflate:()=>ti,EncodeUTF8:()=>e0,FlateErrorCode:()=>Wg,Gunzip:()=>Lo,Gzip:()=>tu,Inflate:()=>Ln,Unzip:()=>l0,UnzipInflate:()=>a0,UnzipPassThrough:()=>Of,Unzlib:()=>Uo,Zip:()=>i0,ZipDeflate:()=>t0,ZipPassThrough:()=>ya,Zlib:()=>iu,compress:()=>Yg,compressSync:()=>nu,decompress:()=>jg,decompressSync:()=>Jg,deflate:()=>Tf,deflateSync:()=>Ma,gunzip:()=>Rf,gunzipSync:()=>No,gzip:()=>Yg,gzipSync:()=>nu,inflate:()=>gu,inflateSync:()=>gs,strFromU8:()=>yu,strToU8:()=>dr,unzip:()=>c0,unzipSync:()=>u0,unzlib:()=>If,unzlibSync:()=>Do,zip:()=>r0,zipSync:()=>s0,zlib:()=>Kg,zlibSync:()=>ru});function Lr(i,e){return typeof i=="function"&&(e=i,i={}),this.ondata=e,i}function Tf(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),ps(i,e,[fs],function(n){return fr(Ma(n.data[0],n.data[1]))},0,t)}function Ma(i,e){return Pr(i,e||{},0,0)}function gu(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),ps(i,e,[ds],function(n){return fr(gs(n.data[0],cu(n.data[1])))},1,t)}function gs(i,e){return va(i,{i:2},e&&e.out,e&&e.dictionary)}function Yg(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),ps(i,e,[fs,vf,function(){return[nu]}],function(n){return fr(nu(n.data[0],n.data[1]))},2,t)}function nu(i,e){e||(e={});var t=hs(),n=i.length;t.p(i);var r=Pr(i,e,du(e),8),s=r.length;return uu(r,e),wt(r,s-8,t.d()),wt(r,s-4,n),r}function Rf(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),ps(i,e,[ds,bf,function(){return[No]}],function(n){return fr(No(n.data[0],n.data[1]))},3,t)}function No(i,e){var t=hu(i);return t+8>i.length&&rt(6,"invalid gzip data"),va(i.subarray(t,-8),{i:2},e&&e.out||new ft(wf(i)),e&&e.dictionary)}function Kg(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),ps(i,e,[fs,Mf,function(){return[ru]}],function(n){return fr(ru(n.data[0],n.data[1]))},4,t)}function ru(i,e){e||(e={});var t=Oo();t.p(i);var n=Pr(i,e,e.dictionary?6:2,4);return fu(n,e),wt(n,n.length-4,t.d()),n}function If(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),ps(i,e,[ds,Sf,function(){return[Do]}],function(n){return fr(Do(n.data[0],cu(n.data[1])))},5,t)}function Do(i,e){return va(i.subarray(pu(i,e&&e.dictionary),-4),{i:2},e&&e.out,e&&e.dictionary)}function jg(i,e,t){return t||(t=e,e={}),typeof t!="function"&&rt(7),i[0]==31&&i[1]==139&&i[2]==8?Rf(i,e,t):(i[0]&15)!=8||i[0]>>4>7||(i[0]<<8|i[1])%31?gu(i,e,t):If(i,e,t)}function Jg(i,e){return i[0]==31&&i[1]==139&&i[2]==8?No(i,e):(i[0]&15)!=8||i[0]>>4>7||(i[0]<<8|i[1])%31?gs(i,e):Do(i,e)}function dr(i,e){if(e){for(var t=new ft(i.length),n=0;n<i.length;++n)t[n]=i.charCodeAt(n);return t}if(af)return af.encode(i);for(var r=i.length,s=new ft(i.length+(i.length>>1)),a=0,o=function(u){s[a++]=u},n=0;n<r;++n){if(a+5>s.length){var c=new ft(a+8+(r-n<<1));c.set(s),s=c}var l=i.charCodeAt(n);l<128||e?o(l):l<2048?(o(192|l>>6),o(128|l&63)):l>55295&&l<57344?(l=65536+(l&1047552)|i.charCodeAt(++n)&1023,o(240|l>>18),o(128|l>>12&63),o(128|l>>6&63),o(128|l&63)):(o(224|l>>12),o(128|l>>6&63),o(128|l&63))}return ei(s,0,a)}function yu(i,e){if(e){for(var t="",n=0;n<i.length;n+=16384)t+=String.fromCharCode.apply(null,i.subarray(n,n+16384));return t}else{if(au)return au.decode(i);var r=Lf(i),s=r.s,t=r.r;return t.length&&rt(8),s}}function r0(i,e,t){t||(t=e,e={}),typeof t!="function"&&rt(7);var n={};xu(i,"",n,e);var r=Object.keys(n),s=r.length,a=0,o=0,c=s,l=new Array(s),u=[],h=function(){for(var m=0;m<u.length;++m)u[m]()},d=function(m,p){Fo(function(){t(m,p)})};Fo(function(){d=t});var f=function(){var m=new ft(o+22),p=a,b=o-a;o=0;for(var M=0;M<c;++M){var y=l[M];try{var S=y.c.length;os(m,o,y,y.f,y.u,S);var _=30+y.f.length+hr(y.extra),T=o+_;m.set(y.c,T),os(m,a,y,y.f,y.u,S,o,y.m),a+=16+_+(y.m?y.m.length:0),o=T+S}catch(x){return d(x,null)}}_u(m,a,l.length,b,p),d(null,m)};s||f();for(var g=function(m){var p=r[m],b=n[p],M=b[0],y=b[1],S=hs(),_=M.length;S.p(M);var T=dr(p),x=T.length,E=y.comment,R=E&&dr(E),F=R&&R.length,L=hr(y.extra),O=y.level==0?0:8,U=function(B,C){if(B)h(),d(B,null);else{var N=C.length;l[m]=ba(y,{size:_,crc:S.d(),c:C,f:T,m:R,u:x!=p.length||R&&E.length!=F,compression:O}),a+=30+x+L+N,o+=76+2*(x+L)+(F||0)+N,--s||f()}};if(x>65535&&U(rt(11,0,1),null),!O)U(null,M);else if(_<16e4)try{U(null,Ma(M,y))}catch(B){U(B,null)}else u.push(Tf(M,y,U))},v=0;v<c;++v)g(v);return h}function s0(i,e){e||(e={});var t={},n=[];xu(i,"",t,e);var r=0,s=0;for(var a in t){var o=t[a],c=o[0],l=o[1],u=l.level==0?0:8,h=dr(a),d=h.length,f=l.comment,g=f&&dr(f),v=g&&g.length,m=hr(l.extra);d>65535&&rt(11);var p=u?Ma(c,l):c,b=p.length,M=hs();M.p(c),n.push(ba(l,{size:c.length,crc:M.d(),c:p,f:h,m:g,u:d!=a.length||g&&f.length!=v,o:r,compression:u})),r+=30+d+m+b,s+=76+2*(d+m)+(v||0)+b}for(var y=new ft(s+22),S=r,_=s-r,T=0;T<n.length;++T){var h=n[T];os(y,h.o,h,h.f,h.u,h.c.length);var x=30+h.f.length+hr(h.extra);y.set(h.c,h.o+x),os(y,r,h,h.f,h.u,h.c.length,h.o,h.m),r+=16+x+(h.m?h.m.length:0)}return _u(y,r,n.length,_,S),y}function c0(i,e,t){t||(t=e,e={}),typeof t!="function"&&rt(7);var n=[],r=function(){for(var m=0;m<n.length;++m)n[m]()},s={},a=function(m,p){Fo(function(){t(m,p)})};Fo(function(){a=t});for(var o=i.length-22;Zt(i,o)!=101010256;--o)if(!o||i.length-o>65558)return a(rt(13,0,1),null),r;var c=wn(i,o+8);if(c){var l=c,u=Zt(i,o+16),h=u==4294967295||l==65535;if(h){var d=Zt(i,o-12);h=Zt(i,d)==101075792,h&&(l=c=Zt(i,d+32),u=Zt(i,d+48))}for(var f=e&&e.filter,g=function(m){var p=Df(i,u,h),b=p[0],M=p[1],y=p[2],S=p[3],_=p[4],T=p[5],x=Uf(i,T);u=_;var E=function(F,L){F?(r(),a(F,null)):(L&&(s[S]=L),--c||a(null,s))};if(!f||f({name:S,size:M,originalSize:y,compression:b}))if(!b)E(null,ei(i,x,x+M));else if(b==8){var R=i.subarray(x,x+M);if(y<524288||M>.8*y)try{E(null,gs(R,{out:new ft(y)}))}catch(F){E(F,null)}else n.push(gu(R,{size:y},E))}else E(rt(14,"unknown compression type "+b,1),null);else E(null,null)},v=0;v<l;++v)g(v)}else a(null,{});return r}function u0(i,e){for(var t={},n=i.length-22;Zt(i,n)!=101010256;--n)(!n||i.length-n>65558)&&rt(13);var r=wn(i,n+8);if(!r)return{};var s=Zt(i,n+16),a=s==4294967295||r==65535;if(a){var o=Zt(i,n-12);a=Zt(i,o)==101075792,a&&(r=Zt(i,o+32),s=Zt(i,o+48))}for(var c=e&&e.filter,l=0;l<r;++l){var u=Df(i,s,a),h=u[0],d=u[1],f=u[2],g=u[3],v=u[4],m=u[5],p=Uf(i,m);s=v,(!c||c({name:g,size:d,originalSize:f,compression:h}))&&(h?h==8?t[g]=gs(i.subarray(p,p+d),{out:new ft(f)}):rt(14,"unknown compression type "+h):t[g]=ei(i,p,p+d))}return t}var rf,Gg,ft,En,_a,ls,cs,ga,of,lf,ou,Io,cf,uf,Jc,xa,Vi,Et,Qn,Gi,Et,Et,Et,Et,as,Et,hf,df,ff,pf,Ao,Jn,Ro,us,ei,Wg,mf,rt,va,Si,rs,Co,Po,Qc,ss,lu,eu,gf,ur,xf,yf,hs,Oo,Pr,ba,sf,To,Xg,_f,ds,fs,vf,bf,Mf,Sf,fr,cu,ps,ni,ms,wn,Zt,jc,wt,uu,hu,wf,du,fu,pu,ti,Ef,Ln,mu,tu,qg,Lo,Af,iu,Zg,Uo,Cf,su,$g,xu,af,au,Pf,Lf,Qg,e0,Nf,Uf,Df,Ff,hr,os,_u,ya,t0,n0,i0,Of,a0,o0,l0,Fo,kf=Fg(()=>{rf={},Gg=(function(i,e,t,n,r){var s=new Worker(rf[e]||(rf[e]=URL.createObjectURL(new Blob([i+';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})'],{type:"text/javascript"}))));return s.onmessage=function(a){var o=a.data,c=o.$e$;if(c){var l=new Error(c[0]);l.code=c[1],l.stack=c[2],r(l,null)}else r(null,o)},s.postMessage(t,n),s}),ft=Uint8Array,En=Uint16Array,_a=Int32Array,ls=new ft([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),cs=new ft([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),ga=new ft([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),of=function(i,e){for(var t=new En(31),n=0;n<31;++n)t[n]=e+=1<<i[n-1];for(var r=new _a(t[30]),n=1;n<30;++n)for(var s=t[n];s<t[n+1];++s)r[s]=s-t[n]<<5|n;return{b:t,r}},lf=of(ls,2),ou=lf.b,Io=lf.r;ou[28]=258,Io[258]=28;cf=of(cs,0),uf=cf.b,Jc=cf.r,xa=new En(32768);for(Et=0;Et<32768;++Et)Vi=(Et&43690)>>1|(Et&21845)<<1,Vi=(Vi&52428)>>2|(Vi&13107)<<2,Vi=(Vi&61680)>>4|(Vi&3855)<<4,xa[Et]=((Vi&65280)>>8|(Vi&255)<<8)>>1;Qn=(function(i,e,t){for(var n=i.length,r=0,s=new En(e);r<n;++r)i[r]&&++s[i[r]-1];var a=new En(e);for(r=1;r<e;++r)a[r]=a[r-1]+s[r-1]<<1;var o;if(t){o=new En(1<<e);var c=15-e;for(r=0;r<n;++r)if(i[r])for(var l=r<<4|i[r],u=e-i[r],h=a[i[r]-1]++<<u,d=h|(1<<u)-1;h<=d;++h)o[xa[h]>>c]=l}else for(o=new En(n),r=0;r<n;++r)i[r]&&(o[r]=xa[a[i[r]-1]++]>>15-i[r]);return o}),Gi=new ft(288);for(Et=0;Et<144;++Et)Gi[Et]=8;for(Et=144;Et<256;++Et)Gi[Et]=9;for(Et=256;Et<280;++Et)Gi[Et]=7;for(Et=280;Et<288;++Et)Gi[Et]=8;as=new ft(32);for(Et=0;Et<32;++Et)as[Et]=5;hf=Qn(Gi,9,0),df=Qn(Gi,9,1),ff=Qn(as,5,0),pf=Qn(as,5,1),Ao=function(i){for(var e=i[0],t=1;t<i.length;++t)i[t]>e&&(e=i[t]);return e},Jn=function(i,e,t){var n=e/8|0;return(i[n]|i[n+1]<<8)>>(e&7)&t},Ro=function(i,e){var t=e/8|0;return(i[t]|i[t+1]<<8|i[t+2]<<16)>>(e&7)},us=function(i){return(i+7)/8|0},ei=function(i,e,t){return(e==null||e<0)&&(e=0),(t==null||t>i.length)&&(t=i.length),new ft(i.subarray(e,t))},Wg={UnexpectedEOF:0,InvalidBlockType:1,InvalidLengthLiteral:2,InvalidDistance:3,StreamFinished:4,NoStreamHandler:5,InvalidHeader:6,NoCallback:7,InvalidUTF8:8,ExtraFieldTooLong:9,InvalidDate:10,FilenameTooLong:11,StreamFinishing:12,InvalidZipData:13,UnknownCompressionMethod:14},mf=["unexpected EOF","invalid block type","invalid length/literal","invalid distance","stream finished","no stream handler",,"no callback","invalid UTF-8 data","extra field too long","date not in range 1980-2099","filename too long","stream finishing","invalid zip data"],rt=function(i,e,t){var n=new Error(e||mf[i]);if(n.code=i,Error.captureStackTrace&&Error.captureStackTrace(n,rt),!t)throw n;return n},va=function(i,e,t,n){var r=i.length,s=n?n.length:0;if(!r||e.f&&!e.l)return t||new ft(0);var a=!t,o=a||e.i!=2,c=e.i;a&&(t=new ft(r*3));var l=function(ye){var He=t.length;if(ye>He){var ut=new ft(Math.max(He*2,ye));ut.set(t),t=ut}},u=e.f||0,h=e.p||0,d=e.b||0,f=e.l,g=e.d,v=e.m,m=e.n,p=r*8;do{if(!f){u=Jn(i,h,1);var b=Jn(i,h+1,3);if(h+=3,b)if(b==1)f=df,g=pf,v=9,m=5;else if(b==2){var _=Jn(i,h,31)+257,T=Jn(i,h+10,15)+4,x=_+Jn(i,h+5,31)+1;h+=14;for(var E=new ft(x),R=new ft(19),F=0;F<T;++F)R[ga[F]]=Jn(i,h+F*3,7);h+=T*3;for(var L=Ao(R),O=(1<<L)-1,U=Qn(R,L,1),F=0;F<x;){var B=U[Jn(i,h,O)];h+=B&15;var M=B>>4;if(M<16)E[F++]=M;else{var C=0,N=0;for(M==16?(N=3+Jn(i,h,3),h+=2,C=E[F-1]):M==17?(N=3+Jn(i,h,7),h+=3):M==18&&(N=11+Jn(i,h,127),h+=7);N--;)E[F++]=C}}var Y=E.subarray(0,_),P=E.subarray(_);v=Ao(Y),m=Ao(P),f=Qn(Y,v,1),g=Qn(P,m,1)}else rt(1);else{var M=us(h)+4,y=i[M-4]|i[M-3]<<8,S=M+y;if(S>r){c&&rt(0);break}o&&l(d+y),t.set(i.subarray(M,S),d),e.b=d+=y,e.p=h=S*8,e.f=u;continue}if(h>p){c&&rt(0);break}}o&&l(d+131072);for(var V=(1<<v)-1,k=(1<<m)-1,ie=h;;ie=h){var C=f[Ro(i,h)&V],ce=C>>4;if(h+=C&15,h>p){c&&rt(0);break}if(C||rt(2),ce<256)t[d++]=ce;else if(ce==256){ie=h,f=null;break}else{var de=ce-254;if(ce>264){var F=ce-257,G=ls[F];de=Jn(i,h,(1<<G)-1)+ou[F],h+=G}var ue=g[Ro(i,h)&k],z=ue>>4;ue||rt(3),h+=ue&15;var P=uf[z];if(z>3){var G=cs[z];P+=Ro(i,h)&(1<<G)-1,h+=G}if(h>p){c&&rt(0);break}o&&l(d+131072);var Z=d+de;if(d<P){var be=s-P,Pe=Math.min(P,Z);for(be+d<0&&rt(3);d<Pe;++d)t[d]=n[be+d]}for(;d<Z;++d)t[d]=t[d-P]}}e.l=f,e.p=ie,e.b=d,e.f=u,f&&(u=1,e.m=v,e.d=g,e.n=m)}while(!u);return d!=t.length&&a?ei(t,0,d):t.subarray(0,d)},Si=function(i,e,t){t<<=e&7;var n=e/8|0;i[n]|=t,i[n+1]|=t>>8},rs=function(i,e,t){t<<=e&7;var n=e/8|0;i[n]|=t,i[n+1]|=t>>8,i[n+2]|=t>>16},Co=function(i,e){for(var t=[],n=0;n<i.length;++n)i[n]&&t.push({s:n,f:i[n]});var r=t.length,s=t.slice();if(!r)return{t:ur,l:0};if(r==1){var a=new ft(t[0].s+1);return a[t[0].s]=1,{t:a,l:1}}t.sort(function(S,_){return S.f-_.f}),t.push({s:-1,f:25001});var o=t[0],c=t[1],l=0,u=1,h=2;for(t[0]={s:-1,f:o.f+c.f,l:o,r:c};u!=r-1;)o=t[t[l].f<t[h].f?l++:h++],c=t[l!=u&&t[l].f<t[h].f?l++:h++],t[u++]={s:-1,f:o.f+c.f,l:o,r:c};for(var d=s[0].s,n=1;n<r;++n)s[n].s>d&&(d=s[n].s);var f=new En(d+1),g=Po(t[u-1],f,0);if(g>e){var n=0,v=0,m=g-e,p=1<<m;for(s.sort(function(_,T){return f[T.s]-f[_.s]||_.f-T.f});n<r;++n){var b=s[n].s;if(f[b]>e)v+=p-(1<<g-f[b]),f[b]=e;else break}for(v>>=m;v>0;){var M=s[n].s;f[M]<e?v-=1<<e-f[M]++-1:++n}for(;n>=0&&v;--n){var y=s[n].s;f[y]==e&&(--f[y],++v)}g=e}return{t:new ft(f),l:g}},Po=function(i,e,t){return i.s==-1?Math.max(Po(i.l,e,t+1),Po(i.r,e,t+1)):e[i.s]=t},Qc=function(i){for(var e=i.length;e&&!i[--e];);for(var t=new En(++e),n=0,r=i[0],s=1,a=function(c){t[n++]=c},o=1;o<=e;++o)if(i[o]==r&&o!=e)++s;else{if(!r&&s>2){for(;s>138;s-=138)a(32754);s>2&&(a(s>10?s-11<<5|28690:s-3<<5|12305),s=0)}else if(s>3){for(a(r),--s;s>6;s-=6)a(8304);s>2&&(a(s-3<<5|8208),s=0)}for(;s--;)a(r);s=1,r=i[o]}return{c:t.subarray(0,n),n:e}},ss=function(i,e){for(var t=0,n=0;n<e.length;++n)t+=i[n]*e[n];return t},lu=function(i,e,t){var n=t.length,r=us(e+2);i[r]=n&255,i[r+1]=n>>8,i[r+2]=i[r]^255,i[r+3]=i[r+1]^255;for(var s=0;s<n;++s)i[r+s+4]=t[s];return(r+4+n)*8},eu=function(i,e,t,n,r,s,a,o,c,l,u){Si(e,u++,t),++r[256];for(var h=Co(r,15),d=h.t,f=h.l,g=Co(s,15),v=g.t,m=g.l,p=Qc(d),b=p.c,M=p.n,y=Qc(v),S=y.c,_=y.n,T=new En(19),x=0;x<b.length;++x)++T[b[x]&31];for(var x=0;x<S.length;++x)++T[S[x]&31];for(var E=Co(T,7),R=E.t,F=E.l,L=19;L>4&&!R[ga[L-1]];--L);var O=l+5<<3,U=ss(r,Gi)+ss(s,as)+a,B=ss(r,d)+ss(s,v)+a+14+3*L+ss(T,R)+2*T[16]+3*T[17]+7*T[18];if(c>=0&&O<=U&&O<=B)return lu(e,u,i.subarray(c,c+l));var C,N,Y,P;if(Si(e,u,1+(B<U)),u+=2,B<U){C=Qn(d,f,0),N=d,Y=Qn(v,m,0),P=v;var V=Qn(R,F,0);Si(e,u,M-257),Si(e,u+5,_-1),Si(e,u+10,L-4),u+=14;for(var x=0;x<L;++x)Si(e,u+3*x,R[ga[x]]);u+=3*L;for(var k=[b,S],ie=0;ie<2;++ie)for(var ce=k[ie],x=0;x<ce.length;++x){var de=ce[x]&31;Si(e,u,V[de]),u+=R[de],de>15&&(Si(e,u,ce[x]>>5&127),u+=ce[x]>>12)}}else C=hf,N=Gi,Y=ff,P=as;for(var x=0;x<o;++x){var G=n[x];if(G>255){var de=G>>18&31;rs(e,u,C[de+257]),u+=N[de+257],de>7&&(Si(e,u,G>>23&31),u+=ls[de]);var ue=G&31;rs(e,u,Y[ue]),u+=P[ue],ue>3&&(rs(e,u,G>>5&8191),u+=cs[ue])}else rs(e,u,C[G]),u+=N[G]}return rs(e,u,C[256]),u+N[256]},gf=new _a([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),ur=new ft(0),xf=function(i,e,t,n,r,s){var a=s.z||i.length,o=new ft(n+a+5*(1+Math.ceil(a/7e3))+r),c=o.subarray(n,o.length-r),l=s.l,u=(s.r||0)&7;if(e){u&&(c[0]=s.r>>3);for(var h=gf[e-1],d=h>>13,f=h&8191,g=(1<<t)-1,v=s.p||new En(32768),m=s.h||new En(g+1),p=Math.ceil(t/3),b=2*p,M=function(Me){return(i[Me]^i[Me+1]<<p^i[Me+2]<<b)&g},y=new _a(25e3),S=new En(288),_=new En(32),T=0,x=0,E=s.i||0,R=0,F=s.w||0,L=0;E+2<a;++E){var O=M(E),U=E&32767,B=m[O];if(v[U]=B,m[O]=U,F<=E){var C=a-E;if((T>7e3||R>24576)&&(C>423||!l)){u=eu(i,c,0,y,S,_,x,R,L,E-L,u),R=T=x=0,L=E;for(var N=0;N<286;++N)S[N]=0;for(var N=0;N<30;++N)_[N]=0}var Y=2,P=0,V=f,k=U-B&32767;if(C>2&&O==M(E-k))for(var ie=Math.min(d,C)-1,ce=Math.min(32767,E),de=Math.min(258,C);k<=ce&&--V&&U!=B;){if(i[E+Y]==i[E+Y-k]){for(var G=0;G<de&&i[E+G]==i[E+G-k];++G);if(G>Y){if(Y=G,P=k,G>ie)break;for(var ue=Math.min(k,G-2),z=0,N=0;N<ue;++N){var Z=E-k+N&32767,be=v[Z],Pe=Z-be&32767;Pe>z&&(z=Pe,B=Z)}}}U=B,B=v[U],k+=U-B&32767}if(P){y[R++]=268435456|Io[Y]<<18|Jc[P];var ye=Io[Y]&31,He=Jc[P]&31;x+=ls[ye]+cs[He],++S[257+ye],++_[He],F=E+Y,++T}else y[R++]=i[E],++S[i[E]]}}for(E=Math.max(E,F);E<a;++E)y[R++]=i[E],++S[i[E]];u=eu(i,c,l,y,S,_,x,R,L,E-L,u),l||(s.r=u&7|c[u/8|0]<<3,u-=7,s.h=m,s.p=v,s.i=E,s.w=F)}else{for(var E=s.w||0;E<a+l;E+=65535){var ut=E+65535;ut>=a&&(c[u/8|0]=l,ut=a),u=lu(c,u+1,i.subarray(E,ut))}s.i=a}return ei(o,0,n+us(u)+r)},yf=(function(){for(var i=new Int32Array(256),e=0;e<256;++e){for(var t=e,n=9;--n;)t=(t&1&&-306674912)^t>>>1;i[e]=t}return i})(),hs=function(){var i=-1;return{p:function(e){for(var t=i,n=0;n<e.length;++n)t=yf[t&255^e[n]]^t>>>8;i=t},d:function(){return~i}}},Oo=function(){var i=1,e=0;return{p:function(t){for(var n=i,r=e,s=t.length|0,a=0;a!=s;){for(var o=Math.min(a+2655,s);a<o;++a)r+=n+=t[a];n=(n&65535)+15*(n>>16),r=(r&65535)+15*(r>>16)}i=n,e=r},d:function(){return i%=65521,e%=65521,(i&255)<<24|(i&65280)<<8|(e&255)<<8|e>>8}}},Pr=function(i,e,t,n,r){if(!r&&(r={l:1},e.dictionary)){var s=e.dictionary.subarray(-32768),a=new ft(s.length+i.length);a.set(s),a.set(i,s.length),i=a,r.w=s.length}return xf(i,e.level==null?6:e.level,e.mem==null?r.l?Math.ceil(Math.max(8,Math.min(13,Math.log(i.length)))*1.5):20:12+e.mem,t,n,r)},ba=function(i,e){var t={};for(var n in i)t[n]=i[n];for(var n in e)t[n]=e[n];return t},sf=function(i,e,t){for(var n=i(),r=i.toString(),s=r.slice(r.indexOf("[")+1,r.lastIndexOf("]")).replace(/\s+/g,"").split(","),a=0;a<n.length;++a){var o=n[a],c=s[a];if(typeof o=="function"){e+=";"+c+"=";var l=o.toString();if(o.prototype)if(l.indexOf("[native code]")!=-1){var u=l.indexOf(" ",8)+1;e+=l.slice(u,l.indexOf("(",u))}else{e+=l;for(var h in o.prototype)e+=";"+c+".prototype."+h+"="+o.prototype[h].toString()}else e+=l}else t[c]=o}return e},To=[],Xg=function(i){var e=[];for(var t in i)i[t].buffer&&e.push((i[t]=new i[t].constructor(i[t])).buffer);return e},_f=function(i,e,t,n){if(!To[t]){for(var r="",s={},a=i.length-1,o=0;o<a;++o)r=sf(i[o],r,s);To[t]={c:sf(i[a],r,s),e:s}}var c=ba({},To[t].e);return Gg(To[t].c+";onmessage=function(e){for(var k in e.data)self[k]=e.data[k];onmessage="+e.toString()+"}",t,c,Xg(c),n)},ds=function(){return[ft,En,_a,ls,cs,ga,ou,uf,df,pf,xa,mf,Qn,Ao,Jn,Ro,us,ei,rt,va,gs,fr,cu]},fs=function(){return[ft,En,_a,ls,cs,ga,Io,Jc,hf,Gi,ff,as,xa,gf,ur,Qn,Si,rs,Co,Po,Qc,ss,lu,eu,us,ei,xf,Pr,Ma,fr]},vf=function(){return[uu,du,wt,hs,yf]},bf=function(){return[hu,wf]},Mf=function(){return[fu,wt,Oo]},Sf=function(){return[pu]},fr=function(i){return postMessage(i,[i.buffer])},cu=function(i){return i&&{out:i.size&&new ft(i.size),dictionary:i.dictionary}},ps=function(i,e,t,n,r,s){var a=_f(t,n,r,function(o,c){a.terminate(),s(o,c)});return a.postMessage([i,e],e.consume?[i.buffer]:[]),function(){a.terminate()}},ni=function(i){return i.ondata=function(e,t){return postMessage([e,t],[e.buffer])},function(e){e.data.length?(i.push(e.data[0],e.data[1]),postMessage([e.data[0].length])):i.flush()}},ms=function(i,e,t,n,r,s,a){var o,c=_f(i,n,r,function(l,u){l?(c.terminate(),e.ondata.call(e,l)):Array.isArray(u)?u.length==1?(e.queuedSize-=u[0],e.ondrain&&e.ondrain(u[0])):(u[1]&&c.terminate(),e.ondata.call(e,l,u[0],u[1])):a(u)});c.postMessage(t),e.queuedSize=0,e.push=function(l,u){e.ondata||rt(5),o&&e.ondata(rt(4,0,1),null,!!u),e.queuedSize+=l.length,c.postMessage([l,o=u],[l.buffer])},e.terminate=function(){c.terminate()},s&&(e.flush=function(){c.postMessage([])})},wn=function(i,e){return i[e]|i[e+1]<<8},Zt=function(i,e){return(i[e]|i[e+1]<<8|i[e+2]<<16|i[e+3]<<24)>>>0},jc=function(i,e){return Zt(i,e)+Zt(i,e+4)*4294967296},wt=function(i,e,t){for(;t;++e)i[e]=t,t>>>=8},uu=function(i,e){var t=e.filename;if(i[0]=31,i[1]=139,i[2]=8,i[8]=e.level<2?4:e.level==9?2:0,i[9]=3,e.mtime!=0&&wt(i,4,Math.floor(new Date(e.mtime||Date.now())/1e3)),t){i[3]=8;for(var n=0;n<=t.length;++n)i[n+10]=t.charCodeAt(n)}},hu=function(i){(i[0]!=31||i[1]!=139||i[2]!=8)&&rt(6,"invalid gzip data");var e=i[3],t=10;e&4&&(t+=(i[10]|i[11]<<8)+2);for(var n=(e>>3&1)+(e>>4&1);n>0;n-=!i[t++]);return t+(e&2)},wf=function(i){var e=i.length;return(i[e-4]|i[e-3]<<8|i[e-2]<<16|i[e-1]<<24)>>>0},du=function(i){return 10+(i.filename?i.filename.length+1:0)},fu=function(i,e){var t=e.level,n=t==0?0:t<6?1:t==9?3:2;if(i[0]=120,i[1]=n<<6|(e.dictionary&&32),i[1]|=31-(i[0]<<8|i[1])%31,e.dictionary){var r=Oo();r.p(e.dictionary),wt(i,2,r.d())}},pu=function(i,e){return((i[0]&15)!=8||i[0]>>4>7||(i[0]<<8|i[1])%31)&&rt(6,"invalid zlib data"),(i[1]>>5&1)==+!e&&rt(6,"invalid zlib data: "+(i[1]&32?"need":"unexpected")+" dictionary"),(i[1]>>3&4)+2};ti=(function(){function i(e,t){if(typeof e=="function"&&(t=e,e={}),this.ondata=t,this.o=e||{},this.s={l:0,i:32768,w:32768,z:32768},this.b=new ft(98304),this.o.dictionary){var n=this.o.dictionary.subarray(-32768);this.b.set(n,32768-n.length),this.s.i=32768-n.length}}return i.prototype.p=function(e,t){this.ondata(Pr(e,this.o,0,0,this.s),t)},i.prototype.push=function(e,t){this.ondata||rt(5),this.s.l&&rt(4);var n=e.length+this.s.z;if(n>this.b.length){if(n>2*this.b.length-32768){var r=new ft(n&-32768);r.set(this.b.subarray(0,this.s.z)),this.b=r}var s=this.b.length-this.s.z;this.b.set(e.subarray(0,s),this.s.z),this.s.z=this.b.length,this.p(this.b,!1),this.b.set(this.b.subarray(-32768)),this.b.set(e.subarray(s),32768),this.s.z=e.length-s+32768,this.s.i=32766,this.s.w=32768}else this.b.set(e,this.s.z),this.s.z+=e.length;this.s.l=t&1,(this.s.z>this.s.w+8191||t)&&(this.p(this.b,t||!1),this.s.w=this.s.i,this.s.i-=2)},i.prototype.flush=function(){this.ondata||rt(5),this.s.l&&rt(4),this.p(this.b,!1),this.s.w=this.s.i,this.s.i-=2},i})(),Ef=(function(){function i(e,t){ms([fs,function(){return[ni,ti]}],this,Lr.call(this,e,t),function(n){var r=new ti(n.data);onmessage=ni(r)},6,1)}return i})();Ln=(function(){function i(e,t){typeof e=="function"&&(t=e,e={}),this.ondata=t;var n=e&&e.dictionary&&e.dictionary.subarray(-32768);this.s={i:0,b:n?n.length:0},this.o=new ft(32768),this.p=new ft(0),n&&this.o.set(n)}return i.prototype.e=function(e){if(this.ondata||rt(5),this.d&&rt(4),!this.p.length)this.p=e;else if(e.length){var t=new ft(this.p.length+e.length);t.set(this.p),t.set(e,this.p.length),this.p=t}},i.prototype.c=function(e){this.s.i=+(this.d=e||!1);var t=this.s.b,n=va(this.p,this.s,this.o);this.ondata(ei(n,t,this.s.b),this.d),this.o=ei(n,this.s.b-32768),this.s.b=this.o.length,this.p=ei(this.p,this.s.p/8|0),this.s.p&=7},i.prototype.push=function(e,t){this.e(e),this.c(t)},i})(),mu=(function(){function i(e,t){ms([ds,function(){return[ni,Ln]}],this,Lr.call(this,e,t),function(n){var r=new Ln(n.data);onmessage=ni(r)},7,0)}return i})();tu=(function(){function i(e,t){this.c=hs(),this.l=0,this.v=1,ti.call(this,e,t)}return i.prototype.push=function(e,t){this.c.p(e),this.l+=e.length,ti.prototype.push.call(this,e,t)},i.prototype.p=function(e,t){var n=Pr(e,this.o,this.v&&du(this.o),t&&8,this.s);this.v&&(uu(n,this.o),this.v=0),t&&(wt(n,n.length-8,this.c.d()),wt(n,n.length-4,this.l)),this.ondata(n,t)},i.prototype.flush=function(){ti.prototype.flush.call(this)},i})(),qg=(function(){function i(e,t){ms([fs,vf,function(){return[ni,ti,tu]}],this,Lr.call(this,e,t),function(n){var r=new tu(n.data);onmessage=ni(r)},8,1)}return i})();Lo=(function(){function i(e,t){this.v=1,this.r=0,Ln.call(this,e,t)}return i.prototype.push=function(e,t){if(Ln.prototype.e.call(this,e),this.r+=e.length,this.v){var n=this.p.subarray(this.v-1),r=n.length>3?hu(n):4;if(r>n.length){if(!t)return}else this.v>1&&this.onmember&&this.onmember(this.r-n.length);this.p=n.subarray(r),this.v=0}Ln.prototype.c.call(this,t),this.s.f&&!this.s.l&&!t&&(this.v=us(this.s.p)+9,this.s={i:0},this.o=new ft(0),this.push(new ft(0),t))},i})(),Af=(function(){function i(e,t){var n=this;ms([ds,bf,function(){return[ni,Ln,Lo]}],this,Lr.call(this,e,t),function(r){var s=new Lo(r.data);s.onmember=function(a){return postMessage(a)},onmessage=ni(s)},9,0,function(r){return n.onmember&&n.onmember(r)})}return i})();iu=(function(){function i(e,t){this.c=Oo(),this.v=1,ti.call(this,e,t)}return i.prototype.push=function(e,t){this.c.p(e),ti.prototype.push.call(this,e,t)},i.prototype.p=function(e,t){var n=Pr(e,this.o,this.v&&(this.o.dictionary?6:2),t&&4,this.s);this.v&&(fu(n,this.o),this.v=0),t&&wt(n,n.length-4,this.c.d()),this.ondata(n,t)},i.prototype.flush=function(){ti.prototype.flush.call(this)},i})(),Zg=(function(){function i(e,t){ms([fs,Mf,function(){return[ni,ti,iu]}],this,Lr.call(this,e,t),function(n){var r=new iu(n.data);onmessage=ni(r)},10,1)}return i})();Uo=(function(){function i(e,t){Ln.call(this,e,t),this.v=e&&e.dictionary?2:1}return i.prototype.push=function(e,t){if(Ln.prototype.e.call(this,e),this.v){if(this.p.length<6&&!t)return;this.p=this.p.subarray(pu(this.p,this.v-1)),this.v=0}t&&(this.p.length<4&&rt(6,"invalid zlib data"),this.p=this.p.subarray(0,-4)),Ln.prototype.c.call(this,t)},i})(),Cf=(function(){function i(e,t){ms([ds,Sf,function(){return[ni,Ln,Uo]}],this,Lr.call(this,e,t),function(n){var r=new Uo(n.data);onmessage=ni(r)},11,0)}return i})();su=(function(){function i(e,t){this.o=Lr.call(this,e,t)||{},this.G=Lo,this.I=Ln,this.Z=Uo}return i.prototype.i=function(){var e=this;this.s.ondata=function(t,n){e.ondata(t,n)}},i.prototype.push=function(e,t){if(this.ondata||rt(5),this.s)this.s.push(e,t);else{if(this.p&&this.p.length){var n=new ft(this.p.length+e.length);n.set(this.p),n.set(e,this.p.length)}else this.p=e;this.p.length>2&&(this.s=this.p[0]==31&&this.p[1]==139&&this.p[2]==8?new this.G(this.o):(this.p[0]&15)!=8||this.p[0]>>4>7||(this.p[0]<<8|this.p[1])%31?new this.I(this.o):new this.Z(this.o),this.i(),this.s.push(this.p,t),this.p=null)}},i})(),$g=(function(){function i(e,t){su.call(this,e,t),this.queuedSize=0,this.G=Af,this.I=mu,this.Z=Cf}return i.prototype.i=function(){var e=this;this.s.ondata=function(t,n,r){e.ondata(t,n,r)},this.s.ondrain=function(t){e.queuedSize-=t,e.ondrain&&e.ondrain(t)}},i.prototype.push=function(e,t){this.queuedSize+=e.length,su.prototype.push.call(this,e,t)},i})();xu=function(i,e,t,n){for(var r in i){var s=i[r],a=e+r,o=n;Array.isArray(s)&&(o=ba(n,s[1]),s=s[0]),s instanceof ft?t[a]=[s,o]:(t[a+="/"]=[new ft(0),o],xu(s,a,t,n))}},af=typeof TextEncoder<"u"&&new TextEncoder,au=typeof TextDecoder<"u"&&new TextDecoder,Pf=0;try{au.decode(ur,{stream:!0}),Pf=1}catch{}Lf=function(i){for(var e="",t=0;;){var n=i[t++],r=(n>127)+(n>223)+(n>239);if(t+r>i.length)return{s:e,r:ei(i,t-1)};r?r==3?(n=((n&15)<<18|(i[t++]&63)<<12|(i[t++]&63)<<6|i[t++]&63)-65536,e+=String.fromCharCode(55296|n>>10,56320|n&1023)):r&1?e+=String.fromCharCode((n&31)<<6|i[t++]&63):e+=String.fromCharCode((n&15)<<12|(i[t++]&63)<<6|i[t++]&63):e+=String.fromCharCode(n)}},Qg=(function(){function i(e){this.ondata=e,Pf?this.t=new TextDecoder:this.p=ur}return i.prototype.push=function(e,t){if(this.ondata||rt(5),t=!!t,this.t){this.ondata(this.t.decode(e,{stream:!0}),t),t&&(this.t.decode().length&&rt(8),this.t=null);return}this.p||rt(4);var n=new ft(this.p.length+e.length);n.set(this.p),n.set(e,this.p.length);var r=Lf(n),s=r.s,a=r.r;t?(a.length&&rt(8),this.p=null):this.p=a,this.ondata(s,t)},i})(),e0=(function(){function i(e){this.ondata=e}return i.prototype.push=function(e,t){this.ondata||rt(5),this.d&&rt(4),this.ondata(dr(e),this.d=t||!1)},i})();Nf=function(i){return i==1?3:i<6?2:i==9?1:0},Uf=function(i,e){return e+30+wn(i,e+26)+wn(i,e+28)},Df=function(i,e,t){var n=wn(i,e+28),r=yu(i.subarray(e+46,e+46+n),!(wn(i,e+8)&2048)),s=e+46+n,a=Zt(i,e+20),o=t&&a==4294967295?Ff(i,s):[a,Zt(i,e+24),Zt(i,e+42)],c=o[0],l=o[1],u=o[2];return[wn(i,e+10),c,l,r,s+wn(i,e+30)+wn(i,e+32),u]},Ff=function(i,e){for(;wn(i,e)!=1;e+=4+wn(i,e+2));return[jc(i,e+12),jc(i,e+4),jc(i,e+20)]},hr=function(i){var e=0;if(i)for(var t in i){var n=i[t].length;n>65535&&rt(9),e+=n+4}return e},os=function(i,e,t,n,r,s,a,o){var c=n.length,l=t.extra,u=o&&o.length,h=hr(l);wt(i,e,a!=null?33639248:67324752),e+=4,a!=null&&(i[e++]=20,i[e++]=t.os),i[e]=20,e+=2,i[e++]=t.flag<<1|(s<0&&8),i[e++]=r&&8,i[e++]=t.compression&255,i[e++]=t.compression>>8;var d=new Date(t.mtime==null?Date.now():t.mtime),f=d.getFullYear()-1980;if((f<0||f>119)&&rt(10),wt(i,e,f<<25|d.getMonth()+1<<21|d.getDate()<<16|d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1),e+=4,s!=-1&&(wt(i,e,t.crc),wt(i,e+4,s<0?-s-2:s),wt(i,e+8,t.size)),wt(i,e+12,c),wt(i,e+14,h),e+=16,a!=null&&(wt(i,e,u),wt(i,e+6,t.attrs),wt(i,e+10,a),e+=14),i.set(n,e),e+=c,h)for(var g in l){var v=l[g],m=v.length;wt(i,e,+g),wt(i,e+2,m),i.set(v,e+4),e+=4+m}return u&&(i.set(o,e),e+=u),e},_u=function(i,e,t,n,r){wt(i,e,101010256),wt(i,e+8,t),wt(i,e+10,t),wt(i,e+12,n),wt(i,e+16,r)},ya=(function(){function i(e){this.filename=e,this.c=hs(),this.size=0,this.compression=0}return i.prototype.process=function(e,t){this.ondata(null,e,t)},i.prototype.push=function(e,t){this.ondata||rt(5),this.c.p(e),this.size+=e.length,t&&(this.crc=this.c.d()),this.process(e,t||!1)},i})(),t0=(function(){function i(e,t){var n=this;t||(t={}),ya.call(this,e),this.d=new ti(t,function(r,s){n.ondata(null,r,s)}),this.compression=8,this.flag=Nf(t.level)}return i.prototype.process=function(e,t){try{this.d.push(e,t)}catch(n){this.ondata(n,null,t)}},i.prototype.push=function(e,t){ya.prototype.push.call(this,e,t)},i})(),n0=(function(){function i(e,t){var n=this;t||(t={}),ya.call(this,e),this.d=new Ef(t,function(r,s,a){n.ondata(r,s,a)}),this.compression=8,this.flag=Nf(t.level),this.terminate=this.d.terminate}return i.prototype.process=function(e,t){this.d.push(e,t)},i.prototype.push=function(e,t){ya.prototype.push.call(this,e,t)},i})(),i0=(function(){function i(e){this.ondata=e,this.u=[],this.d=1}return i.prototype.add=function(e){var t=this;if(this.ondata||rt(5),this.d&2)this.ondata(rt(4+(this.d&1)*8,0,1),null,!1);else{var n=dr(e.filename),r=n.length,s=e.comment,a=s&&dr(s),o=r!=e.filename.length||a&&s.length!=a.length,c=r+hr(e.extra)+30;r>65535&&this.ondata(rt(11,0,1),null,!1);var l=new ft(c);os(l,0,e,n,o,-1);var u=[l],h=function(){for(var m=0,p=u;m<p.length;m++){var b=p[m];t.ondata(null,b,!1)}u=[]},d=this.d;this.d=0;var f=this.u.length,g=ba(e,{f:n,u:o,o:a,t:function(){e.terminate&&e.terminate()},r:function(){if(h(),d){var m=t.u[f+1];m?m.r():t.d=1}d=1}}),v=0;e.ondata=function(m,p,b){if(m)t.ondata(m,p,b),t.terminate();else if(v+=p.length,u.push(p),b){var M=new ft(16);wt(M,0,134695760),wt(M,4,e.crc),wt(M,8,v),wt(M,12,e.size),u.push(M),g.c=v,g.b=c+v+16,g.crc=e.crc,g.size=e.size,d&&g.r(),d=1}else d&&h()},this.u.push(g)}},i.prototype.end=function(){var e=this;if(this.d&2){this.ondata(rt(4+(this.d&1)*8,0,1),null,!0);return}this.d?this.e():this.u.push({r:function(){e.d&1&&(e.u.splice(-1,1),e.e())},t:function(){}}),this.d=3},i.prototype.e=function(){for(var e=0,t=0,n=0,r=0,s=this.u;r<s.length;r++){var a=s[r];n+=46+a.f.length+hr(a.extra)+(a.o?a.o.length:0)}for(var o=new ft(n+22),c=0,l=this.u;c<l.length;c++){var a=l[c];os(o,e,a,a.f,a.u,-a.c-2,t,a.o),e+=46+a.f.length+hr(a.extra)+(a.o?a.o.length:0),t+=a.b}_u(o,e,this.u.length,n,t),this.ondata(null,o,!0),this.d=2},i.prototype.terminate=function(){for(var e=0,t=this.u;e<t.length;e++){var n=t[e];n.t()}this.d=2},i})();Of=(function(){function i(){}return i.prototype.push=function(e,t){this.ondata(null,e,t)},i.compression=0,i})(),a0=(function(){function i(){var e=this;this.i=new Ln(function(t,n){e.ondata(null,t,n)})}return i.prototype.push=function(e,t){try{this.i.push(e,t)}catch(n){this.ondata(n,null,t)}},i.compression=8,i})(),o0=(function(){function i(e,t){var n=this;t<32e4?this.i=new Ln(function(r,s){n.ondata(null,r,s)}):(this.i=new mu(function(r,s,a){n.ondata(r,s,a)}),this.terminate=this.i.terminate)}return i.prototype.push=function(e,t){this.i.terminate&&(e=ei(e,0)),this.i.push(e,t)},i.compression=8,i})(),l0=(function(){function i(e){this.onfile=e,this.k=[],this.o={0:Of},this.p=ur}return i.prototype.push=function(e,t){var n=this;if(this.onfile||rt(5),this.p||rt(4),this.c>0){var r=Math.min(this.c,e.length),s=e.subarray(0,r);if(this.c-=r,this.d?this.d.push(s,!this.c):this.k[0].push(s),e=e.subarray(r),e.length)return this.push(e,t)}else{var a=0,o=0,c=void 0,l=void 0;this.p.length?e.length?(l=new ft(this.p.length+e.length),l.set(this.p),l.set(e,this.p.length)):l=this.p:l=e;for(var u=l.length,h=this.c,d=h&&this.d,f=function(){var p,b=Zt(l,o);if(b==67324752){a=1,c=o,g.d=null,g.c=0;var M=wn(l,o+6),y=wn(l,o+8),S=M&2048,_=M&8,T=wn(l,o+26),x=wn(l,o+28);if(u>o+30+T+x){var E=[];g.k.unshift(E),a=2;var R=Zt(l,o+18),F=Zt(l,o+22),L=yu(l.subarray(o+30,o+=30+T),!S);R==4294967295?(p=_?[-2]:Ff(l,o),R=p[0],F=p[1]):_&&(R=-1),o+=x,g.c=R;var O,U={name:L,compression:y,start:function(){if(U.ondata||rt(5),!R)U.ondata(null,ur,!0);else{var B=n.o[y];B||U.ondata(rt(14,"unknown compression type "+y,1),null,!1),O=R<0?new B(L):new B(L,R,F),O.ondata=function(P,V,k){U.ondata(P,V,k)};for(var C=0,N=E;C<N.length;C++){var Y=N[C];O.push(Y,!1)}n.k[0]==E&&n.c?n.d=O:O.push(ur,!0)}},terminate:function(){O&&O.terminate&&O.terminate()}};R>=0&&(U.size=R,U.originalSize=F),g.onfile(U)}return"break"}else if(h){if(b==134695760)return c=o+=12+(h==-2&&8),a=3,g.c=0,"break";if(b==33639248)return c=o-=4,a=3,g.c=0,"break"}},g=this;o<u-4;++o){var v=f();if(v==="break")break}if(this.p=ur,h<0){var m=a?l.subarray(0,c-12-(h==-2&&8)-(Zt(l,c-16)==134695760&&4)):l.subarray(0,o);d?d.push(m,!!a):this.k[+(a==2)].push(m)}if(a&2)return this.push(l.subarray(o),t);this.p=l.subarray(o)}t&&(this.c&&rt(13),this.p=null)},i.prototype.register=function(e){this.o[e.compression]=e},i})(),Fo=typeof queueMicrotask=="function"?queueMicrotask:typeof setTimeout=="function"?setTimeout:function(i){i()}});function So(i,e){return(i.offset||0)+Math.max(0,e-i.start)/1e3*(i.rate||1)}function Yd(i,e,t){!i||i.kind!=="standing-dance"||(i.offset=So(i,t),i.start=t,i.rate=e)}function Zd(i){let e="enya-dance-playback-v1",t={tempo:1,amplitude:1},n=null,r={};function s(l,u,h,d){return Number.isFinite(l)?Math.max(u,Math.min(h,l)):d}function a(l){let u={tempo:s(l.tempo,.5,1.5,t.tempo),amplitude:s(l.amplitude,.5,1.2,t.amplitude)};i?.(u),t=u;try{localStorage.setItem(e,JSON.stringify(t))}catch{}for(let h of Object.keys(r))r[h].input.value=t[h],r[h].output.textContent=t[h].toFixed(2)+"\xD7"}try{let l=JSON.parse(localStorage.getItem(e)||"{}");t={tempo:s(l.tempo,.5,1.5,1),amplitude:s(l.amplitude,.5,1.2,1)}}catch{}function o(){n&&(n.hidden=!0)}function c(){if(n){n.hidden=!n.hidden;return}n=document.createElement("section"),n.style.cssText="position:fixed;top:13%;left:6%;right:6%;z-index:9;background:#24212bf5;color:white;padding:20px;border:1px solid #666;border-radius:20px;font:16px -apple-system,sans-serif";let l=document.createElement("h3");l.textContent="\u821E\u8E48\u5E45\u5EA6\u4E0E\u8282\u594F",n.append(l);let u=document.createElement("p");u.textContent="1\xD7 \u4F7F\u7528\u9ED8\u8BA4\u5E45\u5EA6\u548C\u52A8\u4F5C\u6E90\u539F\u901F\u3002\u901F\u5EA6\u53D8\u5316\u4FDD\u6301\u5F53\u524D\u52A8\u4F5C\u8FDB\u5EA6\u3002",n.append(u);for(let[h,d,f,g]of[["amplitude","\u52A8\u4F5C\u5E45\u5EA6",.5,1.2],["tempo","\u64AD\u653E\u901F\u5EA6",.5,1.5]]){let v=document.createElement("label"),m=document.createElement("span"),p=document.createElement("output"),b=document.createElement("input");m.textContent=d+" ",p.textContent=t[h].toFixed(2)+"\xD7",b.type="range",b.min=f,b.max=g,b.step=.05,b.value=t[h],b.style.cssText="display:block;width:100%;margin:14px 0",b.setAttribute("aria-label",d),b.oninput=()=>a({...t,[h]:Number(b.value)}),v.append(m,p,b),n.append(v),r[h]={input:b,output:p}}for(let[h,d]of[["\u6062\u590D\u539F\u901F\u4E0E\u539F\u5E45\u5EA6",()=>a({tempo:1,amplitude:1})],["\u5B8C\u6210",o]]){let f=document.createElement("button");f.textContent=h,f.onclick=d,n.append(f)}document.body.append(n)}return{get:()=>({...t}),set:a,toggle:c,close:o}}var Bg={performance:"quality",balanced:"adaptive",powersave:"battery"};function wo(i){return Bg[i]||(["adaptive","quality","battery"].includes(i)?i:"adaptive")}function Kd({now:i=()=>performance.now()}={}){let e="adaptive",t="nominal",n=!1,r=1,s=0,a=0,o=0,c=0,l=0,u=0,h=0,d=0,f=0,g=()=>e==="quality"?t==="critical"?30:60:e==="battery"?t==="critical"?20:30:t==="critical"?20:n||t==="serious"?30:60;function v(M,y,S){let _=e==="quality"?9e6:e==="battery"?14e5:45e5,T=e==="quality"?t==="critical"?3e6:_:t==="critical"?12e5:t==="serious"?22e5:_,x=e==="quality"?1:r;return Math.max(.5,Math.min(S||1,3,Math.sqrt(T/Math.max(1,M*y)))*x)}function m(M={}){return M.mode&&(e=wo(M.mode),e==="quality"&&(r=1)),M.thermal&&["nominal","fair","serious","critical"].includes(M.thermal)&&(t=M.thermal),typeof M.lowPower=="boolean"&&(n=M.lowPower),s=0,a=0,o=0,h=d=0,b()}function p(M=i()){let y=1e3/g();return s&&M-s<y-.75?!1:(s&&M-s<1e3&&(c+=M-s,l++),s=M,o++,a||(a=M),M-a>=2e3&&(u=o*1e3/(M-a),e==="adaptive"&&(h=u<g()*.78?h+1:0,d=u>g()*.94?d+1:0,h>=2&&r>.65?(r=Math.max(.65,r-.1),h=0,f++):d>=4&&r<1&&(r=Math.min(1,r+.05),d=0,f++)),a=M,o=0),!0)}function b(){return{mode:e,thermal:t,lowPower:n,targetFPS:g(),fps:Math.round(u*10)/10,meanFrameMs:l?Math.round(c/l*10)/10:0,scale:r,changes:f}}return{begin:p,configure:m,ratio:v,snapshot:b,resetClock(){s=0,a=0,o=0}}}function $d(i,e){let t=document.createElement("section");t.id="lightingEditor",t.hidden=!0,t.style.cssText="position:fixed;left:5%;right:5%;bottom:21%;padding:18px;border-radius:20px;background:#211e29f5;color:white;z-index:10";let n=document.createElement("h3");n.textContent="\u91C7\u5149\u4E0E\u6750\u8D28",t.append(n);let r=new Map,s={exposure:1.05,warmth:.5,reflection:1,shadows:!0,shadowSize:1024,key:1.9,fill:1,rim:.9},a,o;function c(){let p=i.lightingState();for(let[b,M]of r)M.value=p[b];a&&(a.checked=p.shadows),o&&(o.value=p.shadowSize)}function l(p){i.setLighting(p),localStorage.setItem(e,JSON.stringify(i.lightingState())),c()}try{i.setLighting(JSON.parse(localStorage.getItem(e))||s)}catch{i.setLighting(s)}for(let[p,b,M,y]of[["exposure","\u753B\u9762\u4EAE\u5EA6",.65,1.45],["warmth","\u51B7\u6696\u91C7\u5149",0,1],["reflection","\u6750\u8D28\u9AD8\u5149",0,1.5],["key","\u4E3B\u5149\u5F3A\u5EA6",0,3],["fill","\u8865\u5149\u5F3A\u5EA6",0,3],["rim","\u8F6E\u5ED3\u5149",0,3]]){let S=document.createElement("label");S.textContent=b;let _=document.createElement("input");_.id="lighting_"+p,_.type="range",_.min=M,_.max=y,_.step=".01",_.style.width="100%",_.oninput=()=>l({[p]:Number(_.value)}),r.set(p,_),S.append(_),t.append(S)}for(let[p,b]of[["\u6062\u590D\u67D4\u5149",()=>l(s)],["\u5B8C\u6210",()=>{t.hidden=!0}]]){let M=document.createElement("button");M.textContent=p,M.onclick=b,t.append(M)}let u=document.createElement("label");u.textContent="\u67D4\u548C\u6295\u5F71",a=document.createElement("input"),a.type="checkbox",a.id="lighting_shadows",a.checked=i.lightingState().shadows,a.onchange=()=>l({shadows:a.checked}),u.append(a),t.append(u);let h=document.createElement("label");h.textContent="\u8D34\u56FE\u6E05\u6670\u5EA6\uFF08\u91CD\u65B0\u6253\u5F00\u540E\u751F\u6548\uFF09";let d=document.createElement("select");d.id="lighting_resolution",d.add(new Option("\u6700\u9AD84K \xB7 \u81EA\u52A8\u663E\u5B58\u9884\u7B97","4096")),d.add(new Option("2K \xB7 \u8282\u7701\u663E\u5B58","2048")),d.value=localStorage.getItem("snowTextureLimit")==="2048"?"2048":"4096",d.onchange=()=>localStorage.setItem("snowTextureLimit",d.value),h.append(d),t.append(h),o=document.createElement("select"),o.id="lighting_shadowSize";for(let p of[512,1024,2048])o.add(new Option(p+" \xB7 \u9634\u5F71",String(p)));o.value=i.lightingState().shadowSize,o.onchange=()=>l({shadowSize:Number(o.value)}),t.append(o);let f=document.createElement("select");f.id="renderBudget";for(let[p,b]of[["quality","\u6027\u80FD\u6A21\u5F0F \xB7 60\u5E27\u6EE1\u753B\u8D28 / 1G\u663E\u5B58"],["adaptive","\u666E\u901A\u6A21\u5F0F \xB7 \u667A\u80FD\u5E73\u8861 / 512M\u663E\u5B58"],["battery","\u7701\u7535\u6A21\u5F0F \xB7 30\u5E27\u4F4E\u8017 / 192M\u663E\u5B58"]])f.add(new Option(b,p));f.value=i.performanceState().mode,f.onchange=()=>{localStorage.setItem("snowRenderMode",f.value),i.setRenderBudget({mode:f.value})},t.append(f);let g=document.createElement("pre");g.style.cssText="white-space:pre-wrap;font-size:12px",g.id="renderMetrics",t.append(g);let v=()=>{let p=i.performanceState(),b=i.textureBudgetState?.(),M=p.mode==="quality"?"\u6027\u80FD\u6A21\u5F0F":p.mode==="battery"?"\u7701\u7535\u6A21\u5F0F":"\u666E\u901A\u6A21\u5F0F";g.textContent=`GPU \u6E32\u67D3 \xB7 ${M} \xB7 ${p.fps}\u5E27\uFF08\u76EE\u6807${p.targetFPS}\uFF09
\u7F13\u51B2 ${p.drawingBuffer.join("\xD7")} \xB7 \u6BD4\u4F8B ${p.pixelRatio.toFixed(2)}
\u8D34\u56FE\u9884\u7B97 ${b?`${b.estimatedMiB}/${b.budgetMiB} MiB`:"\u2014"} \xB7 \u9634\u5F71 ${i.lightingState().shadowMapSize}px
\u7ED8\u5236 ${p.drawCalls} \xB7 \u4E09\u89D2\u5F62 ${p.triangles}
\u70ED\u72B6\u6001 ${p.thermal} \xB7 ${p.lowPower?"\u4F4E\u7535\u91CF\u6A21\u5F0F":"\u6B63\u5E38\u4F9B\u7535\u7B56\u7565"}`},m=setInterval(()=>{t.hidden||v()},1e3);return t.style.maxHeight="58vh",t.style.overflowY="auto",document.body.append(t),c(),{toggle(){t.hidden=!t.hidden,v()},close(){t.hidden=!0},dispose(){clearInterval(m),t.remove()}}}function jd(i,e=""){let t=String(i||"");return!(!/^[a-z0-9_./-]+$/i.test(t)||t.startsWith("/")||t.includes("\\")||t.split("/").some(n=>!n||n==="."||n==="..")||e&&!t.startsWith(e))}var kg=new Uint32Array([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),Mi=(i,e)=>i>>>e|i<<32-e;function zg(i){if(!(i instanceof Uint8Array)||i.length>32*1024*1024)throw new Error("SHA-256 input limit");let e=new Uint32Array([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]),t=new Uint32Array(64),n=64*Math.ceil((i.length+9)/64),r=new Uint8Array(64),s=new DataView(r.buffer);for(let a=0;a<n;a+=64){r.fill(0),r.set(i.subarray(a,a+64)),i.length>=a&&i.length<a+64&&(r[i.length-a]=128),a+64===n&&(s.setUint32(56,Math.floor(i.length/536870912)),s.setUint32(60,i.length*8>>>0));for(let m=0;m<16;m++)t[m]=s.getUint32(m*4);for(let m=16;m<64;m++){let p=t[m-15],b=t[m-2];t[m]=(Mi(p,7)^Mi(p,18)^p>>>3)+t[m-16]+(Mi(b,17)^Mi(b,19)^b>>>10)+t[m-7]}let[o,c,l,u,h,d,f,g]=e;for(let m=0;m<64;m++){let p=g+(Mi(h,6)^Mi(h,11)^Mi(h,25))+(h&d^~h&f)+kg[m]+t[m]>>>0,b=(Mi(o,2)^Mi(o,13)^Mi(o,22))+(o&c^o&l^c&l)>>>0;g=f,f=d,d=h,h=u+p>>>0,u=l,l=c,c=o,o=p+b>>>0}let v=[o,c,l,u,h,d,f,g];for(let m=0;m<8;m++)e[m]+=v[m]}return Array.from(e,a=>a.toString(16).padStart(8,"0")).join("")}async function Yc(i){return globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",i)),e=>e.toString(16).padStart(2,"0")).join(""):zg(i)}var is={entries:1024,file:128*1024*1024,total:128*1024*1024,archive:64*1024*1024,pixels:64e6},Jd=new TextDecoder("utf-8",{fatal:!0});function Qd(i,e=/^(manifest\.json|LICENSE\.txt|layers\/[a-z0-9_.-]+\.png)$/i,t=is.archive,n=is.total){if(![is.total,192*1024*1024,384*1024*1024,1536*1024*1024].includes(n))throw new Error("\u8D44\u6E90\u5305\u89E3\u538B\u4E0A\u9650\u975E\u6CD5");if(![is.archive,128*1024*1024,256*1024*1024,1024*1024*1024].includes(t)||!(i instanceof Uint8Array)||i.length<22||i.length>t)throw new Error("\u8D44\u6E90\u5305\u5927\u5C0F\u975E\u6CD5");let r=new DataView(i.buffer,i.byteOffset,i.byteLength),s=-1;for(let f=i.length-22;f>=Math.max(0,i.length-65557);f--)if(r.getUint32(f,!0)===101010256&&f+22+r.getUint16(f+20,!0)===i.length){s=f;break}if(s<0||r.getUint16(s+4,!0)||r.getUint16(s+6,!0))throw new Error("\u4E0D\u652F\u6301\u5206\u5377\u6216\u65E0\u6548 ZIP");let a=r.getUint16(s+10,!0),o=r.getUint32(s+16,!0),c=r.getUint32(s+12,!0);if(!a||a>is.entries||o+c!==s||r.getUint16(s+8,!0)!==a)throw new Error("ZIP \u76EE\u5F55\u6216\u6570\u91CF\u975E\u6CD5");let l=new Set,u=new Map,h=o,d=0;for(let f=0;f<a;f++){if(h+46>s||r.getUint32(h,!0)!==33639248)throw new Error("ZIP \u76EE\u5F55\u635F\u574F");let g=r.getUint16(h+8,!0),v=r.getUint16(h+10,!0),m=r.getUint16(h+28,!0),p=r.getUint16(h+30,!0),b=r.getUint16(h+32,!0),M=r.getUint32(h+24,!0);if(h+46+m+p+b>s)throw new Error("ZIP \u76EE\u5F55\u8D8A\u754C");let y=Jd.decode(i.subarray(h+46,h+46+m));if(!jd(y)||l.has(y)||!e.test(y))throw new Error("\u975E\u6CD5\u6216\u91CD\u590D\u8D44\u6E90\u8DEF\u5F84");l.add(y),d+=M;let S=r.getUint32(h+38,!0)>>>16;if(g&1||![0,8].includes(v)||(S&61440)===40960||M>is.file||d>n)throw new Error("\u52A0\u5BC6\u3001\u94FE\u63A5\u3001\u538B\u7F29\u65B9\u5F0F\u6216\u89E3\u538B\u5927\u5C0F\u4E0D\u652F\u6301");if(y==="manifest.json"&&M>1024*1024)throw new Error("manifest \u8FC7\u5927");let _=r.getUint32(h+42,!0);if(_+30>o||r.getUint32(_,!0)!==67324752)throw new Error("ZIP \u672C\u5730\u6761\u76EE\u975E\u6CD5");let T=r.getUint16(_+26,!0),x=r.getUint16(_+28,!0),E=r.getUint32(h+20,!0);if(_+30+T+x+E>o||Jd.decode(i.subarray(_+30,_+30+T))!==y)throw new Error("ZIP \u672C\u5730\u76EE\u5F55\u4E0D\u4E00\u81F4");u.set(y,{offset:_+30+T+x,compressed:E,original:M,method:v}),h+=46+m+p+b}if(h!==s||!l.has("manifest.json"))throw new Error("\u7F3A\u5C11 manifest");return{names:l,total:d,entries:u}}var Zc=/^[a-zA-Z0-9_-]{1,96}$/,Hg=/^[a-f0-9]{64}$/,Vg=new Set(["geometry","animation","texture","audio","config"]);function Eo(i){if(i?.schema!=="snowbreak-skin/1"||!Zc.test(i.characterId)||!Zc.test(i.skinId))throw new Error("Invalid skin identity");if(!Array.isArray(i.resources)||!i.resources.length||i.resources.length>256)throw new Error("Invalid resource count");let e=new Set,t=i.resources.map(n=>{if(!Zc.test(n.role)||e.has(n.role)||!Hg.test(n.assetId)||!Vg.has(n.kind))throw new Error("Invalid resource identity");return e.add(n.role),{role:n.role,assetId:n.assetId,kind:n.kind}});if(!t.some(n=>n.role==="body"&&n.kind==="geometry"))throw new Error("Missing body geometry");return{schema:i.schema,characterId:i.characterId,skinId:i.skinId,resources:t}}function Kc({loadAsset:i,disposeAsset:e,onDisposeError:t=()=>{}}){if(typeof i!="function"||typeof e!="function")throw new Error("Asset adapter required");let n=0,r=null,s=null,a=!1;async function o(u){let h=await Promise.allSettled(u.map(({asset:d,descriptor:f})=>Promise.resolve().then(()=>e(d,f))));for(let d of h)if(d.status==="rejected")try{t(d.reason)}catch{}}async function c(u){if(a)throw new Error("Runtime disposed");let h=Eo(u),d=++n;s?.abort();let f=new AbortController;s=f;let g=await Promise.allSettled(h.resources.map(b=>Promise.resolve().then(()=>i(b,{signal:f.signal})))),v=g.flatMap((b,M)=>b.status==="fulfilled"?[{asset:b.value,descriptor:h.resources[M]}]:[]),m=g.find(b=>b.status==="rejected");if(d!==n||a||m){if(await o(v),d===n&&(s=null),d!==n||a)return{accepted:!1,reason:"superseded"};throw m.reason}let p=r;return r={manifest:h,resources:v},s=null,p&&await o(p.resources),d!==n||a?{accepted:!1,reason:"superseded"}:{accepted:!0,characterId:h.characterId,skinId:h.skinId}}async function l(){n++,s?.abort(),s=null;let u=r;r=null,u&&await o(u.resources)}return{load:c,clear:l,getAsset:u=>r?.resources.find(h=>h.descriptor.role===u)?.asset,async dispose(){a=!0,await l()},get current(){return r?{characterId:r.manifest.characterId,skinId:r.manifest.skinId,resources:r.resources.map(u=>({...u.descriptor})),originalInteractionVerified:!1}:null}}}function ef(i){let e=new DataView(i.buffer,i.byteOffset,i.byteLength),t,n,r;if(i.length>=33&&e.getUint32(0)===2303741511&&e.getUint32(4)===218765834&&e.getUint32(8)===13&&e.getUint32(12)===1229472850)t=e.getUint32(16),n=e.getUint32(20),r="image/png";else if(i.length>=26&&e.getUint32(0)===1380533830&&e.getUint32(8)===1464156752&&e.getUint32(4,!0)+8===i.length){let s,a,o=12;for(;o<i.length;){if(o+8>i.length)throw new Error("Truncated WebP chunk");let c=e.getUint32(o),l=e.getUint32(o+4,!0),u=o+8;if(u+l>i.length)throw new Error("WebP chunk outside asset");if(c===1095649613||c===1095650630)throw new Error("Animated textures are not supported");if(c===1448097880){if(l!==10||i[u]&2)throw new Error("Invalid WebP canvas");let h=d=>i[d]|i[d+1]<<8|i[d+2]<<16;a=[h(u+4)+1,h(u+7)+1]}if(c===1448097868){if(s||l<5||i[u]!==47)throw new Error("Invalid lossless WebP");let h=e.getUint32(u+1,!0);if(h>>>29)throw new Error("Unknown WebP version");s=[(h&16383)+1,(h>>>14&16383)+1]}o=u+l+(l&1)}if(o!==i.length||!s||a&&a.some((c,l)=>c!==s[l]))throw new Error("Lossless WebP size mismatch");[t,n]=s,r="image/webp"}else throw new Error("Texture must be PNG or lossless WebP");if(!t||!n||t>4096||n>4096)throw new Error("Texture dimensions exceed limit");return{width:t,height:n,mime:r}}function tf(i){if(!Number.isInteger(i?.frames)||i.frames<2||i.frames>1800||!Number.isFinite(i.fps)||i.fps<=0||i.fps>120||!Array.isArray(i.tracks)||!i.tracks.length||i.tracks.length>512)throw new Error("Invalid animation bounds");if(i.encoding===void 0)return i;if(i.encoding!=="snowbreak-f32-tracks/1")throw new Error("Unknown animation encoding");let e=0,t=new Set,n=i.tracks.map(r=>{if(typeof r.bone!="string"||!r.bone.length||r.bone.length>128||t.has(r.bone))throw new Error("Invalid compact animation bone");t.add(r.bone);let s;if(r.constant!==void 0){if(r.values!==void 0||!Array.isArray(r.constant)||r.constant.length!==10||!r.constant.every(Number.isFinite))throw new Error("Invalid constant transform");let a=Float32Array.from(r.constant);e+=40,s=Array(i.frames).fill(a)}else{let a=i.frames*40;if(typeof r.values!="string"||r.values.length!==4*Math.ceil(a/3))throw new Error("Invalid packed transform size");let o=Uint8Array.from(atob(r.values),l=>l.charCodeAt(0));if(o.length!==a)throw new Error("Truncated animation track");let c=new Float32Array(o.buffer);if(!c.every(Number.isFinite))throw new Error("Non-finite packed transform");e+=a,s=Array.from({length:i.frames},(l,u)=>c.subarray(u*10,u*10+10))}if(e>32*1024*1024)throw new Error("Decoded animation exceeds limit");return{bone:r.bone,parent:r.parent,keys:s}});return{...i,tracks:n}}var nf={geometry:64,animation:64,texture:32,audio:16,config:8};function $c(i){if(typeof i!="function")throw new Error("Local asset reader required");return{async loadAsset(e,{signal:t}={}){let n=()=>{if(t?.aborted)throw new DOMException("Asset load aborted","AbortError")};if(n(),!/^[a-f0-9]{64}$/.test(e.assetId)||!Object.hasOwn(nf,e.kind))throw new Error("Invalid asset descriptor");let r=await i(e.assetId,{signal:t});n();let s=r instanceof Uint8Array?r:r instanceof ArrayBuffer?new Uint8Array(r):null;if(!s||!s.length||s.length>nf[e.kind]*1024*1024)throw new Error("Asset size/type limit");if(await Yc(s)!==e.assetId)throw new Error("Asset integrity mismatch");n();let a=null;if(e.kind==="geometry"){let o=new DataView(s.buffer,s.byteOffset,s.byteLength);if(s.length<20||o.getUint32(0,!0)!==1179937895||o.getUint32(4,!0)!==2||o.getUint32(8,!0)!==s.length)throw new Error("Invalid GLB");let c=o.getUint32(12,!0);if(o.getUint32(16,!0)!==1313821514||c>s.length-20)throw new Error("Invalid GLB JSON");let l=JSON.parse(new TextDecoder().decode(s.subarray(20,20+c)));if((l.buffers||[]).some(u=>u.uri)||(l.images||[]).some(u=>u.uri))throw new Error("External GLB resource rejected")}else if(e.kind==="audio"){let o=new TextDecoder("ascii");if(s.length<12||o.decode(s.subarray(0,4))!=="RIFF"||o.decode(s.subarray(8,12))!=="WAVE")throw new Error("Invalid local WAV")}else e.kind==="texture"?a=ef(s):(e.kind==="animation"||e.kind==="config")&&(a=JSON.parse(new TextDecoder().decode(s)),e.kind==="animation"&&(a=tf(a)));return{kind:e.kind,bytes:s,data:a}},disposeAsset(e){e.bytes=null,e.data=null}}}function zf(i,e){let t=null;if(i.schema==="snowbreak-collection/1"||i.schema==="snowbreak-chibi-collection/1"){let s=i.schema==="snowbreak-chibi-collection/1";if(!/^[A-Za-z0-9_-]{1,64}$/.test(i.characterId)||!Array.isArray(i.variants)||(s?i.variants.length<1||i.variants.length>16:![1,2,4].includes(i.variants.length)))throw new Error("Invalid character collection");let a=new Set;if(t=i.variants.map(o=>{let c=s?/^[a-z0-9_]{1,32}$/.test(o.outfit):["normal","nude","underwear","lv2"].includes(o.outfit);if(!(s?o.mode==="standing":["standing","interaction"].includes(o.mode))||!c||o.id!==o.mode+"_"+o.outfit||a.has(o.id))throw new Error("Invalid collection variant");return a.add(o.id),{...o,manifest:Eo(o.manifest)}}),!a.has(i.defaultVariant)||t.some(o=>o.manifest.characterId!==i.characterId))throw new Error("Invalid collection default")}let n=t?t.map(s=>s.manifest):[Eo(i)],r=new Set(["manifest.json",...n.flatMap(s=>s.resources.map(a=>"assets/"+a.assetId))]);if(r.size!==e.size||[...r].some(s=>!e.has(s)))throw new Error("\u7F3A\u5931\u6216\u591A\u4F59\u8D44\u4EA7");return{variants:t,manifests:n}}async function vu(i,e="companion-snowbreak://local"){let t=await fetch(e+"/pkg-index/"+encodeURIComponent(i));if(!t.ok){let u=new Error("\u6D41\u5F0F\u89D2\u8272\u5305\u7D22\u5F15\u8BFB\u53D6\u5931\u8D25");throw u.status=t.status,u}let n=await t.json();if(!Array.isArray(n.names)||!n.manifest||typeof n.total!="number"||n.total>1536*1024*1024)throw new Error("\u89D2\u8272\u5305\u7D22\u5F15\u683C\u5F0F\u6216\u5927\u5C0F\u975E\u6CD5");let r=n.manifest,{variants:s,manifests:a}=zf(r,new Set(n.names));async function o(u){let h=await fetch(e+"/pkg-entry/"+encodeURIComponent(i)+"/"+u);if(!h.ok)throw new Error("\u8D44\u6E90\u8BFB\u53D6\u5931\u8D25\uFF1A"+u.slice(0,12));return new Uint8Array(await h.arrayBuffer())}async function c(u){let h=s?.find(g=>g.id===u);if(s&&!h)throw new Error("Variant unavailable");let d=h?.manifest||a[0],f=Kc($c(o));return await f.load(d),{runtime:f,manifest:d,selection:h?{id:h.id,mode:h.mode,outfit:h.outfit,...h.label?{label:h.label}:{}}:null,variants:s?.map(({id:g,mode:v,outfit:m,label:p})=>({id:g,mode:v,outfit:m,...p?{label:p}:{}}))||[],selectVariant:c}}let l;try{l=localStorage.getItem(r.characterId.toLowerCase()+"-collection-selection")}catch{}return c(s?.some(u=>u.id===l)?l:r.defaultVariant)}async function bu(i){let e=Qd(i,/^(manifest\.json|assets\/[a-f0-9]{64})$/,1073741824,1610612736),{inflateSync:t}=await Promise.resolve().then(()=>(kf(),Bf));function n(l){let u=e.entries.get(l);if(!u)throw new Error("\u7F3A\u5C11\u8D44\u6E90\uFF1A"+l);let h=i.subarray(u.offset,u.offset+u.compressed),d=u.method===0?h.slice():t(h);if(d.length!==u.original)throw new Error("\u8D44\u6E90\u5305\u957F\u5EA6\u4E0D\u4E00\u81F4");return d}let r=JSON.parse(new TextDecoder("utf-8",{fatal:!0}).decode(n("manifest.json"))),{variants:s,manifests:a}=zf(r,e.names);async function o(l){let u=s?.find(f=>f.id===l);if(s&&!u)throw new Error("Variant unavailable");let h=u?.manifest||a[0],d=Kc($c(async f=>n("assets/"+f)));return await d.load(h),{runtime:d,manifest:h,selection:u?{id:u.id,mode:u.mode,outfit:u.outfit,...u.label?{label:u.label}:{}}:null,variants:s?.map(({id:f,mode:g,outfit:v,label:m})=>({id:f,mode:g,outfit:v,...m?{label:m}:{}}))||[],selectVariant:o}}let c;try{c=localStorage.getItem(r.characterId.toLowerCase()+"-collection-selection")}catch{}return o(s?.some(l=>l.id===c)?c:r.defaultVariant)}function Hf(i,e,t=4096,n=null){let r=n==="quality"||n==="performance",s=n==="battery"||n==="powersave",a=s||t===2048?2048:4096,c=(r?1024:s?192:n==="adaptive"||n==="balanced"?512:e.current.characterId==="Fenny"?256:320)*(a===2048&&!s?.5:1)*1024**2,l=new Map,u=r?4096:s?512:1024,h=r?2048:s?512:1024;for(let v of i?.materials||[])if(v.renderState?.opacity!==0)for(let[m,p]of[["diffuseAssetId",!1],["normalAssetId",!0],["ormAssetId",!0],["hairHighlightAssetId",!0],["faceShadowAssetId",!0]]){let b=v[m];if(!b)continue;let M=(p?"normal:":"")+b,y=e.getAsset("texture_"+b)?.data;if(!y||![y.width,y.height].every(E=>Number.isInteger(E)&&E>0&&E<=4096))throw new Error("Missing texture dimensions");let S=/^(ma_|house_)/i.test(v.name),_=p?10:S?r?150:5:/head|face|eye/i.test(v.name)?1e3:/body00/i.test(v.name)?500:/body01/i.test(v.name)?400:/hair/i.test(v.name)?120:60,T=Math.min(a,p?u:S?h:4096),x=l.get(M);if(x){x.priority=Math.max(x.priority,_),x.cap=Math.max(x.cap,T);continue}l.set(M,{key:M,id:b,normal:p,width:y.width,height:y.height,cap:T,priority:_})}function d(v){let m=Math.min(1,v.cap/Math.max(v.width,v.height));return[Math.max(1,Math.round(v.width*m)),Math.max(1,Math.round(v.height*m))]}let f=v=>{let[m,p]=d(v);return m*p*4*4/3},g=()=>[...l.values()].reduce((v,m)=>v+f(m),0);for(;g()>c;){let v=[...l.values()].filter(m=>m.cap>512&&Math.max(m.width,m.height)>512).map(m=>({e:m,saving:f(m)-f({...m,cap:m.cap/2})})).filter(m=>m.saving>0).sort((m,p)=>m.e.priority/m.saving-p.e.priority/p.saving);if(!v.length)throw new Error("Texture memory budget exceeded");v[0].e.cap/=2}return{limitFor:(v,m=!1)=>l.get((m?"normal:":"")+v)?.cap||1024,snapshot:()=>({requestedLimit:a,budgetMiB:c/1024**2,estimatedMiB:Math.round(g()/1024**2*10)/10,textures:[...l.values()].map(v=>({id:v.id,normal:v.normal,source:[v.width,v.height],size:d(v)}))})}}var Ap=0,sh=1,Rp=2;var Qa=1,Bl=2,js=3,Dn=0,In=1,pn=2,Ui=0,Js=1,ah=2,oh=3,lh=4,Cp=5;var Xr=100,Ip=101,Pp=102,Lp=103,Np=104,Up=200,Dp=201,Fp=202,Op=203,ch=204,uh=205,Bp=206,kp=207,zp=208,Hp=209,Vp=210,Gp=211,Wp=212,Xp=213,qp=214,dl=0,fl=1,pl=2,Ls=3,ml=4,gl=5,xl=6,yl=7,hh=0,Yp=1,Zp=2,Wn=0,dh=1,fh=2,ph=3,eo=4,mh=5,gh=6,xh=7,qu="attached",Kp="detached",yh=300,Mr=301,qr=302,kl=303,zl=304,to=306,Gn=1e3,ri=1001,Ns=1002,$t=1003,Hl=1004;var Yr=1005;var Bt=1006,Qs=1007;var pi=1008;var vn=1009,_h=1010,vh=1011,ea=1012,Vl=1013,mi=1014,Xn=1015,qn=1016,Gl=1017,Wl=1018,ta=1020,bh=35902,Mh=35899,Sh=1021,wh=1022,bn=1023,Ai=1026,Sr=1027,Xl=1028,ql=1029,wr=1030,Yl=1031;var Zl=1033,no=33776,io=33777,ro=33778,so=33779,Kl=35840,$l=35841,jl=35842,Jl=35843,Ql=36196,ec=37492,tc=37496,nc=37488,ic=37489,ao=37490,rc=37491,sc=37808,ac=37809,oc=37810,lc=37811,cc=37812,uc=37813,hc=37814,dc=37815,fc=37816,pc=37817,mc=37818,gc=37819,xc=37820,yc=37821,_c=36492,vc=36494,bc=36495,Mc=36283,Sc=36284,oo=36285,wc=36286;var Br=2300,kr=2301,cl=2302,Yu=2303,Zu=2400,Ku=2401,$u=2402,$p=2500;var Eh=0,lo=1,na=2,jp=3200;var Ec=0,Jp=1,Yn="",Wt="srgb",Rn="srgb-linear",Na="linear",Rt="srgb";var ul=7680;var Qp=519,em=512,tm=513,nm=514,Tc=515,im=516,rm=517,Ac=518,sm=519,Th=35044,Ah=35048;var Rh="300 es",hi=2e3,Us=2001;function h0(i){for(let e=i.length-1;e>=0;--e)if(i[e]>=65535)return!0;return!1}function d0(i){return ArrayBuffer.isView(i)&&!(i instanceof DataView)}function Ds(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function am(){let i=Ds("canvas");return i.style.display="block",i}var Vf={},Fs=null;function Ua(...i){let e="THREE."+i.shift();Fs?Fs("log",e,...i):console.log(e,...i)}function om(i){let e=i[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=i[1];t&&t.isStackTrace?i[0]+=" "+t.getLocation():i[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return i}function st(...i){i=om(i);let e="THREE."+i.shift();if(Fs)Fs("warn",e,...i);else{let t=i[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...i)}}function lt(...i){i=om(i);let e="THREE."+i.shift();if(Fs)Fs("error",e,...i);else{let t=i[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...i)}}function Or(...i){let e=i.join(" ");e in Vf||(Vf[e]=!0,st(...i))}function lm(i,e,t){return new Promise(function(n,r){function s(){switch(i.clientWaitSync(e,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:r();break;case i.TIMEOUT_EXPIRED:setTimeout(s,t);break;default:n()}}setTimeout(s,t)})}var cm={[dl]:fl,[pl]:xl,[ml]:yl,[Ls]:gl,[fl]:dl,[xl]:pl,[yl]:ml,[gl]:Ls},Ri=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n===void 0?!1:n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let r=n[e];if(r!==void 0){let s=r.indexOf(t);s!==-1&&r.splice(s,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let r=n.slice(0);for(let s=0,a=r.length;s<a;s++)r[s].call(this,e);e.target=null}}},xn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Gf=1234567,Pa=Math.PI/180,zr=180/Math.PI;function di(){let i=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(xn[i&255]+xn[i>>8&255]+xn[i>>16&255]+xn[i>>24&255]+"-"+xn[e&255]+xn[e>>8&255]+"-"+xn[e>>16&15|64]+xn[e>>24&255]+"-"+xn[t&63|128]+xn[t>>8&255]+"-"+xn[t>>16&255]+xn[t>>24&255]+xn[n&255]+xn[n>>8&255]+xn[n>>16&255]+xn[n>>24&255]).toLowerCase()}function _t(i,e,t){return Math.max(e,Math.min(t,i))}function Ch(i,e){return(i%e+e)%e}function f0(i,e,t,n,r){return n+(i-e)*(r-n)/(t-e)}function p0(i,e,t){return i!==e?(t-i)/(e-i):0}function La(i,e,t){return(1-t)*i+t*e}function m0(i,e,t,n){return La(i,e,1-Math.exp(-t*n))}function g0(i,e=1){return e-Math.abs(Ch(i,e*2)-e)}function x0(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*(3-2*i))}function y0(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*i*(i*(i*6-15)+10))}function _0(i,e){return i+Math.floor(Math.random()*(e-i+1))}function v0(i,e){return i+Math.random()*(e-i)}function b0(i){return i*(.5-Math.random())}function M0(i){i!==void 0&&(Gf=i);let e=Gf+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function S0(i){return i*Pa}function w0(i){return i*zr}function E0(i){return i>0&&Number.isInteger(i)&&2**Math.round(Math.log2(i))===i}function T0(i){return Math.pow(2,Math.ceil(Math.log(i)/Math.LN2))}function A0(i){return Math.pow(2,Math.floor(Math.log(i)/Math.LN2))}function R0(i,e,t,n,r){let s=Math.cos,a=Math.sin,o=s(t/2),c=a(t/2),l=s((e+n)/2),u=a((e+n)/2),h=s((e-n)/2),d=a((e-n)/2),f=s((n-e)/2),g=a((n-e)/2);switch(r){case"XYX":i.set(o*u,c*h,c*d,o*l);break;case"YZY":i.set(c*d,o*u,c*h,o*l);break;case"ZXZ":i.set(c*h,c*d,o*u,o*l);break;case"XZX":i.set(o*u,c*g,c*f,o*l);break;case"YXY":i.set(c*f,o*u,c*g,o*l);break;case"ZYZ":i.set(c*g,c*f,o*u,o*l);break;default:st("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+r)}}function ui(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return i/4294967295;case Uint16Array:return i/65535;case Uint8Array:case Uint8ClampedArray:return i/255;case Int32Array:return Math.max(i/2147483647,-1);case Int16Array:return Math.max(i/32767,-1);case Int8Array:return Math.max(i/127,-1);default:throw new Error("THREE.MathUtils: Invalid component type.")}}function It(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return Math.round(i*4294967295);case Uint16Array:return Math.round(i*65535);case Uint8Array:case Uint8ClampedArray:return Math.round(i*255);case Int32Array:return Math.round(i*2147483647);case Int16Array:return Math.round(i*32767);case Int8Array:return Math.round(i*127);default:throw new Error("THREE.MathUtils: Invalid component type.")}}var Se={DEG2RAD:Pa,RAD2DEG:zr,generateUUID:di,clamp:_t,euclideanModulo:Ch,mapLinear:f0,inverseLerp:p0,lerp:La,damp:m0,pingpong:g0,smoothstep:x0,smootherstep:y0,randInt:_0,randFloat:v0,randFloatSpread:b0,seededRandom:M0,degToRad:S0,radToDeg:w0,isPowerOfTwo:E0,ceilPowerOfTwo:T0,floorPowerOfTwo:A0,setQuaternionFromProperEuler:R0,normalize:It,denormalize:ui},Uh=class Uh{constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6],this.y=r[1]*t+r[4]*n+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=_t(this.x,e.x,t.x),this.y=_t(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=_t(this.x,e,t),this.y=_t(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(_t(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(_t(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),r=Math.sin(t),s=this.x-e.x,a=this.y-e.y;return this.x=s*n-a*r+e.x,this.y=s*r+a*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}};Uh.prototype.isVector2=!0;var at=Uh,qe=class{constructor(e=0,t=0,n=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=r}static slerpFlat(e,t,n,r,s,a,o){let c=n[r+0],l=n[r+1],u=n[r+2],h=n[r+3],d=s[a+0],f=s[a+1],g=s[a+2],v=s[a+3];if(h!==v||c!==d||l!==f||u!==g){let m=c*d+l*f+u*g+h*v;m<0&&(d=-d,f=-f,g=-g,v=-v,m=-m);let p=1-o;if(m<.9995){let b=Math.acos(m),M=Math.sin(b);p=Math.sin(p*b)/M,o=Math.sin(o*b)/M,c=c*p+d*o,l=l*p+f*o,u=u*p+g*o,h=h*p+v*o}else{c=c*p+d*o,l=l*p+f*o,u=u*p+g*o,h=h*p+v*o;let b=1/Math.sqrt(c*c+l*l+u*u+h*h);c*=b,l*=b,u*=b,h*=b}}e[t]=c,e[t+1]=l,e[t+2]=u,e[t+3]=h}static multiplyQuaternionsFlat(e,t,n,r,s,a){let o=n[r],c=n[r+1],l=n[r+2],u=n[r+3],h=s[a],d=s[a+1],f=s[a+2],g=s[a+3];return e[t]=o*g+u*h+c*f-l*d,e[t+1]=c*g+u*d+l*h-o*f,e[t+2]=l*g+u*f+o*d-c*h,e[t+3]=u*g-o*h-c*d-l*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,r){return this._x=e,this._y=t,this._z=n,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,r=e._y,s=e._z,a=e._order,o=Math.cos,c=Math.sin,l=o(n/2),u=o(r/2),h=o(s/2),d=c(n/2),f=c(r/2),g=c(s/2);switch(a){case"XYZ":this._x=d*u*h+l*f*g,this._y=l*f*h-d*u*g,this._z=l*u*g+d*f*h,this._w=l*u*h-d*f*g;break;case"YXZ":this._x=d*u*h+l*f*g,this._y=l*f*h-d*u*g,this._z=l*u*g-d*f*h,this._w=l*u*h+d*f*g;break;case"ZXY":this._x=d*u*h-l*f*g,this._y=l*f*h+d*u*g,this._z=l*u*g+d*f*h,this._w=l*u*h-d*f*g;break;case"ZYX":this._x=d*u*h-l*f*g,this._y=l*f*h+d*u*g,this._z=l*u*g-d*f*h,this._w=l*u*h+d*f*g;break;case"YZX":this._x=d*u*h+l*f*g,this._y=l*f*h+d*u*g,this._z=l*u*g-d*f*h,this._w=l*u*h-d*f*g;break;case"XZY":this._x=d*u*h-l*f*g,this._y=l*f*h-d*u*g,this._z=l*u*g+d*f*h,this._w=l*u*h+d*f*g;break;default:st("Quaternion: .setFromEuler() encountered an unknown order: "+a)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,r=Math.sin(n);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],r=t[4],s=t[8],a=t[1],o=t[5],c=t[9],l=t[2],u=t[6],h=t[10],d=n+o+h;if(d>0){let f=.5/Math.sqrt(d+1);this._w=.25/f,this._x=(u-c)*f,this._y=(s-l)*f,this._z=(a-r)*f}else if(n>o&&n>h){let f=2*Math.sqrt(1+n-o-h);this._w=(u-c)/f,this._x=.25*f,this._y=(r+a)/f,this._z=(s+l)/f}else if(o>h){let f=2*Math.sqrt(1+o-n-h);this._w=(s-l)/f,this._x=(r+a)/f,this._y=.25*f,this._z=(c+u)/f}else{let f=2*Math.sqrt(1+h-n-o);this._w=(a-r)/f,this._x=(s+l)/f,this._y=(c+u)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(_t(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let r=Math.min(1,t/n);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,r=e._y,s=e._z,a=e._w,o=t._x,c=t._y,l=t._z,u=t._w;return this._x=n*u+a*o+r*l-s*c,this._y=r*u+a*c+s*o-n*l,this._z=s*u+a*l+n*c-r*o,this._w=a*u-n*o-r*c-s*l,this._onChangeCallback(),this}slerp(e,t){let n=e._x,r=e._y,s=e._z,a=e._w,o=this.dot(e);o<0&&(n=-n,r=-r,s=-s,a=-a,o=-o);let c=1-t;if(o<.9995){let l=Math.acos(o),u=Math.sin(l);c=Math.sin(c*l)/u,t=Math.sin(t*l)/u,this._x=this._x*c+n*t,this._y=this._y*c+r*t,this._z=this._z*c+s*t,this._w=this._w*c+a*t,this._onChangeCallback()}else this._x=this._x*c+n*t,this._y=this._y*c+r*t,this._z=this._z*c+s*t,this._w=this._w*c+a*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),r=Math.sqrt(1-n),s=Math.sqrt(n);return this.set(r*Math.sin(e),r*Math.cos(e),s*Math.sin(t),s*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},Dh=class Dh{constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Wf.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Wf.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[3]*n+s[6]*r,this.y=s[1]*t+s[4]*n+s[7]*r,this.z=s[2]*t+s[5]*n+s[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,s=e.elements,a=1/(s[3]*t+s[7]*n+s[11]*r+s[15]);return this.x=(s[0]*t+s[4]*n+s[8]*r+s[12])*a,this.y=(s[1]*t+s[5]*n+s[9]*r+s[13])*a,this.z=(s[2]*t+s[6]*n+s[10]*r+s[14])*a,this}applyQuaternion(e){let t=this.x,n=this.y,r=this.z,s=e.x,a=e.y,o=e.z,c=e.w,l=2*(a*r-o*n),u=2*(o*t-s*r),h=2*(s*n-a*t);return this.x=t+c*l+a*h-o*u,this.y=n+c*u+o*l-s*h,this.z=r+c*h+s*u-a*l,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[4]*n+s[8]*r,this.y=s[1]*t+s[5]*n+s[9]*r,this.z=s[2]*t+s[6]*n+s[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=_t(this.x,e.x,t.x),this.y=_t(this.y,e.y,t.y),this.z=_t(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=_t(this.x,e,t),this.y=_t(this.y,e,t),this.z=_t(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(_t(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,r=e.y,s=e.z,a=t.x,o=t.y,c=t.z;return this.x=r*c-s*o,this.y=s*a-n*c,this.z=n*o-r*a,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return Mu.copy(this).projectOnVector(e),this.sub(Mu)}reflect(e){return this.sub(Mu.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(_t(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,r=this.z-e.z;return t*t+n*n+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let r=Math.sin(t)*e;return this.x=r*Math.sin(n),this.y=Math.cos(t)*e,this.z=r*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}};Dh.prototype.isVector3=!0;var D=Dh,Mu=new D,Wf=new qe,Fh=class Fh{constructor(e,t,n,r,s,a,o,c,l){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,r,s,a,o,c,l)}set(e,t,n,r,s,a,o,c,l){let u=this.elements;return u[0]=e,u[1]=r,u[2]=o,u[3]=t,u[4]=s,u[5]=c,u[6]=n,u[7]=a,u[8]=l,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,s=this.elements,a=n[0],o=n[3],c=n[6],l=n[1],u=n[4],h=n[7],d=n[2],f=n[5],g=n[8],v=r[0],m=r[3],p=r[6],b=r[1],M=r[4],y=r[7],S=r[2],_=r[5],T=r[8];return s[0]=a*v+o*b+c*S,s[3]=a*m+o*M+c*_,s[6]=a*p+o*y+c*T,s[1]=l*v+u*b+h*S,s[4]=l*m+u*M+h*_,s[7]=l*p+u*y+h*T,s[2]=d*v+f*b+g*S,s[5]=d*m+f*M+g*_,s[8]=d*p+f*y+g*T,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],a=e[4],o=e[5],c=e[6],l=e[7],u=e[8];return t*a*u-t*o*l-n*s*u+n*o*c+r*s*l-r*a*c}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],a=e[4],o=e[5],c=e[6],l=e[7],u=e[8],h=u*a-o*l,d=o*c-u*s,f=l*s-a*c,g=t*h+n*d+r*f;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let v=1/g;return e[0]=h*v,e[1]=(r*l-u*n)*v,e[2]=(o*n-r*a)*v,e[3]=d*v,e[4]=(u*t-r*c)*v,e[5]=(r*s-o*t)*v,e[6]=f*v,e[7]=(n*c-l*t)*v,e[8]=(a*t-n*s)*v,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,r,s,a,o){let c=Math.cos(s),l=Math.sin(s);return this.set(n*c,n*l,-n*(c*a+l*o)+a+e,-r*l,r*c,-r*(-l*a+c*o)+o+t,0,0,1),this}scale(e,t){return Or("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(Su.makeScale(e,t)),this}rotate(e){return Or("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(Su.makeRotation(-e)),this}translate(e,t){return Or("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(Su.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let r=0;r<9;r++)if(t[r]!==n[r])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}};Fh.prototype.isMatrix3=!0;var ht=Fh,Su=new ht,Xf=new ht().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),qf=new ht().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function C0(){let i={enabled:!0,workingColorSpace:Rn,spaces:{},convert:function(r,s,a){return this.enabled===!1||s===a||!s||!a||(this.spaces[s].transfer===Rt&&(r.r=$i(r.r),r.g=$i(r.g),r.b=$i(r.b)),this.spaces[s].primaries!==this.spaces[a].primaries&&(r.applyMatrix3(this.spaces[s].toXYZ),r.applyMatrix3(this.spaces[a].fromXYZ)),this.spaces[a].transfer===Rt&&(r.r=Ps(r.r),r.g=Ps(r.g),r.b=Ps(r.b))),r},workingToColorSpace:function(r,s){return this.convert(r,this.workingColorSpace,s)},colorSpaceToWorking:function(r,s){return this.convert(r,s,this.workingColorSpace)},getPrimaries:function(r){return this.spaces[r].primaries},getTransfer:function(r){return r===Yn?Na:this.spaces[r].transfer},getToneMappingMode:function(r){return this.spaces[r].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(r,s=this.workingColorSpace){return r.fromArray(this.spaces[s].luminanceCoefficients)},define:function(r){Object.assign(this.spaces,r)},_getMatrix:function(r,s,a){return r.copy(this.spaces[s].toXYZ).multiply(this.spaces[a].fromXYZ)},_getDrawingBufferColorSpace:function(r){return this.spaces[r].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(r=this.workingColorSpace){return this.spaces[r].workingColorSpaceConfig.unpackColorSpace},fromWorkingColorSpace:function(r,s){return Or("ColorManagement: .fromWorkingColorSpace() has been renamed to .workingToColorSpace()."),i.workingToColorSpace(r,s)},toWorkingColorSpace:function(r,s){return Or("ColorManagement: .toWorkingColorSpace() has been renamed to .colorSpaceToWorking()."),i.colorSpaceToWorking(r,s)}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[Rn]:{primaries:e,whitePoint:n,transfer:Na,toXYZ:Xf,fromXYZ:qf,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Wt},outputColorSpaceConfig:{drawingBufferColorSpace:Wt}},[Wt]:{primaries:e,whitePoint:n,transfer:Rt,toXYZ:Xf,fromXYZ:qf,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Wt}}}),i}var gt=C0();function $i(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function Ps(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}var xs,_l=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{xs===void 0&&(xs=Ds("canvas")),xs.width=e.width,xs.height=e.height;let r=xs.getContext("2d");e instanceof ImageData?r.putImageData(e,0,0):r.drawImage(e,0,0,e.width,e.height),n=xs}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Ds("canvas");t.width=e.width,t.height=e.height;let n=t.getContext("2d");n.drawImage(e,0,0,e.width,e.height);let r=n.getImageData(0,0,e.width,e.height),s=r.data;for(let a=0;a<s.length;a++)s[a]=$i(s[a]/255)*255;return n.putImageData(r,0,0),t}else if(e.data){let t=e.data.slice(0);for(let n=0;n<t.length;n++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[n]=Math.floor($i(t[n]/255)*255):t[n]=$i(t[n]);return{data:t,width:e.width,height:e.height}}else return st("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},I0=0,Os=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:I0++}),this.uuid=di(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width,t.height,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:""},r=this.data;if(r!==null){let s;if(Array.isArray(r)){s=[];for(let a=0,o=r.length;a<o;a++)r[a].isDataTexture?s.push(wu(r[a].image)):s.push(wu(r[a]))}else s=wu(r);n.url=s}return t||(e.images[this.uuid]=n),n}};function wu(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?_l.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(st("Texture: Unable to serialize Texture."),{})}var P0=0,Eu=new D,ln=class i extends Ri{constructor(e=i.DEFAULT_IMAGE,t=i.DEFAULT_MAPPING,n=ri,r=ri,s=Bt,a=pi,o=bn,c=vn,l=i.DEFAULT_ANISOTROPY,u=Yn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:P0++}),this.uuid=di(),this.name="",this.source=new Os(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=n,this.wrapT=r,this.magFilter=s,this.minFilter=a,this.anisotropy=l,this.format=o,this.internalFormat=null,this.type=c,this.offset=new at(0,0),this.repeat=new at(1,1),this.center=new at(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ht,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.normalized=!1}get width(){return this.source.getSize(Eu).x}get height(){return this.source.getSize(Eu).y}get depth(){return this.source.getSize(Eu).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){st(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let r=this[t];if(r===void 0){st(`Texture.setValues(): property '${t}' does not exist.`);continue}r&&n&&r.isVector2&&n.isVector2||r&&n&&r.isVector3&&n.isVector3||r&&n&&r.isMatrix3&&n.isMatrix3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==yh)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Gn:e.x=e.x-Math.floor(e.x);break;case ri:e.x=e.x<0?0:1;break;case Ns:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Gn:e.y=e.y-Math.floor(e.y);break;case ri:e.y=e.y<0?0:1;break;case Ns:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};ln.DEFAULT_IMAGE=null;ln.DEFAULT_MAPPING=yh;ln.DEFAULT_ANISOTROPY=1;var Oh=class Oh{constructor(e=0,t=0,n=0,r=1){this.x=e,this.y=t,this.z=n,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,r){return this.x=e,this.y=t,this.z=n,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,s=this.w,a=e.elements;return this.x=a[0]*t+a[4]*n+a[8]*r+a[12]*s,this.y=a[1]*t+a[5]*n+a[9]*r+a[13]*s,this.z=a[2]*t+a[6]*n+a[10]*r+a[14]*s,this.w=a[3]*t+a[7]*n+a[11]*r+a[15]*s,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,n,r,s,c=e.elements,l=c[0],u=c[4],h=c[8],d=c[1],f=c[5],g=c[9],v=c[2],m=c[6],p=c[10];if(Math.abs(u-d)<.01&&Math.abs(h-v)<.01&&Math.abs(g-m)<.01){if(Math.abs(u+d)<.1&&Math.abs(h+v)<.1&&Math.abs(g+m)<.1&&Math.abs(l+f+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let M=(l+1)/2,y=(f+1)/2,S=(p+1)/2,_=(u+d)/4,T=(h+v)/4,x=(g+m)/4;return M>y&&M>S?M<.01?(n=0,r=.707106781,s=.707106781):(n=Math.sqrt(M),r=_/n,s=T/n):y>S?y<.01?(n=.707106781,r=0,s=.707106781):(r=Math.sqrt(y),n=_/r,s=x/r):S<.01?(n=.707106781,r=.707106781,s=0):(s=Math.sqrt(S),n=T/s,r=x/s),this.set(n,r,s,t),this}let b=Math.sqrt((m-g)*(m-g)+(h-v)*(h-v)+(d-u)*(d-u));return Math.abs(b)<.001&&(b=1),this.x=(m-g)/b,this.y=(h-v)/b,this.z=(d-u)/b,this.w=Math.acos((l+f+p-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=_t(this.x,e.x,t.x),this.y=_t(this.y,e.y,t.y),this.z=_t(this.z,e.z,t.z),this.w=_t(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=_t(this.x,e,t),this.y=_t(this.y,e,t),this.z=_t(this.z,e,t),this.w=_t(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(_t(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}};Oh.prototype.isVector4=!0;var Pt=Oh,vl=class extends Ri{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Bt,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new Pt(0,0,e,t),this.scissorTest=!1,this.viewport=new Pt(0,0,e,t),this.textures=[];let r={width:e,height:t,depth:n.depth},s=new ln(r),a=n.count;for(let o=0;o<a;o++)this.textures[o]=s.clone(),this.textures[o].isRenderTargetTexture=!0,this.textures[o].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:Bt,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,s=this.textures.length;r<s;r++)this.textures[r].image.width=e,this.textures[r].image.height=t,this.textures[r].image.depth=n,this.textures[r].isData3DTexture!==!0&&(this.textures[r].isArrayTexture=this.textures[r].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let r=Object.assign({},e.textures[t].image);this.textures[t].source=new Os(r)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},cn=class extends vl{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},Da=class extends ln{constructor(e=null,t=1,n=1,r=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=$t,this.minFilter=$t,this.wrapR=ri,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var bl=class extends ln{constructor(e=null,t=1,n=1,r=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=$t,this.minFilter=$t,this.wrapR=ri,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var Ol=class Ol{constructor(e,t,n,r,s,a,o,c,l,u,h,d,f,g,v,m){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,r,s,a,o,c,l,u,h,d,f,g,v,m)}set(e,t,n,r,s,a,o,c,l,u,h,d,f,g,v,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=n,p[12]=r,p[1]=s,p[5]=a,p[9]=o,p[13]=c,p[2]=l,p[6]=u,p[10]=h,p[14]=d,p[3]=f,p[7]=g,p[11]=v,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new Ol().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,r=1/ys.setFromMatrixColumn(e,0).length(),s=1/ys.setFromMatrixColumn(e,1).length(),a=1/ys.setFromMatrixColumn(e,2).length();return t[0]=n[0]*r,t[1]=n[1]*r,t[2]=n[2]*r,t[3]=0,t[4]=n[4]*s,t[5]=n[5]*s,t[6]=n[6]*s,t[7]=0,t[8]=n[8]*a,t[9]=n[9]*a,t[10]=n[10]*a,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,r=e.y,s=e.z,a=Math.cos(n),o=Math.sin(n),c=Math.cos(r),l=Math.sin(r),u=Math.cos(s),h=Math.sin(s);if(e.order==="XYZ"){let d=a*u,f=a*h,g=o*u,v=o*h;t[0]=c*u,t[4]=-c*h,t[8]=l,t[1]=f+g*l,t[5]=d-v*l,t[9]=-o*c,t[2]=v-d*l,t[6]=g+f*l,t[10]=a*c}else if(e.order==="YXZ"){let d=c*u,f=c*h,g=l*u,v=l*h;t[0]=d+v*o,t[4]=g*o-f,t[8]=a*l,t[1]=a*h,t[5]=a*u,t[9]=-o,t[2]=f*o-g,t[6]=v+d*o,t[10]=a*c}else if(e.order==="ZXY"){let d=c*u,f=c*h,g=l*u,v=l*h;t[0]=d-v*o,t[4]=-a*h,t[8]=g+f*o,t[1]=f+g*o,t[5]=a*u,t[9]=v-d*o,t[2]=-a*l,t[6]=o,t[10]=a*c}else if(e.order==="ZYX"){let d=a*u,f=a*h,g=o*u,v=o*h;t[0]=c*u,t[4]=g*l-f,t[8]=d*l+v,t[1]=c*h,t[5]=v*l+d,t[9]=f*l-g,t[2]=-l,t[6]=o*c,t[10]=a*c}else if(e.order==="YZX"){let d=a*c,f=a*l,g=o*c,v=o*l;t[0]=c*u,t[4]=v-d*h,t[8]=g*h+f,t[1]=h,t[5]=a*u,t[9]=-o*u,t[2]=-l*u,t[6]=f*h+g,t[10]=d-v*h}else if(e.order==="XZY"){let d=a*c,f=a*l,g=o*c,v=o*l;t[0]=c*u,t[4]=-h,t[8]=l*u,t[1]=d*h+v,t[5]=a*u,t[9]=f*h-g,t[2]=g*h-f,t[6]=o*u,t[10]=v*h+d}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(L0,e,N0)}lookAt(e,t,n){let r=this.elements;return zn.subVectors(e,t),zn.lengthSq()===0&&(zn.z=1),zn.normalize(),pr.crossVectors(n,zn),pr.lengthSq()===0&&(Math.abs(n.z)===1?zn.x+=1e-4:zn.z+=1e-4,zn.normalize(),pr.crossVectors(n,zn)),pr.normalize(),Bo.crossVectors(zn,pr),r[0]=pr.x,r[4]=Bo.x,r[8]=zn.x,r[1]=pr.y,r[5]=Bo.y,r[9]=zn.y,r[2]=pr.z,r[6]=Bo.z,r[10]=zn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,s=this.elements,a=n[0],o=n[4],c=n[8],l=n[12],u=n[1],h=n[5],d=n[9],f=n[13],g=n[2],v=n[6],m=n[10],p=n[14],b=n[3],M=n[7],y=n[11],S=n[15],_=r[0],T=r[4],x=r[8],E=r[12],R=r[1],F=r[5],L=r[9],O=r[13],U=r[2],B=r[6],C=r[10],N=r[14],Y=r[3],P=r[7],V=r[11],k=r[15];return s[0]=a*_+o*R+c*U+l*Y,s[4]=a*T+o*F+c*B+l*P,s[8]=a*x+o*L+c*C+l*V,s[12]=a*E+o*O+c*N+l*k,s[1]=u*_+h*R+d*U+f*Y,s[5]=u*T+h*F+d*B+f*P,s[9]=u*x+h*L+d*C+f*V,s[13]=u*E+h*O+d*N+f*k,s[2]=g*_+v*R+m*U+p*Y,s[6]=g*T+v*F+m*B+p*P,s[10]=g*x+v*L+m*C+p*V,s[14]=g*E+v*O+m*N+p*k,s[3]=b*_+M*R+y*U+S*Y,s[7]=b*T+M*F+y*B+S*P,s[11]=b*x+M*L+y*C+S*V,s[15]=b*E+M*O+y*N+S*k,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],r=e[8],s=e[12],a=e[1],o=e[5],c=e[9],l=e[13],u=e[2],h=e[6],d=e[10],f=e[14],g=e[3],v=e[7],m=e[11],p=e[15],b=c*f-l*d,M=o*f-l*h,y=o*d-c*h,S=a*f-l*u,_=a*d-c*u,T=a*h-o*u;return t*(v*b-m*M+p*y)-n*(g*b-m*S+p*_)+r*(g*M-v*S+p*T)-s*(g*y-v*_+m*T)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],r=e[8],s=e[1],a=e[5],o=e[9],c=e[2],l=e[6],u=e[10];return t*(a*u-o*l)-n*(s*u-o*c)+r*(s*l-a*c)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],a=e[4],o=e[5],c=e[6],l=e[7],u=e[8],h=e[9],d=e[10],f=e[11],g=e[12],v=e[13],m=e[14],p=e[15],b=t*o-n*a,M=t*c-r*a,y=t*l-s*a,S=n*c-r*o,_=n*l-s*o,T=r*l-s*c,x=u*v-h*g,E=u*m-d*g,R=u*p-f*g,F=h*m-d*v,L=h*p-f*v,O=d*p-f*m,U=b*O-M*L+y*F+S*R-_*E+T*x;if(U===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let B=1/U;return e[0]=(o*O-c*L+l*F)*B,e[1]=(r*L-n*O-s*F)*B,e[2]=(v*T-m*_+p*S)*B,e[3]=(d*_-h*T-f*S)*B,e[4]=(c*R-a*O-l*E)*B,e[5]=(t*O-r*R+s*E)*B,e[6]=(m*y-g*T-p*M)*B,e[7]=(u*T-d*y+f*M)*B,e[8]=(a*L-o*R+l*x)*B,e[9]=(n*R-t*L-s*x)*B,e[10]=(g*_-v*y+p*b)*B,e[11]=(h*y-u*_-f*b)*B,e[12]=(o*E-a*F-c*x)*B,e[13]=(t*F-n*E+r*x)*B,e[14]=(v*M-g*S-m*b)*B,e[15]=(u*S-h*M+d*b)*B,this}scale(e){let t=this.elements,n=e.x,r=e.y,s=e.z;return t[0]*=n,t[4]*=r,t[8]*=s,t[1]*=n,t[5]*=r,t[9]*=s,t[2]*=n,t[6]*=r,t[10]*=s,t[3]*=n,t[7]*=r,t[11]*=s,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,r))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),r=Math.sin(t),s=1-n,a=e.x,o=e.y,c=e.z,l=s*a,u=s*o;return this.set(l*a+n,l*o-r*c,l*c+r*o,0,l*o+r*c,u*o+n,u*c-r*a,0,l*c-r*o,u*c+r*a,s*c*c+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,r,s,a){return this.set(1,n,s,0,e,1,a,0,t,r,1,0,0,0,0,1),this}compose(e,t,n){let r=this.elements,s=t._x,a=t._y,o=t._z,c=t._w,l=s+s,u=a+a,h=o+o,d=s*l,f=s*u,g=s*h,v=a*u,m=a*h,p=o*h,b=c*l,M=c*u,y=c*h,S=n.x,_=n.y,T=n.z;return r[0]=(1-(v+p))*S,r[1]=(f+y)*S,r[2]=(g-M)*S,r[3]=0,r[4]=(f-y)*_,r[5]=(1-(d+p))*_,r[6]=(m+b)*_,r[7]=0,r[8]=(g+M)*T,r[9]=(m-b)*T,r[10]=(1-(d+v))*T,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,n){let r=this.elements;e.x=r[12],e.y=r[13],e.z=r[14];let s=this.determinantAffine();if(s===0)return n.set(1,1,1),t.identity(),this;let a=ys.set(r[0],r[1],r[2]).length(),o=ys.set(r[4],r[5],r[6]).length(),c=ys.set(r[8],r[9],r[10]).length();s<0&&(a=-a),oi.copy(this);let l=1/a,u=1/o,h=1/c;return oi.elements[0]*=l,oi.elements[1]*=l,oi.elements[2]*=l,oi.elements[4]*=u,oi.elements[5]*=u,oi.elements[6]*=u,oi.elements[8]*=h,oi.elements[9]*=h,oi.elements[10]*=h,t.setFromRotationMatrix(oi),n.x=a,n.y=o,n.z=c,this}makePerspective(e,t,n,r,s,a,o=hi,c=!1){let l=this.elements,u=2*s/(t-e),h=2*s/(n-r),d=(t+e)/(t-e),f=(n+r)/(n-r),g,v;if(c)g=s/(a-s),v=a*s/(a-s);else if(o===hi)g=-(a+s)/(a-s),v=-2*a*s/(a-s);else if(o===Us)g=-a/(a-s),v=-a*s/(a-s);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+o);return l[0]=u,l[4]=0,l[8]=d,l[12]=0,l[1]=0,l[5]=h,l[9]=f,l[13]=0,l[2]=0,l[6]=0,l[10]=g,l[14]=v,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,n,r,s,a,o=hi,c=!1){let l=this.elements,u=2/(t-e),h=2/(n-r),d=-(t+e)/(t-e),f=-(n+r)/(n-r),g,v;if(c)g=1/(a-s),v=a/(a-s);else if(o===hi)g=-2/(a-s),v=-(a+s)/(a-s);else if(o===Us)g=-1/(a-s),v=-s/(a-s);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+o);return l[0]=u,l[4]=0,l[8]=0,l[12]=d,l[1]=0,l[5]=h,l[9]=0,l[13]=f,l[2]=0,l[6]=0,l[10]=g,l[14]=v,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let r=0;r<16;r++)if(t[r]!==n[r])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}};Ol.prototype.isMatrix4=!0;var Ye=Ol,ys=new D,oi=new Ye,L0=new D(0,0,0),N0=new D(1,1,1),pr=new D,Bo=new D,zn=new D,Yf=new Ye,Zf=new qe,ji=class i{constructor(e=0,t=0,n=0,r=i.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=n,this._order=r}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,r=this._order){return this._x=e,this._y=t,this._z=n,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let r=e.elements,s=r[0],a=r[4],o=r[8],c=r[1],l=r[5],u=r[9],h=r[2],d=r[6],f=r[10];switch(t){case"XYZ":this._y=Math.asin(_t(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-u,f),this._z=Math.atan2(-a,s)):(this._x=Math.atan2(d,l),this._z=0);break;case"YXZ":this._x=Math.asin(-_t(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(o,f),this._z=Math.atan2(c,l)):(this._y=Math.atan2(-h,s),this._z=0);break;case"ZXY":this._x=Math.asin(_t(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-h,f),this._z=Math.atan2(-a,l)):(this._y=0,this._z=Math.atan2(c,s));break;case"ZYX":this._y=Math.asin(-_t(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(d,f),this._z=Math.atan2(c,s)):(this._x=0,this._z=Math.atan2(-a,l));break;case"YZX":this._z=Math.asin(_t(c,-1,1)),Math.abs(c)<.9999999?(this._x=Math.atan2(-u,l),this._y=Math.atan2(-h,s)):(this._x=0,this._y=Math.atan2(o,f));break;case"XZY":this._z=Math.asin(-_t(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(d,l),this._y=Math.atan2(o,s)):(this._x=Math.atan2(-u,f),this._y=0);break;default:st("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return Yf.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Yf,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Zf.setFromEuler(this),this.setFromQuaternion(Zf,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};ji.DEFAULT_ORDER="XYZ";var Bs=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},U0=0,Kf=new D,_s=new qe,Wi=new Ye,ko=new D,Sa=new D,D0=new D,F0=new qe,$f=new D(1,0,0),jf=new D(0,1,0),Jf=new D(0,0,1),Qf={type:"added"},O0={type:"removed"},vs={type:"childadded",child:null},Tu={type:"childremoved",child:null},Ht=class i extends Ri{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:U0++}),this.uuid=di(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=i.DEFAULT_UP.clone();let e=new D,t=new ji,n=new qe,r=new D(1,1,1);function s(){n.setFromEuler(t,!1)}function a(){t.setFromQuaternion(n,void 0,!1)}t._onChange(s),n._onChange(a),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:r},modelViewMatrix:{value:new Ye},normalMatrix:{value:new ht}}),this.matrix=new Ye,this.matrixWorld=new Ye,this.matrixAutoUpdate=i.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=i.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Bs,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return _s.setFromAxisAngle(e,t),this.quaternion.multiply(_s),this}rotateOnWorldAxis(e,t){return _s.setFromAxisAngle(e,t),this.quaternion.premultiply(_s),this}rotateX(e){return this.rotateOnAxis($f,e)}rotateY(e){return this.rotateOnAxis(jf,e)}rotateZ(e){return this.rotateOnAxis(Jf,e)}translateOnAxis(e,t){return Kf.copy(e).applyQuaternion(this.quaternion),this.position.add(Kf.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis($f,e)}translateY(e){return this.translateOnAxis(jf,e)}translateZ(e){return this.translateOnAxis(Jf,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Wi.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?ko.copy(e):ko.set(e,t,n);let r=this.parent;this.updateWorldMatrix(!0,!1),Sa.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Wi.lookAt(Sa,ko,this.up):Wi.lookAt(ko,Sa,this.up),this.quaternion.setFromRotationMatrix(Wi),r&&(Wi.extractRotation(r.matrixWorld),_s.setFromRotationMatrix(Wi),this.quaternion.premultiply(_s.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(lt("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(Qf),vs.child=e,this.dispatchEvent(vs),vs.child=null):lt("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(O0),Tu.child=e,this.dispatchEvent(Tu),Tu.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Wi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Wi.multiply(e.parent.matrixWorld)),e.applyMatrix4(Wi),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(Qf),vs.child=e,this.dispatchEvent(vs),vs.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,r=this.children.length;n<r;n++){let a=this.children[n].getObjectByProperty(e,t);if(a!==void 0)return a}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let r=this.children;for(let s=0,a=r.length;s<a;s++)r[s].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Sa,e,D0),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Sa,F0,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){}traverse(e){e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,r=e.z,s=this.matrix.elements;s[12]+=t-s[0]*t-s[4]*n-s[8]*r,s[13]+=n-s[1]*t-s[5]*n-s[9]*r,s[14]+=r-s[2]*t-s[6]*n-s[10]*r}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let s=this.children;for(let a=0,o=s.length;a<o;a++)s[a].updateWorldMatrix(!1,!0,n)}}toJSON(e){let t=e===void 0||typeof e=="string",n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let r={};r.uuid=this.uuid,r.type=this.type,r.name=this.name,r.castShadow=this.castShadow,r.receiveShadow=this.receiveShadow,r.visible=this.visible,r.frustumCulled=this.frustumCulled,r.renderOrder=this.renderOrder,r.static=this.static,r.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.pivot!==null&&(r.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(r.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(r.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(r.type="InstancedMesh",r.count=this.count,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(r.type="BatchedMesh",r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.geometryInfo=this._geometryInfo.map(o=>({...o,boundingBox:o.boundingBox?o.boundingBox.toJSON():void 0,boundingSphere:o.boundingSphere?o.boundingSphere.toJSON():void 0})),r.instanceInfo=this._instanceInfo.map(o=>({...o})),r.availableInstanceIds=this._availableInstanceIds.slice(),r.availableGeometryIds=this._availableGeometryIds.slice(),r.nextIndexStart=this._nextIndexStart,r.nextVertexStart=this._nextVertexStart,r.geometryCount=this._geometryCount,r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.matricesTexture=this._matricesTexture.toJSON(e),r.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(r.boundingBox=this.boundingBox.toJSON()));function s(o,c){return o[c.uuid]===void 0&&(o[c.uuid]=c.toJSON(e)),c.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=s(e.geometries,this.geometry);let o=this.geometry.parameters;if(o!==void 0&&o.shapes!==void 0){let c=o.shapes;if(Array.isArray(c))for(let l=0,u=c.length;l<u;l++){let h=c[l];s(e.shapes,h)}else s(e.shapes,c)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(s(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let o=[];for(let c=0,l=this.material.length;c<l;c++)o.push(s(e.materials,this.material[c]));r.material=o}else r.material=s(e.materials,this.material);if(this.children.length>0){r.children=[];for(let o=0;o<this.children.length;o++)r.children.push(this.children[o].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let o=0;o<this.animations.length;o++){let c=this.animations[o];r.animations.push(s(e.animations,c))}}if(t){let o=a(e.geometries),c=a(e.materials),l=a(e.textures),u=a(e.images),h=a(e.shapes),d=a(e.skeletons),f=a(e.animations),g=a(e.nodes);o.length>0&&(n.geometries=o),c.length>0&&(n.materials=c),l.length>0&&(n.textures=l),u.length>0&&(n.images=u),h.length>0&&(n.shapes=h),d.length>0&&(n.skeletons=d),f.length>0&&(n.animations=f),g.length>0&&(n.nodes=g)}return n.object=r,n;function a(o){let c=[];for(let l in o){let u=o[l];delete u.metadata,c.push(u)}return c}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let n=0;n<e.children.length;n++){let r=e.children[n];this.add(r.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};Ht.DEFAULT_UP=new D(0,1,0);Ht.DEFAULT_MATRIX_AUTO_UPDATE=!0;Ht.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Kt=class extends Ht{constructor(){super(),this.isGroup=!0,this.type="Group"}},B0={type:"move"},ks=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Kt,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Kt,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new D,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new D),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Kt,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new D,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new D,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let r=null,s=null,a=null,o=this._targetRay,c=this._grip,l=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(l&&e.hand){a=!0;for(let v of e.hand.values()){let m=t.getJointPose(v,n),p=this._getHandJoint(l,v);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let u=l.joints["index-finger-tip"],h=l.joints["thumb-tip"],d=u.position.distanceTo(h.position),f=.02,g=.005;l.inputState.pinching&&d>f+g?(l.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!l.inputState.pinching&&d<=f-g&&(l.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else c!==null&&e.gripSpace&&(s=t.getPose(e.gripSpace,n),s!==null&&(c.matrix.fromArray(s.transform.matrix),c.matrix.decompose(c.position,c.rotation,c.scale),c.matrixWorldNeedsUpdate=!0,s.linearVelocity?(c.hasLinearVelocity=!0,c.linearVelocity.copy(s.linearVelocity)):c.hasLinearVelocity=!1,s.angularVelocity?(c.hasAngularVelocity=!0,c.angularVelocity.copy(s.angularVelocity)):c.hasAngularVelocity=!1,c.eventsEnabled&&c.dispatchEvent({type:"gripUpdated",data:e,target:this})));o!==null&&(r=t.getPose(e.targetRaySpace,n),r===null&&s!==null&&(r=s),r!==null&&(o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.rotation,o.scale),o.matrixWorldNeedsUpdate=!0,r.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(r.linearVelocity)):o.hasLinearVelocity=!1,r.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(r.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(B0)))}return o!==null&&(o.visible=r!==null),c!==null&&(c.visible=s!==null),l!==null&&(l.visible=a!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new Kt;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},um={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},mr={h:0,s:0,l:0},zo={h:0,s:0,l:0};function Au(i,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?i+(e-i)*6*t:t<1/2?e:t<2/3?i+(e-i)*6*(2/3-t):i}var nt=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let r=e;r&&r.isColor?this.copy(r):typeof r=="number"?this.setHex(r):typeof r=="string"&&this.setStyle(r)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Wt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,gt.colorSpaceToWorking(this,t),this}setRGB(e,t,n,r=gt.workingColorSpace){return this.r=e,this.g=t,this.b=n,gt.colorSpaceToWorking(this,r),this}setHSL(e,t,n,r=gt.workingColorSpace){if(e=Ch(e,1),t=_t(t,0,1),n=_t(n,0,1),t===0)this.r=this.g=this.b=n;else{let s=n<=.5?n*(1+t):n+t-n*t,a=2*n-s;this.r=Au(a,s,e+1/3),this.g=Au(a,s,e),this.b=Au(a,s,e-1/3)}return gt.colorSpaceToWorking(this,r),this}setStyle(e,t=Wt){function n(s){s!==void 0&&parseFloat(s)<1&&st("Color: Alpha component of "+e+" will be ignored.")}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let s,a=r[1],o=r[2];switch(a){case"rgb":case"rgba":if(s=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(s[4]),this.setRGB(Math.min(255,parseInt(s[1],10))/255,Math.min(255,parseInt(s[2],10))/255,Math.min(255,parseInt(s[3],10))/255,t);if(s=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(s[4]),this.setRGB(Math.min(100,parseInt(s[1],10))/100,Math.min(100,parseInt(s[2],10))/100,Math.min(100,parseInt(s[3],10))/100,t);break;case"hsl":case"hsla":if(s=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(s[4]),this.setHSL(parseFloat(s[1])/360,parseFloat(s[2])/100,parseFloat(s[3])/100,t);break;default:st("Color: Unknown color model "+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){let s=r[1],a=s.length;if(a===3)return this.setRGB(parseInt(s.charAt(0),16)/15,parseInt(s.charAt(1),16)/15,parseInt(s.charAt(2),16)/15,t);if(a===6)return this.setHex(parseInt(s,16),t);st("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Wt){let n=um[e.toLowerCase()];return n!==void 0?this.setHex(n,t):st("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=$i(e.r),this.g=$i(e.g),this.b=$i(e.b),this}copyLinearToSRGB(e){return this.r=Ps(e.r),this.g=Ps(e.g),this.b=Ps(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Wt){return gt.workingToColorSpace(yn.copy(this),e),Math.round(_t(yn.r*255,0,255))*65536+Math.round(_t(yn.g*255,0,255))*256+Math.round(_t(yn.b*255,0,255))}getHexString(e=Wt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=gt.workingColorSpace){gt.workingToColorSpace(yn.copy(this),t);let n=yn.r,r=yn.g,s=yn.b,a=Math.max(n,r,s),o=Math.min(n,r,s),c,l,u=(o+a)/2;if(o===a)c=0,l=0;else{let h=a-o;switch(l=u<=.5?h/(a+o):h/(2-a-o),a){case n:c=(r-s)/h+(r<s?6:0);break;case r:c=(s-n)/h+2;break;case s:c=(n-r)/h+4;break}c/=6}return e.h=c,e.s=l,e.l=u,e}getRGB(e,t=gt.workingColorSpace){return gt.workingToColorSpace(yn.copy(this),t),e.r=yn.r,e.g=yn.g,e.b=yn.b,e}getStyle(e=Wt){gt.workingToColorSpace(yn.copy(this),e);let t=yn.r,n=yn.g,r=yn.b;return e!==Wt?`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${r.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(r*255)})`}offsetHSL(e,t,n){return this.getHSL(mr),this.setHSL(mr.h+e,mr.s+t,mr.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(mr),e.getHSL(zo);let n=La(mr.h,zo.h,t),r=La(mr.s,zo.s,t),s=La(mr.l,zo.l,t);return this.setHSL(n,r,s),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,r=this.b,s=e.elements;return this.r=s[0]*t+s[3]*n+s[6]*r,this.g=s[1]*t+s[4]*n+s[7]*r,this.b=s[2]*t+s[5]*n+s[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},yn=new nt;nt.NAMES=um;var Ji=class extends Ht{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new ji,this.environmentIntensity=1,this.environmentRotation=new ji,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},li=new D,Xi=new D,Ru=new D,qi=new D,bs=new D,Ms=new D,ep=new D,Cu=new D,Iu=new D,Pu=new D,Lu=new Pt,Nu=new Pt,Uu=new Pt,Ei=class i{constructor(e=new D,t=new D,n=new D){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,r){r.subVectors(n,t),li.subVectors(e,t),r.cross(li);let s=r.lengthSq();return s>0?r.multiplyScalar(1/Math.sqrt(s)):r.set(0,0,0)}static getBarycoord(e,t,n,r,s){li.subVectors(r,t),Xi.subVectors(n,t),Ru.subVectors(e,t);let a=li.dot(li),o=li.dot(Xi),c=li.dot(Ru),l=Xi.dot(Xi),u=Xi.dot(Ru),h=a*l-o*o;if(h===0)return s.set(0,0,0),null;let d=1/h,f=(l*c-o*u)*d,g=(a*u-o*c)*d;return s.set(1-f-g,g,f)}static containsPoint(e,t,n,r){return this.getBarycoord(e,t,n,r,qi)===null?!1:qi.x>=0&&qi.y>=0&&qi.x+qi.y<=1}static getInterpolation(e,t,n,r,s,a,o,c){return this.getBarycoord(e,t,n,r,qi)===null?(c.x=0,c.y=0,"z"in c&&(c.z=0),"w"in c&&(c.w=0),null):(c.setScalar(0),c.addScaledVector(s,qi.x),c.addScaledVector(a,qi.y),c.addScaledVector(o,qi.z),c)}static getInterpolatedAttribute(e,t,n,r,s,a){return Lu.setScalar(0),Nu.setScalar(0),Uu.setScalar(0),Lu.fromBufferAttribute(e,t),Nu.fromBufferAttribute(e,n),Uu.fromBufferAttribute(e,r),a.setScalar(0),a.addScaledVector(Lu,s.x),a.addScaledVector(Nu,s.y),a.addScaledVector(Uu,s.z),a}static isFrontFacing(e,t,n,r){return li.subVectors(n,t),Xi.subVectors(e,t),li.cross(Xi).dot(r)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,r){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,n,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return li.subVectors(this.c,this.b),Xi.subVectors(this.a,this.b),li.cross(Xi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return i.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return i.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,n,r,s){return i.getInterpolation(e,this.a,this.b,this.c,t,n,r,s)}containsPoint(e){return i.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return i.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,r=this.b,s=this.c,a,o;bs.subVectors(r,n),Ms.subVectors(s,n),Cu.subVectors(e,n);let c=bs.dot(Cu),l=Ms.dot(Cu);if(c<=0&&l<=0)return t.copy(n);Iu.subVectors(e,r);let u=bs.dot(Iu),h=Ms.dot(Iu);if(u>=0&&h<=u)return t.copy(r);let d=c*h-u*l;if(d<=0&&c>=0&&u<=0)return a=c/(c-u),t.copy(n).addScaledVector(bs,a);Pu.subVectors(e,s);let f=bs.dot(Pu),g=Ms.dot(Pu);if(g>=0&&f<=g)return t.copy(s);let v=f*l-c*g;if(v<=0&&l>=0&&g<=0)return o=l/(l-g),t.copy(n).addScaledVector(Ms,o);let m=u*g-f*h;if(m<=0&&h-u>=0&&f-g>=0)return ep.subVectors(s,r),o=(h-u)/(h-u+(f-g)),t.copy(r).addScaledVector(ep,o);let p=1/(m+v+d);return a=v*p,o=d*p,t.copy(n).addScaledVector(bs,a).addScaledVector(Ms,o)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},jt=class{constructor(e=new D(1/0,1/0,1/0),t=new D(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(ci.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(ci.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=ci.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let s=n.getAttribute("position");if(t===!0&&s!==void 0&&e.isInstancedMesh!==!0)for(let a=0,o=s.count;a<o;a++)e.isMesh===!0?e.getVertexPosition(a,ci):ci.fromBufferAttribute(s,a),ci.applyMatrix4(e.matrixWorld),this.expandByPoint(ci);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Ho.copy(e.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),Ho.copy(n.boundingBox)),Ho.applyMatrix4(e.matrixWorld),this.union(Ho)}let r=e.children;for(let s=0,a=r.length;s<a;s++)this.expandByObject(r[s],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,ci),ci.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(wa),Vo.subVectors(this.max,wa),Ss.subVectors(e.a,wa),ws.subVectors(e.b,wa),Es.subVectors(e.c,wa),gr.subVectors(ws,Ss),xr.subVectors(Es,ws),Nr.subVectors(Ss,Es);let t=[0,-gr.z,gr.y,0,-xr.z,xr.y,0,-Nr.z,Nr.y,gr.z,0,-gr.x,xr.z,0,-xr.x,Nr.z,0,-Nr.x,-gr.y,gr.x,0,-xr.y,xr.x,0,-Nr.y,Nr.x,0];return!Du(t,Ss,ws,Es,Vo)||(t=[1,0,0,0,1,0,0,0,1],!Du(t,Ss,ws,Es,Vo))?!1:(Go.crossVectors(gr,xr),t=[Go.x,Go.y,Go.z],Du(t,Ss,ws,Es,Vo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,ci).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(ci).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Yi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Yi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Yi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Yi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Yi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Yi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Yi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Yi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Yi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},Yi=[new D,new D,new D,new D,new D,new D,new D,new D],ci=new D,Ho=new jt,Ss=new D,ws=new D,Es=new D,gr=new D,xr=new D,Nr=new D,wa=new D,Vo=new D,Go=new D,Ur=new D;function Du(i,e,t,n,r){for(let s=0,a=i.length-3;s<=a;s+=3){Ur.fromArray(i,s);let o=r.x*Math.abs(Ur.x)+r.y*Math.abs(Ur.y)+r.z*Math.abs(Ur.z),c=e.dot(Ur),l=t.dot(Ur),u=n.dot(Ur);if(Math.max(-Math.max(c,l,u),Math.min(c,l,u))>o)return!1}return!0}var en=new D,Wo=new at,k0=0,Xt=class extends Ri{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:k0++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=n,this.usage=Th,this.updateRanges=[],this.gpuType=Xn,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let r=0,s=this.itemSize;r<s;r++)this.array[e+r]=t.array[n+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)Wo.fromBufferAttribute(this,t),Wo.applyMatrix3(e),this.setXY(t,Wo.x,Wo.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.applyMatrix3(e),this.setXYZ(t,en.x,en.y,en.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.applyMatrix4(e),this.setXYZ(t,en.x,en.y,en.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.applyNormalMatrix(e),this.setXYZ(t,en.x,en.y,en.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.transformDirection(e),this.setXYZ(t,en.x,en.y,en.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=ui(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=It(n,this.array)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=ui(t,this.array)),t}setX(e,t){return this.normalized&&(t=It(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=ui(t,this.array)),t}setY(e,t){return this.normalized&&(t=It(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=ui(t,this.array)),t}setZ(e,t){return this.normalized&&(t=It(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=ui(t,this.array)),t}setW(e,t){return this.normalized&&(t=It(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=It(t,this.array),n=It(n,this.array)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,r){return e*=this.itemSize,this.normalized&&(t=It(t,this.array),n=It(n,this.array),r=It(r,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this}setXYZW(e,t,n,r,s){return e*=this.itemSize,this.normalized&&(t=It(t,this.array),n=It(n,this.array),r=It(r,this.array),s=It(s,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this.array[e+3]=s,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}};var Fa=class extends Xt{constructor(e,t,n){super(new Uint16Array(e),t,n)}};var Oa=class extends Xt{constructor(e,t,n){super(new Uint32Array(e),t,n)}};var An=class extends Xt{constructor(e,t,n){super(new Float32Array(e),t,n)}},z0=new jt,Ea=new D,Fu=new D,Nn=class{constructor(e=new D,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t!==void 0?n.copy(t):z0.setFromPoints(e).getCenter(n);let r=0;for(let s=0,a=e.length;s<a;s++)r=Math.max(r,n.distanceToSquared(e[s]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Ea.subVectors(e,this.center);let t=Ea.lengthSq();if(t>this.radius*this.radius){let n=Math.sqrt(t),r=(n-this.radius)*.5;this.center.addScaledVector(Ea,r/n),this.radius+=r}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Fu.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Ea.copy(e.center).add(Fu)),this.expandByPoint(Ea.copy(e.center).sub(Fu))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},H0=0,ii=new Ye,Ou=new Ht,Ts=new D,Hn=new jt,Ta=new jt,on=new D,un=class i extends Ri{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:H0++}),this.uuid=di(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(h0(e)?Oa:Fa)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let s=new ht().getNormalMatrix(e);n.applyNormalMatrix(s),n.needsUpdate=!0}let r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return ii.makeRotationFromQuaternion(e),this.applyMatrix4(ii),this}rotateX(e){return ii.makeRotationX(e),this.applyMatrix4(ii),this}rotateY(e){return ii.makeRotationY(e),this.applyMatrix4(ii),this}rotateZ(e){return ii.makeRotationZ(e),this.applyMatrix4(ii),this}translate(e,t,n){return ii.makeTranslation(e,t,n),this.applyMatrix4(ii),this}scale(e,t,n){return ii.makeScale(e,t,n),this.applyMatrix4(ii),this}lookAt(e){return Ou.lookAt(e),Ou.updateMatrix(),this.applyMatrix4(Ou.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Ts).negate(),this.translate(Ts.x,Ts.y,Ts.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let n=[];for(let r=0,s=e.length;r<s;r++){let a=e[r];n.push(a.x,a.y,a.z||0)}this.setAttribute("position",new An(n,3))}else{let n=Math.min(e.length,t.count);for(let r=0;r<n;r++){let s=e[r];t.setXYZ(r,s.x,s.y,s.z||0)}e.length>t.count&&st("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new jt);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){lt("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new D(-1/0,-1/0,-1/0),new D(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let n=0,r=t.length;n<r;n++){let s=t[n];Hn.setFromBufferAttribute(s),this.morphTargetsRelative?(on.addVectors(this.boundingBox.min,Hn.min),this.boundingBox.expandByPoint(on),on.addVectors(this.boundingBox.max,Hn.max),this.boundingBox.expandByPoint(on)):(this.boundingBox.expandByPoint(Hn.min),this.boundingBox.expandByPoint(Hn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&lt('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Nn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){lt("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new D,1/0);return}if(e){let n=this.boundingSphere.center;if(Hn.setFromBufferAttribute(e),t)for(let s=0,a=t.length;s<a;s++){let o=t[s];Ta.setFromBufferAttribute(o),this.morphTargetsRelative?(on.addVectors(Hn.min,Ta.min),Hn.expandByPoint(on),on.addVectors(Hn.max,Ta.max),Hn.expandByPoint(on)):(Hn.expandByPoint(Ta.min),Hn.expandByPoint(Ta.max))}Hn.getCenter(n);let r=0;for(let s=0,a=e.count;s<a;s++)on.fromBufferAttribute(e,s),r=Math.max(r,n.distanceToSquared(on));if(t)for(let s=0,a=t.length;s<a;s++){let o=t[s],c=this.morphTargetsRelative;for(let l=0,u=o.count;l<u;l++)on.fromBufferAttribute(o,l),c&&(Ts.fromBufferAttribute(e,l),on.add(Ts)),r=Math.max(r,n.distanceToSquared(on))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&lt('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){lt("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let n=t.position,r=t.normal,s=t.uv,a=this.getAttribute("tangent");(a===void 0||a.count!==n.count)&&(a=new Xt(new Float32Array(4*n.count),4),this.setAttribute("tangent",a));let o=[],c=[];for(let x=0;x<n.count;x++)o[x]=new D,c[x]=new D;let l=new D,u=new D,h=new D,d=new at,f=new at,g=new at,v=new D,m=new D;function p(x,E,R){l.fromBufferAttribute(n,x),u.fromBufferAttribute(n,E),h.fromBufferAttribute(n,R),d.fromBufferAttribute(s,x),f.fromBufferAttribute(s,E),g.fromBufferAttribute(s,R),u.sub(l),h.sub(l),f.sub(d),g.sub(d);let F=1/(f.x*g.y-g.x*f.y);isFinite(F)&&(v.copy(u).multiplyScalar(g.y).addScaledVector(h,-f.y).multiplyScalar(F),m.copy(h).multiplyScalar(f.x).addScaledVector(u,-g.x).multiplyScalar(F),o[x].add(v),o[E].add(v),o[R].add(v),c[x].add(m),c[E].add(m),c[R].add(m))}let b=this.groups;b.length===0&&(b=[{start:0,count:e.count}]);for(let x=0,E=b.length;x<E;++x){let R=b[x],F=R.start,L=R.count;for(let O=F,U=F+L;O<U;O+=3)p(e.getX(O+0),e.getX(O+1),e.getX(O+2))}let M=new D,y=new D,S=new D,_=new D;function T(x){S.fromBufferAttribute(r,x),_.copy(S);let E=o[x];M.copy(E),M.sub(S.multiplyScalar(S.dot(E))).normalize(),y.crossVectors(_,E);let F=y.dot(c[x])<0?-1:1;a.setXYZW(x,M.x,M.y,M.z,F)}for(let x=0,E=b.length;x<E;++x){let R=b[x],F=R.start,L=R.count;for(let O=F,U=F+L;O<U;O+=3)T(e.getX(O+0)),T(e.getX(O+1)),T(e.getX(O+2))}this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==t.count)n=new Xt(new Float32Array(t.count*3),3),this.setAttribute("normal",n);else for(let d=0,f=n.count;d<f;d++)n.setXYZ(d,0,0,0);let r=new D,s=new D,a=new D,o=new D,c=new D,l=new D,u=new D,h=new D;if(e)for(let d=0,f=e.count;d<f;d+=3){let g=e.getX(d+0),v=e.getX(d+1),m=e.getX(d+2);r.fromBufferAttribute(t,g),s.fromBufferAttribute(t,v),a.fromBufferAttribute(t,m),u.subVectors(a,s),h.subVectors(r,s),u.cross(h),o.fromBufferAttribute(n,g),c.fromBufferAttribute(n,v),l.fromBufferAttribute(n,m),o.add(u),c.add(u),l.add(u),n.setXYZ(g,o.x,o.y,o.z),n.setXYZ(v,c.x,c.y,c.z),n.setXYZ(m,l.x,l.y,l.z)}else for(let d=0,f=t.count;d<f;d+=3)r.fromBufferAttribute(t,d+0),s.fromBufferAttribute(t,d+1),a.fromBufferAttribute(t,d+2),u.subVectors(a,s),h.subVectors(r,s),u.cross(h),n.setXYZ(d+0,u.x,u.y,u.z),n.setXYZ(d+1,u.x,u.y,u.z),n.setXYZ(d+2,u.x,u.y,u.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)on.fromBufferAttribute(e,t),on.normalize(),e.setXYZ(t,on.x,on.y,on.z)}toNonIndexed(){function e(o,c){let l=o.array,u=o.itemSize,h=o.normalized,d=new l.constructor(c.length*u),f=0,g=0;for(let v=0,m=c.length;v<m;v++){o.isInterleavedBufferAttribute?f=c[v]*o.data.stride+o.offset:f=c[v]*u;for(let p=0;p<u;p++)d[g++]=l[f++]}return new Xt(d,u,h)}if(this.index===null)return st("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new i,n=this.index.array,r=this.attributes;for(let o in r){let c=r[o],l=e(c,n);t.setAttribute(o,l)}let s=this.morphAttributes;for(let o in s){let c=[],l=s[o];for(let u=0,h=l.length;u<h;u++){let d=l[u],f=e(d,n);c.push(f)}t.morphAttributes[o]=c}t.morphTargetsRelative=this.morphTargetsRelative;let a=this.groups;for(let o=0,c=a.length;o<c;o++){let l=a[o];t.addGroup(l.start,l.count,l.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let c=this.parameters;for(let l in c)c[l]!==void 0&&(e[l]=c[l]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let c in n){let l=n[c];e.data.attributes[c]=l.toJSON(e.data)}let r={},s=!1;for(let c in this.morphAttributes){let l=this.morphAttributes[c],u=[];for(let h=0,d=l.length;h<d;h++){let f=l[h];u.push(f.toJSON(e.data))}u.length>0&&(r[c]=u,s=!0)}s&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);let a=this.groups;a.length>0&&(e.data.groups=JSON.parse(JSON.stringify(a)));let o=this.boundingSphere;return o!==null&&(e.data.boundingSphere=o.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let r=e.attributes;for(let l in r){let u=r[l];this.setAttribute(l,u.clone(t))}let s=e.morphAttributes;for(let l in s){let u=[],h=s[l];for(let d=0,f=h.length;d<f;d++)u.push(h[d].clone(t));this.morphAttributes[l]=u}this.morphTargetsRelative=e.morphTargetsRelative;let a=e.groups;for(let l=0,u=a.length;l<u;l++){let h=a[l];this.addGroup(h.start,h.count,h.materialIndex)}let o=e.boundingBox;o!==null&&(this.boundingBox=o.clone());let c=e.boundingSphere;return c!==null&&(this.boundingSphere=c.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}},zs=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Th,this.updateRanges=[],this.version=0,this.uuid=di()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,n){e*=this.stride,n*=t.stride;for(let r=0,s=this.stride;r<s;r++)this.array[e+r]=t.array[n+r];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=di()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),n=new this.constructor(t,this.stride);return n.setUsage(this.usage),n}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=di()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer)));let t={uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride};return t.usage=this.usage,t}},Tn=new D,Hs=class i{constructor(e,t,n,r=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=n,this.normalized=r}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,n=this.data.count;t<n;t++)Tn.fromBufferAttribute(this,t),Tn.applyMatrix4(e),this.setXYZ(t,Tn.x,Tn.y,Tn.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)Tn.fromBufferAttribute(this,t),Tn.applyNormalMatrix(e),this.setXYZ(t,Tn.x,Tn.y,Tn.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)Tn.fromBufferAttribute(this,t),Tn.transformDirection(e),this.setXYZ(t,Tn.x,Tn.y,Tn.z);return this}getComponent(e,t){let n=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(n=ui(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=It(n,this.array)),this.data.array[e*this.data.stride+this.offset+t]=n,this}setX(e,t){return this.normalized&&(t=It(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=It(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=It(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=It(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=ui(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=ui(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=ui(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=ui(t,this.array)),t}setXY(e,t,n){return e=e*this.data.stride+this.offset,this.normalized&&(t=It(t,this.array),n=It(n,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this}setXYZ(e,t,n,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=It(t,this.array),n=It(n,this.array),r=It(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this}setXYZW(e,t,n,r,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=It(t,this.array),n=It(n,this.array),r=It(r,this.array),s=It(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this.data.array[e+3]=s,this}clone(e){if(e===void 0){Ua("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let r=n*this.data.stride+this.offset;for(let s=0;s<this.itemSize;s++)t.push(this.data.array[r+s])}return new Xt(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new i(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){Ua("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let r=n*this.data.stride+this.offset;for(let s=0;s<this.itemSize;s++)t.push(this.data.array[r+s])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Bu=new D,V0=new D,G0=new ht,Vn=class{constructor(e=new D(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,r){return this.normal.set(e,t,n),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let r=Bu.subVectors(n,t).cross(V0.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let r=e.delta(Bu),s=this.normal.dot(r);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let a=-(e.start.dot(this.normal)+this.constant)/s;return n===!0&&(a<0||a>1)?null:t.copy(e.start).addScaledVector(r,a)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||G0.getNormalMatrix(e),r=this.coplanarPoint(Bu).applyMatrix4(e),s=this.normal.applyMatrix3(n).normalize();return this.constant=-r.dot(s),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},W0=0,Cn=class extends Ri{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:W0++}),this.uuid=di(),this.name="",this.type="Material",this.blending=Js,this.side=Dn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=ch,this.blendDst=uh,this.blendEquation=Xr,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new nt(0,0,0),this.blendAlpha=0,this.depthFunc=Ls,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Qp,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ul,this.stencilZFail=ul,this.stencilZPass=ul,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){st(`Material: parameter '${t}' has value of undefined.`);continue}let r=this[t];if(r===void 0){st(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}r&&r.isColor?r.set(n):r&&r.isVector2&&n&&n.isVector2||r&&r.isEuler&&n&&n.isEuler||r&&r.isVector3&&n&&n.isVector3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(n.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(s=>s.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function r(s){let a=[];for(let o in s){let c=s[o];delete c.metadata,a.push(c)}return a}if(t){let s=r(e.textures),a=r(e.images);s.length>0&&(n.textures=s),a.length>0&&(n.images=a)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new nt().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessRange=e.iridescenceThicknessRange),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(n=>new Vn().fromJSON(n))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let n=e.normalScale;Array.isArray(n)===!1&&(n=[n,n]),this.normalScale=new at().fromArray(n)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new at().fromArray(e.clearcoatNormalScale)),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let r=t.length;n=new Array(r);for(let s=0;s!==r;++s)n[s]=t[s].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var Zi=new D,ku=new D,Xo=new D,qo=new D,vr=class{constructor(e=new D,t=new D(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Zi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Zi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Zi.copy(this.origin).addScaledVector(this.direction,t),Zi.distanceToSquared(e))}distanceSqToSegment(e,t,n,r){ku.copy(e).add(t).multiplyScalar(.5),Xo.copy(t).sub(e).normalize(),qo.copy(this.origin).sub(ku);let s=e.distanceTo(t)*.5,a=-this.direction.dot(Xo),o=qo.dot(this.direction),c=-qo.dot(Xo),l=qo.lengthSq(),u=Math.abs(1-a*a),h,d,f,g;if(u>0)if(h=a*c-o,d=a*o-c,g=s*u,h>=0)if(d>=-g)if(d<=g){let v=1/u;h*=v,d*=v,f=h*(h+a*d+2*o)+d*(a*h+d+2*c)+l}else d=s,h=Math.max(0,-(a*d+o)),f=-h*h+d*(d+2*c)+l;else d=-s,h=Math.max(0,-(a*d+o)),f=-h*h+d*(d+2*c)+l;else d<=-g?(h=Math.max(0,-(-a*s+o)),d=h>0?-s:Math.min(Math.max(-s,-c),s),f=-h*h+d*(d+2*c)+l):d<=g?(h=0,d=Math.min(Math.max(-s,-c),s),f=d*(d+2*c)+l):(h=Math.max(0,-(a*s+o)),d=h>0?s:Math.min(Math.max(-s,-c),s),f=-h*h+d*(d+2*c)+l);else d=a>0?-s:s,h=Math.max(0,-(a*d+o)),f=-h*h+d*(d+2*c)+l;return n&&n.copy(this.origin).addScaledVector(this.direction,h),r&&r.copy(ku).addScaledVector(Xo,d),f}intersectSphere(e,t){if(e.radius<0)return null;Zi.subVectors(e.center,this.origin);let n=Zi.dot(this.direction),r=Zi.dot(Zi)-n*n,s=e.radius*e.radius;if(r>s)return null;let a=Math.sqrt(s-r),o=n-a,c=n+a;return c<0?null:o<0?this.at(c,t):this.at(o,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,r,s,a,o,c,l=1/this.direction.x,u=1/this.direction.y,h=1/this.direction.z,d=this.origin;return l>=0?(n=(e.min.x-d.x)*l,r=(e.max.x-d.x)*l):(n=(e.max.x-d.x)*l,r=(e.min.x-d.x)*l),u>=0?(s=(e.min.y-d.y)*u,a=(e.max.y-d.y)*u):(s=(e.max.y-d.y)*u,a=(e.min.y-d.y)*u),n>a||s>r||((s>n||isNaN(n))&&(n=s),(a<r||isNaN(r))&&(r=a),h>=0?(o=(e.min.z-d.z)*h,c=(e.max.z-d.z)*h):(o=(e.max.z-d.z)*h,c=(e.min.z-d.z)*h),n>c||o>r)||((o>n||n!==n)&&(n=o),(c<r||r!==r)&&(r=c),r<0)?null:this.at(n>=0?n:r,t)}intersectsBox(e){return this.intersectBox(e,Zi)!==null}intersectTriangle(e,t,n,r,s){let a=this.origin,o=this.direction,c=o.x,l=o.y,u=o.z,h=e.x-a.x,d=e.y-a.y,f=e.z-a.z,g=t.x-a.x,v=t.y-a.y,m=t.z-a.z,p=n.x-a.x,b=n.y-a.y,M=n.z-a.z,y=Math.abs(c),S=Math.abs(l),_=Math.abs(u),T,x,E,R,F,L,O,U,B,C,N,Y;if(y>=S&&y>=_?(E=c,L=h,B=g,Y=p,c>=0?(T=l,x=u,R=d,F=f,O=v,U=m,C=b,N=M):(T=u,x=l,R=f,F=d,O=m,U=v,C=M,N=b)):S>=_?(E=l,L=d,B=v,Y=b,l>=0?(T=u,x=c,R=f,F=h,O=m,U=g,C=M,N=p):(T=c,x=u,R=h,F=f,O=g,U=m,C=p,N=M)):(E=u,L=f,B=m,Y=M,u>=0?(T=c,x=l,R=h,F=d,O=g,U=v,C=p,N=b):(T=l,x=c,R=d,F=h,O=v,U=g,C=b,N=p)),E===0)return null;let P=T/E,V=x/E,k=1/E,ie=R-P*L,ce=F-V*L,de=O-P*B,G=U-V*B,ue=C-P*Y,z=N-V*Y,Z=ue*G-z*de,be=ie*z-ce*ue,Pe=de*ce-G*ie;if(r){if(Z<0||be<0||Pe<0)return null}else if((Z<0||be<0||Pe<0)&&(Z>0||be>0||Pe>0))return null;let ye=Z+be+Pe;if(ye===0)return null;let He=k*(Z*L+be*B+Pe*Y);return(ye>0?He<0:He>0)?null:this.at(He/ye,s)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},hn=class extends Cn{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new nt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new ji,this.combine=hh,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},tp=new Ye,Dr=new vr,Yo=new Nn,np=new D,Zo=new D,Ko=new D,$o=new D,zu=new D,jo=new D,ip=new D,Jo=new D,kt=class extends Ht{constructor(e=new un,t=new hn){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,a=r.length;s<a;s++){let o=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=s}}}}getVertexPosition(e,t){let n=this.geometry,r=n.attributes.position,s=n.morphAttributes.position,a=n.morphTargetsRelative;t.fromBufferAttribute(r,e);let o=this.morphTargetInfluences;if(s&&o){jo.set(0,0,0);for(let c=0,l=s.length;c<l;c++){let u=o[c],h=s[c];u!==0&&(zu.fromBufferAttribute(h,e),a?jo.addScaledVector(zu,u):jo.addScaledVector(zu.sub(t),u))}t.add(jo)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.material,s=this.matrixWorld;r!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Yo.copy(n.boundingSphere),Yo.applyMatrix4(s),Dr.copy(e.ray).recast(e.near),!(Yo.containsPoint(Dr.origin)===!1&&(Dr.intersectSphere(Yo,np)===null||Dr.origin.distanceToSquared(np)>(e.far-e.near)**2))&&(tp.copy(s).invert(),Dr.copy(e.ray).applyMatrix4(tp),!(n.boundingBox!==null&&Dr.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(e,t,Dr)))}_computeIntersections(e,t,n){let r,s=this.geometry,a=this.material,o=s.index,c=s.attributes.position,l=s.attributes.uv,u=s.attributes.uv1,h=s.attributes.normal,d=s.groups,f=s.drawRange;if(o!==null)if(Array.isArray(a))for(let g=0,v=d.length;g<v;g++){let m=d[g],p=a[m.materialIndex],b=Math.max(m.start,f.start),M=Math.min(o.count,Math.min(m.start+m.count,f.start+f.count));for(let y=b,S=M;y<S;y+=3){let _=o.getX(y),T=o.getX(y+1),x=o.getX(y+2);r=Qo(this,p,e,n,l,u,h,_,T,x),r&&(r.faceIndex=Math.floor(y/3),r.face.materialIndex=m.materialIndex,t.push(r))}}else{let g=Math.max(0,f.start),v=Math.min(o.count,f.start+f.count);for(let m=g,p=v;m<p;m+=3){let b=o.getX(m),M=o.getX(m+1),y=o.getX(m+2);r=Qo(this,a,e,n,l,u,h,b,M,y),r&&(r.faceIndex=Math.floor(m/3),t.push(r))}}else if(c!==void 0)if(Array.isArray(a))for(let g=0,v=d.length;g<v;g++){let m=d[g],p=a[m.materialIndex],b=Math.max(m.start,f.start),M=Math.min(c.count,Math.min(m.start+m.count,f.start+f.count));for(let y=b,S=M;y<S;y+=3){let _=y,T=y+1,x=y+2;r=Qo(this,p,e,n,l,u,h,_,T,x),r&&(r.faceIndex=Math.floor(y/3),r.face.materialIndex=m.materialIndex,t.push(r))}}else{let g=Math.max(0,f.start),v=Math.min(c.count,f.start+f.count);for(let m=g,p=v;m<p;m+=3){let b=m,M=m+1,y=m+2;r=Qo(this,a,e,n,l,u,h,b,M,y),r&&(r.faceIndex=Math.floor(m/3),t.push(r))}}}};function X0(i,e,t,n,r,s,a,o){let c;if(e.side===In?c=n.intersectTriangle(a,s,r,!0,o):c=n.intersectTriangle(r,s,a,e.side===Dn,o),c===null)return null;Jo.copy(o),Jo.applyMatrix4(i.matrixWorld);let l=t.ray.origin.distanceTo(Jo);return l<t.near||l>t.far?null:{distance:l,point:Jo.clone(),object:i}}function Qo(i,e,t,n,r,s,a,o,c,l){i.getVertexPosition(o,Zo),i.getVertexPosition(c,Ko),i.getVertexPosition(l,$o);let u=X0(i,e,t,n,Zo,Ko,$o,ip);if(u){let h=new D;Ei.getBarycoord(ip,Zo,Ko,$o,h),r&&(u.uv=Ei.getInterpolatedAttribute(r,o,c,l,h,new at)),s&&(u.uv1=Ei.getInterpolatedAttribute(s,o,c,l,h,new at)),a&&(u.normal=Ei.getInterpolatedAttribute(a,o,c,l,h,new D),u.normal.dot(n.direction)>0&&u.normal.multiplyScalar(-1));let d={a:o,b:c,c:l,normal:new D,materialIndex:0};Ei.getNormal(Zo,Ko,$o,d.normal),u.face=d,u.barycoord=h}return u}var Aa=new Pt,rp=new Pt,sp=new Pt,q0=new Pt,ap=new Ye,el=new D,Hu=new Nn,op=new Ye,Vu=new vr,Ba=class extends kt{constructor(e,t){super(e,t),this.isSkinnedMesh=!0,this.type="SkinnedMesh",this.bindMode=qu,this.bindMatrix=new Ye,this.bindMatrixInverse=new Ye,this.boundingBox=null,this.boundingSphere=null}computeBoundingBox(){let e=this.geometry;this.boundingBox===null&&(this.boundingBox=new jt),this.boundingBox.makeEmpty();let t=e.getAttribute("position");for(let n=0;n<t.count;n++)this.getVertexPosition(n,el),this.boundingBox.expandByPoint(el)}computeBoundingSphere(){let e=this.geometry;this.boundingSphere===null&&(this.boundingSphere=new Nn),this.boundingSphere.makeEmpty();let t=e.getAttribute("position");for(let n=0;n<t.count;n++)this.getVertexPosition(n,el),this.boundingSphere.expandByPoint(el)}copy(e,t){return super.copy(e,t),this.bindMode=e.bindMode,this.bindMatrix.copy(e.bindMatrix),this.bindMatrixInverse.copy(e.bindMatrixInverse),this.skeleton=e.skeleton,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}raycast(e,t){let n=this.material,r=this.matrixWorld;n!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Hu.copy(this.boundingSphere),Hu.applyMatrix4(r),e.ray.intersectsSphere(Hu)!==!1&&(op.copy(r).invert(),Vu.copy(e.ray).applyMatrix4(op),!(this.boundingBox!==null&&Vu.intersectsBox(this.boundingBox)===!1)&&this._computeIntersections(e,t,Vu)))}getVertexPosition(e,t){return super.getVertexPosition(e,t),this.applyBoneTransform(e,t),t}bind(e,t){this.skeleton=e,t===void 0&&(this.updateMatrixWorld(!0),this.skeleton.calculateInverses(),t=this.matrixWorld),this.bindMatrix.copy(t),this.bindMatrixInverse.copy(t).invert()}pose(){this.skeleton.pose()}normalizeSkinWeights(){let e=new Pt,t=this.geometry.attributes.skinWeight;for(let n=0,r=t.count;n<r;n++){e.fromBufferAttribute(t,n);let s=1/e.manhattanLength();s!==1/0?e.multiplyScalar(s):e.set(1,0,0,0),t.setXYZW(n,e.x,e.y,e.z,e.w)}}updateMatrixWorld(e){super.updateMatrixWorld(e),this.bindMode===qu?this.bindMatrixInverse.copy(this.matrixWorld).invert():this.bindMode===Kp?this.bindMatrixInverse.copy(this.bindMatrix).invert():st("SkinnedMesh: Unrecognized bindMode: "+this.bindMode)}applyBoneTransform(e,t){let n=this.skeleton,r=this.geometry;rp.fromBufferAttribute(r.attributes.skinIndex,e),sp.fromBufferAttribute(r.attributes.skinWeight,e),t.isVector4?(Aa.copy(t),t.set(0,0,0,0)):(Aa.set(...t,1),t.set(0,0,0)),Aa.applyMatrix4(this.bindMatrix);for(let s=0;s<4;s++){let a=sp.getComponent(s);if(a!==0){let o=rp.getComponent(s);ap.multiplyMatrices(n.bones[o].matrixWorld,n.boneInverses[o]),t.addScaledVector(q0.copy(Aa).applyMatrix4(ap),a)}}return t.isVector4&&(t.w=Aa.w),t.applyMatrix4(this.bindMatrixInverse)}},Vs=class extends Ht{constructor(){super(),this.isBone=!0,this.type="Bone"}},Gs=class extends ln{constructor(e=null,t=1,n=1,r,s,a,o,c,l=$t,u=$t,h,d){super(null,a,o,c,l,u,r,s,h,d),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}},lp=new Ye,Y0=new Ye,ka=class i{constructor(e=[],t=[]){this.uuid=di(),this.bones=e.slice(0),this.boneInverses=t,this.boneMatrices=null,this.boneTexture=null,this.init()}init(){let e=this.bones,t=this.boneInverses;if(this.boneMatrices=new Float32Array(e.length*16),t.length===0)this.calculateInverses();else if(e.length!==t.length){st("Skeleton: Number of inverse bone matrices does not match amount of bones."),this.boneInverses=[];for(let n=0,r=this.bones.length;n<r;n++)this.boneInverses.push(new Ye)}}calculateInverses(){this.boneInverses.length=0;for(let e=0,t=this.bones.length;e<t;e++){let n=new Ye;this.bones[e]&&n.copy(this.bones[e].matrixWorld).invert(),this.boneInverses.push(n)}}pose(){for(let e=0,t=this.bones.length;e<t;e++){let n=this.bones[e];n&&n.matrixWorld.copy(this.boneInverses[e]).invert()}for(let e=0,t=this.bones.length;e<t;e++){let n=this.bones[e];n&&(n.parent&&n.parent.isBone?(n.matrix.copy(n.parent.matrixWorld).invert(),n.matrix.multiply(n.matrixWorld)):n.matrix.copy(n.matrixWorld),n.matrix.decompose(n.position,n.quaternion,n.scale))}}update(){let e=this.bones,t=this.boneInverses,n=this.boneMatrices,r=this.boneTexture;for(let s=0,a=e.length;s<a;s++){let o=e[s]?e[s].matrixWorld:Y0;lp.multiplyMatrices(o,t[s]),lp.toArray(n,s*16)}r!==null&&(r.needsUpdate=!0)}clone(){return new i(this.bones,this.boneInverses)}computeBoneTexture(){let e=Math.sqrt(this.bones.length*4);e=Math.ceil(e/4)*4,e=Math.max(e,4);let t=new Float32Array(e*e*4);t.set(this.boneMatrices);let n=new Gs(t,e,e,bn,Xn);return n.needsUpdate=!0,this.boneMatrices=t,this.boneTexture=n,this}getBoneByName(e){for(let t=0,n=this.bones.length;t<n;t++){let r=this.bones[t];if(r.name===e)return r}}dispose(){this.boneTexture!==null&&(this.boneTexture.dispose(),this.boneTexture=null)}fromJSON(e,t){this.uuid=e.uuid;for(let n=0,r=e.bones.length;n<r;n++){let s=e.bones[n],a=t[s];a===void 0&&(st("Skeleton: No bone found with UUID:",s),a=new Vs),this.bones.push(a),this.boneInverses.push(new Ye().fromArray(e.boneInverses[n]))}return this.init(),this}toJSON(){let e={metadata:{version:4.7,type:"Skeleton",generator:"Skeleton.toJSON"},bones:[],boneInverses:[]};e.uuid=this.uuid;let t=this.bones,n=this.boneInverses;for(let r=0,s=t.length;r<s;r++){let a=t[r];e.bones.push(a.uuid);let o=n[r];e.boneInverses.push(o.toArray())}return e}},Qi=class extends Xt{constructor(e,t,n,r=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=r}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},As=new Ye,cp=new Ye,tl=[],up=new jt,Z0=new Ye,Ra=new kt,Ca=new Nn,za=class extends kt{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new Qi(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let r=0;r<n;r++)this.setMatrixAt(r,Z0)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new jt),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,As),up.copy(e.boundingBox).applyMatrix4(As),this.boundingBox.union(up)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new Nn),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,As),Ca.copy(e.boundingSphere).applyMatrix4(As),this.boundingSphere.union(Ca)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),e.morphTexture!==null&&(this.morphTexture=e.morphTexture.clone()),e.instanceColor!==null&&(this.instanceColor=e.instanceColor.clone()),this.count=e.count,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}getColorAt(e,t){return this.instanceColor===null?t.setRGB(1,1,1):t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){return t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let n=t.morphTargetInfluences,r=this.morphTexture.source.data.data,s=n.length+1,a=e*s+1;for(let o=0;o<n.length;o++)n[o]=r[a+o]}raycast(e,t){let n=this.matrixWorld,r=this.count;if(Ra.geometry=this.geometry,Ra.material=this.material,Ra.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Ca.copy(this.boundingSphere),Ca.applyMatrix4(n),e.ray.intersectsSphere(Ca)!==!1))for(let s=0;s<r;s++){this.getMatrixAt(s,As),cp.multiplyMatrices(n,As),Ra.matrixWorld=cp,Ra.raycast(e,tl);for(let a=0,o=tl.length;a<o;a++){let c=tl[a];c.instanceId=s,c.object=this,t.push(c)}tl.length=0}}setColorAt(e,t){return this.instanceColor===null&&(this.instanceColor=new Qi(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3),this}setMatrixAt(e,t){return t.toArray(this.instanceMatrix.array,e*16),this}setMorphAt(e,t){let n=t.morphTargetInfluences,r=n.length+1;this.morphTexture===null&&(this.morphTexture=new Gs(new Float32Array(r*this.count),r,this.count,Xl,Xn));let s=this.morphTexture.source.data.data,a=0;for(let l=0;l<n.length;l++)a+=n[l];let o=this.geometry.morphTargetsRelative?1:1-a,c=r*e;return s[c]=o,s.set(n,c+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}},Fr=new Nn,K0=new at(.5,.5),nl=new D,Ws=class{constructor(e=new Vn,t=new Vn,n=new Vn,r=new Vn,s=new Vn,a=new Vn){this.planes=[e,t,n,r,s,a]}set(e,t,n,r,s,a){let o=this.planes;return o[0].copy(e),o[1].copy(t),o[2].copy(n),o[3].copy(r),o[4].copy(s),o[5].copy(a),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=hi,n=!1){let r=this.planes,s=e.elements,a=s[0],o=s[1],c=s[2],l=s[3],u=s[4],h=s[5],d=s[6],f=s[7],g=s[8],v=s[9],m=s[10],p=s[11],b=s[12],M=s[13],y=s[14],S=s[15];if(r[0].setComponents(l-a,f-u,p-g,S-b).normalize(),r[1].setComponents(l+a,f+u,p+g,S+b).normalize(),r[2].setComponents(l+o,f+h,p+v,S+M).normalize(),r[3].setComponents(l-o,f-h,p-v,S-M).normalize(),n)r[4].setComponents(c,d,m,y).normalize(),r[5].setComponents(l-c,f-d,p-m,S-y).normalize();else if(r[4].setComponents(l-c,f-d,p-m,S-y).normalize(),t===hi)r[5].setComponents(l+c,f+d,p+m,S+y).normalize();else if(t===Us)r[5].setComponents(c,d,m,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Fr.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Fr.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Fr)}intersectsSprite(e){Fr.center.set(0,0,0);let t=K0.distanceTo(e.center);return Fr.radius=.7071067811865476+t,Fr.applyMatrix4(e.matrixWorld),this.intersectsSphere(Fr)}intersectsSphere(e){let t=this.planes,n=e.center,r=-e.radius;for(let s=0;s<6;s++)if(t[s].distanceToPoint(n)<r)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let r=t[n];if(nl.x=r.normal.x>0?e.max.x:e.min.x,nl.y=r.normal.y>0?e.max.y:e.min.y,nl.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(nl)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};var Xs=class extends Cn{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new nt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Ml=new D,Sl=new D,hp=new Ye,Ia=new vr,il=new Nn,Gu=new D,dp=new D,Hr=class extends Ht{constructor(e=new un,t=new Xs){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[0];for(let r=1,s=t.count;r<s;r++)Ml.fromBufferAttribute(t,r-1),Sl.fromBufferAttribute(t,r),n[r]=n[r-1],n[r]+=Ml.distanceTo(Sl);e.setAttribute("lineDistance",new An(n,1))}else st("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,s=e.params.Line.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),il.copy(n.boundingSphere),il.applyMatrix4(r),il.radius+=s,e.ray.intersectsSphere(il)===!1)return;hp.copy(r).invert(),Ia.copy(e.ray).applyMatrix4(hp);let o=s/((this.scale.x+this.scale.y+this.scale.z)/3),c=o*o,l=this.isLineSegments?2:1,u=n.index,d=n.attributes.position;if(u!==null){let f=Math.max(0,a.start),g=Math.min(u.count,a.start+a.count);for(let v=f,m=g-1;v<m;v+=l){let p=u.getX(v),b=u.getX(v+1),M=rl(this,e,Ia,c,p,b,v);M&&t.push(M)}if(this.isLineLoop){let v=u.getX(g-1),m=u.getX(f),p=rl(this,e,Ia,c,v,m,g-1);p&&t.push(p)}}else{let f=Math.max(0,a.start),g=Math.min(d.count,a.start+a.count);for(let v=f,m=g-1;v<m;v+=l){let p=rl(this,e,Ia,c,v,v+1,v);p&&t.push(p)}if(this.isLineLoop){let v=rl(this,e,Ia,c,g-1,f,g-1);v&&t.push(v)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,a=r.length;s<a;s++){let o=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=s}}}}};function rl(i,e,t,n,r,s,a){let o=i.geometry.attributes.position;if(Ml.fromBufferAttribute(o,r),Sl.fromBufferAttribute(o,s),t.distanceSqToSegment(Ml,Sl,Gu,dp)>n)return;Gu.applyMatrix4(i.matrixWorld);let l=e.ray.origin.distanceTo(Gu);if(!(l<e.near||l>e.far))return{distance:l,point:dp.clone().applyMatrix4(i.matrixWorld),index:a,face:null,faceIndex:null,barycoord:null,object:i}}var fp=new D,pp=new D,Ha=class extends Hr{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[];for(let r=0,s=t.count;r<s;r+=2)fp.fromBufferAttribute(t,r),pp.fromBufferAttribute(t,r+1),n[r]=r===0?0:n[r-1],n[r+1]=n[r]+fp.distanceTo(pp);e.setAttribute("lineDistance",new An(n,1))}else st("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}},Va=class extends Hr{constructor(e,t){super(e,t),this.isLineLoop=!0,this.type="LineLoop"}},qs=class extends Cn{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new nt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},mp=new Ye,ju=new vr,sl=new Nn,al=new D,Ga=class extends Ht{constructor(e=new un,t=new qs){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,s=e.params.Points.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),sl.copy(n.boundingSphere),sl.applyMatrix4(r),sl.radius+=s,e.ray.intersectsSphere(sl)===!1)return;mp.copy(r).invert(),ju.copy(e.ray).applyMatrix4(mp);let o=s/((this.scale.x+this.scale.y+this.scale.z)/3),c=o*o,l=n.index,h=n.attributes.position;if(l!==null){let d=Math.max(0,a.start),f=Math.min(l.count,a.start+a.count);for(let g=d,v=f;g<v;g++){let m=l.getX(g);al.fromBufferAttribute(h,m),gp(al,m,c,r,e,t,this)}}else{let d=Math.max(0,a.start),f=Math.min(h.count,a.start+a.count);for(let g=d,v=f;g<v;g++)al.fromBufferAttribute(h,g),gp(al,g,c,r,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,a=r.length;s<a;s++){let o=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=s}}}}};function gp(i,e,t,n,r,s,a){let o=ju.distanceSqToPoint(i);if(o<t){let c=new D;ju.closestPointToPoint(i,c),c.applyMatrix4(n);let l=r.ray.origin.distanceTo(c);if(l<r.near||l>r.far)return;s.push({distance:l,distanceToRay:Math.sqrt(o),point:c,index:e,face:null,faceIndex:null,barycoord:null,object:a})}}var Wa=class extends ln{constructor(e=[],t=Mr,n,r,s,a,o,c,l,u){super(e,t,n,r,s,a,o,c,l,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}};var br=class extends ln{constructor(e,t,n=mi,r,s,a,o=$t,c=$t,l,u=Ai,h=1){if(u!==Ai&&u!==Sr)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let d={width:e,height:t,depth:h};super(d,r,s,a,o,c,u,n,l),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new Os(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},wl=class extends br{constructor(e,t=mi,n=Mr,r,s,a=$t,o=$t,c,l=Ai){let u={width:e,height:e,depth:1},h=[u,u,u,u,u,u];super(e,e,t,n,r,s,a,o,c,l),this.image=h,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},Xa=class extends ln{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},Ys=class i extends un{constructor(e=1,t=1,n=1,r=1,s=1,a=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:n,widthSegments:r,heightSegments:s,depthSegments:a};let o=this;r=Math.floor(r),s=Math.floor(s),a=Math.floor(a);let c=[],l=[],u=[],h=[],d=0,f=0;g("z","y","x",-1,-1,n,t,e,a,s,0),g("z","y","x",1,-1,n,t,-e,a,s,1),g("x","z","y",1,1,e,n,t,r,a,2),g("x","z","y",1,-1,e,n,-t,r,a,3),g("x","y","z",1,-1,e,t,n,r,s,4),g("x","y","z",-1,-1,e,t,-n,r,s,5),this.setIndex(c),this.setAttribute("position",new An(l,3)),this.setAttribute("normal",new An(u,3)),this.setAttribute("uv",new An(h,2));function g(v,m,p,b,M,y,S,_,T,x,E){let R=y/T,F=S/x,L=y/2,O=S/2,U=_/2,B=T+1,C=x+1,N=0,Y=0,P=new D;for(let V=0;V<C;V++){let k=V*F-O;for(let ie=0;ie<B;ie++){let ce=ie*R-L;P[v]=ce*b,P[m]=k*M,P[p]=U,l.push(P.x,P.y,P.z),P[v]=0,P[m]=0,P[p]=_>0?1:-1,u.push(P.x,P.y,P.z),h.push(ie/T),h.push(1-V/x),N+=1}}for(let V=0;V<x;V++)for(let k=0;k<T;k++){let ie=d+k+B*V,ce=d+k+B*(V+1),de=d+(k+1)+B*(V+1),G=d+(k+1)+B*V;c.push(ie,ce,G),c.push(ce,de,G),Y+=6}o.addGroup(f,Y,E),f+=Y,d+=N}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var fi=class i extends un{constructor(e=1,t=1,n=1,r=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:n,heightSegments:r};let s=e/2,a=t/2,o=Math.floor(n),c=Math.floor(r),l=o+1,u=c+1,h=e/o,d=t/c,f=[],g=[],v=[],m=[];for(let p=0;p<u;p++){let b=p*d-a;for(let M=0;M<l;M++){let y=M*h-s;g.push(y,-b,0),v.push(0,0,1),m.push(M/o),m.push(1-p/c)}}for(let p=0;p<c;p++)for(let b=0;b<o;b++){let M=b+l*p,y=b+l*(p+1),S=b+1+l*(p+1),_=b+1+l*p;f.push(M,y,_),f.push(y,S,_)}this.setIndex(f),this.setAttribute("position",new An(g,3)),this.setAttribute("normal",new An(v,3)),this.setAttribute("uv",new An(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.widthSegments,e.heightSegments)}};var qa=class extends Cn{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new nt(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}};function Zr(i){let e={};for(let t in i){e[t]={};for(let n in i[t]){let r=i[t][n];if(xp(r))r.isRenderTargetTexture?(st("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][n]=null):e[t][n]=r.clone();else if(Array.isArray(r))if(xp(r[0])){let s=[];for(let a=0,o=r.length;a<o;a++)s[a]=r[a].clone();e[t][n]=s}else e[t][n]=r.slice();else e[t][n]=r}}return e}function Mn(i){let e={};for(let t=0;t<i.length;t++){let n=Zr(i[t]);for(let r in n)e[r]=n[r]}return e}function xp(i){return i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)}function $0(i){let e=[];for(let t=0;t<i.length;t++)e.push(i[t].clone());return e}function Ih(i){let e=i.getRenderTarget();return e===null?i.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:gt.workingColorSpace}var hm={clone:Zr,merge:Mn},j0=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,J0=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,fn=class extends Cn{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=j0,this.fragmentShader=J0,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Zr(e.uniforms),this.uniformsGroups=$0(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let r in this.uniforms){let a=this.uniforms[r].value;a&&a.isTexture?t.uniforms[r]={type:"t",value:a.toJSON(e).uuid}:a&&a.isColor?t.uniforms[r]={type:"c",value:a.getHex()}:a&&a.isVector2?t.uniforms[r]={type:"v2",value:a.toArray()}:a&&a.isVector3?t.uniforms[r]={type:"v3",value:a.toArray()}:a&&a.isVector4?t.uniforms[r]={type:"v4",value:a.toArray()}:a&&a.isMatrix3?t.uniforms[r]={type:"m3",value:a.toArray()}:a&&a.isMatrix4?t.uniforms[r]={type:"m4",value:a.toArray()}:t.uniforms[r]={value:a}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let r in this.extensions)this.extensions[r]===!0&&(n[r]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let r=e.uniforms[n];switch(this.uniforms[n]={},r.type){case"t":this.uniforms[n].value=t[r.value]||null;break;case"c":this.uniforms[n].value=new nt().setHex(r.value);break;case"v2":this.uniforms[n].value=new at().fromArray(r.value);break;case"v3":this.uniforms[n].value=new D().fromArray(r.value);break;case"v4":this.uniforms[n].value=new Pt().fromArray(r.value);break;case"m3":this.uniforms[n].value=new ht().fromArray(r.value);break;case"m4":this.uniforms[n].value=new Ye().fromArray(r.value);break;default:this.uniforms[n].value=r.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let n in e.extensions)this.extensions[n]=e.extensions[n];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},El=class extends fn{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Vr=class extends Cn{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new nt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new nt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Ec,this.normalScale=new at(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new ji,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},_n=class extends Vr{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new at(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return _t(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new nt(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new nt(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new nt(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._dispersion=0,this._iridescence=0,this._retroreflectivity=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get dispersion(){return this._dispersion}set dispersion(e){this._dispersion>0!=e>0&&this.version++,this._dispersion=e}get retroreflectivity(){return this._retroreflectivity}set retroreflectivity(e){this._retroreflectivity>0!=e>0&&this.version++,this._retroreflectivity=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.dispersion=e.dispersion,this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.retroreflectivity=e.retroreflectivity,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};var Tl=class extends Cn{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=jp,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Al=class extends Cn{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function _r(i,e){return!i||i.constructor===e?i:typeof e.BYTES_PER_ELEMENT=="number"?new e(i):Array.prototype.slice.call(i)}function hl(i){return i!==void 0&&i.inTangents!==void 0&&i.outTangents!==void 0}function Q0(i){function e(r,s){return i[r]-i[s]}let t=i.length,n=new Array(t);for(let r=0;r!==t;++r)n[r]=r;return n.sort(e),n}function yp(i,e,t){let n=i.length,r=new i.constructor(n);for(let s=0,a=0;a!==n;++s){let o=t[s]*e;for(let c=0;c!==e;++c)r[a++]=i[o+c]}return r}function ex(i,e,t,n){let r=1,s=i[0];for(;s!==void 0&&s[n]===void 0;)s=i[r++];if(s===void 0)return;let a=s[n];if(a!==void 0)if(Array.isArray(a))do a=s[n],a!==void 0&&(e.push(s.time),t.push(...a)),s=i[r++];while(s!==void 0);else if(a.toArray!==void 0)do a=s[n],a!==void 0&&(e.push(s.time),a.toArray(t,t.length)),s=i[r++];while(s!==void 0);else do a=s[n],a!==void 0&&(e.push(s.time),t.push(a)),s=i[r++];while(s!==void 0)}var Ci=class{constructor(e,t,n,r){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=r!==void 0?r:new t.constructor(n),this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,r=t[n],s=t[n-1];n:{e:{let a;t:{i:if(!(e<r)){for(let o=n+2;;){if(r===void 0){if(e<s)break i;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===o)break;if(s=r,r=t[++n],e<r)break e}a=t.length;break t}if(!(e>=s)){let o=t[1];e<o&&(n=2,s=o);for(let c=n-2;;){if(s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===c)break;if(r=s,s=t[--n-1],e>=s)break e}a=n,n=0;break t}break n}for(;n<a;){let o=n+a>>>1;e<t[o]?a=o:n=o+1}if(r=t[n],s=t[n-1],s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,s,r)}return this.interpolate_(n,s,e,r)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,s=e*r;for(let a=0;a!==r;++a)t[a]=n[s+a];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Rl=class extends Ci{constructor(e,t,n,r){super(e,t,n,r),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Zu,endingEnd:Zu}}intervalChanged_(e,t,n){let r=this.parameterPositions,s=e-2,a=e+1,o=r[s],c=r[a];if(o===void 0)switch(this.getSettings_().endingStart){case Ku:s=e,o=2*t-n;break;case $u:s=r.length-2,o=t+r[s]-r[s+1];break;default:s=e,o=n}if(c===void 0)switch(this.getSettings_().endingEnd){case Ku:a=e,c=2*n-t;break;case $u:a=1,c=n+r[1]-r[0];break;default:a=e-1,c=t}let l=(n-t)*.5,u=this.valueSize;this._weightPrev=l/(t-o),this._weightNext=l/(c-n),this._offsetPrev=s*u,this._offsetNext=a*u}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=e*o,l=c-o,u=this._offsetPrev,h=this._offsetNext,d=this._weightPrev,f=this._weightNext,g=(n-t)/(r-t),v=g*g,m=v*g,p=-d*m+2*d*v-d*g,b=(1+d)*m+(-1.5-2*d)*v+(-.5+d)*g+1,M=(-1-f)*m+(1.5+f)*v+.5*g,y=f*m-f*v;for(let S=0;S!==o;++S)s[S]=p*a[u+S]+b*a[l+S]+M*a[c+S]+y*a[h+S];return s}},Cl=class extends Ci{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=e*o,l=c-o,u=(n-t)/(r-t),h=1-u;for(let d=0;d!==o;++d)s[d]=a[l+d]*h+a[c+d]*u;return s}},Il=class extends Ci{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e){return this.copySampleValue_(e-1)}},Pl=class extends Ci{interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=e*o,l=c-o,u=this.inTangents,h=this.outTangents;if(!u||!h){let g=(n-t)/(r-t),v=1-g;for(let m=0;m!==o;++m)s[m]=a[l+m]*v+a[c+m]*g;return s}let d=o*2,f=e-1;for(let g=0;g!==o;++g){let v=a[l+g],m=a[c+g],p=f*d+g*2,b=h[p],M=h[p+1],y=e*d+g*2,S=u[y],_=u[y+1],T=nx(n,t,b,S,r);s[g]=dm(T,v,M,_,m)}return s}};function dm(i,e,t,n,r){let s=1-i;return s*s*s*e+3*s*s*i*t+3*s*i*i*n+i*i*i*r}function tx(i,e,t,n,r){let s=1-i;return 3*s*s*(t-e)+6*s*i*(n-t)+3*i*i*(r-n)}function nx(i,e,t,n,r){let s=(i-e)/(r-e);for(let a=0;a<8;a++){let o=dm(s,e,t,n,r)-i;if(Math.abs(o)<1e-10)break;let c=tx(s,e,t,n,r);if(Math.abs(c)<1e-10)break;s=Math.max(0,Math.min(1,s-o/c))}return s}var Un=class{constructor(e,t,n,r){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=_r(t,this.TimeBufferType),this.values=_r(n,this.ValueBufferType),this.setInterpolation(r||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:_r(e.times,Array),values:_r(e.values,Array)};let r=e.getInterpolation();r!==e.DefaultInterpolation&&(n.interpolation=r),hl(e.settings)&&(n.settings={inTangents:_r(e.settings.inTangents,Array),outTangents:_r(e.settings.outTangents,Array)})}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new Il(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Cl(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Rl(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Pl(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case Br:t=this.InterpolantFactoryMethodDiscrete;break;case kr:t=this.InterpolantFactoryMethodLinear;break;case cl:t=this.InterpolantFactoryMethodSmooth;break;case Yu:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(n);return st("KeyframeTrack:",n),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Br;case this.InterpolantFactoryMethodLinear:return kr;case this.InterpolantFactoryMethodSmooth:return cl;case this.InterpolantFactoryMethodBezier:return Yu}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]*=e;hl(this.settings)&&(_p(this.settings.inTangents,e),_p(this.settings.outTangents,e))}return this}trim(e,t){let n=this.times,r=n.length,s=0,a=r-1;for(;s!==r&&n[s]<e;)++s;for(;a!==-1&&n[a]>t;)--a;if(++a,s!==0||a!==r){s>=a&&(a=Math.max(a,1),s=a-1);let o=this.getValueSize();this.times=n.slice(s,a),this.values=this.values.slice(s*o,a*o)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(lt("KeyframeTrack: Invalid value size in track.",this),e=!1);let n=this.times,r=this.values,s=n.length;s===0&&(lt("KeyframeTrack: Track is empty.",this),e=!1);let a=null;for(let o=0;o!==s;o++){let c=n[o];if(typeof c=="number"&&isNaN(c)){lt("KeyframeTrack: Time is not a valid number.",this,o,c),e=!1;break}if(a!==null&&a>c){lt("KeyframeTrack: Out of order keys.",this,o,c,a),e=!1;break}a=c}if(r!==void 0&&d0(r))for(let o=0,c=r.length;o!==c;++o){let l=r[o];if(isNaN(l)){lt("KeyframeTrack: Value is not a valid number.",this,o,l),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),r=this.getInterpolation()===cl,s=e.length-1,a=1;for(let o=1;o<s;++o){let c=!1,l=e[o],u=e[o+1];if(l!==u&&(o!==1||l!==e[0]))if(r)c=!0;else{let h=o*n,d=h-n,f=h+n;for(let g=0;g!==n;++g){let v=t[h+g];if(v!==t[d+g]||v!==t[f+g]){c=!0;break}}}if(c){if(o!==a){e[a]=e[o];let h=o*n,d=a*n;for(let f=0;f!==n;++f)t[d+f]=t[h+f]}++a}}if(s>0){e[a]=e[s];for(let o=s*n,c=a*n,l=0;l!==n;++l)t[c+l]=t[o+l];++a}return a!==e.length?(this.times=e.slice(0,a),this.values=t.slice(0,a*n)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=this.constructor,r=new n(this.name,e,t);return r.createInterpolant=this.createInterpolant,hl(this.settings)&&(r.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),r}};function _p(i,e){for(let t=0,n=i.length;t!==n;t+=2)i[t]*=e}Un.prototype.ValueTypeName="";Un.prototype.TimeBufferType=Float32Array;Un.prototype.ValueBufferType=Float32Array;Un.prototype.DefaultInterpolation=kr;var er=class extends Un{constructor(e,t,n){super(e,t,n)}};er.prototype.ValueTypeName="bool";er.prototype.ValueBufferType=Array;er.prototype.DefaultInterpolation=Br;er.prototype.InterpolantFactoryMethodLinear=void 0;er.prototype.InterpolantFactoryMethodSmooth=void 0;var Ya=class extends Un{constructor(e,t,n,r){super(e,t,n,r)}};Ya.prototype.ValueTypeName="color";var tr=class extends Un{constructor(e,t,n,r){super(e,t,n,r)}};tr.prototype.ValueTypeName="number";var Ll=class extends Ci{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=(n-t)/(r-t),l=e*o;for(let u=l+o;l!==u;l+=4)qe.slerpFlat(s,0,a,l-o,a,l,c);return s}},Ii=class extends Un{constructor(e,t,n,r){super(e,t,n,r)}InterpolantFactoryMethodLinear(e){return new Ll(this.times,this.values,this.getValueSize(),e)}};Ii.prototype.ValueTypeName="quaternion";Ii.prototype.InterpolantFactoryMethodSmooth=void 0;var nr=class extends Un{constructor(e,t,n){super(e,t,n)}};nr.prototype.ValueTypeName="string";nr.prototype.ValueBufferType=Array;nr.prototype.DefaultInterpolation=Br;nr.prototype.InterpolantFactoryMethodLinear=void 0;nr.prototype.InterpolantFactoryMethodSmooth=void 0;var ir=class extends Un{constructor(e,t,n,r){super(e,t,n,r)}};ir.prototype.ValueTypeName="vector";var Zs=class{constructor(e="",t=-1,n=[],r=$p){this.name=e,this.tracks=n,this.duration=t,this.blendMode=r,this.uuid=di(),this.userData={},this.duration<0&&this.resetDuration()}static parse(e){let t=[],n=e.tracks,r=1/(e.fps||1);for(let a=0,o=n.length;a!==o;++a)t.push(rx(n[a]).scale(r));let s=new this(e.name,e.duration,t,e.blendMode);return s.uuid=e.uuid,s.userData=JSON.parse(e.userData||"{}"),s}static toJSON(e){let t=[],n=e.tracks,r={name:e.name,duration:e.duration,tracks:t,uuid:e.uuid,blendMode:e.blendMode,userData:JSON.stringify(e.userData)};for(let s=0,a=n.length;s!==a;++s)t.push(Un.toJSON(n[s]));return r}static CreateFromMorphTargetSequence(e,t,n,r){let s=t.length,a=[];for(let o=0;o<s;o++){let c=[],l=[];c.push((o+s-1)%s,o,(o+1)%s),l.push(0,1,0);let u=Q0(c);c=yp(c,1,u),l=yp(l,1,u),!r&&c[0]===0&&(c.push(s),l.push(l[0])),a.push(new tr(".morphTargetInfluences["+t[o].name+"]",c,l).scale(1/n))}return new this(e,-1,a)}static findByName(e,t){let n=e;if(!Array.isArray(e)){let r=e;n=r.geometry&&r.geometry.animations||r.animations}for(let r=0;r<n.length;r++)if(n[r].name===t)return n[r];return null}static CreateClipsFromMorphTargetSequences(e,t,n){let r={},s=/^([\w-]*?)([\d]+)$/;for(let o=0,c=e.length;o<c;o++){let l=e[o],u=l.name.match(s);if(u&&u.length>1){let h=u[1],d=r[h];d||(r[h]=d=[]),d.push(l)}}let a=[];for(let o in r)a.push(this.CreateFromMorphTargetSequence(o,r[o],t,n));return a}resetDuration(){let e=this.tracks,t=0;for(let n=0,r=e.length;n!==r;++n){let s=this.tracks[n];t=Math.max(t,s.times[s.times.length-1])}return this.duration=t,this}trim(){for(let e=0;e<this.tracks.length;e++)this.tracks[e].trim(0,this.duration);return this}validate(){let e=!0;for(let t=0;t<this.tracks.length;t++)e=e&&this.tracks[t].validate();return e}optimize(){for(let e=0;e<this.tracks.length;e++)this.tracks[e].optimize();return this}clone(){let e=[];for(let n=0;n<this.tracks.length;n++)e.push(this.tracks[n].clone());let t=new this.constructor(this.name,this.duration,e,this.blendMode);return t.userData=JSON.parse(JSON.stringify(this.userData)),t}toJSON(){return this.constructor.toJSON(this)}};function ix(i){switch(i.toLowerCase()){case"scalar":case"double":case"float":case"number":case"integer":return tr;case"vector":case"vector2":case"vector3":case"vector4":return ir;case"color":return Ya;case"quaternion":return Ii;case"bool":case"boolean":return er;case"string":return nr}throw new Error("THREE.KeyframeTrack: Unsupported typeName: "+i)}function rx(i){if(i.type===void 0)throw new Error("THREE.KeyframeTrack: track type undefined, can not parse");let e=ix(i.type);if(i.times===void 0){let n=[],r=[];ex(i.keys,n,r,"value"),i.times=n,i.values=r}let t;return e.parse!==void 0?t=e.parse(i):t=new e(i.name,i.times,i.values,i.interpolation),hl(i.settings)&&(t.settings={inTangents:_r(i.settings.inTangents,Float32Array),outTangents:_r(i.settings.outTangents,Float32Array)}),t}var Ti={enabled:!1,files:{},add:function(i,e){this.enabled!==!1&&(vp(i)||(this.files[i]=e))},get:function(i){if(this.enabled!==!1&&!vp(i))return this.files[i]},remove:function(i){delete this.files[i]},clear:function(){this.files={}}};function vp(i){try{let e=i.slice(i.indexOf(":")+1);return new URL(e).protocol==="blob:"}catch{return!1}}var Nl=class{constructor(e,t,n){let r=this,s=!1,a=0,o=0,c,l=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=n,this._abortController=null,this.itemStart=function(u){o++,s===!1&&r.onStart!==void 0&&r.onStart(u,a,o),s=!0},this.itemEnd=function(u){a++,r.onProgress!==void 0&&r.onProgress(u,a,o),a===o&&(s=!1,r.onLoad!==void 0&&r.onLoad())},this.itemError=function(u){r.onError!==void 0&&r.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),c?c(u):u},this.setURLModifier=function(u){return c=u,this},this.addHandler=function(u,h){return l.push(u,h),this},this.removeHandler=function(u){let h=l.indexOf(u);return h!==-1&&l.splice(h,2),this},this.getHandler=function(u){for(let h=0,d=l.length;h<d;h+=2){let f=l[h],g=l[h+1];if(f.global&&(f.lastIndex=0),f.test(u))return g}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},fm=new Nl,Pi=class{constructor(e){this.manager=e!==void 0?e:fm,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let n=this;return new Promise(function(r,s){n.load(e,r,t,s)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}abort(){return this}};Pi.DEFAULT_MATERIAL_NAME="__DEFAULT";var Ki={},Ju=class extends Error{constructor(e,t){super(e),this.response=t}},Ks=class extends Pi{constructor(e){super(e),this.mimeType="",this.responseType="",this._abortController=new AbortController}load(e,t,n,r){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=Ti.get(`file:${e}`);if(s!==void 0){this.manager.itemStart(e),setTimeout(()=>{t&&t(s),this.manager.itemEnd(e)},0);return}if(Ki[e]!==void 0){Ki[e].push({onLoad:t,onProgress:n,onError:r});return}Ki[e]=[],Ki[e].push({onLoad:t,onProgress:n,onError:r});let a=new Request(e,{headers:new Headers(this.requestHeader),credentials:this.withCredentials?"include":"same-origin",signal:typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal}),o=this.mimeType,c=this.responseType;fetch(a).then(l=>{if(l.status===200||l.status===0){if(l.status===0&&st("FileLoader: HTTP Status 0 received."),typeof ReadableStream>"u"||l.body===void 0||l.body.getReader===void 0)return l;let u=Ki[e],h=l.body.getReader(),d=l.headers.get("X-File-Size")||l.headers.get("Content-Length"),f=d?parseInt(d):0,g=f!==0,v=0,m=new ReadableStream({start(p){b();function b(){h.read().then(({done:M,value:y})=>{if(M)p.close();else{v+=y.byteLength;let S=new ProgressEvent("progress",{lengthComputable:g,loaded:v,total:f});for(let _=0,T=u.length;_<T;_++){let x=u[_];x.onProgress&&x.onProgress(S)}p.enqueue(y),b()}},M=>{p.error(M)})}}});return new Response(m)}else throw new Ju(`fetch for "${l.url}" responded with ${l.status}: ${l.statusText}`,l)}).then(l=>{switch(c){case"arraybuffer":return l.arrayBuffer();case"blob":return l.blob();case"document":return l.text().then(u=>new DOMParser().parseFromString(u,o));case"json":return l.json();default:if(o==="")return l.text();{let h=/charset="?([^;"\s]*)"?/i.exec(o),d=h&&h[1]?h[1].toLowerCase():void 0,f=new TextDecoder(d);return l.arrayBuffer().then(g=>f.decode(g))}}}).then(l=>{Ti.add(`file:${e}`,l);let u=Ki[e];delete Ki[e];for(let h=0,d=u.length;h<d;h++){let f=u[h];f.onLoad&&f.onLoad(l)}}).catch(l=>{let u=Ki[e];if(u===void 0)throw this.manager.itemError(e),l;delete Ki[e];for(let h=0,d=u.length;h<d;h++){let f=u[h];f.onError&&f.onError(l)}this.manager.itemError(e)}).finally(()=>{this.manager.itemEnd(e)}),this.manager.itemStart(e)}setResponseType(e){return this.responseType=e,this}setMimeType(e){return this.mimeType=e,this}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var Rs=new WeakMap,Ul=class extends Pi{constructor(e){super(e)}load(e,t,n,r){this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=this,a=Ti.get(`image:${e}`);if(a!==void 0){if(a.complete===!0)s.manager.itemStart(e),setTimeout(function(){t&&t(a),s.manager.itemEnd(e)},0);else{let h=Rs.get(a);h===void 0&&(h=[],Rs.set(a,h)),h.push({onLoad:t,onError:r})}return a}let o=Ds("img");function c(){u(),t&&t(this);let h=Rs.get(this)||[];for(let d=0;d<h.length;d++){let f=h[d];f.onLoad&&f.onLoad(this)}Rs.delete(this),s.manager.itemEnd(e)}function l(h){u(),r&&r(h),Ti.remove(`image:${e}`);let d=Rs.get(this)||[];for(let f=0;f<d.length;f++){let g=d[f];g.onError&&g.onError(h)}Rs.delete(this),s.manager.itemError(e),s.manager.itemEnd(e)}function u(){o.removeEventListener("load",c,!1),o.removeEventListener("error",l,!1)}return o.addEventListener("load",c,!1),o.addEventListener("error",l,!1),e.slice(0,5)!=="data:"&&this.crossOrigin!==void 0&&(o.crossOrigin=this.crossOrigin),Ti.add(`image:${e}`,o),s.manager.itemStart(e),o.src=e,o}};var Li=class extends Pi{constructor(e){super(e)}load(e,t,n,r){let s=new ln,a=new Ul(this.manager);return a.setCrossOrigin(this.crossOrigin),a.setPath(this.path),a.load(e,function(o){s.image=o,s.needsUpdate=!0,t!==void 0&&t(s)},n,r),s}},Gr=class extends Ht{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new nt(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},Za=class extends Gr{constructor(e,t,n){super(e,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Ht.DEFAULT_UP),this.updateMatrix(),this.groundColor=new nt(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},Wu=new Ye,bp=new D,Mp=new D,$s=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new at(512,512),this.mapType=vn,this.map=null,this.mapPass=null,this.matrix=new Ye,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Ws,this._frameExtents=new at(1,1),this._viewportCount=1,this._viewports=[new Pt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;bp.setFromMatrixPosition(e.matrixWorld),t.position.copy(bp),Mp.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Mp),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,n,r){Wu.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),n.setFromProjectionMatrix(Wu,e.coordinateSystem,e.reversedDepth);let s=this._frameExtents,a=r?r.z/s.x:1,o=r?r.w/s.y:1,c=r?r.x/s.x:0,l=r?r.y/s.y:0;e.coordinateSystem===Us||e.reversedDepth?t.set(.5*a,0,0,.5*a+c,0,.5*o,0,.5*o+l,0,0,1,0,0,0,0,1):t.set(.5*a,0,0,.5*a+c,0,.5*o,0,.5*o+l,0,0,.5,.5,0,0,0,1),t.multiply(Wu)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},ol=new D,ll=new qe,wi=new D,Ka=class extends Ht{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Ye,this.projectionMatrix=new Ye,this.projectionMatrixInverse=new Ye,this.coordinateSystem=hi,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(ol,ll,wi),wi.x===1&&wi.y===1&&wi.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ol,ll,wi.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){super.updateWorldMatrix(e,t,n),this.matrixWorld.decompose(ol,ll,wi),wi.x===1&&wi.y===1&&wi.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ol,ll,wi.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},yr=new D,Sp=new at,wp=new at,tn=class extends Ka{constructor(e=50,t=1,n=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=n,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=zr*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Pa*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return zr*2*Math.atan(Math.tan(Pa*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){yr.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(yr.x,yr.y).multiplyScalar(-e/yr.z),yr.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(yr.x,yr.y).multiplyScalar(-e/yr.z)}getViewSize(e,t){return this.getViewBounds(e,Sp,wp),t.subVectors(wp,Sp)}setViewOffset(e,t,n,r,s,a){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=s,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Pa*.5*this.fov)/this.zoom,n=2*t,r=this.aspect*n,s=-.5*r,a=this.view;if(this.view!==null&&this.view.enabled){let c=a.fullWidth,l=a.fullHeight;s+=a.offsetX*r/c,t-=a.offsetY*n/l,r*=a.width/c,n*=a.height/l}let o=this.filmOffset;o!==0&&(s+=e*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(s,s+r,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Qu=class extends $s{constructor(){super(new tn(50,1,.5,500)),this.isSpotLightShadow=!0,this.focus=1,this.aspect=1}updateMatrices(e){let t=this.camera,n=zr*2*e.angle*this.focus,r=this.mapSize.width/this.mapSize.height*this.aspect,s=e.distance||t.far;(n!==t.fov||r!==t.aspect||s!==t.far)&&(t.fov=n,t.aspect=r,t.far=s,t.updateProjectionMatrix()),super.updateMatrices(e)}copy(e){return super.copy(e),this.focus=e.focus,this.aspect=e.aspect,this}toJSON(){let e=super.toJSON();return e.focus=this.focus,e.aspect=this.aspect,e}},$a=class extends Gr{constructor(e,t,n=0,r=Math.PI/3,s=0,a=2){super(e,t),this.isSpotLight=!0,this.type="SpotLight",this.position.copy(Ht.DEFAULT_UP),this.updateMatrix(),this.target=new Ht,this.distance=n,this.angle=r,this.penumbra=s,this.decay=a,this.map=null,this.shadow=new Qu}get power(){return this.intensity*Math.PI}set power(e){this.intensity=e/Math.PI}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.angle=e.angle,this.penumbra=e.penumbra,this.decay=e.decay,this.target=e.target.clone(),this.map=e.map,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.angle=this.angle,t.object.decay=this.decay,t.object.penumbra=this.penumbra,t.object.target=this.target.uuid,this.map&&this.map.isTexture&&(t.object.map=this.map.toJSON(e).uuid),t.object.shadow=this.shadow.toJSON(),t}},eh=class extends $s{constructor(){super(new tn(90,1,.5,500)),this.isPointLightShadow=!0}},ja=class extends Gr{constructor(e,t,n=0,r=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=n,this.decay=r,this.shadow=new eh}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.decay=this.decay,t.object.shadow=this.shadow.toJSON(),t}},Ni=class extends Ka{constructor(e=-1,t=1,n=1,r=-1,s=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=r,this.near=s,this.far=a,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,r,s,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=s,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,r=(this.top+this.bottom)/2,s=n-e,a=n+e,o=r+t,c=r-t;if(this.view!==null&&this.view.enabled){let l=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;s+=l*this.view.offsetX,a=s+l*this.view.width,o-=u*this.view.offsetY,c=o-u*this.view.height}this.projectionMatrix.makeOrthographic(s,a,o,c,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},th=class extends $s{constructor(){super(new Ni(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},rr=class extends Gr{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Ht.DEFAULT_UP),this.updateMatrix(),this.target=new Ht,this.shadow=new th}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}};var sr=class{static extractUrlBase(e){let t=e.lastIndexOf("/");return t===-1?"./":e.slice(0,t+1)}static resolveURL(e,t){return typeof e!="string"||e===""?"":(/^https?:\/\//i.test(t)&&/^\//.test(e)&&(t=t.replace(/(^https?:\/\/[^\/]+).*/i,"$1")),/^(https?:)?\/\//i.test(e)||/^data:.*,.*$/i.test(e)||/^blob:.*$/i.test(e)?e:t+e)}};var Xu=new WeakMap,Ja=class extends Pi{constructor(e){super(e),this.isImageBitmapLoader=!0,typeof createImageBitmap>"u"&&st("ImageBitmapLoader: createImageBitmap() not supported."),typeof fetch>"u"&&st("ImageBitmapLoader: fetch() not supported."),this.options={premultiplyAlpha:"none"},this._abortController=new AbortController}setOptions(e){return this.options=e,this}load(e,t,n,r){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=this,a=Ti.get(`image-bitmap:${e}`);if(a!==void 0){if(s.manager.itemStart(e),a.then){a.then(l=>{Xu.has(a)===!0?(r&&r(Xu.get(a)),s.manager.itemError(e),s.manager.itemEnd(e)):(t&&t(l),s.manager.itemEnd(e))});return}setTimeout(function(){t&&t(a),s.manager.itemEnd(e)},0);return}let o={};o.credentials=this.crossOrigin==="anonymous"?"same-origin":"include",o.headers=this.requestHeader,o.signal=typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal;let c=fetch(e,o).then(function(l){return l.blob()}).then(function(l){return createImageBitmap(l,Object.assign({},s.options,{colorSpaceConversion:"none"}))}).then(function(l){return Ti.add(`image-bitmap:${e}`,l),t&&t(l),s.manager.itemEnd(e),l}).catch(function(l){r&&r(l),Xu.set(c,l),Ti.remove(`image-bitmap:${e}`),s.manager.itemError(e),s.manager.itemEnd(e)});Ti.add(`image-bitmap:${e}`,c),s.manager.itemStart(e)}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var Cs=-90,Is=1,Dl=class extends Ht{constructor(e,t,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let r=new tn(Cs,Is,e,t);r.layers=this.layers,this.add(r);let s=new tn(Cs,Is,e,t);s.layers=this.layers,this.add(s);let a=new tn(Cs,Is,e,t);a.layers=this.layers,this.add(a);let o=new tn(Cs,Is,e,t);o.layers=this.layers,this.add(o);let c=new tn(Cs,Is,e,t);c.layers=this.layers,this.add(c);let l=new tn(Cs,Is,e,t);l.layers=this.layers,this.add(l)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,r,s,a,o,c]=t;for(let l of t)this.remove(l);if(e===hi)n.up.set(0,1,0),n.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),s.up.set(0,0,-1),s.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),c.up.set(0,1,0),c.lookAt(0,0,-1);else if(e===Us)n.up.set(0,-1,0),n.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),s.up.set(0,0,1),s.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),c.up.set(0,-1,0),c.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let l of t)this.add(l),l.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[s,a,o,c,l,u]=this.children,h=e.getRenderTarget(),d=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let v=n.texture.generateMipmaps;n.texture.generateMipmaps=!1;let m=!1;e.isWebGLRenderer===!0?m=e.state.buffers.depth.getReversed():m=e.reversedDepthBuffer,e.setRenderTarget(n,0,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,s),e.setRenderTarget(n,1,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,2,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,3,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),e.setRenderTarget(n,4,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),n.texture.generateMipmaps=v,e.setRenderTarget(n,5,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,u),e.setRenderTarget(h,d,f),e.xr.enabled=g,n.texture.needsPMREMUpdate=!0}},Fl=class extends tn{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e}};var Ph="\\[\\]\\.:\\/",sx=new RegExp("["+Ph+"]","g"),Lh="[^"+Ph+"]",ax="[^"+Ph.replace("\\.","")+"]",ox=/((?:WC+[\/:])*)/.source.replace("WC",Lh),lx=/(WCOD+)?/.source.replace("WCOD",ax),cx=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Lh),ux=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Lh),hx=new RegExp("^"+ox+lx+cx+ux+"$"),dx=["material","materials","bones","map"],nh=class{constructor(e,t,n){let r=n||Ot.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,r)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,r=this._bindings[n];r!==void 0&&r.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let r=this._targetGroup.nCachedObjects_,s=n.length;r!==s;++r)n[r].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},Ot=class i{constructor(e,t,n){this.path=t,this.parsedPath=n||i.parseTrackName(t),this.node=i.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,n){return e&&e.isAnimationObjectGroup?new i.Composite(e,t,n):new i(e,t,n)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(sx,"")}static parseTrackName(e){let t=hx.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},r=n.nodeName&&n.nodeName.lastIndexOf(".");if(r!==void 0&&r!==-1){let s=n.nodeName.substring(r+1);dx.indexOf(s)!==-1&&(n.nodeName=n.nodeName.substring(0,r),n.objectName=s)}if(n.propertyName===null||n.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return n}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(s){for(let a=0;a<s.length;a++){let o=s[a];if(o.name===t||o.uuid===t)return o;let c=n(o.children);if(c)return c}return null},r=n(e.children);if(r)return r}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)e[t++]=n[r]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)n[r]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)n[r]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)n[r]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,n=t.objectName,r=t.propertyName,s=t.propertyIndex;if(e||(e=i.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){st("PropertyBinding: No target node found for track: "+this.path+".");return}if(n){let l=t.objectIndex;switch(n){case"materials":if(!e.material){lt("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){lt("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){lt("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===l){l=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){lt("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){lt("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[n]===void 0){lt("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[n]}if(l!==void 0){if(e[l]===void 0){lt("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[l]}}let a=e[r];if(a===void 0){let l=t.nodeName;lt("PropertyBinding: Trying to update property for track: "+l+"."+r+" but it wasn't found.",e);return}let o=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?o=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(o=this.Versioning.MatrixWorldNeedsUpdate);let c=this.BindingType.Direct;if(s!==void 0){if(r==="morphTargetInfluences"){if(!e.geometry){lt("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){lt("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[s]!==void 0&&(s=e.morphTargetDictionary[s])}c=this.BindingType.ArrayElement,this.resolvedProperty=a,this.propertyIndex=s}else a.fromArray!==void 0&&a.toArray!==void 0?(c=this.BindingType.HasFromToArray,this.resolvedProperty=a):Array.isArray(a)?(c=this.BindingType.EntireArray,this.resolvedProperty=a):this.propertyName=r;this.getValue=this.GetterByBindingType[c],this.setValue=this.SetterByBindingTypeAndVersioning[c][o]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Ot.Composite=nh;Ot.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Ot.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Ot.prototype.GetterByBindingType=[Ot.prototype._getValue_direct,Ot.prototype._getValue_array,Ot.prototype._getValue_arrayElement,Ot.prototype._getValue_toArray];Ot.prototype.SetterByBindingTypeAndVersioning=[[Ot.prototype._setValue_direct,Ot.prototype._setValue_direct_setNeedsUpdate,Ot.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Ot.prototype._setValue_array,Ot.prototype._setValue_array_setNeedsUpdate,Ot.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Ot.prototype._setValue_arrayElement,Ot.prototype._setValue_arrayElement_setNeedsUpdate,Ot.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Ot.prototype._setValue_fromArray,Ot.prototype._setValue_fromArray_setNeedsUpdate,Ot.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var mS=new Float32Array(1);var Ep=new Ye,Wr=class{constructor(e,t,n=0,r=1/0){this.ray=new vr(e,t),this.near=n,this.far=r,this.camera=null,this.layers=new Bs,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,t.projectionMatrix.elements[14]).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):lt("Raycaster: Unsupported camera type: "+t.type)}setFromXRController(e){return Ep.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Ep),this}intersectObject(e,t=!0,n=[]){return ih(e,this,n,t),n.sort(Tp),n}intersectObjects(e,t=!0,n=[]){for(let r=0,s=e.length;r<s;r++)ih(e[r],this,n,t);return n.sort(Tp),n}};function Tp(i,e){return i.distance-e.distance}function ih(i,e,t,n){let r=!0;if(i.layers.test(e.layers)&&i.raycast(e,t)===!1&&(r=!1),r===!0&&n===!0){let s=i.children;for(let a=0,o=s.length;a<o;a++)ih(s[a],e,t,!0)}}var Bh=class Bh{constructor(e,t,n,r){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,r)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,r){let s=this.elements;return s[0]=e,s[2]=t,s[1]=n,s[3]=r,this}};Bh.prototype.isMatrix2=!0;var rh=Bh;function Nh(i,e,t,n){let r=fx(n);switch(t){case Sh:return i*e;case Xl:return i*e/r.components*r.byteLength;case ql:return i*e/r.components*r.byteLength;case wr:return i*e*2/r.components*r.byteLength;case Yl:return i*e*2/r.components*r.byteLength;case wh:return i*e*3/r.components*r.byteLength;case bn:return i*e*4/r.components*r.byteLength;case Zl:return i*e*4/r.components*r.byteLength;case no:case io:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case ro:case so:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case $l:case Jl:return Math.max(i,16)*Math.max(e,8)/4;case Kl:case jl:return Math.max(i,8)*Math.max(e,8)/2;case Ql:case ec:case nc:case ic:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case tc:case ao:case rc:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case sc:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case ac:return Math.floor((i+4)/5)*Math.floor((e+3)/4)*16;case oc:return Math.floor((i+4)/5)*Math.floor((e+4)/5)*16;case lc:return Math.floor((i+5)/6)*Math.floor((e+4)/5)*16;case cc:return Math.floor((i+5)/6)*Math.floor((e+5)/6)*16;case uc:return Math.floor((i+7)/8)*Math.floor((e+4)/5)*16;case hc:return Math.floor((i+7)/8)*Math.floor((e+5)/6)*16;case dc:return Math.floor((i+7)/8)*Math.floor((e+7)/8)*16;case fc:return Math.floor((i+9)/10)*Math.floor((e+4)/5)*16;case pc:return Math.floor((i+9)/10)*Math.floor((e+5)/6)*16;case mc:return Math.floor((i+9)/10)*Math.floor((e+7)/8)*16;case gc:return Math.floor((i+9)/10)*Math.floor((e+9)/10)*16;case xc:return Math.floor((i+11)/12)*Math.floor((e+9)/10)*16;case yc:return Math.floor((i+11)/12)*Math.floor((e+11)/12)*16;case _c:case vc:case bc:return Math.ceil(i/4)*Math.ceil(e/4)*16;case Mc:case Sc:return Math.ceil(i/4)*Math.ceil(e/4)*8;case oo:case wc:return Math.ceil(i/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function fx(i){switch(i){case vn:case _h:return{byteLength:1,components:1};case ea:case vh:case qn:return{byteLength:2,components:1};case Gl:case Wl:return{byteLength:2,components:4};case mi:case Vl:case Xn:return{byteLength:4,components:1};case bh:case Mh:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"186"}}));typeof window<"u"&&(window.__THREE__?st("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="186");function Dm(){let i=null,e=!1,t=null,n=null;function r(s,a){n=i.requestAnimationFrame(r),t(s,a)}return{start:function(){e!==!0&&t!==null&&i!==null&&(n=i.requestAnimationFrame(r),e=!0)},stop:function(){i!==null&&i.cancelAnimationFrame(n),e=!1},setAnimationLoop:function(s){t=s},setContext:function(s){i=s}}}function xx(i){let e=new WeakMap;function t(o,c){let l=o.array,u=o.usage,h=l.byteLength,d=i.createBuffer();i.bindBuffer(c,d),i.bufferData(c,l,u),o.onUploadCallback();let f;if(l instanceof Float32Array)f=i.FLOAT;else if(typeof Float16Array<"u"&&l instanceof Float16Array)f=i.HALF_FLOAT;else if(l instanceof Uint16Array)o.isFloat16BufferAttribute?f=i.HALF_FLOAT:f=i.UNSIGNED_SHORT;else if(l instanceof Int16Array)f=i.SHORT;else if(l instanceof Uint32Array)f=i.UNSIGNED_INT;else if(l instanceof Int32Array)f=i.INT;else if(l instanceof Int8Array)f=i.BYTE;else if(l instanceof Uint8Array)f=i.UNSIGNED_BYTE;else if(l instanceof Uint8ClampedArray)f=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+l);return{buffer:d,type:f,bytesPerElement:l.BYTES_PER_ELEMENT,version:o.version,size:h}}function n(o,c,l){let u=c.array,h=c.updateRanges;if(i.bindBuffer(l,o),h.length===0)i.bufferSubData(l,0,u);else{h.sort((f,g)=>f.start-g.start);let d=0;for(let f=1;f<h.length;f++){let g=h[d],v=h[f];v.start<=g.start+g.count+1?g.count=Math.max(g.count,v.start+v.count-g.start):(++d,h[d]=v)}h.length=d+1;for(let f=0,g=h.length;f<g;f++){let v=h[f];i.bufferSubData(l,v.start*u.BYTES_PER_ELEMENT,u,v.start,v.count)}c.clearUpdateRanges()}c.onUploadCallback()}function r(o){return o.isInterleavedBufferAttribute&&(o=o.data),e.get(o)}function s(o){o.isInterleavedBufferAttribute&&(o=o.data);let c=e.get(o);c&&(i.deleteBuffer(c.buffer),e.delete(o))}function a(o,c){if(o.isInterleavedBufferAttribute&&(o=o.data),o.isGLBufferAttribute){let u=e.get(o);(!u||u.version<o.version)&&e.set(o,{buffer:o.buffer,type:o.type,bytesPerElement:o.elementSize,version:o.version});return}let l=e.get(o);if(l===void 0)e.set(o,t(o,c));else if(l.version<o.version){if(l.size!==o.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(l.buffer,o,c),l.version=o.version}}return{get:r,remove:s,update:a}}var yx=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,_x=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,vx=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,bx=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Mx=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Sx=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,wx=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Ex=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Tx=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,Ax=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,Rx=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Cx=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Ix=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,Px=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,Lx=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,Nx=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,Ux=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Dx=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Fx=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Ox=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,Bx=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,kx=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,zx=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,Hx=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,Vx=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,Gx=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,Wx=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Xx=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,qx=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Yx=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Zx="gl_FragColor = linearToOutputTexel( gl_FragColor );",Kx=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,$x=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,jx=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
#endif`,Jx=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Qx=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,ey=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,ty=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,ny=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,iy=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,ry=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,sy=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,ay=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,oy=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,ly=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,cy=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,uy=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureCubeUV( envMap, envMapRotation * retroVec, roughness );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_CUBE_UV
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,hy=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,dy=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,fy=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,py=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,my=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,gy=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,xy=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#ifdef USE_LIGHT_PROBES_GRID
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		irradiance += getLightProbeGridIrradiance( probeWorldPos, probeWorldNormal );
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,yy=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,_y=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,vy=`#ifdef USE_LIGHT_PROBES_GRID
uniform highp sampler3D probesSH;
uniform vec3 probesMin;
uniform vec3 probesMax;
uniform vec3 probesResolution;
vec3 getLightProbeGridIrradiance( vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 resMinusOne = res - 1.0;
	vec3 probeSpacing = gridRange / resMinusOne;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.0, 1.0 );
	uvw = uvw * resMinusOne / res + 0.5 / res;
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,by=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,My=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Sy=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,wy=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Ey=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Ty=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Ay=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,Ry=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Cy=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Iy=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Py=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,Ly=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Ny=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Uy=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,Dy=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Fy=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,Oy=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,By=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,ky=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,zy=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,Hy=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,Vy=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Gy=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Wy=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Xy=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,qy=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Yy=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,Zy=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Ky=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,$y=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,jy=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Jy=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Qy=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,e_=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float radius = shadowRadius * texelSize.x;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float dp = ( shadowCameraNear * ( shadowCameraFar - viewSpaceZ ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp -= shadowBias;
			#else
				float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp += shadowBias;
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			vec2 sample0 = vogelDiskSample( 0, 5, phi );
			vec2 sample1 = vogelDiskSample( 1, 5, phi );
			vec2 sample2 = vogelDiskSample( 2, 5, phi );
			vec2 sample3 = vogelDiskSample( 3, 5, phi );
			vec2 sample4 = vogelDiskSample( 4, 5, phi );
			shadow = (
				texture( shadowMap, vec4( bd3D + ( tangent * sample0.x + bitangent * sample0.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample1.x + bitangent * sample1.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample2.x + bitangent * sample2.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample3.x + bitangent * sample3.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample4.x + bitangent * sample4.y ) * texelSize, dp ) )
			) * 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,t_=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,n_=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,i_=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,r_=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,s_=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,a_=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,o_=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,l_=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,c_=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,u_=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,h_=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,d_=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,f_=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,p_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,m_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,g_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,x_=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,y_=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,__=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,v_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,b_=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,M_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,S_=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,w_=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,E_=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,T_=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,A_=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,R_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,C_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,I_=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,P_=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,L_=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,N_=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,U_=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,D_=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,F_=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,O_=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,B_=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,k_=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,z_=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,H_=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,V_=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,G_=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,W_=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,X_=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,q_=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Y_=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Z_=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,K_=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,$_=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,j_=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,mt={alphahash_fragment:yx,alphahash_pars_fragment:_x,alphamap_fragment:vx,alphamap_pars_fragment:bx,alphatest_fragment:Mx,alphatest_pars_fragment:Sx,aomap_fragment:wx,aomap_pars_fragment:Ex,batching_pars_vertex:Tx,batching_vertex:Ax,begin_vertex:Rx,beginnormal_vertex:Cx,bsdfs:Ix,iridescence_fragment:Px,bumpmap_pars_fragment:Lx,clipping_planes_fragment:Nx,clipping_planes_pars_fragment:Ux,clipping_planes_pars_vertex:Dx,clipping_planes_vertex:Fx,color_fragment:Ox,color_pars_fragment:Bx,color_pars_vertex:kx,color_vertex:zx,common:Hx,cube_uv_reflection_fragment:Vx,defaultnormal_vertex:Gx,displacementmap_pars_vertex:Wx,displacementmap_vertex:Xx,emissivemap_fragment:qx,emissivemap_pars_fragment:Yx,colorspace_fragment:Zx,colorspace_pars_fragment:Kx,envmap_fragment:$x,envmap_common_pars_fragment:jx,envmap_pars_fragment:Jx,envmap_pars_vertex:Qx,envmap_physical_pars_fragment:uy,envmap_vertex:ey,fog_vertex:ty,fog_pars_vertex:ny,fog_fragment:iy,fog_pars_fragment:ry,gradientmap_pars_fragment:sy,lightmap_pars_fragment:ay,lights_lambert_fragment:oy,lights_lambert_pars_fragment:ly,lights_pars_begin:cy,lights_toon_fragment:hy,lights_toon_pars_fragment:dy,lights_phong_fragment:fy,lights_phong_pars_fragment:py,lights_physical_fragment:my,lights_physical_pars_fragment:gy,lights_fragment_begin:xy,lights_fragment_maps:yy,lights_fragment_end:_y,lightprobes_pars_fragment:vy,logdepthbuf_fragment:by,logdepthbuf_pars_fragment:My,logdepthbuf_pars_vertex:Sy,logdepthbuf_vertex:wy,map_fragment:Ey,map_pars_fragment:Ty,map_particle_fragment:Ay,map_particle_pars_fragment:Ry,metalnessmap_fragment:Cy,metalnessmap_pars_fragment:Iy,morphinstance_vertex:Py,morphcolor_vertex:Ly,morphnormal_vertex:Ny,morphtarget_pars_vertex:Uy,morphtarget_vertex:Dy,normal_fragment_begin:Fy,normal_fragment_maps:Oy,normal_pars_fragment:By,normal_pars_vertex:ky,normal_vertex:zy,normalmap_pars_fragment:Hy,clearcoat_normal_fragment_begin:Vy,clearcoat_normal_fragment_maps:Gy,clearcoat_pars_fragment:Wy,iridescence_pars_fragment:Xy,opaque_fragment:qy,packing:Yy,premultiplied_alpha_fragment:Zy,project_vertex:Ky,dithering_fragment:$y,dithering_pars_fragment:jy,roughnessmap_fragment:Jy,roughnessmap_pars_fragment:Qy,shadowmap_pars_fragment:e_,shadowmap_pars_vertex:t_,shadowmap_vertex:n_,shadowmask_pars_fragment:i_,skinbase_vertex:r_,skinning_pars_vertex:s_,skinning_vertex:a_,skinnormal_vertex:o_,specularmap_fragment:l_,specularmap_pars_fragment:c_,tonemapping_fragment:u_,tonemapping_pars_fragment:h_,transmission_fragment:d_,transmission_pars_fragment:f_,uv_pars_fragment:p_,uv_pars_vertex:m_,uv_vertex:g_,worldpos_vertex:x_,background_vert:y_,background_frag:__,backgroundCube_vert:v_,backgroundCube_frag:b_,cube_vert:M_,cube_frag:S_,depth_vert:w_,depth_frag:E_,distance_vert:T_,distance_frag:A_,equirect_vert:R_,equirect_frag:C_,linedashed_vert:I_,linedashed_frag:P_,meshbasic_vert:L_,meshbasic_frag:N_,meshlambert_vert:U_,meshlambert_frag:D_,meshmatcap_vert:F_,meshmatcap_frag:O_,meshnormal_vert:B_,meshnormal_frag:k_,meshphong_vert:z_,meshphong_frag:H_,meshphysical_vert:V_,meshphysical_frag:G_,meshtoon_vert:W_,meshtoon_frag:X_,points_vert:q_,points_frag:Y_,shadow_vert:Z_,shadow_frag:K_,sprite_vert:$_,sprite_frag:j_},Be={common:{diffuse:{value:new nt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ht}},envmap:{envMap:{value:null},envMapRotation:{value:new ht},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ht}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ht}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ht},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ht},normalScale:{value:new at(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ht},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ht}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ht}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ht}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new nt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:null},probesMin:{value:new D},probesMax:{value:new D},probesResolution:{value:new D}},points:{diffuse:{value:new nt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0},uvTransform:{value:new ht}},sprite:{diffuse:{value:new nt(16777215)},opacity:{value:1},center:{value:new at(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}}},Fi={basic:{uniforms:Mn([Be.common,Be.specularmap,Be.envmap,Be.aomap,Be.lightmap,Be.fog]),vertexShader:mt.meshbasic_vert,fragmentShader:mt.meshbasic_frag},lambert:{uniforms:Mn([Be.common,Be.specularmap,Be.envmap,Be.aomap,Be.lightmap,Be.emissivemap,Be.bumpmap,Be.normalmap,Be.displacementmap,Be.fog,Be.lights,{emissive:{value:new nt(0)},envMapIntensity:{value:1}}]),vertexShader:mt.meshlambert_vert,fragmentShader:mt.meshlambert_frag},phong:{uniforms:Mn([Be.common,Be.specularmap,Be.envmap,Be.aomap,Be.lightmap,Be.emissivemap,Be.bumpmap,Be.normalmap,Be.displacementmap,Be.fog,Be.lights,{emissive:{value:new nt(0)},specular:{value:new nt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:mt.meshphong_vert,fragmentShader:mt.meshphong_frag},standard:{uniforms:Mn([Be.common,Be.envmap,Be.aomap,Be.lightmap,Be.emissivemap,Be.bumpmap,Be.normalmap,Be.displacementmap,Be.roughnessmap,Be.metalnessmap,Be.fog,Be.lights,{emissive:{value:new nt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:mt.meshphysical_vert,fragmentShader:mt.meshphysical_frag},toon:{uniforms:Mn([Be.common,Be.aomap,Be.lightmap,Be.emissivemap,Be.bumpmap,Be.normalmap,Be.displacementmap,Be.gradientmap,Be.fog,Be.lights,{emissive:{value:new nt(0)}}]),vertexShader:mt.meshtoon_vert,fragmentShader:mt.meshtoon_frag},matcap:{uniforms:Mn([Be.common,Be.bumpmap,Be.normalmap,Be.displacementmap,Be.fog,{matcap:{value:null}}]),vertexShader:mt.meshmatcap_vert,fragmentShader:mt.meshmatcap_frag},points:{uniforms:Mn([Be.points,Be.fog]),vertexShader:mt.points_vert,fragmentShader:mt.points_frag},dashed:{uniforms:Mn([Be.common,Be.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:mt.linedashed_vert,fragmentShader:mt.linedashed_frag},depth:{uniforms:Mn([Be.common,Be.displacementmap]),vertexShader:mt.depth_vert,fragmentShader:mt.depth_frag},normal:{uniforms:Mn([Be.common,Be.bumpmap,Be.normalmap,Be.displacementmap,{opacity:{value:1}}]),vertexShader:mt.meshnormal_vert,fragmentShader:mt.meshnormal_frag},sprite:{uniforms:Mn([Be.sprite,Be.fog]),vertexShader:mt.sprite_vert,fragmentShader:mt.sprite_frag},background:{uniforms:{uvTransform:{value:new ht},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:mt.background_vert,fragmentShader:mt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new ht}},vertexShader:mt.backgroundCube_vert,fragmentShader:mt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:mt.cube_vert,fragmentShader:mt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:mt.equirect_vert,fragmentShader:mt.equirect_frag},distance:{uniforms:Mn([Be.common,Be.displacementmap,{referencePosition:{value:new D},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:mt.distance_vert,fragmentShader:mt.distance_frag},shadow:{uniforms:Mn([Be.lights,Be.fog,{color:{value:new nt(0)},opacity:{value:1}}]),vertexShader:mt.shadow_vert,fragmentShader:mt.shadow_frag}};Fi.physical={uniforms:Mn([Fi.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ht},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ht},clearcoatNormalScale:{value:new at(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ht},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ht},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ht},sheen:{value:0},sheenColor:{value:new nt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ht},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ht},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ht},transmissionSamplerSize:{value:new at},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ht},attenuationDistance:{value:0},attenuationColor:{value:new nt(0)},specularColor:{value:new nt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ht},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ht},anisotropyVector:{value:new at},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ht}}]),vertexShader:mt.meshphysical_vert,fragmentShader:mt.meshphysical_frag};var Rc={r:0,b:0,g:0},J_=new Ye,Fm=new ht;Fm.set(-1,0,0,0,1,0,0,0,1);function Q_(i,e,t,n,r,s){let a=new nt(0),o=r===!0?0:1,c,l,u=null,h=0,d=null;function f(b){let M=b.isScene===!0?b.background:null;if(M&&M.isTexture){let y=b.backgroundBlurriness>0;M=e.get(M,y)}return M}function g(b){let M=!1,y=f(b);y===null?m(a,o):y&&y.isColor&&(m(y,1),M=!0);let S=i.xr.getEnvironmentBlendMode();S==="additive"?t.buffers.color.setClear(0,0,0,1,s):S==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,s),(i.autoClear||M)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function v(b,M){let y=f(M);y&&(y.isCubeTexture||y.mapping===to)?(l===void 0&&(l=new kt(new Ys(1,1,1),new fn({name:"BackgroundCubeMaterial",uniforms:Zr(Fi.backgroundCube.uniforms),vertexShader:Fi.backgroundCube.vertexShader,fragmentShader:Fi.backgroundCube.fragmentShader,side:In,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),l.geometry.deleteAttribute("uv"),l.onBeforeRender=function(S,_,T){this.matrixWorld.copyPosition(T.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),n.update(l)),l.material.uniforms.envMap.value=y,l.material.uniforms.backgroundBlurriness.value=M.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(J_.makeRotationFromEuler(M.backgroundRotation)).transpose(),y.isCubeTexture&&y.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(Fm),l.material.toneMapped=gt.getTransfer(y.colorSpace)!==Rt,(u!==y||h!==y.version||d!==i.toneMapping)&&(l.material.needsUpdate=!0,u=y,h=y.version,d=i.toneMapping),l.layers.enableAll(),b.unshift(l,l.geometry,l.material,0,0,null)):y&&y.isTexture&&(c===void 0&&(c=new kt(new fi(2,2),new fn({name:"BackgroundMaterial",uniforms:Zr(Fi.background.uniforms),vertexShader:Fi.background.vertexShader,fragmentShader:Fi.background.fragmentShader,side:Dn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),n.update(c)),c.material.uniforms.t2D.value=y,c.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,c.material.toneMapped=gt.getTransfer(y.colorSpace)!==Rt,y.matrixAutoUpdate===!0&&y.updateMatrix(),c.material.uniforms.uvTransform.value.copy(y.matrix),(u!==y||h!==y.version||d!==i.toneMapping)&&(c.material.needsUpdate=!0,u=y,h=y.version,d=i.toneMapping),c.layers.enableAll(),b.unshift(c,c.geometry,c.material,0,0,null))}function m(b,M){b.getRGB(Rc,Ih(i)),t.buffers.color.setClear(Rc.r,Rc.g,Rc.b,M,s)}function p(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0)}return{getClearColor:function(){return a},setClearColor:function(b,M=1){a.set(b),o=M,m(a,o)},getClearAlpha:function(){return o},setClearAlpha:function(b){o=b,m(a,o)},render:g,addToRenderList:v,dispose:p}}function ev(i,e){let t=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},r=d(null),s=r,a=!1;function o(F,L,O,U,B){let C=!1,N=h(F,U,O,L);s!==N&&(s=N,l(s.object)),C=f(F,U,O,B),C&&g(F,U,O,B),B!==null&&e.update(B,i.ELEMENT_ARRAY_BUFFER),(C||a)&&(a=!1,y(F,L,O,U),B!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,e.get(B).buffer))}function c(){return i.createVertexArray()}function l(F){return i.bindVertexArray(F)}function u(F){return i.deleteVertexArray(F)}function h(F,L,O,U){let B=U.wireframe===!0,C=n[L.id];C===void 0&&(C={},n[L.id]=C);let N=F.isInstancedMesh===!0?F.id:0,Y=C[N];Y===void 0&&(Y={},C[N]=Y);let P=Y[O.id];P===void 0&&(P={},Y[O.id]=P);let V=P[B];return V===void 0&&(V=d(c()),P[B]=V),V}function d(F){let L=[],O=[],U=[];for(let B=0;B<t;B++)L[B]=0,O[B]=0,U[B]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:L,enabledAttributes:O,attributeDivisors:U,object:F,attributes:{},index:null}}function f(F,L,O,U){let B=s.attributes,C=L.attributes,N=0,Y=O.getAttributes();for(let P in Y)if(Y[P].location>=0){let k=B[P],ie=C[P];if(ie===void 0&&(P==="instanceMatrix"&&F.instanceMatrix&&(ie=F.instanceMatrix),P==="instanceColor"&&F.instanceColor&&(ie=F.instanceColor)),k===void 0||k.attribute!==ie||ie&&k.data!==ie.data)return!0;N++}return s.attributesNum!==N||s.index!==U}function g(F,L,O,U){let B={},C=L.attributes,N=0,Y=O.getAttributes();for(let P in Y)if(Y[P].location>=0){let k=C[P];k===void 0&&(P==="instanceMatrix"&&F.instanceMatrix&&(k=F.instanceMatrix),P==="instanceColor"&&F.instanceColor&&(k=F.instanceColor));let ie={};ie.attribute=k,k&&k.data&&(ie.data=k.data),B[P]=ie,N++}s.attributes=B,s.attributesNum=N,s.index=U}function v(){let F=s.newAttributes;for(let L=0,O=F.length;L<O;L++)F[L]=0}function m(F){p(F,0)}function p(F,L){let O=s.newAttributes,U=s.enabledAttributes,B=s.attributeDivisors;O[F]=1,U[F]===0&&(i.enableVertexAttribArray(F),U[F]=1),B[F]!==L&&(i.vertexAttribDivisor(F,L),B[F]=L)}function b(){let F=s.newAttributes,L=s.enabledAttributes;for(let O=0,U=L.length;O<U;O++)L[O]!==F[O]&&(i.disableVertexAttribArray(O),L[O]=0)}function M(F,L,O,U,B,C,N){N===!0?i.vertexAttribIPointer(F,L,O,B,C):i.vertexAttribPointer(F,L,O,U,B,C)}function y(F,L,O,U){v();let B=U.attributes,C=O.getAttributes(),N=L.defaultAttributeValues;for(let Y in C){let P=C[Y];if(P.location>=0){let V=B[Y];if(V===void 0&&(Y==="instanceMatrix"&&F.instanceMatrix&&(V=F.instanceMatrix),Y==="instanceColor"&&F.instanceColor&&(V=F.instanceColor)),V!==void 0){let k=V.normalized,ie=V.itemSize,ce=e.get(V);if(ce===void 0)continue;let de=ce.buffer,G=ce.type,ue=ce.bytesPerElement,z=G===i.INT||G===i.UNSIGNED_INT||V.gpuType===Vl;if(V.isInterleavedBufferAttribute){let Z=V.data,be=Z.stride,Pe=V.offset;if(Z.isInstancedInterleavedBuffer){for(let ye=0;ye<P.locationSize;ye++)p(P.location+ye,Z.meshPerAttribute);F.isInstancedMesh!==!0&&U._maxInstanceCount===void 0&&(U._maxInstanceCount=Z.meshPerAttribute*Z.count)}else for(let ye=0;ye<P.locationSize;ye++)m(P.location+ye);i.bindBuffer(i.ARRAY_BUFFER,de);for(let ye=0;ye<P.locationSize;ye++)M(P.location+ye,ie/P.locationSize,G,k,be*ue,(Pe+ie/P.locationSize*ye)*ue,z)}else{if(V.isInstancedBufferAttribute){for(let Z=0;Z<P.locationSize;Z++)p(P.location+Z,V.meshPerAttribute);F.isInstancedMesh!==!0&&U._maxInstanceCount===void 0&&(U._maxInstanceCount=V.meshPerAttribute*V.count)}else for(let Z=0;Z<P.locationSize;Z++)m(P.location+Z);i.bindBuffer(i.ARRAY_BUFFER,de);for(let Z=0;Z<P.locationSize;Z++)M(P.location+Z,ie/P.locationSize,G,k,ie*ue,ie/P.locationSize*Z*ue,z)}}else if(N!==void 0){let k=N[Y];if(k!==void 0)switch(k.length){case 2:i.vertexAttrib2fv(P.location,k);break;case 3:i.vertexAttrib3fv(P.location,k);break;case 4:i.vertexAttrib4fv(P.location,k);break;default:i.vertexAttrib1fv(P.location,k)}}}}b()}function S(){E();for(let F in n){let L=n[F];for(let O in L){let U=L[O];for(let B in U){let C=U[B];for(let N in C)u(C[N].object),delete C[N];delete U[B]}}delete n[F]}}function _(F){if(n[F.id]===void 0)return;let L=n[F.id];for(let O in L){let U=L[O];for(let B in U){let C=U[B];for(let N in C)u(C[N].object),delete C[N];delete U[B]}}delete n[F.id]}function T(F){for(let L in n){let O=n[L];for(let U in O){let B=O[U];if(B[F.id]===void 0)continue;let C=B[F.id];for(let N in C)u(C[N].object),delete C[N];delete B[F.id]}}}function x(F){for(let L in n){let O=n[L],U=F.isInstancedMesh===!0?F.id:0,B=O[U];if(B!==void 0){for(let C in B){let N=B[C];for(let Y in N)u(N[Y].object),delete N[Y];delete B[C]}delete O[U],Object.keys(O).length===0&&delete n[L]}}}function E(){R(),a=!0,s!==r&&(s=r,l(s.object))}function R(){r.geometry=null,r.program=null,r.wireframe=!1}return{setup:o,reset:E,resetDefaultState:R,dispose:S,releaseStatesOfGeometry:_,releaseStatesOfObject:x,releaseStatesOfProgram:T,initAttributes:v,enableAttribute:m,disableUnusedAttributes:b}}function tv(i,e,t){let n;function r(c){n=c}function s(c,l){i.drawArrays(n,c,l),t.update(l,n,1)}function a(c,l,u){u!==0&&(i.drawArraysInstanced(n,c,l,u),t.update(l,n,u))}function o(c,l,u){if(u===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,c,0,l,0,u);let d=0;for(let f=0;f<u;f++)d+=l[f];t.update(d,n,1)}this.setMode=r,this.render=s,this.renderInstances=a,this.renderMultiDraw=o}function nv(i,e,t,n){let r;function s(){if(r!==void 0)return r;if(e.has("EXT_texture_filter_anisotropic")===!0){let T=e.get("EXT_texture_filter_anisotropic");r=i.getParameter(T.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else r=0;return r}function a(T){return!(T!==bn&&n.convert(T)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function o(T){let x=T===qn&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(T!==vn&&T!==Xn&&!x&&n.convert(T)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE))}function c(T){if(T==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";T="mediump"}return T==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let l=t.precision!==void 0?t.precision:"highp",u=c(l);u!==l&&(st("WebGLRenderer:",l,"not supported, using",u,"instead."),l=u);let h=t.logarithmicDepthBuffer===!0,d=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control");t.reversedDepthBuffer===!0&&d===!1&&st("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.");let f=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),g=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),v=i.getParameter(i.MAX_TEXTURE_SIZE),m=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),p=i.getParameter(i.MAX_VERTEX_ATTRIBS),b=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),M=i.getParameter(i.MAX_VARYING_VECTORS),y=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),S=i.getParameter(i.MAX_SAMPLES),_=i.getParameter(i.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:s,getMaxPrecision:c,textureFormatReadable:a,textureTypeReadable:o,precision:l,logarithmicDepthBuffer:h,reversedDepthBuffer:d,maxTextures:f,maxVertexTextures:g,maxTextureSize:v,maxCubemapSize:m,maxAttributes:p,maxVertexUniforms:b,maxVaryings:M,maxFragmentUniforms:y,maxSamples:S,samples:_}}function iv(i){let e=this,t=null,n=0,r=!1,s=!1,a=new Vn,o=new ht,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(h,d){let f=h.length!==0||d||n!==0||r;return r=d,n=h.length,f},this.beginShadows=function(){s=!0,u(null)},this.endShadows=function(){s=!1},this.setGlobalState=function(h,d){t=u(h,d,0)},this.setState=function(h,d,f){let g=h.clippingPlanes,v=h.clipIntersection,m=h.clipShadows,p=i.get(h);if(!r||g===null||g.length===0||s&&!m)s?u(null):l();else{let b=s?0:n,M=b*4,y=p.clippingState||null;c.value=y,y=u(g,d,M,f);for(let S=0;S!==M;++S)y[S]=t[S];p.clippingState=y,this.numIntersection=v?this.numPlanes:0,this.numPlanes+=b}};function l(){c.value!==t&&(c.value=t,c.needsUpdate=n>0),e.numPlanes=n,e.numIntersection=0}function u(h,d,f,g){let v=h!==null?h.length:0,m=null;if(v!==0){if(m=c.value,g!==!0||m===null){let p=f+v*4,b=d.matrixWorldInverse;o.getNormalMatrix(b),(m===null||m.length<p)&&(m=new Float32Array(p));for(let M=0,y=f;M!==v;++M,y+=4)a.copy(h[M]).applyMatrix4(b,o),a.normal.toArray(m,y),m[y+3]=a.constant}c.value=m,c.needsUpdate=!0}return e.numPlanes=v,e.numIntersection=0,m}}var ra=4,rv=6,sv=20,av=256,co=new Ni,pm=new nt,kh=null,zh=0,Hh=0,Vh=!1,ov=new D,Kr=new D,aa=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._sizeLods=[],this._lodMeshes=[],this._backgroundBox=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null}fromScene(e,t=0,n=.1,r=100,s={}){let{size:a=256,position:o=ov}=s;kh=this._renderer.getRenderTarget(),zh=this._renderer.getActiveCubeFace(),Hh=this._renderer.getActiveMipmapLevel(),Vh=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(a);let c=this._allocateTargets();return c.depthBuffer=!0,this._sceneToCubeUV(e,n,r,c,o),t>0&&this._blur(c,0,0,t),this._applyPMREM(c),this._cleanup(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=xm(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=gm(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._backgroundBox!==null&&(this._backgroundBox.geometry.dispose(),this._backgroundBox.material.dispose())}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodMeshes.length;e++)this._lodMeshes[e].geometry.dispose()}_cleanup(e){this._renderer.setRenderTarget(kh,zh,Hh),this._renderer.xr.enabled=Vh,e.scissorTest=!1,ia(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===Mr||e.mapping===qr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),kh=this._renderer.getRenderTarget(),zh=this._renderer.getActiveCubeFace(),Hh=this._renderer.getActiveMipmapLevel(),Vh=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let n=t||this._allocateTargets();return this._textureToCubeUV(e,n),this._applyPMREM(n),this._cleanup(n),n}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,n={magFilter:Bt,minFilter:Bt,generateMipmaps:!1,type:qn,format:bn,colorSpace:Rn,depthBuffer:!1},r=mm(e,t,n);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=mm(e,t,n);let{_lodMax:s}=this;({lodMeshes:this._lodMeshes,sizeLods:this._sizeLods}=lv(s)),this._blurMaterial=uv(s,e,t),this._ggxMaterial=cv(s,e,t)}return r}_compileMaterial(e){let t=new kt(new un,e);this._renderer.compile(t,co)}_sceneToCubeUV(e,t,n,r,s){let c=new tn(90,1,t,n),l=[1,-1,1,1,1,1],u=[1,1,1,-1,-1,-1],h=this._renderer,d=h.autoClear,f=h.toneMapping;h.getClearColor(pm),h.toneMapping=Wn,h.autoClear=!1,h.state.buffers.depth.getReversed()&&(h.setRenderTarget(r),h.clearDepth(),h.setRenderTarget(null)),this._backgroundBox===null&&(this._backgroundBox=new kt(new Ys,new hn({name:"PMREM.Background",side:In,depthWrite:!1,depthTest:!1})));let v=this._backgroundBox,m=v.material,p=!1,b=e.background;b?b.isColor&&(m.color.copy(b),e.background=null,p=!0):(m.color.copy(pm),p=!0);for(let M=0;M<6;M++){let y=M%3;y===0?(c.up.set(0,l[M],0),c.position.set(s.x,s.y,s.z),c.lookAt(s.x+u[M],s.y,s.z)):y===1?(c.up.set(0,0,l[M]),c.position.set(s.x,s.y,s.z),c.lookAt(s.x,s.y+u[M],s.z)):(c.up.set(0,l[M],0),c.position.set(s.x,s.y,s.z),c.lookAt(s.x,s.y,s.z+u[M]));let S=this._cubeSize;ia(r,y*S,M>2?S:0,S,S),h.setRenderTarget(r),p&&h.render(v,c),h.render(e,c)}h.toneMapping=f,h.autoClear=d,e.background=b}_textureToCubeUV(e,t){let n=this._renderer,r=e.mapping===Mr||e.mapping===qr;r?(this._cubemapMaterial===null&&(this._cubemapMaterial=xm()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=gm());let s=r?this._cubemapMaterial:this._equirectMaterial,a=this._lodMeshes[0];a.material=s;let o=s.uniforms;o.envMap.value=e;let c=this._cubeSize;ia(t,0,0,3*c,2*c),n.setRenderTarget(t),n.render(a,co)}_applyPMREM(e){let t=this._renderer,n=t.autoClear;t.autoClear=!1;let r=this._lodMeshes.length;for(let s=1;s<r;s++)this._applyGGXFilter(e,s-1,s);t.autoClear=n}_applyGGXFilter(e,t,n){let r=this._renderer,s=this._pingPongRenderTarget,a=this._ggxMaterial,o=this._lodMeshes[n];o.material=a;let c=a.uniforms,l=n/(this._lodMeshes.length-1),u=t/(this._lodMeshes.length-1),h=Math.sqrt(l*l-u*u),d=l*1.25,f=h*d,{_lodMax:g}=this,v=this._sizeLods[n],m=3*v*(n>g-ra?n-g+ra:0),p=4*(this._cubeSize-v);c.envMap.value=e.texture,c.roughness.value=f,c.mipInt.value=g-t,ia(s,m,p,3*v,2*v),r.setRenderTarget(s),r.render(o,co),c.envMap.value=s.texture,c.roughness.value=0,c.mipInt.value=g-n,ia(e,m,p,3*v,2*v),r.setRenderTarget(e),r.render(o,co)}_blur(e,t,n,r){let s=this._pingPongRenderTarget,a=Math.min(r,Math.PI)/Math.SQRT2;this._blurPass(e,s,t,n,a),this._blurPass(s,e,n,n,a)}_blurPass(e,t,n,r,s){let a=this._renderer,o=this._blurMaterial,c=this._lodMeshes[r];c.material=o;let l=o.uniforms;l.envMap.value=e.texture,l.sigma.value=s,l.mipInt.value=this._lodMax-n;let u=this._sizeLods[r],h=3*u*(r>this._lodMax-ra?r-this._lodMax+ra:0),d=4*(this._cubeSize-u);ia(t,h,d,3*u,2*u),a.setRenderTarget(t),a.render(c,co)}};function lv(i){let e=[],t=[],n=i,r=i-ra+1+rv;for(let s=0;s<r;s++){let a=Math.pow(2,n);e.push(a);let o=1/(a-2),c=-o,l=1+o,u=[c,c,l,c,l,l,c,c,l,l,c,l],h=6,d=6,f=3,g=new Float32Array(f*d*h),v=new Float32Array(f*d*h);for(let p=0;p<h;p++){let b=p%3*2/3-1,M=p>2?0:-1,y=[b,M,0,b+2/3,M,0,b+2/3,M+1,0,b,M,0,b+2/3,M+1,0,b,M+1,0];g.set(y,f*d*p);for(let S=0;S<d;S++){let _=u[S*2]*2-1,T=u[S*2+1]*2-1;p===0?Kr.set(1,T,_):p===1?Kr.set(-_,1,-T):p===2?Kr.set(-_,T,1):p===3?Kr.set(-1,T,-_):p===4?Kr.set(-_,-1,T):Kr.set(_,T,-1),Kr.toArray(v,(p*d+S)*f)}}let m=new un;m.setAttribute("position",new Xt(g,f)),m.setAttribute("outputDirection",new Xt(v,f)),t.push(new kt(m,null)),n>ra&&n--}return{lodMeshes:t,sizeLods:e}}function mm(i,e,t){let n=new cn(i,e,t);return n.texture.mapping=to,n.texture.name="PMREM.cubeUv",n.scissorTest=!0,n}function ia(i,e,t,n,r){i.viewport.set(e,t,n,r),i.scissor.set(e,t,n,r)}function cv(i,e,t){return new fn({name:"PMREMGGXConvolution",defines:{GGX_SAMPLES:av,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},roughness:{value:0},mipInt:{value:0}},vertexShader:Lc(),fragmentShader:`

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float roughness;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359

			// Van der Corput radical inverse
			float radicalInverse_VdC(uint bits) {
				bits = (bits << 16u) | (bits >> 16u);
				bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
				bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
				bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
				bits = ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
				return float(bits) * 2.3283064365386963e-10; // / 0x100000000
			}

			// Hammersley sequence
			vec2 hammersley(uint i, uint N) {
				return vec2(float(i) / float(N), radicalInverse_VdC(i));
			}

			// GGX VNDF importance sampling (Eric Heitz 2018)
			// "Sampling the GGX Distribution of Visible Normals"
			// https://jcgt.org/published/0007/04/01/
			vec3 importanceSampleGGX_VNDF(vec2 Xi, vec3 V, float roughness) {
				float alpha = roughness * roughness;

				// Section 4.1: Orthonormal basis
				vec3 T1 = vec3(1.0, 0.0, 0.0);
				vec3 T2 = cross(V, T1);

				// Section 4.2: Parameterization of projected area
				float r = sqrt(Xi.x);
				float phi = 2.0 * PI * Xi.y;
				float t1 = r * cos(phi);
				float t2 = r * sin(phi);
				float s = 0.5 * (1.0 + V.z);
				t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;

				// Section 4.3: Reprojection onto hemisphere
				vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * V;

				// Section 3.4: Transform back to ellipsoid configuration
				return normalize(vec3(alpha * Nh.x, alpha * Nh.y, max(0.0, Nh.z)));
			}

			void main() {
				vec3 N = normalize(vOutputDirection);
				vec3 V = N; // Assume view direction equals normal for pre-filtering

				vec3 prefilteredColor = vec3(0.0);
				float totalWeight = 0.0;

				// For very low roughness, just sample the environment directly
				if (roughness < 0.001) {
					gl_FragColor = vec4(bilinearCubeUV(envMap, N, mipInt), 1.0);
					return;
				}

				// Tangent space basis for VNDF sampling
				vec3 up = abs(N.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
				vec3 tangent = normalize(cross(up, N));
				vec3 bitangent = cross(N, tangent);

				for(uint i = 0u; i < uint(GGX_SAMPLES); i++) {
					vec2 Xi = hammersley(i, uint(GGX_SAMPLES));

					// For PMREM, V = N, so in tangent space V is always (0, 0, 1)
					vec3 H_tangent = importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness);

					// Transform H back to world space
					vec3 H = normalize(tangent * H_tangent.x + bitangent * H_tangent.y + N * H_tangent.z);
					vec3 L = normalize(2.0 * dot(V, H) * H - V);

					float NdotL = max(dot(N, L), 0.0);

					if(NdotL > 0.0) {
						// Sample environment at fixed mip level
						// VNDF importance sampling handles the distribution filtering
						vec3 sampleColor = bilinearCubeUV(envMap, L, mipInt);

						// Weight by NdotL for the split-sum approximation
						// VNDF PDF naturally accounts for the visible microfacet distribution
						prefilteredColor += sampleColor * NdotL;
						totalWeight += NdotL;
					}
				}

				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / totalWeight;
				}

				gl_FragColor = vec4(prefilteredColor, 1.0);
			}
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function uv(i,e,t){return new fn({name:"SphericalGaussianBlur",defines:{SAMPLES:sv,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},sigma:{value:0},mipInt:{value:0}},vertexShader:Lc(),fragmentShader:`

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float sigma;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359
			#define GOLDEN_ANGLE 2.39996322973

			void main() {

				if ( sigma == 0.0 ) {

					gl_FragColor = vec4( bilinearCubeUV( envMap, vOutputDirection, mipInt ), 1.0 );
					return;

				}

				vec3 outputDirection = normalize( vOutputDirection );

				vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, outputDirection ) );
				vec3 bitangent = cross( outputDirection, tangent );

				// Truncate the kernel at three standard deviations or at the antipode.
				float thetaMax = min( 3.0 * sigma, PI );
				float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

				vec3 accumColor = vec3( 0.0 );
				float accumWeight = 0.0;

				for ( int i = 0; i < SAMPLES; i ++ ) {

					// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
					float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
					float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
					float phi = float( i ) * GOLDEN_ANGLE;

					vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
					vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

					// Correct the planar sample density to solid angle.
					float weight = sin( theta ) / theta;

					accumColor += weight * bilinearCubeUV( envMap, sampleDirection, mipInt );
					accumWeight += weight;

				}

				gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

			}
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function gm(){return new fn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Lc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function xm(){return new fn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Lc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function Lc(){return`

		precision mediump float;
		precision mediump int;

		attribute vec3 outputDirection;

		varying vec3 vOutputDirection;

		void main() {

			vOutputDirection = outputDirection;
			gl_Position = vec4( position, 1.0 );

		}
	`}var Ic=class extends cn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new Wa(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new Ys(5,5,5),s=new fn({name:"CubemapFromEquirect",uniforms:Zr(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:In,blending:Ui});s.uniforms.tEquirect.value=t;let a=new kt(r,s),o=t.minFilter;return t.minFilter===pi&&(t.minFilter=Bt),new Dl(1,10,this).update(e,a),t.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let s=e.getRenderTarget();for(let a=0;a<6;a++)e.setRenderTarget(this,a),e.clear(t,n,r);e.setRenderTarget(s)}};function hv(i){let e=new WeakMap,t=new WeakMap,n=null;function r(d,f=!1){return d==null?null:f?a(d):s(d)}function s(d){if(d&&d.isTexture){let f=d.mapping;if(f===kl||f===zl)if(e.has(d)){let g=e.get(d).texture;return o(g,d.mapping)}else{let g=d.image;if(g&&g.height>0){let v=new Ic(g.height);return v.fromEquirectangularTexture(i,d),e.set(d,v),d.addEventListener("dispose",l),o(v.texture,d.mapping)}else return null}}return d}function a(d){if(d&&d.isTexture){let f=d.mapping,g=f===kl||f===zl,v=f===Mr||f===qr;if(g||v){let m=t.get(d),p=m!==void 0?m.texture.pmremVersion:0;if(d.isRenderTargetTexture&&d.pmremVersion!==p)return n===null&&(n=new aa(i)),m=g?n.fromEquirectangular(d,m):n.fromCubemap(d,m),m.texture.pmremVersion=d.pmremVersion,t.set(d,m),m.texture;if(m!==void 0)return m.texture;{let b=d.image;return g&&b&&b.height>0||v&&b&&c(b)?(n===null&&(n=new aa(i)),m=g?n.fromEquirectangular(d):n.fromCubemap(d),m.texture.pmremVersion=d.pmremVersion,t.set(d,m),d.addEventListener("dispose",u),m.texture):null}}}return d}function o(d,f){return f===kl?d.mapping=Mr:f===zl&&(d.mapping=qr),d}function c(d){let f=0,g=6;for(let v=0;v<g;v++)d[v]!==void 0&&f++;return f===g}function l(d){let f=d.target;f.removeEventListener("dispose",l);let g=e.get(f);g!==void 0&&(e.delete(f),g.dispose())}function u(d){let f=d.target;f.removeEventListener("dispose",u);let g=t.get(f);g!==void 0&&(t.delete(f),g.dispose())}function h(){e=new WeakMap,t=new WeakMap,n!==null&&(n.dispose(),n=null)}return{get:r,dispose:h}}function dv(i){let e={};function t(n){if(e[n]!==void 0)return e[n];let r=i.getExtension(n);return e[n]=r,r}return{has:function(n){return t(n)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(n){let r=t(n);return r===null&&Or("WebGLRenderer: "+n+" extension not supported."),r}}}function fv(i,e,t,n){let r={},s=new WeakMap;function a(h){let d=h.target;d.index!==null&&e.remove(d.index);for(let g in d.attributes)e.remove(d.attributes[g]);d.removeEventListener("dispose",a),delete r[d.id];let f=s.get(d);f&&(e.remove(f),s.delete(d)),n.releaseStatesOfGeometry(d),d.isInstancedBufferGeometry===!0&&delete d._maxInstanceCount,t.memory.geometries--}function o(h,d){return r[d.id]===!0||(d.addEventListener("dispose",a),r[d.id]=!0,t.memory.geometries++),d}function c(h){let d=h.attributes;for(let f in d)e.update(d[f],i.ARRAY_BUFFER)}function l(h){let d=[],f=h.index,g=h.attributes.position,v=0;if(g===void 0)return;if(f!==null){let b=f.array;v=f.version;for(let M=0,y=b.length;M<y;M+=3){let S=b[M+0],_=b[M+1],T=b[M+2];d.push(S,_,_,T,T,S)}}else{let b=g.array;v=g.version;for(let M=0,y=b.length/3-1;M<y;M+=3){let S=M+0,_=M+1,T=M+2;d.push(S,_,_,T,T,S)}}let m=new(g.count>=65535?Oa:Fa)(d,1);m.version=v;let p=s.get(h);p&&e.remove(p),s.set(h,m)}function u(h){let d=s.get(h);if(d){let f=h.index;f!==null&&d.version<f.version&&l(h)}else l(h);return s.get(h)}return{get:o,update:c,getWireframeAttribute:u}}function pv(i,e,t){let n;function r(h){n=h}let s,a;function o(h){s=h.type,a=h.bytesPerElement}function c(h,d){i.drawElements(n,d,s,h*a),t.update(d,n,1)}function l(h,d,f){f!==0&&(i.drawElementsInstanced(n,d,s,h*a,f),t.update(d,n,f))}function u(h,d,f){if(f===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,d,0,s,h,0,f);let v=0;for(let m=0;m<f;m++)v+=d[m];t.update(v,n,1)}this.setMode=r,this.setIndex=o,this.render=c,this.renderInstances=l,this.renderMultiDraw=u}function mv(i){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function n(s,a,o){switch(t.calls++,a){case i.TRIANGLES:t.triangles+=o*(s/3);break;case i.LINES:t.lines+=o*(s/2);break;case i.LINE_STRIP:t.lines+=o*(s-1);break;case i.LINE_LOOP:t.lines+=o*s;break;case i.POINTS:t.points+=o*s;break;default:lt("WebGLInfo: Unknown draw mode:",a);break}}function r(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:r,update:n}}function gv(i,e,t){let n=new WeakMap,r=new Pt;function s(a,o,c){let l=a.morphTargetInfluences,u=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,h=u!==void 0?u.length:0,d=n.get(o);if(d===void 0||d.count!==h){let E=function(){T.dispose(),n.delete(o),o.removeEventListener("dispose",E)};d!==void 0&&d.texture.dispose();let f=o.morphAttributes.position!==void 0,g=o.morphAttributes.normal!==void 0,v=o.morphAttributes.color!==void 0,m=o.morphAttributes.position||[],p=o.morphAttributes.normal||[],b=o.morphAttributes.color||[],M=0;f===!0&&(M=1),g===!0&&(M=2),v===!0&&(M=3);let y=o.attributes.position.count*M,S=1;y>e.maxTextureSize&&(S=Math.ceil(y/e.maxTextureSize),y=e.maxTextureSize);let _=new Float32Array(y*S*4*h),T=new Da(_,y,S,h);T.type=Xn,T.needsUpdate=!0;let x=M*4;for(let R=0;R<h;R++){let F=m[R],L=p[R],O=b[R],U=y*S*4*R;for(let B=0;B<F.count;B++){let C=B*x;f===!0&&(r.fromBufferAttribute(F,B),_[U+C+0]=r.x,_[U+C+1]=r.y,_[U+C+2]=r.z,_[U+C+3]=0),g===!0&&(r.fromBufferAttribute(L,B),_[U+C+4]=r.x,_[U+C+5]=r.y,_[U+C+6]=r.z,_[U+C+7]=0),v===!0&&(r.fromBufferAttribute(O,B),_[U+C+8]=r.x,_[U+C+9]=r.y,_[U+C+10]=r.z,_[U+C+11]=O.itemSize===4?r.w:1)}}d={count:h,texture:T,size:new at(y,S)},n.set(o,d),o.addEventListener("dispose",E)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)c.getUniforms().setValue(i,"morphTexture",a.morphTexture,t);else{let f=0;for(let v=0;v<l.length;v++)f+=l[v];let g=o.morphTargetsRelative?1:1-f;c.getUniforms().setValue(i,"morphTargetBaseInfluence",g),c.getUniforms().setValue(i,"morphTargetInfluences",l)}c.getUniforms().setValue(i,"morphTargetsTexture",d.texture,t),c.getUniforms().setValue(i,"morphTargetsTextureSize",d.size)}return{update:s}}function xv(i,e,t,n,r){let s=new WeakMap;function a(l){let u=r.render.frame,h=l.geometry,d=e.get(l,h);if(s.get(d)!==u&&(e.update(d),s.set(d,u)),l.isInstancedMesh&&(l.hasEventListener("dispose",c)===!1&&l.addEventListener("dispose",c),s.get(l)!==u&&(t.update(l.instanceMatrix,i.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,i.ARRAY_BUFFER),s.set(l,u))),l.isSkinnedMesh){let f=l.skeleton;s.get(f)!==u&&(f.update(),s.set(f,u))}return d}function o(){s=new WeakMap}function c(l){let u=l.target;u.removeEventListener("dispose",c),n.releaseStatesOfObject(u),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:a,dispose:o}}var yv={[dh]:"LINEAR_TONE_MAPPING",[fh]:"REINHARD_TONE_MAPPING",[ph]:"CINEON_TONE_MAPPING",[eo]:"ACES_FILMIC_TONE_MAPPING",[gh]:"AGX_TONE_MAPPING",[xh]:"NEUTRAL_TONE_MAPPING",[mh]:"CUSTOM_TONE_MAPPING"};function _v(i,e,t,n,r,s){let a=new cn(e,t,{type:i,depthBuffer:r,stencilBuffer:s,samples:n?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),o=null,c=null,l=new un;l.setAttribute("position",new An([-1,3,0,-1,-1,0,3,-1,0],3)),l.setAttribute("uv",new An([0,2,0,0,2,0],2));let u=new El({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),h=new kt(l,u),d=new Ni(-1,1,1,-1,0,1),f=null,g=null,v=!1,m,p=null,b=[],M=!1;this.setSize=function(y,S){a.setSize(y,S),o!==null&&o.setSize(y,S),c!==null&&c.setSize(y,S);for(let _=0;_<b.length;_++){let T=b[_];T.setSize&&T.setSize(y,S)}},this.setEffects=function(y){b=y,M=b.length>0&&b[0].isRenderPass===!0;let S=a.width,_=a.height;b.length>0&&o===null&&(o=new cn(S,_,{type:qn,depthBuffer:!1,stencilBuffer:!1}),c=new cn(S,_,{type:qn,depthBuffer:!1,stencilBuffer:!1}));for(let T=0;T<b.length;T++){let x=b[T];x.setSize&&x.setSize(S,_)}},this.begin=function(y,S){if(v||y.toneMapping===Wn&&b.length===0)return!1;if(p=S,S!==null){let _=S.width,T=S.height;(a.width!==_||a.height!==T)&&this.setSize(_,T)}return M===!1&&y.setRenderTarget(a),m=y.toneMapping,y.toneMapping=Wn,!0},this.hasRenderPass=function(){return M},this.end=function(y,S){y.toneMapping=m,v=!0;let _=a,T=o;for(let x=0;x<b.length;x++){let E=b[x];E.enabled!==!1&&(E.render(y,T,_,S),E.needsSwap!==!1&&(_=T,T=T===o?c:o))}if(f!==y.outputColorSpace||g!==y.toneMapping){f=y.outputColorSpace,g=y.toneMapping,u.defines={},gt.getTransfer(f)===Rt&&(u.defines.SRGB_TRANSFER="");let x=yv[g];x&&(u.defines[x]=""),u.needsUpdate=!0}u.uniforms.tDiffuse.value=_.texture,y.setRenderTarget(p),y.render(h,d),p=null,v=!1},this.isCompositing=function(){return v},this.dispose=function(){a.dispose(),o!==null&&o.dispose(),c!==null&&c.dispose(),l.dispose(),u.dispose()}}var Om=new ln,Xh=new br(1,1),Bm=new Da,km=new bl,zm=new Wa,ym=[],_m=[],vm=new Float32Array(16),bm=new Float32Array(9),Mm=new Float32Array(4);function oa(i,e,t){let n=i[0];if(n<=0||n>0)return i;let r=e*t,s=ym[r];if(s===void 0&&(s=new Float32Array(r),ym[r]=s),e!==0){n.toArray(s,0);for(let a=1,o=0;a!==e;++a)o+=t,i[a].toArray(s,o)}return s}function rn(i,e){if(i.length!==e.length)return!1;for(let t=0,n=i.length;t<n;t++)if(i[t]!==e[t])return!1;return!0}function sn(i,e){for(let t=0,n=e.length;t<n;t++)i[t]=e[t]}function Nc(i,e){let t=_m[e];t===void 0&&(t=new Int32Array(e),_m[e]=t);for(let n=0;n!==e;++n)t[n]=i.allocateTextureUnit();return t}function vv(i,e){let t=this.cache;t[0]!==e&&(i.uniform1f(this.addr,e),t[0]=e)}function bv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(rn(t,e))return;i.uniform2fv(this.addr,e),sn(t,e)}}function Mv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(i.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(rn(t,e))return;i.uniform3fv(this.addr,e),sn(t,e)}}function Sv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(rn(t,e))return;i.uniform4fv(this.addr,e),sn(t,e)}}function wv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(rn(t,e))return;i.uniformMatrix2fv(this.addr,!1,e),sn(t,e)}else{if(rn(t,n))return;Mm.set(n),i.uniformMatrix2fv(this.addr,!1,Mm),sn(t,n)}}function Ev(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(rn(t,e))return;i.uniformMatrix3fv(this.addr,!1,e),sn(t,e)}else{if(rn(t,n))return;bm.set(n),i.uniformMatrix3fv(this.addr,!1,bm),sn(t,n)}}function Tv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(rn(t,e))return;i.uniformMatrix4fv(this.addr,!1,e),sn(t,e)}else{if(rn(t,n))return;vm.set(n),i.uniformMatrix4fv(this.addr,!1,vm),sn(t,n)}}function Av(i,e){let t=this.cache;t[0]!==e&&(i.uniform1i(this.addr,e),t[0]=e)}function Rv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(rn(t,e))return;i.uniform2iv(this.addr,e),sn(t,e)}}function Cv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(rn(t,e))return;i.uniform3iv(this.addr,e),sn(t,e)}}function Iv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(rn(t,e))return;i.uniform4iv(this.addr,e),sn(t,e)}}function Pv(i,e){let t=this.cache;t[0]!==e&&(i.uniform1ui(this.addr,e),t[0]=e)}function Lv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(rn(t,e))return;i.uniform2uiv(this.addr,e),sn(t,e)}}function Nv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(rn(t,e))return;i.uniform3uiv(this.addr,e),sn(t,e)}}function Uv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(rn(t,e))return;i.uniform4uiv(this.addr,e),sn(t,e)}}function Dv(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r);let s;this.type===i.SAMPLER_2D_SHADOW?(Xh.compareFunction=t.isReversedDepthBuffer()?Ac:Tc,s=Xh):s=Om,t.setTexture2D(e||s,r)}function Fv(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTexture3D(e||km,r)}function Ov(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTextureCube(e||zm,r)}function Bv(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTexture2DArray(e||Bm,r)}function kv(i){switch(i){case 5126:return vv;case 35664:return bv;case 35665:return Mv;case 35666:return Sv;case 35674:return wv;case 35675:return Ev;case 35676:return Tv;case 5124:case 35670:return Av;case 35667:case 35671:return Rv;case 35668:case 35672:return Cv;case 35669:case 35673:return Iv;case 5125:return Pv;case 36294:return Lv;case 36295:return Nv;case 36296:return Uv;case 35678:case 36198:case 36298:case 36306:case 35682:return Dv;case 35679:case 36299:case 36307:return Fv;case 35680:case 36300:case 36308:case 36293:return Ov;case 36289:case 36303:case 36311:case 36292:return Bv}}function zv(i,e){i.uniform1fv(this.addr,e)}function Hv(i,e){let t=oa(e,this.size,2);i.uniform2fv(this.addr,t)}function Vv(i,e){let t=oa(e,this.size,3);i.uniform3fv(this.addr,t)}function Gv(i,e){let t=oa(e,this.size,4);i.uniform4fv(this.addr,t)}function Wv(i,e){let t=oa(e,this.size,4);i.uniformMatrix2fv(this.addr,!1,t)}function Xv(i,e){let t=oa(e,this.size,9);i.uniformMatrix3fv(this.addr,!1,t)}function qv(i,e){let t=oa(e,this.size,16);i.uniformMatrix4fv(this.addr,!1,t)}function Yv(i,e){i.uniform1iv(this.addr,e)}function Zv(i,e){i.uniform2iv(this.addr,e)}function Kv(i,e){i.uniform3iv(this.addr,e)}function $v(i,e){i.uniform4iv(this.addr,e)}function jv(i,e){i.uniform1uiv(this.addr,e)}function Jv(i,e){i.uniform2uiv(this.addr,e)}function Qv(i,e){i.uniform3uiv(this.addr,e)}function eb(i,e){i.uniform4uiv(this.addr,e)}function tb(i,e,t){let n=this.cache,r=e.length,s=Nc(t,r);rn(n,s)||(i.uniform1iv(this.addr,s),sn(n,s));let a;this.type===i.SAMPLER_2D_SHADOW?a=Xh:a=Om;for(let o=0;o!==r;++o)t.setTexture2D(e[o]||a,s[o])}function nb(i,e,t){let n=this.cache,r=e.length,s=Nc(t,r);rn(n,s)||(i.uniform1iv(this.addr,s),sn(n,s));for(let a=0;a!==r;++a)t.setTexture3D(e[a]||km,s[a])}function ib(i,e,t){let n=this.cache,r=e.length,s=Nc(t,r);rn(n,s)||(i.uniform1iv(this.addr,s),sn(n,s));for(let a=0;a!==r;++a)t.setTextureCube(e[a]||zm,s[a])}function rb(i,e,t){let n=this.cache,r=e.length,s=Nc(t,r);rn(n,s)||(i.uniform1iv(this.addr,s),sn(n,s));for(let a=0;a!==r;++a)t.setTexture2DArray(e[a]||Bm,s[a])}function sb(i){switch(i){case 5126:return zv;case 35664:return Hv;case 35665:return Vv;case 35666:return Gv;case 35674:return Wv;case 35675:return Xv;case 35676:return qv;case 5124:case 35670:return Yv;case 35667:case 35671:return Zv;case 35668:case 35672:return Kv;case 35669:case 35673:return $v;case 5125:return jv;case 36294:return Jv;case 36295:return Qv;case 36296:return eb;case 35678:case 36198:case 36298:case 36306:case 35682:return tb;case 35679:case 36299:case 36307:return nb;case 35680:case 36300:case 36308:case 36293:return ib;case 36289:case 36303:case 36311:case 36292:return rb}}var qh=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=kv(t.type)}},Yh=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=sb(t.type)}},Zh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let s=0,a=r.length;s!==a;++s){let o=r[s];o.setValue(e,t[o.id],n)}}},Gh=/(\w+)(\])?(\[|\.)?/g;function Sm(i,e){i.seq.push(e),i.map[e.id]=e}function ab(i,e,t){let n=i.name,r=n.length;for(Gh.lastIndex=0;;){let s=Gh.exec(n),a=Gh.lastIndex,o=s[1],c=s[2]==="]",l=s[3];if(c&&(o=o|0),l===void 0||l==="["&&a+2===r){Sm(t,l===void 0?new qh(o,i,e):new Yh(o,i,e));break}else{let h=t.map[o];h===void 0&&(h=new Zh(o),Sm(t,h)),t=h}}}var sa=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let a=0;a<n;++a){let o=e.getActiveUniform(t,a),c=e.getUniformLocation(t,o.name);ab(o,c,this)}let r=[],s=[];for(let a of this.seq)a.type===e.SAMPLER_2D_SHADOW||a.type===e.SAMPLER_CUBE_SHADOW||a.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(a):s.push(a);r.length>0&&(this.seq=r.concat(s))}setValue(e,t,n,r){let s=this.map[t];s!==void 0&&s.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let s=0,a=t.length;s!==a;++s){let o=t[s],c=n[o.id];c.needsUpdate!==!1&&o.setValue(e,c.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,s=e.length;r!==s;++r){let a=e[r];a.id in t&&n.push(a)}return n}};function wm(i,e,t){let n=i.createShader(e);return i.shaderSource(n,t),i.compileShader(n),n}var ob=37297,lb=0;function cb(i,e){let t=i.split(`
`),n=[],r=Math.max(e-6,0),s=Math.min(e+6,t.length);for(let a=r;a<s;a++){let o=a+1;n.push(`${o===e?">":" "} ${o}: ${t[a]}`)}return n.join(`
`)}var Em=new ht;function ub(i){gt._getMatrix(Em,gt.workingColorSpace,i);let e=`mat3( ${Em.elements.map(t=>t.toFixed(4))} )`;switch(gt.getTransfer(i)){case Na:return[e,"LinearTransferOETF"];case Rt:return[e,"sRGBTransferOETF"];default:return st("WebGLProgram: Unsupported color space: ",i),[e,"LinearTransferOETF"]}}function Tm(i,e,t){let n=i.getShaderParameter(e,i.COMPILE_STATUS),s=(i.getShaderInfoLog(e)||"").trim();if(n&&s==="")return"";let a=/ERROR: 0:(\d+)/.exec(s);if(a){let o=parseInt(a[1]);return t.toUpperCase()+`

`+s+`

`+cb(i.getShaderSource(e),o)}else return s}function hb(i,e){let t=ub(e);return[`vec4 ${i}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}var db={[dh]:"Linear",[fh]:"Reinhard",[ph]:"Cineon",[eo]:"ACESFilmic",[gh]:"AgX",[xh]:"Neutral",[mh]:"Custom"};function fb(i,e){let t=db[e];return t===void 0?(st("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+i+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+i+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Cc=new D;function pb(){gt.getLuminanceCoefficients(Cc);let i=Cc.x.toFixed(4),e=Cc.y.toFixed(4),t=Cc.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function mb(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(ho).join(`
`)}function gb(i){let e=[];for(let t in i){let n=i[t];n!==!1&&e.push("#define "+t+" "+n)}return e.join(`
`)}function xb(i,e){let t={},n=i.getProgramParameter(e,i.ACTIVE_ATTRIBUTES);for(let r=0;r<n;r++){let s=i.getActiveAttrib(e,r),a=s.name,o=1;s.type===i.FLOAT_MAT2&&(o=2),s.type===i.FLOAT_MAT3&&(o=3),s.type===i.FLOAT_MAT4&&(o=4),t[a]={type:s.type,location:i.getAttribLocation(e,a),locationSize:o}}return t}function ho(i){return i!==""}function Am(i,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return i.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Rm(i,e){return i.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var yb=/^[ \t]*#include +<([\w\d./]+)>/gm;function Kh(i){return i.replace(yb,vb)}var _b=new Map;function vb(i,e){let t=mt[e];if(t===void 0){let n=_b.get(e);if(n!==void 0)t=mt[n],st('WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,n);else throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">")}return Kh(t)}var bb=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Cm(i){return i.replace(bb,Mb)}function Mb(i,e,t,n){let r="";for(let s=parseInt(e);s<parseInt(t);s++)r+=n.replace(/\[\s*i\s*\]/g,"[ "+s+" ]").replace(/UNROLLED_LOOP_INDEX/g,s);return r}function Im(i){let e=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?e+=`
#define HIGH_PRECISION`:i.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}var Sb={[Qa]:"SHADOWMAP_TYPE_PCF",[js]:"SHADOWMAP_TYPE_VSM"};function wb(i){return Sb[i.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var Eb={[Mr]:"ENVMAP_TYPE_CUBE",[qr]:"ENVMAP_TYPE_CUBE",[to]:"ENVMAP_TYPE_CUBE_UV"};function Tb(i){return i.envMap===!1?"ENVMAP_TYPE_CUBE":Eb[i.envMapMode]||"ENVMAP_TYPE_CUBE"}var Ab={[qr]:"ENVMAP_MODE_REFRACTION"};function Rb(i){return i.envMap===!1?"ENVMAP_MODE_REFLECTION":Ab[i.envMapMode]||"ENVMAP_MODE_REFLECTION"}var Cb={[hh]:"ENVMAP_BLENDING_MULTIPLY",[Yp]:"ENVMAP_BLENDING_MIX",[Zp]:"ENVMAP_BLENDING_ADD"};function Ib(i){return i.envMap===!1?"ENVMAP_BLENDING_NONE":Cb[i.combine]||"ENVMAP_BLENDING_NONE"}function Pb(i){let e=i.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,n=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),112)),texelHeight:n,maxMip:t}}function Lb(i,e,t,n){let r=i.getContext(),s=t.defines,a=t.vertexShader,o=t.fragmentShader,c=wb(t),l=Tb(t),u=Rb(t),h=Ib(t),d=Pb(t),f=mb(t),g=gb(s),v=r.createProgram(),m,p,b=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g].filter(ho).join(`
`),m.length>0&&(m+=`
`),p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g].filter(ho).join(`
`),p.length>0&&(p+=`
`)):(m=[Im(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ho).join(`
`),p=[Im(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+l:"",t.envMap?"#define "+u:"",t.envMap?"#define "+h:"",d?"#define CUBEUV_TEXEL_WIDTH "+d.texelWidth:"",d?"#define CUBEUV_TEXEL_HEIGHT "+d.texelHeight:"",d?"#define CUBEUV_MAX_MIP "+d.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.numLightProbeGrids>0?"#define USE_LIGHT_PROBES_GRID":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Wn?"#define TONE_MAPPING":"",t.toneMapping!==Wn?mt.tonemapping_pars_fragment:"",t.toneMapping!==Wn?fb("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",mt.colorspace_pars_fragment,hb("linearToOutputTexel",t.outputColorSpace),pb(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(ho).join(`
`)),a=Kh(a),a=Am(a,t),a=Rm(a,t),o=Kh(o),o=Am(o,t),o=Rm(o,t),a=Cm(a),o=Cm(o),t.isRawShaderMaterial!==!0&&(b=`#version 300 es
`,m=[f,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,p=["#define varying in",t.glslVersion===Rh?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Rh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+p);let M=b+m+a,y=b+p+o,S=wm(r,r.VERTEX_SHADER,M),_=wm(r,r.FRAGMENT_SHADER,y);r.attachShader(v,S),r.attachShader(v,_),t.index0AttributeName!==void 0?r.bindAttribLocation(v,0,t.index0AttributeName):t.hasPositionAttribute===!0&&r.bindAttribLocation(v,0,"position"),r.linkProgram(v);function T(F){if(i.debug.checkShaderErrors){let L=r.getProgramInfoLog(v)||"",O=r.getShaderInfoLog(S)||"",U=r.getShaderInfoLog(_)||"",B=L.trim(),C=O.trim(),N=U.trim(),Y=!0,P=!0;if(r.getProgramParameter(v,r.LINK_STATUS)===!1)if(Y=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(r,v,S,_);else{let V=Tm(r,S,"vertex"),k=Tm(r,_,"fragment");lt("WebGLProgram: Shader Error "+r.getError()+" - VALIDATE_STATUS "+r.getProgramParameter(v,r.VALIDATE_STATUS)+`

Material Name: `+F.name+`
Material Type: `+F.type+`

Program Info Log: `+B+`
`+V+`
`+k)}else B!==""?st("WebGLProgram: Program Info Log:",B):(C===""||N==="")&&(P=!1);P&&(F.diagnostics={runnable:Y,programLog:B,vertexShader:{log:C,prefix:m},fragmentShader:{log:N,prefix:p}})}r.deleteShader(S),r.deleteShader(_),x=new sa(r,v),E=xb(r,v)}let x;this.getUniforms=function(){return x===void 0&&T(this),x};let E;this.getAttributes=function(){return E===void 0&&T(this),E};let R=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return R===!1&&(R=r.getProgramParameter(v,ob)),R},this.destroy=function(){n.releaseStatesOfProgram(this),r.deleteProgram(v),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=lb++,this.cacheKey=e,this.usedTimes=1,this.program=v,this.vertexShader=S,this.fragmentShader=_,this}var Nb=0,$h=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let n of t)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new jh(e),t.set(e,n)),n}},jh=class{constructor(e){this.id=Nb++,this.code=e,this.usedTimes=0}};function Ub(i){return i===wr||i===ao||i===oo}function Db(i,e,t,n,r,s){let a=new Bs,o=new $h,c=new Set,l=[],u=new Map,h=n.logarithmicDepthBuffer,d=n.precision,f={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function g(x){return c.add(x),x===0?"uv":`uv${x}`}function v(x,E,R,F,L,O){let U=F.fog,B=L.geometry,C=x.isMeshStandardMaterial||x.isMeshLambertMaterial||x.isMeshPhongMaterial?F.environment:null,N=x.isMeshStandardMaterial||x.isMeshLambertMaterial&&!x.envMap||x.isMeshPhongMaterial&&!x.envMap,Y=e.get(x.envMap||C,N),P=Y&&Y.mapping===to?Y.image.height:null,V=f[x.type];x.precision!==null&&(d=n.getMaxPrecision(x.precision),d!==x.precision&&st("WebGLProgram.getParameters:",x.precision,"not supported, using",d,"instead."));let k=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,ie=k!==void 0?k.length:0,ce=0;B.morphAttributes.position!==void 0&&(ce=1),B.morphAttributes.normal!==void 0&&(ce=2),B.morphAttributes.color!==void 0&&(ce=3);let de,G,ue,z;if(V){let ze=Fi[V];de=ze.vertexShader,G=ze.fragmentShader}else{de=x.vertexShader,G=x.fragmentShader;let ze=o.getVertexShaderStage(x),ke=o.getFragmentShaderStage(x);o.update(x,ze,ke),ue=ze.id,z=ke.id}let Z=i.getRenderTarget(),be=i.state.buffers.depth.getReversed(),Pe=L.isInstancedMesh===!0,ye=L.isBatchedMesh===!0,He=!!x.map,ut=!!x.matcap,Me=!!Y,Ce=!!x.aoMap,Ze=!!x.lightMap,Te=!!x.bumpMap&&x.wireframe===!1,$=!!x.normalMap,J=!!x.displacementMap,re=!!x.emissiveMap,me=!!x.metalnessMap,_e=!!x.roughnessMap,H=x.anisotropy>0,tt=x.clearcoat>0,Xe=x.dispersion>0,I=x.retroreflectivity>0,w=x.iridescence>0,W=x.sheen>0,j=x.transmission>0,se=H&&!!x.anisotropyMap,he=tt&&!!x.clearcoatMap,fe=tt&&!!x.clearcoatNormalMap,Q=tt&&!!x.clearcoatRoughnessMap,ee=w&&!!x.iridescenceMap,xe=w&&!!x.iridescenceThicknessMap,Ae=W&&!!x.sheenColorMap,Ee=W&&!!x.sheenRoughnessMap,Re=!!x.specularMap,je=!!x.specularColorMap,it=!!x.specularIntensityMap,ct=j&&!!x.transmissionMap,q=j&&!!x.thicknessMap,Le=!!x.gradientMap,pe=!!x.alphaMap,Ne=x.alphaTest>0,Ie=!!x.alphaHash,ae=!!x.extensions,le=Wn;x.toneMapped&&(Z===null||Z.isXRRenderTarget===!0)&&(le=i.toneMapping);let ve={shaderID:V,shaderType:x.type,shaderName:x.name,vertexShader:de,fragmentShader:G,defines:x.defines,customVertexShaderID:ue,customFragmentShaderID:z,isRawShaderMaterial:x.isRawShaderMaterial===!0,glslVersion:x.glslVersion,precision:d,batching:ye,batchingColor:ye&&L._colorsTexture!==null,instancing:Pe,instancingColor:Pe&&L.instanceColor!==null,instancingMorph:Pe&&L.morphTexture!==null,outputColorSpace:Z===null?i.outputColorSpace:Z.isXRRenderTarget===!0?Z.texture.colorSpace:gt.workingColorSpace,alphaToCoverage:!!x.alphaToCoverage,map:He,matcap:ut,envMap:Me,envMapMode:Me&&Y.mapping,envMapCubeUVHeight:P,aoMap:Ce,lightMap:Ze,bumpMap:Te,normalMap:$,displacementMap:J,emissiveMap:re,normalMapObjectSpace:$&&x.normalMapType===Jp,normalMapTangentSpace:$&&x.normalMapType===Ec,packedNormalMap:$&&x.normalMapType===Ec&&Ub(x.normalMap.format),metalnessMap:me,roughnessMap:_e,anisotropy:H,anisotropyMap:se,clearcoat:tt,clearcoatMap:he,clearcoatNormalMap:fe,clearcoatRoughnessMap:Q,dispersion:Xe,retroreflection:I,iridescence:w,iridescenceMap:ee,iridescenceThicknessMap:xe,sheen:W,sheenColorMap:Ae,sheenRoughnessMap:Ee,specularMap:Re,specularColorMap:je,specularIntensityMap:it,transmission:j,transmissionMap:ct,thicknessMap:q,gradientMap:Le,opaque:x.transparent===!1&&x.blending===Js&&x.alphaToCoverage===!1,alphaMap:pe,alphaTest:Ne,alphaHash:Ie,combine:x.combine,mapUv:He&&g(x.map.channel),aoMapUv:Ce&&g(x.aoMap.channel),lightMapUv:Ze&&g(x.lightMap.channel),bumpMapUv:Te&&g(x.bumpMap.channel),normalMapUv:$&&g(x.normalMap.channel),displacementMapUv:J&&g(x.displacementMap.channel),emissiveMapUv:re&&g(x.emissiveMap.channel),metalnessMapUv:me&&g(x.metalnessMap.channel),roughnessMapUv:_e&&g(x.roughnessMap.channel),anisotropyMapUv:se&&g(x.anisotropyMap.channel),clearcoatMapUv:he&&g(x.clearcoatMap.channel),clearcoatNormalMapUv:fe&&g(x.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Q&&g(x.clearcoatRoughnessMap.channel),iridescenceMapUv:ee&&g(x.iridescenceMap.channel),iridescenceThicknessMapUv:xe&&g(x.iridescenceThicknessMap.channel),sheenColorMapUv:Ae&&g(x.sheenColorMap.channel),sheenRoughnessMapUv:Ee&&g(x.sheenRoughnessMap.channel),specularMapUv:Re&&g(x.specularMap.channel),specularColorMapUv:je&&g(x.specularColorMap.channel),specularIntensityMapUv:it&&g(x.specularIntensityMap.channel),transmissionMapUv:ct&&g(x.transmissionMap.channel),thicknessMapUv:q&&g(x.thicknessMap.channel),alphaMapUv:pe&&g(x.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&($||H),vertexNormals:!!B.attributes.normal,vertexColors:x.vertexColors,vertexAlphas:x.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,pointsUvs:L.isPoints===!0&&!!B.attributes.uv&&(He||pe),fog:!!U,useFog:x.fog===!0,fogExp2:!!U&&U.isFogExp2,flatShading:x.wireframe===!1&&(x.flatShading===!0||B.attributes.normal===void 0&&$===!1&&(x.isMeshLambertMaterial||x.isMeshPhongMaterial||x.isMeshStandardMaterial||x.isMeshPhysicalMaterial)),sizeAttenuation:x.sizeAttenuation===!0,logarithmicDepthBuffer:h,reversedDepthBuffer:be,skinning:L.isSkinnedMesh===!0,hasPositionAttribute:B.attributes.position!==void 0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:ie,morphTextureStride:ce,numSunLights:E.sun.length,numDirLights:E.directional.length,numPointLights:E.point.length,numSpotLights:E.spot.length,numSpotLightMaps:E.spotLightMap.length,numRectAreaLights:E.rectArea.length,numHemiLights:E.hemi.length,numSunLightShadows:E.sunShadowMap.length,numDirLightShadows:E.directionalShadowMap.length,numPointLightShadows:E.pointShadowMap.length,numSpotLightShadows:E.spotShadowMap.length,numSpotLightShadowsWithMaps:E.numSpotLightShadowsWithMaps,numLightProbes:E.numLightProbes,numLightProbeGrids:O.length,numClippingPlanes:s.numPlanes,numClipIntersection:s.numIntersection,dithering:x.dithering,shadowMapEnabled:i.shadowMap.enabled&&R.length>0,shadowMapType:i.shadowMap.type,toneMapping:le,decodeVideoTexture:He&&x.map.isVideoTexture===!0&&gt.getTransfer(x.map.colorSpace)===Rt,decodeVideoTextureEmissive:re&&x.emissiveMap.isVideoTexture===!0&&gt.getTransfer(x.emissiveMap.colorSpace)===Rt,premultipliedAlpha:x.premultipliedAlpha,doubleSided:x.side===pn,flipSided:x.side===In,useDepthPacking:x.depthPacking>=0,depthPacking:x.depthPacking||0,index0AttributeName:x.index0AttributeName,extensionClipCullDistance:ae&&x.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(ae&&x.extensions.multiDraw===!0||ye)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:x.customProgramCacheKey()};return ve.vertexUv1s=c.has(1),ve.vertexUv2s=c.has(2),ve.vertexUv3s=c.has(3),c.clear(),ve}function m(x){let E=[];if(x.shaderID?E.push(x.shaderID):(E.push(x.customVertexShaderID),E.push(x.customFragmentShaderID)),x.defines!==void 0)for(let R in x.defines)E.push(R),E.push(x.defines[R]);return x.isRawShaderMaterial===!1&&(p(E,x),b(E,x),E.push(i.outputColorSpace)),E.push(x.customProgramCacheKey),E.join()}function p(x,E){x.push(E.precision),x.push(E.outputColorSpace),x.push(E.envMapMode),x.push(E.envMapCubeUVHeight),x.push(E.mapUv),x.push(E.alphaMapUv),x.push(E.lightMapUv),x.push(E.aoMapUv),x.push(E.bumpMapUv),x.push(E.normalMapUv),x.push(E.displacementMapUv),x.push(E.emissiveMapUv),x.push(E.metalnessMapUv),x.push(E.roughnessMapUv),x.push(E.anisotropyMapUv),x.push(E.clearcoatMapUv),x.push(E.clearcoatNormalMapUv),x.push(E.clearcoatRoughnessMapUv),x.push(E.iridescenceMapUv),x.push(E.iridescenceThicknessMapUv),x.push(E.sheenColorMapUv),x.push(E.sheenRoughnessMapUv),x.push(E.specularMapUv),x.push(E.specularColorMapUv),x.push(E.specularIntensityMapUv),x.push(E.transmissionMapUv),x.push(E.thicknessMapUv),x.push(E.combine),x.push(E.fogExp2),x.push(E.sizeAttenuation),x.push(E.morphTargetsCount),x.push(E.morphAttributeCount),x.push(E.numSunLights),x.push(E.numDirLights),x.push(E.numPointLights),x.push(E.numSpotLights),x.push(E.numSpotLightMaps),x.push(E.numHemiLights),x.push(E.numRectAreaLights),x.push(E.numSunLightShadows),x.push(E.numDirLightShadows),x.push(E.numPointLightShadows),x.push(E.numSpotLightShadows),x.push(E.numSpotLightShadowsWithMaps),x.push(E.numLightProbes),x.push(E.shadowMapType),x.push(E.toneMapping),x.push(E.numClippingPlanes),x.push(E.numClipIntersection),x.push(E.depthPacking)}function b(x,E){a.disableAll(),E.instancing&&a.enable(0),E.instancingColor&&a.enable(1),E.instancingMorph&&a.enable(2),E.matcap&&a.enable(3),E.envMap&&a.enable(4),E.normalMapObjectSpace&&a.enable(5),E.normalMapTangentSpace&&a.enable(6),E.clearcoat&&a.enable(7),E.iridescence&&a.enable(8),E.alphaTest&&a.enable(9),E.vertexColors&&a.enable(10),E.vertexAlphas&&a.enable(11),E.vertexUv1s&&a.enable(12),E.vertexUv2s&&a.enable(13),E.vertexUv3s&&a.enable(14),E.vertexTangents&&a.enable(15),E.anisotropy&&a.enable(16),E.alphaHash&&a.enable(17),E.batching&&a.enable(18),E.dispersion&&a.enable(19),E.retroreflection&&a.enable(24),E.batchingColor&&a.enable(20),E.gradientMap&&a.enable(21),E.packedNormalMap&&a.enable(22),E.vertexNormals&&a.enable(23),x.push(a.mask),a.disableAll(),E.fog&&a.enable(0),E.useFog&&a.enable(1),E.flatShading&&a.enable(2),E.logarithmicDepthBuffer&&a.enable(3),E.reversedDepthBuffer&&a.enable(4),E.skinning&&a.enable(5),E.morphTargets&&a.enable(6),E.morphNormals&&a.enable(7),E.morphColors&&a.enable(8),E.premultipliedAlpha&&a.enable(9),E.shadowMapEnabled&&a.enable(10),E.doubleSided&&a.enable(11),E.flipSided&&a.enable(12),E.useDepthPacking&&a.enable(13),E.dithering&&a.enable(14),E.transmission&&a.enable(15),E.sheen&&a.enable(16),E.opaque&&a.enable(17),E.pointsUvs&&a.enable(18),E.decodeVideoTexture&&a.enable(19),E.decodeVideoTextureEmissive&&a.enable(20),E.alphaToCoverage&&a.enable(21),E.numLightProbeGrids>0&&a.enable(22),E.hasPositionAttribute&&a.enable(23),x.push(a.mask)}function M(x){let E=f[x.type],R;if(E){let F=Fi[E];R=hm.clone(F.uniforms)}else R=x.uniforms;return R}function y(x,E){let R=u.get(E);return R!==void 0?++R.usedTimes:(R=new Lb(i,E,x,r),l.push(R),u.set(E,R)),R}function S(x){if(--x.usedTimes===0){let E=l.indexOf(x);l[E]=l[l.length-1],l.pop(),u.delete(x.cacheKey),x.destroy()}}function _(x){o.remove(x)}function T(){o.dispose()}return{getParameters:v,getProgramCacheKey:m,getUniforms:M,acquireProgram:y,releaseProgram:S,releaseShaderCache:_,programs:l,dispose:T}}function Fb(){let i=new WeakMap;function e(a){return i.has(a)}function t(a){let o=i.get(a);return o===void 0&&(o={},i.set(a,o)),o}function n(a){i.delete(a)}function r(a,o,c){i.get(a)[o]=c}function s(){i=new WeakMap}return{has:e,get:t,remove:n,update:r,dispose:s}}function Ob(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.material.id!==e.material.id?i.material.id-e.material.id:i.materialVariant!==e.materialVariant?i.materialVariant-e.materialVariant:i.z!==e.z?i.z-e.z:i.id-e.id}function Pm(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.z!==e.z?e.z-i.z:i.id-e.id}function Lm(){let i=[],e=0,t=[],n=[],r=[];function s(){e=0,t.length=0,n.length=0,r.length=0}function a(d){let f=0;return d.isInstancedMesh&&(f+=2),d.isSkinnedMesh&&(f+=1),f}function o(d,f,g,v,m,p){let b=i[e];return b===void 0?(b={id:d.id,object:d,geometry:f,material:g,materialVariant:a(d),groupOrder:v,renderOrder:d.renderOrder,z:m,group:p},i[e]=b):(b.id=d.id,b.object=d,b.geometry=f,b.material=g,b.materialVariant=a(d),b.groupOrder=v,b.renderOrder=d.renderOrder,b.z=m,b.group=p),e++,b}function c(d,f,g,v,m,p,b){b.reversedDepth===!0&&(m=-m);let M=o(d,f,g,v,m,p);g.transmission>0?n.push(M):g.transparent===!0?r.push(M):t.push(M)}function l(d,f,g,v,m,p){let b=o(d,f,g,v,m,p);g.transmission>0?n.unshift(b):g.transparent===!0?r.unshift(b):t.unshift(b)}function u(d,f){t.length>1&&t.sort(d||Ob),n.length>1&&n.sort(f||Pm),r.length>1&&r.sort(f||Pm)}function h(){for(let d=e,f=i.length;d<f;d++){let g=i[d];if(g.id===null)break;g.id=null,g.object=null,g.geometry=null,g.material=null,g.group=null}}return{opaque:t,transmissive:n,transparent:r,init:s,push:c,unshift:l,finish:h,sort:u}}function Bb(){let i=new WeakMap;function e(n,r){let s=i.get(n),a;return s===void 0?(a=new Lm,i.set(n,[a])):r>=s.length?(a=new Lm,s.push(a)):a=s[r],a}function t(){i=new WeakMap}return{get:e,dispose:t}}function kb(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new D,color:new nt};break;case"SpotLight":t={position:new D,direction:new D,color:new nt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new D,color:new nt,distance:0,decay:0};break;case"HemisphereLight":t={direction:new D,skyColor:new nt,groundColor:new nt};break;case"RectAreaLight":t={color:new nt,position:new D,halfWidth:new D,halfHeight:new D};break}return i[e.id]=t,t}}}function zb(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new at};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new at};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new at,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[e.id]=t,t}}}var Hb=0;function Vb(i,e){return(e.castShadow?2:0)-(i.castShadow?2:0)+(e.map?1:0)-(i.map?1:0)}function Gb(i){let e=new kb,t=zb(),n={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let l=0;l<9;l++)n.probe.push(new D);let r=new D,s=new Ye,a=new Ye;function o(l){let u=0,h=0,d=0;for(let L=0;L<9;L++)n.probe[L].set(0,0,0);let f=0,g=0,v=0,m=0,p=0,b=0,M=0,y=0,S=0,_=0,T=0,x=0,E=0,R=0;l.sort(Vb);for(let L=0,O=l.length;L<O;L++){let U=l[L],B=U.color,C=U.intensity,N=U.distance,Y=null;if(U.shadow&&U.shadow.map&&(U.shadow.map.texture.format===wr?Y=U.shadow.map.texture:Y=U.shadow.map.depthTexture||U.shadow.map.texture),U.isAmbientLight)u+=B.r*C,h+=B.g*C,d+=B.b*C;else if(U.isLightProbe){for(let P=0;P<9;P++)n.probe[P].addScaledVector(U.sh.coefficients[P],C);R++}else if(U.isSunLight){let P=e.get(U);if(P.color.copy(U.color).multiplyScalar(U.intensity),U.castShadow){let V=U.shadow,k=t.get(U);k.shadowIntensity=V.intensity,k.shadowBias=V.bias,k.shadowNormalBias=V.normalBias,k.shadowRadius=V.radius,k.shadowMapSize.copy(V.mapSize).multiply(V.getFrameExtents()),n.sunShadow[g]=k,n.sunShadowMap[g]=Y;let ie=V.getViewportCount();for(let ce=0;ce<ie;ce++)n.sunShadowMatrix[v+ce]=V.getMatrix(ce),n.sunShadowCascade[v+ce]=V._cascadeData[ce];v+=ie,g++}n.sun[f]=P,f++}else if(U.isDirectionalLight){let P=e.get(U);if(P.color.copy(U.color).multiplyScalar(U.intensity),U.castShadow){let V=U.shadow,k=t.get(U);k.shadowIntensity=V.intensity,k.shadowBias=V.bias,k.shadowNormalBias=V.normalBias,k.shadowRadius=V.radius,k.shadowMapSize=V.mapSize,n.directionalShadow[m]=k,n.directionalShadowMap[m]=Y,n.directionalShadowMatrix[m]=U.shadow.matrix,S++}n.directional[m]=P,m++}else if(U.isSpotLight){let P=e.get(U);P.position.setFromMatrixPosition(U.matrixWorld),P.color.copy(B).multiplyScalar(C),P.distance=N,P.coneCos=Math.cos(U.angle),P.penumbraCos=Math.cos(U.angle*(1-U.penumbra)),P.decay=U.decay,n.spot[b]=P;let V=U.shadow;if(U.map&&(n.spotLightMap[x]=U.map,x++,V.updateMatrices(U),U.castShadow&&E++),n.spotLightMatrix[b]=V.matrix,U.castShadow){let k=t.get(U);k.shadowIntensity=V.intensity,k.shadowBias=V.bias,k.shadowNormalBias=V.normalBias,k.shadowRadius=V.radius,k.shadowMapSize=V.mapSize,n.spotShadow[b]=k,n.spotShadowMap[b]=Y,T++}b++}else if(U.isRectAreaLight){let P=e.get(U);P.color.copy(B).multiplyScalar(C),P.halfWidth.set(U.width*.5,0,0),P.halfHeight.set(0,U.height*.5,0),n.rectArea[M]=P,M++}else if(U.isPointLight){let P=e.get(U);if(P.color.copy(U.color).multiplyScalar(U.intensity),P.distance=U.distance,P.decay=U.decay,U.castShadow){let V=U.shadow,k=t.get(U);k.shadowIntensity=V.intensity,k.shadowBias=V.bias,k.shadowNormalBias=V.normalBias,k.shadowRadius=V.radius,k.shadowMapSize=V.mapSize,k.shadowCameraNear=V.camera.near,k.shadowCameraFar=V.camera.far,n.pointShadow[p]=k,n.pointShadowMap[p]=Y,n.pointShadowMatrix[p]=U.shadow.matrix,_++}n.point[p]=P,p++}else if(U.isHemisphereLight){let P=e.get(U);P.skyColor.copy(U.color).multiplyScalar(C),P.groundColor.copy(U.groundColor).multiplyScalar(C),n.hemi[y]=P,y++}}M>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=Be.LTC_FLOAT_1,n.rectAreaLTC2=Be.LTC_FLOAT_2):(n.rectAreaLTC1=Be.LTC_HALF_1,n.rectAreaLTC2=Be.LTC_HALF_2)),n.ambient[0]=u,n.ambient[1]=h,n.ambient[2]=d;let F=n.hash;(F.sunLength!==f||F.directionalLength!==m||F.pointLength!==p||F.spotLength!==b||F.rectAreaLength!==M||F.hemiLength!==y||F.numSunShadows!==g||F.numDirectionalShadows!==S||F.numPointShadows!==_||F.numSpotShadows!==T||F.numSpotMaps!==x||F.numLightProbes!==R)&&(n.sun.length=f,n.directional.length=m,n.spot.length=b,n.rectArea.length=M,n.point.length=p,n.hemi.length=y,n.sunShadow.length=g,n.sunShadowMap.length=g,n.sunShadowMatrix.length=v,n.sunShadowCascade.length=v,n.directionalShadow.length=S,n.directionalShadowMap.length=S,n.directionalShadowMatrix.length=S,n.pointShadow.length=_,n.pointShadowMap.length=_,n.pointShadowMatrix.length=_,n.spotShadow.length=T,n.spotShadowMap.length=T,n.spotLightMatrix.length=T+x-E,n.spotLightMap.length=x,n.numSpotLightShadowsWithMaps=E,n.numLightProbes=R,F.sunLength=f,F.directionalLength=m,F.pointLength=p,F.spotLength=b,F.rectAreaLength=M,F.hemiLength=y,F.numSunShadows=g,F.numDirectionalShadows=S,F.numPointShadows=_,F.numSpotShadows=T,F.numSpotMaps=x,F.numLightProbes=R,n.version=Hb++)}function c(l,u){let h=0,d=0,f=0,g=0,v=0,m=0,p=u.matrixWorldInverse;for(let b=0,M=l.length;b<M;b++){let y=l[b];if(y.isSunLight){let S=n.sun[h];S.direction.setFromMatrixPosition(y.matrixWorld),S.direction.transformDirection(p),h++}else if(y.isDirectionalLight){let S=n.directional[d];S.direction.setFromMatrixPosition(y.matrixWorld),r.setFromMatrixPosition(y.target.matrixWorld),S.direction.sub(r),S.direction.transformDirection(p),d++}else if(y.isSpotLight){let S=n.spot[g];S.position.setFromMatrixPosition(y.matrixWorld),S.position.applyMatrix4(p),S.direction.setFromMatrixPosition(y.matrixWorld),r.setFromMatrixPosition(y.target.matrixWorld),S.direction.sub(r),S.direction.transformDirection(p),g++}else if(y.isRectAreaLight){let S=n.rectArea[v];S.position.setFromMatrixPosition(y.matrixWorld),S.position.applyMatrix4(p),a.identity(),s.copy(y.matrixWorld),s.premultiply(p),a.extractRotation(s),S.halfWidth.set(y.width*.5,0,0),S.halfHeight.set(0,y.height*.5,0),S.halfWidth.applyMatrix4(a),S.halfHeight.applyMatrix4(a),v++}else if(y.isPointLight){let S=n.point[f];S.position.setFromMatrixPosition(y.matrixWorld),S.position.applyMatrix4(p),f++}else if(y.isHemisphereLight){let S=n.hemi[m];S.direction.setFromMatrixPosition(y.matrixWorld),S.direction.transformDirection(p),m++}}}return{setup:o,setupView:c,state:n}}function Nm(i){let e=new Gb(i),t=[],n=[],r=[];function s(d){h.camera=d,t.length=0,n.length=0,r.length=0}function a(d){t.push(d)}function o(d){n.push(d)}function c(d){r.push(d)}function l(){e.setup(t)}function u(d){e.setupView(t,d)}let h={lightsArray:t,shadowsArray:n,lightProbeGridArray:r,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:s,state:h,setupLights:l,setupLightsView:u,pushLight:a,pushShadow:o,pushLightProbeGrid:c}}function Wb(i){let e=new WeakMap;function t(r,s=0){let a=e.get(r),o;return a===void 0?(o=new Nm(i),e.set(r,[o])):s>=a.length?(o=new Nm(i),a.push(o)):o=a[s],o}function n(){e=new WeakMap}return{get:t,dispose:n}}var Xb=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,qb=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,Yb=[new D(1,0,0),new D(-1,0,0),new D(0,1,0),new D(0,-1,0),new D(0,0,1),new D(0,0,-1)],Zb=[new D(0,-1,0),new D(0,-1,0),new D(0,0,1),new D(0,0,-1),new D(0,-1,0),new D(0,-1,0)],Um=new Ye,uo=new D,Wh=new D;function Kb(i,e,t){let n=new Ws,r=new at,s=new at,a=new Pt,o=new Tl,c=new Al,l={},u=t.maxTextureSize,h={[Dn]:In,[In]:Dn,[pn]:pn},d=new fn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new at},radius:{value:4}},vertexShader:Xb,fragmentShader:qb}),f=d.clone();f.defines.HORIZONTAL_PASS=1;let g=new un;g.setAttribute("position",new Xt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let v=new kt(g,d),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Qa;let p=this.type;this.render=function(_,T,x){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||_.length===0)return;this.type===Bl&&(st("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=Qa);let E=i.getRenderTarget(),R=i.getActiveCubeFace(),F=i.getActiveMipmapLevel(),L=i.state;L.setBlending(Ui),L.buffers.depth.getReversed()===!0?L.buffers.color.setClear(0,0,0,0):L.buffers.color.setClear(1,1,1,1),L.buffers.depth.setTest(!0),L.setScissorTest(!1);let O=p!==this.type;O&&T.traverse(function(U){U.material&&(Array.isArray(U.material)?U.material.forEach(B=>B.needsUpdate=!0):U.material.needsUpdate=!0)});for(let U=0,B=_.length;U<B;U++){let C=_[U],N=C.shadow;if(N===void 0){st("WebGLShadowMap:",C,"has no shadow.");continue}if(N.autoUpdate===!1&&N.needsUpdate===!1)continue;r.copy(N.mapSize);let Y=N.getFrameExtents();r.multiply(Y),s.copy(N.mapSize),(r.x>u||r.y>u)&&(r.x>u&&(s.x=Math.floor(u/Y.x),r.x=s.x*Y.x,N.mapSize.x=s.x),r.y>u&&(s.y=Math.floor(u/Y.y),r.y=s.y*Y.y,N.mapSize.y=s.y));let P=i.state.buffers.depth.getReversed();if(N.camera._reversedDepth=P,N.map===null||O===!0){if(N.map!==null&&(N.map.depthTexture!==null&&(N.map.depthTexture.dispose(),N.map.depthTexture=null),N.map.dispose()),this.type===js){if(C.isPointLight){st("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}N.map=new cn(r.x,r.y,{format:wr,type:qn,minFilter:Bt,magFilter:Bt,generateMipmaps:!1}),N.map.texture.name=C.name+".shadowMap",N.map.depthTexture=new br(r.x,r.y,Xn),N.map.depthTexture.name=C.name+".shadowMapDepth",N.map.depthTexture.format=Ai,N.map.depthTexture.compareFunction=null,N.map.depthTexture.minFilter=$t,N.map.depthTexture.magFilter=$t}else C.isPointLight?(N.map=new Ic(r.x),N.map.depthTexture=new wl(r.x,mi)):(N.map=new cn(r.x,r.y),N.map.depthTexture=new br(r.x,r.y,mi)),N.map.depthTexture.name=C.name+".shadowMap",N.map.depthTexture.format=Ai,this.type===Qa?(N.map.depthTexture.compareFunction=P?Ac:Tc,N.map.depthTexture.minFilter=Bt,N.map.depthTexture.magFilter=Bt):(N.map.depthTexture.compareFunction=null,N.map.depthTexture.minFilter=$t,N.map.depthTexture.magFilter=$t);N.camera.updateProjectionMatrix()}N.map.isWebGLCubeRenderTarget!==!0&&(N.map.width!==r.x||N.map.height!==r.y)&&N.map.setSize(r.x,r.y);let V=N.map.isWebGLCubeRenderTarget?6:N.getViewportCount();C.isPointLight!==!0&&N.updateMatrices(C,x);for(let k=0;k<V;k++){let ie=N.getCamera(k);if(C.isPointLight){let ce=N.camera,de=N.matrix,G=C.distance||ce.far;G!==ce.far&&(ce.far=G,ce.updateProjectionMatrix()),uo.setFromMatrixPosition(C.matrixWorld),ce.position.copy(uo),Wh.copy(ce.position),Wh.add(Yb[k]),ce.up.copy(Zb[k]),ce.lookAt(Wh),ce.updateMatrixWorld(),de.makeTranslation(-uo.x,-uo.y,-uo.z),Um.multiplyMatrices(ce.projectionMatrix,ce.matrixWorldInverse),N._frustum.setFromProjectionMatrix(Um,ce.coordinateSystem,ce.reversedDepth)}if(N.map.isWebGLCubeRenderTarget)i.setRenderTarget(N.map,k),i.clear();else{k===0&&(i.setRenderTarget(N.map),i.clear());let ce=N.getViewport(k);a.set(s.x*ce.x,s.y*ce.y,s.x*ce.z,s.y*ce.w),L.viewport(a)}n=N.getFrustum(k),y(T,x,ie,C,this.type)}N.isPointLightShadow!==!0&&this.type===js&&b(N,x),N.needsUpdate=!1}p=this.type,m.needsUpdate=!1,i.setRenderTarget(E,R,F)};function b(_,T){let x=e.update(v);d.defines.VSM_SAMPLES!==_.blurSamples&&(d.defines.VSM_SAMPLES=_.blurSamples,f.defines.VSM_SAMPLES=_.blurSamples,d.needsUpdate=!0,f.needsUpdate=!0),_.mapPass===null?_.mapPass=new cn(r.x,r.y,{format:wr,type:qn}):(_.mapPass.width!==_.map.width||_.mapPass.height!==_.map.height)&&_.mapPass.setSize(_.map.width,_.map.height),d.uniforms.shadow_pass.value=_.map.depthTexture,d.uniforms.resolution.value.set(_.map.width,_.map.height),d.uniforms.radius.value=_.radius,i.setRenderTarget(_.mapPass),i.clear(),i.renderBufferDirect(T,null,x,d,v,null),f.uniforms.shadow_pass.value=_.mapPass.texture,f.uniforms.resolution.value.set(_.map.width,_.map.height),f.uniforms.radius.value=_.radius,i.setRenderTarget(_.map),i.clear(),i.renderBufferDirect(T,null,x,f,v,null)}function M(_,T,x,E){let R=null,F=x.isPointLight===!0?_.customDistanceMaterial:_.customDepthMaterial;if(F!==void 0)R=F;else if(R=x.isPointLight===!0?c:o,i.localClippingEnabled&&T.clipShadows===!0&&Array.isArray(T.clippingPlanes)&&T.clippingPlanes.length!==0||T.displacementMap&&T.displacementScale!==0||T.alphaMap&&T.alphaTest>0||T.map&&T.alphaTest>0||T.alphaToCoverage===!0){let L=R.uuid,O=T.uuid,U=l[L];U===void 0&&(U={},l[L]=U);let B=U[O];B===void 0&&(B=R.clone(),U[O]=B,T.addEventListener("dispose",S)),R=B}if(R.visible=T.visible,R.wireframe=T.wireframe,E===js?R.side=T.shadowSide!==null?T.shadowSide:T.side:R.side=T.shadowSide!==null?T.shadowSide:h[T.side],R.alphaMap=T.alphaMap,R.alphaTest=T.alphaToCoverage===!0?.5:T.alphaTest,R.map=T.map,R.clipShadows=T.clipShadows,R.clippingPlanes=T.clippingPlanes,R.clipIntersection=T.clipIntersection,R.displacementMap=T.displacementMap,R.displacementScale=T.displacementScale,R.displacementBias=T.displacementBias,R.wireframeLinewidth=T.wireframeLinewidth,R.linewidth=T.linewidth,x.isPointLight===!0&&R.isMeshDistanceMaterial===!0){let L=i.properties.get(R);L.light=x}return R}function y(_,T,x,E,R){if(_.visible===!1)return;if(_.layers.test(T.layers)&&(_.isMesh||_.isLine||_.isPoints)&&(_.castShadow||_.receiveShadow&&R===js)&&(!_.frustumCulled||_.intersectsFrustum(n))){_.modelViewMatrix.multiplyMatrices(x.matrixWorldInverse,_.matrixWorld);let O=e.update(_),U=_.material;if(Array.isArray(U)){let B=O.groups;for(let C=0,N=B.length;C<N;C++){let Y=B[C],P=U[Y.materialIndex];if(P&&P.visible){let V=M(_,P,E,R);_.onBeforeShadow(i,_,T,x,O,V,Y),i.renderBufferDirect(x,null,O,V,_,Y),_.onAfterShadow(i,_,T,x,O,V,Y)}}}else if(U.visible){let B=M(_,U,E,R);_.onBeforeShadow(i,_,T,x,O,B,null),i.renderBufferDirect(x,null,O,B,_,null),_.onAfterShadow(i,_,T,x,O,B,null)}}let L=_.children;for(let O=0,U=L.length;O<U;O++)y(L[O],T,x,E,R)}function S(_){_.target.removeEventListener("dispose",S);for(let x in l){let E=l[x],R=_.target.uuid;R in E&&(E[R].dispose(),delete E[R])}}}function $b(i,e){function t(){let q=!1,Le=new Pt,pe=null,Ne=new Pt(0,0,0,0);return{setMask:function(Ie){pe!==Ie&&!q&&(i.colorMask(Ie,Ie,Ie,Ie),pe=Ie)},setLocked:function(Ie){q=Ie},setClear:function(Ie,ae,le,ve,ze){ze===!0&&(Ie*=ve,ae*=ve,le*=ve),Le.set(Ie,ae,le,ve),Ne.equals(Le)===!1&&(i.clearColor(Ie,ae,le,ve),Ne.copy(Le))},reset:function(){q=!1,pe=null,Ne.set(-1,0,0,0)}}}function n(){let q=!1,Le=!1,pe=null,Ne=null,Ie=null;return{setReversed:function(ae){if(Le!==ae){let le=e.get("EXT_clip_control");ae?le.clipControlEXT(le.LOWER_LEFT_EXT,le.ZERO_TO_ONE_EXT):le.clipControlEXT(le.LOWER_LEFT_EXT,le.NEGATIVE_ONE_TO_ONE_EXT),Le=ae;let ve=Ie;Ie=null,this.setClear(ve)}},getReversed:function(){return Le},setTest:function(ae){ae?Z(i.DEPTH_TEST):be(i.DEPTH_TEST)},setMask:function(ae){pe!==ae&&!q&&(i.depthMask(ae),pe=ae)},setFunc:function(ae){if(Le&&(ae=cm[ae]),Ne!==ae){switch(ae){case dl:i.depthFunc(i.NEVER);break;case fl:i.depthFunc(i.ALWAYS);break;case pl:i.depthFunc(i.LESS);break;case Ls:i.depthFunc(i.LEQUAL);break;case ml:i.depthFunc(i.EQUAL);break;case gl:i.depthFunc(i.GEQUAL);break;case xl:i.depthFunc(i.GREATER);break;case yl:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}Ne=ae}},setLocked:function(ae){q=ae},setClear:function(ae){Ie!==ae&&(Ie=ae,Le&&(ae=1-ae),i.clearDepth(ae))},reset:function(){q=!1,pe=null,Ne=null,Ie=null,Le=!1}}}function r(){let q=!1,Le=null,pe=null,Ne=null,Ie=null,ae=null,le=null,ve=null,ze=null;return{setTest:function(ke){q||(ke?Z(i.STENCIL_TEST):be(i.STENCIL_TEST))},setMask:function(ke){Le!==ke&&!q&&(i.stencilMask(ke),Le=ke)},setFunc:function(ke,xt,Ct){(pe!==ke||Ne!==xt||Ie!==Ct)&&(i.stencilFunc(ke,xt,Ct),pe=ke,Ne=xt,Ie=Ct)},setOp:function(ke,xt,Ct){(ae!==ke||le!==xt||ve!==Ct)&&(i.stencilOp(ke,xt,Ct),ae=ke,le=xt,ve=Ct)},setLocked:function(ke){q=ke},setClear:function(ke){ze!==ke&&(i.clearStencil(ke),ze=ke)},reset:function(){q=!1,Le=null,pe=null,Ne=null,Ie=null,ae=null,le=null,ve=null,ze=null}}}let s=new t,a=new n,o=new r,c=new WeakMap,l=new WeakMap,u={},h={},d={},f=new WeakMap,g=[],v=null,m=!1,p=null,b=null,M=null,y=null,S=null,_=null,T=null,x=new nt(0,0,0),E=0,R=!1,F=null,L=null,O=null,U=null,B=null,C=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS),N=!1,Y=0,P=i.getParameter(i.VERSION);P.indexOf("WebGL")!==-1?(Y=parseFloat(/^WebGL (\d)/.exec(P)[1]),N=Y>=1):P.indexOf("OpenGL ES")!==-1&&(Y=parseFloat(/^OpenGL ES (\d)/.exec(P)[1]),N=Y>=2);let V=null,k={},ie=i.getParameter(i.SCISSOR_BOX),ce=i.getParameter(i.VIEWPORT),de=new Pt().fromArray(ie),G=new Pt().fromArray(ce);function ue(q,Le,pe,Ne){let Ie=new Uint8Array(4),ae=i.createTexture();i.bindTexture(q,ae),i.texParameteri(q,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(q,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let le=0;le<pe;le++)q===i.TEXTURE_3D||q===i.TEXTURE_2D_ARRAY?i.texImage3D(Le,0,i.RGBA,1,1,Ne,0,i.RGBA,i.UNSIGNED_BYTE,Ie):i.texImage2D(Le+le,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,Ie);return ae}let z={};z[i.TEXTURE_2D]=ue(i.TEXTURE_2D,i.TEXTURE_2D,1),z[i.TEXTURE_CUBE_MAP]=ue(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),z[i.TEXTURE_2D_ARRAY]=ue(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),z[i.TEXTURE_3D]=ue(i.TEXTURE_3D,i.TEXTURE_3D,1,1),s.setClear(0,0,0,1),a.setClear(1),o.setClear(0),Z(i.DEPTH_TEST),a.setFunc(Ls),Te(!1),$(sh),Z(i.CULL_FACE),Ce(Ui);function Z(q){u[q]!==!0&&(i.enable(q),u[q]=!0)}function be(q){u[q]!==!1&&(i.disable(q),u[q]=!1)}function Pe(q,Le){return d[q]!==Le?(i.bindFramebuffer(q,Le),d[q]=Le,q===i.DRAW_FRAMEBUFFER&&(d[i.FRAMEBUFFER]=Le),q===i.FRAMEBUFFER&&(d[i.DRAW_FRAMEBUFFER]=Le),!0):!1}function ye(q,Le){let pe=g,Ne=!1;if(q){pe=f.get(Le),pe===void 0&&(pe=[],f.set(Le,pe));let Ie=q.textures;if(pe.length!==Ie.length||pe[0]!==i.COLOR_ATTACHMENT0){for(let ae=0,le=Ie.length;ae<le;ae++)pe[ae]=i.COLOR_ATTACHMENT0+ae;pe.length=Ie.length,Ne=!0}}else pe[0]!==i.BACK&&(pe[0]=i.BACK,Ne=!0);Ne&&i.drawBuffers(pe)}function He(q){return v!==q?(i.useProgram(q),v=q,!0):!1}let ut={[Xr]:i.FUNC_ADD,[Ip]:i.FUNC_SUBTRACT,[Pp]:i.FUNC_REVERSE_SUBTRACT};ut[Lp]=i.MIN,ut[Np]=i.MAX;let Me={[Up]:i.ZERO,[Dp]:i.ONE,[Fp]:i.SRC_COLOR,[ch]:i.SRC_ALPHA,[Vp]:i.SRC_ALPHA_SATURATE,[zp]:i.DST_COLOR,[Bp]:i.DST_ALPHA,[Op]:i.ONE_MINUS_SRC_COLOR,[uh]:i.ONE_MINUS_SRC_ALPHA,[Hp]:i.ONE_MINUS_DST_COLOR,[kp]:i.ONE_MINUS_DST_ALPHA,[Gp]:i.CONSTANT_COLOR,[Wp]:i.ONE_MINUS_CONSTANT_COLOR,[Xp]:i.CONSTANT_ALPHA,[qp]:i.ONE_MINUS_CONSTANT_ALPHA};function Ce(q,Le,pe,Ne,Ie,ae,le,ve,ze,ke){if(q===Ui){m===!0&&(be(i.BLEND),m=!1);return}if(m===!1&&(Z(i.BLEND),m=!0),q!==Cp){if(q!==p||ke!==R){if((b!==Xr||S!==Xr)&&(i.blendEquation(i.FUNC_ADD),b=Xr,S=Xr),ke)switch(q){case Js:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case ah:i.blendFunc(i.ONE,i.ONE);break;case oh:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case lh:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:lt("WebGLState: Invalid blending: ",q);break}else switch(q){case Js:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case ah:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case oh:lt("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case lh:lt("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:lt("WebGLState: Invalid blending: ",q);break}M=null,y=null,_=null,T=null,x.set(0,0,0),E=0,p=q,R=ke}return}Ie=Ie||Le,ae=ae||pe,le=le||Ne,(Le!==b||Ie!==S)&&(i.blendEquationSeparate(ut[Le],ut[Ie]),b=Le,S=Ie),(pe!==M||Ne!==y||ae!==_||le!==T)&&(i.blendFuncSeparate(Me[pe],Me[Ne],Me[ae],Me[le]),M=pe,y=Ne,_=ae,T=le),(ve.equals(x)===!1||ze!==E)&&(i.blendColor(ve.r,ve.g,ve.b,ze),x.copy(ve),E=ze),p=q,R=!1}function Ze(q,Le){q.side===pn?be(i.CULL_FACE):Z(i.CULL_FACE);let pe=q.side===In;Le&&(pe=!pe),Te(pe),q.blending===Js&&q.transparent===!1?Ce(Ui):Ce(q.blending,q.blendEquation,q.blendSrc,q.blendDst,q.blendEquationAlpha,q.blendSrcAlpha,q.blendDstAlpha,q.blendColor,q.blendAlpha,q.premultipliedAlpha),a.setFunc(q.depthFunc),a.setTest(q.depthTest),a.setMask(q.depthWrite),s.setMask(q.colorWrite);let Ne=q.stencilWrite;o.setTest(Ne),Ne&&(o.setMask(q.stencilWriteMask),o.setFunc(q.stencilFunc,q.stencilRef,q.stencilFuncMask),o.setOp(q.stencilFail,q.stencilZFail,q.stencilZPass)),re(q.polygonOffset,q.polygonOffsetFactor,q.polygonOffsetUnits),q.alphaToCoverage===!0?Z(i.SAMPLE_ALPHA_TO_COVERAGE):be(i.SAMPLE_ALPHA_TO_COVERAGE)}function Te(q){F!==q&&(q?i.frontFace(i.CW):i.frontFace(i.CCW),F=q)}function $(q){q!==Ap?(Z(i.CULL_FACE),q!==L&&(q===sh?i.cullFace(i.BACK):q===Rp?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):be(i.CULL_FACE),L=q}function J(q){q!==O&&(N&&i.lineWidth(q),O=q)}function re(q,Le,pe){q?(Z(i.POLYGON_OFFSET_FILL),(U!==Le||B!==pe)&&(U=Le,B=pe,a.getReversed()&&(Le=-Le),i.polygonOffset(Le,pe))):be(i.POLYGON_OFFSET_FILL)}function me(q){q?Z(i.SCISSOR_TEST):be(i.SCISSOR_TEST)}function _e(q){q===void 0&&(q=i.TEXTURE0+C-1),V!==q&&(i.activeTexture(q),V=q)}function H(q,Le,pe){pe===void 0&&(V===null?pe=i.TEXTURE0+C-1:pe=V);let Ne=k[pe];Ne===void 0&&(Ne={type:void 0,texture:void 0},k[pe]=Ne),(Ne.type!==q||Ne.texture!==Le)&&(V!==pe&&(i.activeTexture(pe),V=pe),i.bindTexture(q,Le||z[q]),Ne.type=q,Ne.texture=Le)}function tt(){let q=k[V];q!==void 0&&q.type!==void 0&&(i.bindTexture(q.type,null),q.type=void 0,q.texture=void 0)}function Xe(){try{i.compressedTexImage2D(...arguments)}catch(q){lt("WebGLState:",q)}}function I(){try{i.compressedTexImage3D(...arguments)}catch(q){lt("WebGLState:",q)}}function w(){try{i.texSubImage2D(...arguments)}catch(q){lt("WebGLState:",q)}}function W(){try{i.texSubImage3D(...arguments)}catch(q){lt("WebGLState:",q)}}function j(){try{i.compressedTexSubImage2D(...arguments)}catch(q){lt("WebGLState:",q)}}function se(){try{i.compressedTexSubImage3D(...arguments)}catch(q){lt("WebGLState:",q)}}function he(){try{i.texStorage2D(...arguments)}catch(q){lt("WebGLState:",q)}}function fe(){try{i.texStorage3D(...arguments)}catch(q){lt("WebGLState:",q)}}function Q(){try{i.texImage2D(...arguments)}catch(q){lt("WebGLState:",q)}}function ee(){try{i.texImage3D(...arguments)}catch(q){lt("WebGLState:",q)}}function xe(q){return h[q]!==void 0?h[q]:i.getParameter(q)}function Ae(q,Le){h[q]!==Le&&(i.pixelStorei(q,Le),h[q]=Le)}function Ee(q){de.equals(q)===!1&&(i.scissor(q.x,q.y,q.z,q.w),de.copy(q))}function Re(q){G.equals(q)===!1&&(i.viewport(q.x,q.y,q.z,q.w),G.copy(q))}function je(q,Le){let pe=l.get(Le);pe===void 0&&(pe=new WeakMap,l.set(Le,pe));let Ne=pe.get(q);Ne===void 0&&(Ne=i.getUniformBlockIndex(Le,q.name),pe.set(q,Ne))}function it(q,Le){let Ne=l.get(Le).get(q);c.get(Le)!==Ne&&(i.uniformBlockBinding(Le,Ne,q.__bindingPointIndex),c.set(Le,Ne))}function ct(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),a.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),i.pixelStorei(i.PACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,!1),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,i.BROWSER_DEFAULT_WEBGL),i.pixelStorei(i.PACK_ROW_LENGTH,0),i.pixelStorei(i.PACK_SKIP_PIXELS,0),i.pixelStorei(i.PACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_ROW_LENGTH,0),i.pixelStorei(i.UNPACK_IMAGE_HEIGHT,0),i.pixelStorei(i.UNPACK_SKIP_PIXELS,0),i.pixelStorei(i.UNPACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_SKIP_IMAGES,0),u={},h={},V=null,k={},d={},f=new WeakMap,g=[],v=null,m=!1,p=null,b=null,M=null,y=null,S=null,_=null,T=null,x=new nt(0,0,0),E=0,R=!1,F=null,L=null,O=null,U=null,B=null,de.set(0,0,i.canvas.width,i.canvas.height),G.set(0,0,i.canvas.width,i.canvas.height),s.reset(),a.reset(),o.reset()}return{buffers:{color:s,depth:a,stencil:o},enable:Z,disable:be,bindFramebuffer:Pe,drawBuffers:ye,useProgram:He,setBlending:Ce,setMaterial:Ze,setFlipSided:Te,setCullFace:$,setLineWidth:J,setPolygonOffset:re,setScissorTest:me,activeTexture:_e,bindTexture:H,unbindTexture:tt,compressedTexImage2D:Xe,compressedTexImage3D:I,texImage2D:Q,texImage3D:ee,pixelStorei:Ae,getParameter:xe,updateUBOMapping:je,uniformBlockBinding:it,texStorage2D:he,texStorage3D:fe,texSubImage2D:w,texSubImage3D:W,compressedTexSubImage2D:j,compressedTexSubImage3D:se,scissor:Ee,viewport:Re,reset:ct}}function jb(i,e,t,n,r,s,a){let o=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),l=new at,u=new WeakMap,h=new Set,d,f=new WeakMap,g=!1;try{g=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function v(I,w){return g?new OffscreenCanvas(I,w):Ds("canvas")}function m(I,w,W){let j=1,se=Xe(I);if((se.width>W||se.height>W)&&(j=W/Math.max(se.width,se.height)),j<1)if(typeof HTMLImageElement<"u"&&I instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&I instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&I instanceof ImageBitmap||typeof VideoFrame<"u"&&I instanceof VideoFrame){let he=Math.floor(j*se.width),fe=Math.floor(j*se.height);d===void 0&&(d=v(he,fe));let Q=w?v(he,fe):d;return Q.width=he,Q.height=fe,Q.getContext("2d").drawImage(I,0,0,he,fe),st("WebGLRenderer: Texture has been resized from ("+se.width+"x"+se.height+") to ("+he+"x"+fe+")."),Q}else return"data"in I&&st("WebGLRenderer: Image in DataTexture is too big ("+se.width+"x"+se.height+")."),I;return I}function p(I){return I.generateMipmaps}function b(I){i.generateMipmap(I)}function M(I){return I.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:I.isWebGL3DRenderTarget?i.TEXTURE_3D:I.isWebGLArrayRenderTarget||I.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function y(I,w,W,j,se,he=!1){if(I!==null){if(i[I]!==void 0)return i[I];st("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+I+"'")}let fe;j&&(fe=e.get("EXT_texture_norm16"),fe||st("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let Q=w;if(w===i.RED&&(W===i.FLOAT&&(Q=i.R32F),W===i.HALF_FLOAT&&(Q=i.R16F),W===i.UNSIGNED_BYTE&&(Q=i.R8),W===i.UNSIGNED_SHORT&&fe&&(Q=fe.R16_EXT),W===i.SHORT&&fe&&(Q=fe.R16_SNORM_EXT)),w===i.RED_INTEGER&&(W===i.UNSIGNED_BYTE&&(Q=i.R8UI),W===i.UNSIGNED_SHORT&&(Q=i.R16UI),W===i.UNSIGNED_INT&&(Q=i.R32UI),W===i.BYTE&&(Q=i.R8I),W===i.SHORT&&(Q=i.R16I),W===i.INT&&(Q=i.R32I)),w===i.RG&&(W===i.FLOAT&&(Q=i.RG32F),W===i.HALF_FLOAT&&(Q=i.RG16F),W===i.UNSIGNED_BYTE&&(Q=i.RG8),W===i.UNSIGNED_SHORT&&fe&&(Q=fe.RG16_EXT),W===i.SHORT&&fe&&(Q=fe.RG16_SNORM_EXT)),w===i.RG_INTEGER&&(W===i.UNSIGNED_BYTE&&(Q=i.RG8UI),W===i.UNSIGNED_SHORT&&(Q=i.RG16UI),W===i.UNSIGNED_INT&&(Q=i.RG32UI),W===i.BYTE&&(Q=i.RG8I),W===i.SHORT&&(Q=i.RG16I),W===i.INT&&(Q=i.RG32I)),w===i.RGB_INTEGER&&(W===i.UNSIGNED_BYTE&&(Q=i.RGB8UI),W===i.UNSIGNED_SHORT&&(Q=i.RGB16UI),W===i.UNSIGNED_INT&&(Q=i.RGB32UI),W===i.BYTE&&(Q=i.RGB8I),W===i.SHORT&&(Q=i.RGB16I),W===i.INT&&(Q=i.RGB32I)),w===i.RGBA_INTEGER&&(W===i.UNSIGNED_BYTE&&(Q=i.RGBA8UI),W===i.UNSIGNED_SHORT&&(Q=i.RGBA16UI),W===i.UNSIGNED_INT&&(Q=i.RGBA32UI),W===i.BYTE&&(Q=i.RGBA8I),W===i.SHORT&&(Q=i.RGBA16I),W===i.INT&&(Q=i.RGBA32I)),w===i.RGB&&(W===i.UNSIGNED_SHORT&&fe&&(Q=fe.RGB16_EXT),W===i.SHORT&&fe&&(Q=fe.RGB16_SNORM_EXT),W===i.UNSIGNED_INT_5_9_9_9_REV&&(Q=i.RGB9_E5),W===i.UNSIGNED_INT_10F_11F_11F_REV&&(Q=i.R11F_G11F_B10F)),w===i.RGBA){let ee=he?Na:gt.getTransfer(se);W===i.FLOAT&&(Q=i.RGBA32F),W===i.HALF_FLOAT&&(Q=i.RGBA16F),W===i.UNSIGNED_BYTE&&(Q=ee===Rt?i.SRGB8_ALPHA8:i.RGBA8),W===i.UNSIGNED_SHORT&&fe&&(Q=fe.RGBA16_EXT),W===i.SHORT&&fe&&(Q=fe.RGBA16_SNORM_EXT),W===i.UNSIGNED_SHORT_4_4_4_4&&(Q=i.RGBA4),W===i.UNSIGNED_SHORT_5_5_5_1&&(Q=i.RGB5_A1)}return(Q===i.R16F||Q===i.R32F||Q===i.RG16F||Q===i.RG32F||Q===i.RGBA16F||Q===i.RGBA32F)&&e.get("EXT_color_buffer_float"),Q}function S(I,w){let W;return I?w===null||w===mi||w===ta?W=i.DEPTH24_STENCIL8:w===Xn?W=i.DEPTH32F_STENCIL8:w===ea&&(W=i.DEPTH24_STENCIL8,st("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):w===null||w===mi||w===ta?W=i.DEPTH_COMPONENT24:w===Xn?W=i.DEPTH_COMPONENT32F:w===ea&&(W=i.DEPTH_COMPONENT16),W}function _(I,w){return p(I)===!0||I.isFramebufferTexture&&I.minFilter!==$t&&I.minFilter!==Bt?Math.log2(Math.max(w.width,w.height))+1:I.mipmaps!==void 0&&I.mipmaps.length>0?I.mipmaps.length:I.isCompressedTexture&&Array.isArray(I.image)?w.mipmaps.length:1}function T(I){let w=I.target;w.removeEventListener("dispose",T),E(w),w.isVideoTexture&&u.delete(w),w.isHTMLTexture&&h.delete(w)}function x(I){let w=I.target;w.removeEventListener("dispose",x),F(w)}function E(I){let w=n.get(I);if(w.__webglInit===void 0)return;let W=I.source,j=f.get(W);if(j){let se=j[w.__cacheKey];se.usedTimes--,se.usedTimes===0&&R(I),Object.keys(j).length===0&&f.delete(W)}n.remove(I)}function R(I){let w=n.get(I);i.deleteTexture(w.__webglTexture);let W=I.source,j=f.get(W);delete j[w.__cacheKey],a.memory.textures--}function F(I){let w=n.get(I);if(I.depthTexture&&(I.depthTexture.dispose(),n.remove(I.depthTexture)),I.isWebGLCubeRenderTarget)for(let j=0;j<6;j++){if(Array.isArray(w.__webglFramebuffer[j]))for(let se=0;se<w.__webglFramebuffer[j].length;se++)i.deleteFramebuffer(w.__webglFramebuffer[j][se]);else i.deleteFramebuffer(w.__webglFramebuffer[j]);w.__webglDepthbuffer&&i.deleteRenderbuffer(w.__webglDepthbuffer[j])}else{if(Array.isArray(w.__webglFramebuffer))for(let j=0;j<w.__webglFramebuffer.length;j++)i.deleteFramebuffer(w.__webglFramebuffer[j]);else i.deleteFramebuffer(w.__webglFramebuffer);if(w.__webglDepthbuffer&&i.deleteRenderbuffer(w.__webglDepthbuffer),w.__webglMultisampledFramebuffer&&i.deleteFramebuffer(w.__webglMultisampledFramebuffer),w.__webglColorRenderbuffer)for(let j=0;j<w.__webglColorRenderbuffer.length;j++)w.__webglColorRenderbuffer[j]&&i.deleteRenderbuffer(w.__webglColorRenderbuffer[j]);w.__webglDepthRenderbuffer&&i.deleteRenderbuffer(w.__webglDepthRenderbuffer)}let W=I.textures;for(let j=0,se=W.length;j<se;j++){let he=n.get(W[j]);he.__webglTexture&&(i.deleteTexture(he.__webglTexture),a.memory.textures--),n.remove(W[j])}n.remove(I)}let L=0;function O(){L=0}function U(){return L}function B(I){L=I}function C(){let I=L;return I>=r.maxTextures&&st("WebGLTextures: Trying to use "+(I+1)+" texture units while this GPU supports only "+r.maxTextures),L+=1,I}function N(I){let w=[];return w.push(I.wrapS),w.push(I.wrapT),w.push(I.wrapR||0),w.push(I.magFilter),w.push(I.minFilter),w.push(I.anisotropy),w.push(I.internalFormat),w.push(I.format),w.push(I.type),w.push(I.generateMipmaps),w.push(I.premultiplyAlpha),w.push(I.flipY),w.push(I.unpackAlignment),w.push(I.colorSpace),w.join()}function Y(I,w){let W=n.get(I);if(I.isVideoTexture&&H(I),I.isRenderTargetTexture===!1&&I.isExternalTexture!==!0&&I.version>0&&W.__version!==I.version){let j=I.image;if(j===null)st("WebGLRenderer: Texture marked for update but no image data found.");else if(j.complete===!1)st("WebGLRenderer: Texture marked for update but image is incomplete");else{be(W,I,w);return}}else I.isExternalTexture&&(W.__webglTexture=I.sourceTexture?I.sourceTexture:null);t.bindTexture(i.TEXTURE_2D,W.__webglTexture,i.TEXTURE0+w)}function P(I,w){let W=n.get(I);if(I.isRenderTargetTexture===!1&&I.version>0&&W.__version!==I.version){be(W,I,w);return}else I.isExternalTexture&&(W.__webglTexture=I.sourceTexture?I.sourceTexture:null);t.bindTexture(i.TEXTURE_2D_ARRAY,W.__webglTexture,i.TEXTURE0+w)}function V(I,w){let W=n.get(I);if(I.isRenderTargetTexture===!1&&I.version>0&&W.__version!==I.version){be(W,I,w);return}t.bindTexture(i.TEXTURE_3D,W.__webglTexture,i.TEXTURE0+w)}function k(I,w){let W=n.get(I);if(I.isCubeDepthTexture!==!0&&I.version>0&&W.__version!==I.version){Pe(W,I,w);return}t.bindTexture(i.TEXTURE_CUBE_MAP,W.__webglTexture,i.TEXTURE0+w)}let ie={[Gn]:i.REPEAT,[ri]:i.CLAMP_TO_EDGE,[Ns]:i.MIRRORED_REPEAT},ce={[$t]:i.NEAREST,[Hl]:i.NEAREST_MIPMAP_NEAREST,[Yr]:i.NEAREST_MIPMAP_LINEAR,[Bt]:i.LINEAR,[Qs]:i.LINEAR_MIPMAP_NEAREST,[pi]:i.LINEAR_MIPMAP_LINEAR},de={[em]:i.NEVER,[sm]:i.ALWAYS,[tm]:i.LESS,[Tc]:i.LEQUAL,[nm]:i.EQUAL,[Ac]:i.GEQUAL,[im]:i.GREATER,[rm]:i.NOTEQUAL};function G(I,w){if(w.type===Xn&&e.has("OES_texture_float_linear")===!1&&(w.magFilter===Bt||w.magFilter===Qs||w.magFilter===Yr||w.magFilter===pi||w.minFilter===Bt||w.minFilter===Qs||w.minFilter===Yr||w.minFilter===pi)&&st("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(I,i.TEXTURE_WRAP_S,ie[w.wrapS]),i.texParameteri(I,i.TEXTURE_WRAP_T,ie[w.wrapT]),(I===i.TEXTURE_3D||I===i.TEXTURE_2D_ARRAY)&&i.texParameteri(I,i.TEXTURE_WRAP_R,ie[w.wrapR]),i.texParameteri(I,i.TEXTURE_MAG_FILTER,ce[w.magFilter]),i.texParameteri(I,i.TEXTURE_MIN_FILTER,ce[w.minFilter]),w.compareFunction&&(i.texParameteri(I,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(I,i.TEXTURE_COMPARE_FUNC,de[w.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(w.magFilter===$t||w.minFilter!==Yr&&w.minFilter!==pi||w.type===Xn&&e.has("OES_texture_float_linear")===!1)return;if(w.anisotropy>1||n.get(w).__currentAnisotropy){let W=e.get("EXT_texture_filter_anisotropic");i.texParameterf(I,W.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(w.anisotropy,r.getMaxAnisotropy())),n.get(w).__currentAnisotropy=w.anisotropy}}}function ue(I,w){let W=!1;I.__webglInit===void 0&&(I.__webglInit=!0,w.addEventListener("dispose",T));let j=w.source,se=f.get(j);se===void 0&&(se={},f.set(j,se));let he=N(w);if(he!==I.__cacheKey){se[he]===void 0&&(se[he]={texture:i.createTexture(),usedTimes:0},a.memory.textures++,W=!0),se[he].usedTimes++;let fe=se[I.__cacheKey];fe!==void 0&&(se[I.__cacheKey].usedTimes--,fe.usedTimes===0&&R(w)),I.__cacheKey=he,I.__webglTexture=se[he].texture}return W}function z(I,w,W){return Math.floor(Math.floor(I/W)/w)}function Z(I,w,W,j){let he=I.updateRanges;if(he.length===0)t.texSubImage2D(i.TEXTURE_2D,0,0,0,w.width,w.height,W,j,w.data);else{he.sort((Ae,Ee)=>Ae.start-Ee.start);let fe=0;for(let Ae=1;Ae<he.length;Ae++){let Ee=he[fe],Re=he[Ae],je=Ee.start+Ee.count,it=z(Re.start,w.width,4),ct=z(Ee.start,w.width,4);Re.start<=je+1&&it===ct&&z(Re.start+Re.count-1,w.width,4)===it?Ee.count=Math.max(Ee.count,Re.start+Re.count-Ee.start):(++fe,he[fe]=Re)}he.length=fe+1;let Q=t.getParameter(i.UNPACK_ROW_LENGTH),ee=t.getParameter(i.UNPACK_SKIP_PIXELS),xe=t.getParameter(i.UNPACK_SKIP_ROWS);t.pixelStorei(i.UNPACK_ROW_LENGTH,w.width);for(let Ae=0,Ee=he.length;Ae<Ee;Ae++){let Re=he[Ae],je=Math.floor(Re.start/4),it=Math.ceil(Re.count/4),ct=je%w.width,q=Math.floor(je/w.width),Le=it,pe=1;t.pixelStorei(i.UNPACK_SKIP_PIXELS,ct),t.pixelStorei(i.UNPACK_SKIP_ROWS,q),t.texSubImage2D(i.TEXTURE_2D,0,ct,q,Le,pe,W,j,w.data)}I.clearUpdateRanges(),t.pixelStorei(i.UNPACK_ROW_LENGTH,Q),t.pixelStorei(i.UNPACK_SKIP_PIXELS,ee),t.pixelStorei(i.UNPACK_SKIP_ROWS,xe)}}function be(I,w,W){let j=i.TEXTURE_2D;(w.isDataArrayTexture||w.isCompressedArrayTexture)&&(j=i.TEXTURE_2D_ARRAY),w.isData3DTexture&&(j=i.TEXTURE_3D);let se=ue(I,w),he=w.source;t.bindTexture(j,I.__webglTexture,i.TEXTURE0+W);let fe=n.get(he);if(he.version!==fe.__version||se===!0){if(t.activeTexture(i.TEXTURE0+W),(typeof ImageBitmap<"u"&&w.image instanceof ImageBitmap)===!1){let pe=gt.getPrimaries(gt.workingColorSpace),Ne=w.colorSpace===Yn?null:gt.getPrimaries(w.colorSpace),Ie=w.colorSpace===Yn||pe===Ne?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,w.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ie)}t.pixelStorei(i.UNPACK_ALIGNMENT,w.unpackAlignment);let ee=m(w.image,!1,r.maxTextureSize);ee=tt(w,ee);let xe=s.convert(w.format,w.colorSpace),Ae=s.convert(w.type),Ee=y(w.internalFormat,xe,Ae,w.normalized,w.colorSpace,w.isVideoTexture);G(j,w);let Re,je=w.mipmaps,it=w.isVideoTexture!==!0,ct=fe.__version===void 0||se===!0,q=he.dataReady,Le=_(w,ee);if(w.isDepthTexture)Ee=S(w.format===Sr,w.type),ct&&(it?t.texStorage2D(i.TEXTURE_2D,1,Ee,ee.width,ee.height):t.texImage2D(i.TEXTURE_2D,0,Ee,ee.width,ee.height,0,xe,Ae,null));else if(w.isDataTexture)if(je.length>0){it&&ct&&t.texStorage2D(i.TEXTURE_2D,Le,Ee,je[0].width,je[0].height);for(let pe=0,Ne=je.length;pe<Ne;pe++)Re=je[pe],it?q&&t.texSubImage2D(i.TEXTURE_2D,pe,0,0,Re.width,Re.height,xe,Ae,Re.data):t.texImage2D(i.TEXTURE_2D,pe,Ee,Re.width,Re.height,0,xe,Ae,Re.data);w.generateMipmaps=!1}else it?(ct&&t.texStorage2D(i.TEXTURE_2D,Le,Ee,ee.width,ee.height),q&&Z(w,ee,xe,Ae)):t.texImage2D(i.TEXTURE_2D,0,Ee,ee.width,ee.height,0,xe,Ae,ee.data);else if(w.isCompressedTexture)if(w.isCompressedArrayTexture){it&&ct&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Le,Ee,je[0].width,je[0].height,ee.depth);for(let pe=0,Ne=je.length;pe<Ne;pe++)if(Re=je[pe],w.format!==bn)if(xe!==null)if(it){if(q)if(w.layerUpdates.size>0){let Ie=Nh(Re.width,Re.height,w.format,w.type);for(let ae of w.layerUpdates){let le=Re.data.subarray(ae*Ie/Re.data.BYTES_PER_ELEMENT,(ae+1)*Ie/Re.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,pe,0,0,ae,Re.width,Re.height,1,xe,le)}}else t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,pe,0,0,0,Re.width,Re.height,ee.depth,xe,Re.data)}else t.compressedTexImage3D(i.TEXTURE_2D_ARRAY,pe,Ee,Re.width,Re.height,ee.depth,0,Re.data,0,0);else st("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else it?q&&t.texSubImage3D(i.TEXTURE_2D_ARRAY,pe,0,0,0,Re.width,Re.height,ee.depth,xe,Ae,Re.data):t.texImage3D(i.TEXTURE_2D_ARRAY,pe,Ee,Re.width,Re.height,ee.depth,0,xe,Ae,Re.data);w.layerUpdates.size>0&&w.clearLayerUpdates()}else{it&&ct&&t.texStorage2D(i.TEXTURE_2D,Le,Ee,je[0].width,je[0].height);for(let pe=0,Ne=je.length;pe<Ne;pe++)Re=je[pe],w.format!==bn?xe!==null?it?q&&t.compressedTexSubImage2D(i.TEXTURE_2D,pe,0,0,Re.width,Re.height,xe,Re.data):t.compressedTexImage2D(i.TEXTURE_2D,pe,Ee,Re.width,Re.height,0,Re.data):st("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):it?q&&t.texSubImage2D(i.TEXTURE_2D,pe,0,0,Re.width,Re.height,xe,Ae,Re.data):t.texImage2D(i.TEXTURE_2D,pe,Ee,Re.width,Re.height,0,xe,Ae,Re.data)}else if(w.isDataArrayTexture)if(it){if(ct&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Le,Ee,ee.width,ee.height,ee.depth),q)if(w.layerUpdates.size>0){let pe=Nh(ee.width,ee.height,w.format,w.type);for(let Ne of w.layerUpdates){let Ie=ee.data.subarray(Ne*pe/ee.data.BYTES_PER_ELEMENT,(Ne+1)*pe/ee.data.BYTES_PER_ELEMENT);t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,Ne,ee.width,ee.height,1,xe,Ae,Ie)}w.clearLayerUpdates()}else t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,ee.width,ee.height,ee.depth,xe,Ae,ee.data)}else t.texImage3D(i.TEXTURE_2D_ARRAY,0,Ee,ee.width,ee.height,ee.depth,0,xe,Ae,ee.data);else if(w.isData3DTexture)it?(ct&&t.texStorage3D(i.TEXTURE_3D,Le,Ee,ee.width,ee.height,ee.depth),q&&t.texSubImage3D(i.TEXTURE_3D,0,0,0,0,ee.width,ee.height,ee.depth,xe,Ae,ee.data)):t.texImage3D(i.TEXTURE_3D,0,Ee,ee.width,ee.height,ee.depth,0,xe,Ae,ee.data);else if(w.isFramebufferTexture){if(ct)if(it)t.texStorage2D(i.TEXTURE_2D,Le,Ee,ee.width,ee.height);else{let pe=ee.width,Ne=ee.height;for(let Ie=0;Ie<Le;Ie++)t.texImage2D(i.TEXTURE_2D,Ie,Ee,pe,Ne,0,xe,Ae,null),pe>>=1,Ne>>=1}}else if(w.isHTMLTexture){if("texElementImage2D"in i){let pe=i.canvas;if(pe.hasAttribute("layoutsubtree")||pe.setAttribute("layoutsubtree","true"),ee.parentNode!==pe){pe.appendChild(ee),h.add(w),pe.onpaint=Ne=>{let Ie=Ne.changedElements;for(let ae of h)Ie.includes(ae.image)&&(ae.needsUpdate=!0)},pe.requestPaint();return}if(i.texElementImage2D.length===3)i.texElementImage2D(i.TEXTURE_2D,i.RGBA8,ee);else{let Ie=i.RGBA,ae=i.RGBA,le=i.UNSIGNED_BYTE;i.texElementImage2D(i.TEXTURE_2D,0,Ie,ae,le,ee)}i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}}else if(je.length>0){if(it&&ct){let pe=Xe(je[0]);t.texStorage2D(i.TEXTURE_2D,Le,Ee,pe.width,pe.height)}for(let pe=0,Ne=je.length;pe<Ne;pe++)Re=je[pe],it?q&&t.texSubImage2D(i.TEXTURE_2D,pe,0,0,xe,Ae,Re):t.texImage2D(i.TEXTURE_2D,pe,Ee,xe,Ae,Re);w.generateMipmaps=!1}else if(it){if(ct){let pe=Xe(ee);t.texStorage2D(i.TEXTURE_2D,Le,Ee,pe.width,pe.height)}q&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,xe,Ae,ee)}else t.texImage2D(i.TEXTURE_2D,0,Ee,xe,Ae,ee);p(w)&&b(j),fe.__version=he.version,w.onUpdate&&w.onUpdate(w)}I.__version=w.version}function Pe(I,w,W){if(w.image.length!==6)return;let j=ue(I,w),se=w.source;t.bindTexture(i.TEXTURE_CUBE_MAP,I.__webglTexture,i.TEXTURE0+W);let he=n.get(se);if(se.version!==he.__version||j===!0){t.activeTexture(i.TEXTURE0+W);let fe=gt.getPrimaries(gt.workingColorSpace),Q=w.colorSpace===Yn?null:gt.getPrimaries(w.colorSpace),ee=w.colorSpace===Yn||fe===Q?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,w.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),t.pixelStorei(i.UNPACK_ALIGNMENT,w.unpackAlignment),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,ee);let xe=w.isCompressedTexture||w.image[0].isCompressedTexture,Ae=w.image[0]&&w.image[0].isDataTexture,Ee=[];for(let ae=0;ae<6;ae++)!xe&&!Ae?Ee[ae]=m(w.image[ae],!0,r.maxCubemapSize):Ee[ae]=Ae?w.image[ae].image:w.image[ae],Ee[ae]=tt(w,Ee[ae]);let Re=Ee[0],je=s.convert(w.format,w.colorSpace),it=s.convert(w.type),ct=y(w.internalFormat,je,it,w.normalized,w.colorSpace),q=w.isVideoTexture!==!0,Le=he.__version===void 0||j===!0,pe=se.dataReady,Ne=_(w,Re);G(i.TEXTURE_CUBE_MAP,w);let Ie;if(xe){q&&Le&&t.texStorage2D(i.TEXTURE_CUBE_MAP,Ne,ct,Re.width,Re.height);for(let ae=0;ae<6;ae++){Ie=Ee[ae].mipmaps;for(let le=0;le<Ie.length;le++){let ve=Ie[le];w.format!==bn?je!==null?q?pe&&t.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le,0,0,ve.width,ve.height,je,ve.data):t.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le,ct,ve.width,ve.height,0,ve.data):st("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):q?pe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le,0,0,ve.width,ve.height,je,it,ve.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le,ct,ve.width,ve.height,0,je,it,ve.data)}}}else{if(Ie=w.mipmaps,q&&Le){Ie.length>0&&Ne++;let ae=Xe(Ee[0]);t.texStorage2D(i.TEXTURE_CUBE_MAP,Ne,ct,ae.width,ae.height)}for(let ae=0;ae<6;ae++)if(Ae){q?pe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,0,0,Ee[ae].width,Ee[ae].height,je,it,Ee[ae].data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,ct,Ee[ae].width,Ee[ae].height,0,je,it,Ee[ae].data);for(let le=0;le<Ie.length;le++){let ze=Ie[le].image[ae].image;q?pe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le+1,0,0,ze.width,ze.height,je,it,ze.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le+1,ct,ze.width,ze.height,0,je,it,ze.data)}}else{q?pe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,0,0,je,it,Ee[ae]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,ct,je,it,Ee[ae]);for(let le=0;le<Ie.length;le++){let ve=Ie[le];q?pe&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le+1,0,0,je,it,ve.image[ae]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+ae,le+1,ct,je,it,ve.image[ae])}}}p(w)&&b(i.TEXTURE_CUBE_MAP),he.__version=se.version,w.onUpdate&&w.onUpdate(w)}I.__version=w.version}function ye(I,w,W,j,se,he){let fe=s.convert(W.format,W.colorSpace),Q=s.convert(W.type),ee=y(W.internalFormat,fe,Q,W.normalized,W.colorSpace),xe=n.get(w),Ae=n.get(W);if(Ae.__renderTarget=w,!xe.__hasExternalTextures){let Ee=Math.max(1,w.width>>he),Re=Math.max(1,w.height>>he);se===i.TEXTURE_3D||se===i.TEXTURE_2D_ARRAY?t.texImage3D(se,he,ee,Ee,Re,w.depth,0,fe,Q,null):t.texImage2D(se,he,ee,Ee,Re,0,fe,Q,null)}t.bindFramebuffer(i.FRAMEBUFFER,I),_e(w)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,j,se,Ae.__webglTexture,0,me(w)):(se===i.TEXTURE_2D||se>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&se<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,j,se,Ae.__webglTexture,he),t.bindFramebuffer(i.FRAMEBUFFER,null)}function He(I,w,W){if(i.bindRenderbuffer(i.RENDERBUFFER,I),w.depthBuffer){let j=w.depthTexture,se=j&&j.isDepthTexture?j.type:null,he=S(w.stencilBuffer,se),fe=w.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;_e(w)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,me(w),he,w.width,w.height):W?i.renderbufferStorageMultisample(i.RENDERBUFFER,me(w),he,w.width,w.height):i.renderbufferStorage(i.RENDERBUFFER,he,w.width,w.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,fe,i.RENDERBUFFER,I)}else{let j=w.textures;for(let se=0;se<j.length;se++){let he=j[se],fe=s.convert(he.format,he.colorSpace),Q=s.convert(he.type),ee=y(he.internalFormat,fe,Q,he.normalized,he.colorSpace);_e(w)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,me(w),ee,w.width,w.height):W?i.renderbufferStorageMultisample(i.RENDERBUFFER,me(w),ee,w.width,w.height):i.renderbufferStorage(i.RENDERBUFFER,ee,w.width,w.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function ut(I,w,W){let j=w.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(i.FRAMEBUFFER,I),!(w.depthTexture&&w.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let se=n.get(w.depthTexture);if(se.__renderTarget=w,(!se.__webglTexture||w.depthTexture.image.width!==w.width||w.depthTexture.image.height!==w.height)&&(w.depthTexture.image.width=w.width,w.depthTexture.image.height=w.height,w.depthTexture.needsUpdate=!0),j){if(se.__webglInit===void 0&&(se.__webglInit=!0,w.depthTexture.addEventListener("dispose",T)),se.__webglTexture===void 0){se.__webglTexture=i.createTexture(),t.bindTexture(i.TEXTURE_CUBE_MAP,se.__webglTexture),G(i.TEXTURE_CUBE_MAP,w.depthTexture);let xe=s.convert(w.depthTexture.format),Ae=s.convert(w.depthTexture.type),Ee;w.depthTexture.format===Ai?Ee=i.DEPTH_COMPONENT24:w.depthTexture.format===Sr&&(Ee=i.DEPTH24_STENCIL8);for(let Re=0;Re<6;Re++)i.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Re,0,Ee,w.width,w.height,0,xe,Ae,null)}}else Y(w.depthTexture,0);let he=se.__webglTexture,fe=me(w),Q=j?i.TEXTURE_CUBE_MAP_POSITIVE_X+W:i.TEXTURE_2D,ee=w.depthTexture.format===Sr?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;if(w.depthTexture.format===Ai)_e(w)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ee,Q,he,0,fe):i.framebufferTexture2D(i.FRAMEBUFFER,ee,Q,he,0);else if(w.depthTexture.format===Sr)_e(w)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ee,Q,he,0,fe):i.framebufferTexture2D(i.FRAMEBUFFER,ee,Q,he,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Me(I){let w=n.get(I),W=I.isWebGLCubeRenderTarget===!0;if(w.__boundDepthTexture!==I.depthTexture){let j=I.depthTexture;if(w.__depthDisposeCallback&&w.__depthDisposeCallback(),j){let se=()=>{delete w.__boundDepthTexture,delete w.__depthDisposeCallback,j.removeEventListener("dispose",se)};j.addEventListener("dispose",se),w.__depthDisposeCallback=se}w.__boundDepthTexture=j}if(I.depthTexture&&!w.__autoAllocateDepthBuffer)if(W)for(let j=0;j<6;j++)ut(w.__webglFramebuffer[j],I,j);else{let j=I.texture.mipmaps;j&&j.length>0?ut(w.__webglFramebuffer[0],I,0):ut(w.__webglFramebuffer,I,0)}else if(W){w.__webglDepthbuffer=[];for(let j=0;j<6;j++)if(t.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer[j]),w.__webglDepthbuffer[j]===void 0)w.__webglDepthbuffer[j]=i.createRenderbuffer(),He(w.__webglDepthbuffer[j],I,!1);else{let se=I.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,he=w.__webglDepthbuffer[j];i.bindRenderbuffer(i.RENDERBUFFER,he),i.framebufferRenderbuffer(i.FRAMEBUFFER,se,i.RENDERBUFFER,he)}}else{let j=I.texture.mipmaps;if(j&&j.length>0?t.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer[0]):t.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer),w.__webglDepthbuffer===void 0)w.__webglDepthbuffer=i.createRenderbuffer(),He(w.__webglDepthbuffer,I,!1);else{let se=I.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,he=w.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,he),i.framebufferRenderbuffer(i.FRAMEBUFFER,se,i.RENDERBUFFER,he)}}t.bindFramebuffer(i.FRAMEBUFFER,null)}function Ce(I,w,W){let j=n.get(I);w!==void 0&&ye(j.__webglFramebuffer,I,I.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),W!==void 0&&Me(I)}function Ze(I){let w=I.texture,W=n.get(I),j=n.get(w);I.addEventListener("dispose",x);let se=I.textures,he=I.isWebGLCubeRenderTarget===!0,fe=se.length>1;if(fe||(j.__webglTexture===void 0&&(j.__webglTexture=i.createTexture()),j.__version=w.version,a.memory.textures++),he){W.__webglFramebuffer=[];for(let Q=0;Q<6;Q++)if(w.mipmaps&&w.mipmaps.length>0){W.__webglFramebuffer[Q]=[];for(let ee=0;ee<w.mipmaps.length;ee++)W.__webglFramebuffer[Q][ee]=i.createFramebuffer()}else W.__webglFramebuffer[Q]=i.createFramebuffer()}else{if(w.mipmaps&&w.mipmaps.length>0){W.__webglFramebuffer=[];for(let Q=0;Q<w.mipmaps.length;Q++)W.__webglFramebuffer[Q]=i.createFramebuffer()}else W.__webglFramebuffer=i.createFramebuffer();if(fe)for(let Q=0,ee=se.length;Q<ee;Q++){let xe=n.get(se[Q]);xe.__webglTexture===void 0&&(xe.__webglTexture=i.createTexture(),a.memory.textures++)}if(I.samples>0&&_e(I)===!1){W.__webglMultisampledFramebuffer=i.createFramebuffer(),W.__webglColorRenderbuffer=[],t.bindFramebuffer(i.FRAMEBUFFER,W.__webglMultisampledFramebuffer);for(let Q=0;Q<se.length;Q++){let ee=se[Q];W.__webglColorRenderbuffer[Q]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,W.__webglColorRenderbuffer[Q]);let xe=s.convert(ee.format,ee.colorSpace),Ae=s.convert(ee.type),Ee=y(ee.internalFormat,xe,Ae,ee.normalized,ee.colorSpace,I.isXRRenderTarget===!0),Re=me(I);i.renderbufferStorageMultisample(i.RENDERBUFFER,Re,Ee,I.width,I.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+Q,i.RENDERBUFFER,W.__webglColorRenderbuffer[Q])}i.bindRenderbuffer(i.RENDERBUFFER,null),I.depthBuffer&&(W.__webglDepthRenderbuffer=i.createRenderbuffer(),He(W.__webglDepthRenderbuffer,I,!0)),t.bindFramebuffer(i.FRAMEBUFFER,null)}}if(he){t.bindTexture(i.TEXTURE_CUBE_MAP,j.__webglTexture),G(i.TEXTURE_CUBE_MAP,w);for(let Q=0;Q<6;Q++)if(w.mipmaps&&w.mipmaps.length>0)for(let ee=0;ee<w.mipmaps.length;ee++)ye(W.__webglFramebuffer[Q][ee],I,w,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+Q,ee);else ye(W.__webglFramebuffer[Q],I,w,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+Q,0);p(w)&&b(i.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(fe){for(let Q=0,ee=se.length;Q<ee;Q++){let xe=se[Q],Ae=n.get(xe),Ee=i.TEXTURE_2D;(I.isWebGL3DRenderTarget||I.isWebGLArrayRenderTarget)&&(Ee=I.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(Ee,Ae.__webglTexture),G(Ee,xe),ye(W.__webglFramebuffer,I,xe,i.COLOR_ATTACHMENT0+Q,Ee,0),p(xe)&&b(Ee)}t.unbindTexture()}else{let Q=i.TEXTURE_2D;if((I.isWebGL3DRenderTarget||I.isWebGLArrayRenderTarget)&&(Q=I.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(Q,j.__webglTexture),G(Q,w),w.mipmaps&&w.mipmaps.length>0)for(let ee=0;ee<w.mipmaps.length;ee++)ye(W.__webglFramebuffer[ee],I,w,i.COLOR_ATTACHMENT0,Q,ee);else ye(W.__webglFramebuffer,I,w,i.COLOR_ATTACHMENT0,Q,0);p(w)&&b(Q),t.unbindTexture()}I.depthBuffer&&Me(I)}function Te(I){let w=I.textures;for(let W=0,j=w.length;W<j;W++){let se=w[W];if(p(se)){let he=M(I),fe=n.get(se).__webglTexture;t.bindTexture(he,fe),b(he),t.unbindTexture()}}}let $=[],J=[];function re(I){if(I.samples>0){if(_e(I)===!1){let w=I.textures,W=I.width,j=I.height,se=i.COLOR_BUFFER_BIT,he=I.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,fe=n.get(I),Q=w.length>1;if(Q)for(let xe=0;xe<w.length;xe++)t.bindFramebuffer(i.FRAMEBUFFER,fe.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+xe,i.RENDERBUFFER,null),t.bindFramebuffer(i.FRAMEBUFFER,fe.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+xe,i.TEXTURE_2D,null,0);t.bindFramebuffer(i.READ_FRAMEBUFFER,fe.__webglMultisampledFramebuffer);let ee=I.texture.mipmaps;ee&&ee.length>0?t.bindFramebuffer(i.DRAW_FRAMEBUFFER,fe.__webglFramebuffer[0]):t.bindFramebuffer(i.DRAW_FRAMEBUFFER,fe.__webglFramebuffer);for(let xe=0;xe<w.length;xe++){if(I.resolveDepthBuffer&&(I.depthBuffer&&(se|=i.DEPTH_BUFFER_BIT),I.stencilBuffer&&I.resolveStencilBuffer&&(se|=i.STENCIL_BUFFER_BIT)),Q){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,fe.__webglColorRenderbuffer[xe]);let Ae=n.get(w[xe]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,Ae,0)}i.blitFramebuffer(0,0,W,j,0,0,W,j,se,i.NEAREST),c===!0&&($.length=0,J.length=0,$.push(i.COLOR_ATTACHMENT0+xe),I.depthBuffer&&I.storeMultisampledDepthBuffer===!1&&($.push(he),J.push(he),i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,J)),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,$))}if(t.bindFramebuffer(i.READ_FRAMEBUFFER,null),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),Q)for(let xe=0;xe<w.length;xe++){t.bindFramebuffer(i.FRAMEBUFFER,fe.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+xe,i.RENDERBUFFER,fe.__webglColorRenderbuffer[xe]);let Ae=n.get(w[xe]).__webglTexture;t.bindFramebuffer(i.FRAMEBUFFER,fe.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+xe,i.TEXTURE_2D,Ae,0)}t.bindFramebuffer(i.DRAW_FRAMEBUFFER,fe.__webglMultisampledFramebuffer)}else if(I.depthBuffer&&I.storeMultisampledDepthBuffer===!1&&c){let w=I.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[w])}}}function me(I){return Math.min(r.maxSamples,I.samples)}function _e(I){let w=n.get(I);return I.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&w.__useRenderToTexture!==!1}function H(I){let w=a.render.frame;u.get(I)!==w&&(u.set(I,w),I.update())}function tt(I,w){let W=I.colorSpace,j=I.format,se=I.type;return I.isCompressedTexture===!0||I.isVideoTexture===!0||W!==Rn&&W!==Yn&&(gt.getTransfer(W)===Rt?(j!==bn||se!==vn)&&st("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):lt("WebGLTextures: Unsupported texture color space:",W)),w}function Xe(I){return typeof HTMLImageElement<"u"&&I instanceof HTMLImageElement?(l.width=I.naturalWidth||I.width,l.height=I.naturalHeight||I.height):typeof VideoFrame<"u"&&I instanceof VideoFrame?(l.width=I.displayWidth,l.height=I.displayHeight):(l.width=I.width,l.height=I.height),l}this.allocateTextureUnit=C,this.resetTextureUnits=O,this.getTextureUnits=U,this.setTextureUnits=B,this.setTexture2D=Y,this.setTexture2DArray=P,this.setTexture3D=V,this.setTextureCube=k,this.rebindTextures=Ce,this.setupRenderTarget=Ze,this.updateRenderTargetMipmap=Te,this.updateMultisampleRenderTarget=re,this.setupDepthRenderbuffer=Me,this.setupFrameBufferTexture=ye,this.useMultisampledRTT=_e,this.isReversedDepthBuffer=function(){return t.buffers.depth.getReversed()}}function Jb(i,e){function t(n,r=Yn){let s,a=gt.getTransfer(r);if(n===vn)return i.UNSIGNED_BYTE;if(n===Gl)return i.UNSIGNED_SHORT_4_4_4_4;if(n===Wl)return i.UNSIGNED_SHORT_5_5_5_1;if(n===bh)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===Mh)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===_h)return i.BYTE;if(n===vh)return i.SHORT;if(n===ea)return i.UNSIGNED_SHORT;if(n===Vl)return i.INT;if(n===mi)return i.UNSIGNED_INT;if(n===Xn)return i.FLOAT;if(n===qn)return i.HALF_FLOAT;if(n===Sh)return i.ALPHA;if(n===wh)return i.RGB;if(n===bn)return i.RGBA;if(n===Ai)return i.DEPTH_COMPONENT;if(n===Sr)return i.DEPTH_STENCIL;if(n===Xl)return i.RED;if(n===ql)return i.RED_INTEGER;if(n===wr)return i.RG;if(n===Yl)return i.RG_INTEGER;if(n===Zl)return i.RGBA_INTEGER;if(n===no||n===io||n===ro||n===so)if(a===Rt)if(s=e.get("WEBGL_compressed_texture_s3tc_srgb"),s!==null){if(n===no)return s.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===io)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===ro)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===so)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(s=e.get("WEBGL_compressed_texture_s3tc"),s!==null){if(n===no)return s.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===io)return s.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===ro)return s.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===so)return s.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===Kl||n===$l||n===jl||n===Jl)if(s=e.get("WEBGL_compressed_texture_pvrtc"),s!==null){if(n===Kl)return s.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===$l)return s.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===jl)return s.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===Jl)return s.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===Ql||n===ec||n===tc||n===nc||n===ic||n===ao||n===rc)if(s=e.get("WEBGL_compressed_texture_etc"),s!==null){if(n===Ql||n===ec)return a===Rt?s.COMPRESSED_SRGB8_ETC2:s.COMPRESSED_RGB8_ETC2;if(n===tc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:s.COMPRESSED_RGBA8_ETC2_EAC;if(n===nc)return s.COMPRESSED_R11_EAC;if(n===ic)return s.COMPRESSED_SIGNED_R11_EAC;if(n===ao)return s.COMPRESSED_RG11_EAC;if(n===rc)return s.COMPRESSED_SIGNED_RG11_EAC}else return null;if(n===sc||n===ac||n===oc||n===lc||n===cc||n===uc||n===hc||n===dc||n===fc||n===pc||n===mc||n===gc||n===xc||n===yc)if(s=e.get("WEBGL_compressed_texture_astc"),s!==null){if(n===sc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:s.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===ac)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:s.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===oc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:s.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===lc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:s.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===cc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:s.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===uc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:s.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===hc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:s.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===dc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:s.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===fc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:s.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===pc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:s.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===mc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:s.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===gc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:s.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===xc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:s.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===yc)return a===Rt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:s.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===_c||n===vc||n===bc)if(s=e.get("EXT_texture_compression_bptc"),s!==null){if(n===_c)return a===Rt?s.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:s.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===vc)return s.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===bc)return s.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Mc||n===Sc||n===oo||n===wc)if(s=e.get("EXT_texture_compression_rgtc"),s!==null){if(n===Mc)return s.COMPRESSED_RED_RGTC1_EXT;if(n===Sc)return s.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===oo)return s.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===wc)return s.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===ta?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:t}}var Qb=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,eM=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,Jh=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new Xa(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new fn({vertexShader:Qb,fragmentShader:eM,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new kt(new fi(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},Qh=class extends Ri{constructor(e,t){super();let n=this,r=null,s=1,a=null,o="local-floor",c=1,l=null,u=null,h=null,d=null,f=null,g=null,v=typeof XRWebGLBinding<"u",m=new Jh,p={},b=t.getContextAttributes(),M=null,y=null,S=[],_=[],T=new at,x=null,E=null,R=new tn;R.viewport=new Pt;let F=new tn;F.viewport=new Pt;let L=[R,F],O=new Fl,U=null,B=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(z){let Z=S[z];return Z===void 0&&(Z=new ks,S[z]=Z),Z.getTargetRaySpace()},this.getControllerGrip=function(z){let Z=S[z];return Z===void 0&&(Z=new ks,S[z]=Z),Z.getGripSpace()},this.getHand=function(z){let Z=S[z];return Z===void 0&&(Z=new ks,S[z]=Z),Z.getHandSpace()};function C(z){let Z=_.indexOf(z.inputSource);if(Z===-1)return;let be=S[Z];be!==void 0&&(be.update(z.inputSource,z.frame,l||a),be.dispatchEvent({type:z.type,data:z.inputSource}))}function N(){r.removeEventListener("select",C),r.removeEventListener("selectstart",C),r.removeEventListener("selectend",C),r.removeEventListener("squeeze",C),r.removeEventListener("squeezestart",C),r.removeEventListener("squeezeend",C),r.removeEventListener("end",N),r.removeEventListener("inputsourceschange",Y);for(let z=0;z<S.length;z++){let Z=_[z];Z!==null&&(_[z]=null,S[z].disconnect(Z))}U=null,B=null,m.reset();for(let z in p)delete p[z];if(e.setRenderTarget(M),f=null,d=null,h=null,r=null,y=null,ue.stop(),n.isPresenting=!1,e.setPixelRatio(x),e.setSize(T.width,T.height,!1),E!==null){let z=E.camera;z.fov=E.fov,z.zoom=E.zoom,z.updateProjectionMatrix(),E=null}n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(z){s=z,n.isPresenting===!0&&st("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(z){o=z,n.isPresenting===!0&&st("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return l||a},this.setReferenceSpace=function(z){l=z},this.getBaseLayer=function(){return d!==null?d:f},this.getBinding=function(){return h===null&&v&&(h=new XRWebGLBinding(r,t)),h},this.getFrame=function(){return g},this.getSession=function(){return r},this.setSession=async function(z){if(r=z,r!==null){if(M=e.getRenderTarget(),r.addEventListener("select",C),r.addEventListener("selectstart",C),r.addEventListener("selectend",C),r.addEventListener("squeeze",C),r.addEventListener("squeezestart",C),r.addEventListener("squeezeend",C),r.addEventListener("end",N),r.addEventListener("inputsourceschange",Y),b.xrCompatible!==!0&&await t.makeXRCompatible(),x=e.getPixelRatio(),e.getSize(T),v&&"createProjectionLayer"in XRWebGLBinding.prototype){let be=null,Pe=null,ye=null;b.depth&&(ye=b.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,be=b.stencil?Sr:Ai,Pe=b.stencil?ta:mi);let He={colorFormat:t.RGBA8,depthFormat:ye,scaleFactor:s};h=this.getBinding(),d=h.createProjectionLayer(He),r.updateRenderState({layers:[d]}),e.setPixelRatio(1),e.setSize(d.textureWidth,d.textureHeight,!1),y=new cn(d.textureWidth,d.textureHeight,{format:bn,type:vn,depthTexture:new br(d.textureWidth,d.textureHeight,Pe,void 0,void 0,void 0,void 0,void 0,void 0,be),stencilBuffer:b.stencil,colorSpace:e.outputColorSpace,samples:b.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1,resolveStencilBuffer:d.ignoreDepthValues===!1,storeMultisampledDepthBuffer:d.ignoreDepthValues===!1,storeMultisampledStencilBuffer:d.ignoreDepthValues===!1})}else{let be={antialias:b.antialias,alpha:!0,depth:b.depth,stencil:b.stencil,framebufferScaleFactor:s};f=new XRWebGLLayer(r,t,be),r.updateRenderState({baseLayer:f}),e.setPixelRatio(1),e.setSize(f.framebufferWidth,f.framebufferHeight,!1),y=new cn(f.framebufferWidth,f.framebufferHeight,{format:bn,type:vn,colorSpace:e.outputColorSpace,stencilBuffer:b.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}y.isXRRenderTarget=!0,this.setFoveation(c),l=null,a=await r.requestReferenceSpace(o),ue.setContext(r),ue.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return m.getDepthTexture()};function Y(z){for(let Z=0;Z<z.removed.length;Z++){let be=z.removed[Z],Pe=_.indexOf(be);Pe>=0&&(_[Pe]=null,S[Pe].disconnect(be))}for(let Z=0;Z<z.added.length;Z++){let be=z.added[Z],Pe=_.indexOf(be);if(Pe===-1){for(let He=0;He<S.length;He++)if(He>=_.length){_.push(be),Pe=He;break}else if(_[He]===null){_[He]=be,Pe=He;break}if(Pe===-1)break}let ye=S[Pe];ye&&ye.connect(be)}}let P=new D,V=new D;function k(z,Z,be){P.setFromMatrixPosition(Z.matrixWorld),V.setFromMatrixPosition(be.matrixWorld);let Pe=P.distanceTo(V),ye=Z.projectionMatrix.elements,He=be.projectionMatrix.elements,ut=ye[14]/(ye[10]-1),Me=ye[14]/(ye[10]+1),Ce=(ye[9]+1)/ye[5],Ze=(ye[9]-1)/ye[5],Te=(ye[8]-1)/ye[0],$=(He[8]+1)/He[0],J=ut*Te,re=ut*$,me=Pe/(-Te+$),_e=me*-Te;if(Z.matrixWorld.decompose(z.position,z.quaternion,z.scale),z.translateX(_e),z.translateZ(me),z.matrixWorld.compose(z.position,z.quaternion,z.scale),z.matrixWorldInverse.copy(z.matrixWorld).invert(),ye[10]===-1)z.projectionMatrix.copy(Z.projectionMatrix),z.projectionMatrixInverse.copy(Z.projectionMatrixInverse);else{let H=ut+me,tt=Me+me,Xe=J-_e,I=re+(Pe-_e),w=Ce*Me/tt*H,W=Ze*Me/tt*H;z.projectionMatrix.makePerspective(Xe,I,w,W,H,tt),z.projectionMatrixInverse.copy(z.projectionMatrix).invert()}}function ie(z,Z){Z===null?z.matrixWorld.copy(z.matrix):z.matrixWorld.multiplyMatrices(Z.matrixWorld,z.matrix),z.matrixWorldInverse.copy(z.matrixWorld).invert()}this.updateCamera=function(z){if(r===null)return;let Z=z.near,be=z.far;m.texture!==null&&(m.depthNear>0&&(Z=m.depthNear),m.depthFar>0&&(be=m.depthFar)),O.near=F.near=R.near=Z,O.far=F.far=R.far=be,(U!==O.near||B!==O.far)&&(r.updateRenderState({depthNear:O.near,depthFar:O.far}),U=O.near,B=O.far),O.layers.mask=z.layers.mask|6,R.layers.mask=O.layers.mask&-5,F.layers.mask=O.layers.mask&-3;let Pe=z.parent,ye=O.cameras;ie(O,Pe);for(let He=0;He<ye.length;He++)ie(ye[He],Pe);ye.length===2?k(O,R,F):O.projectionMatrix.copy(R.projectionMatrix),E===null&&z.isPerspectiveCamera&&(E={camera:z,fov:z.fov,zoom:z.zoom}),ce(z,O,Pe)};function ce(z,Z,be){be===null?z.matrix.copy(Z.matrixWorld):(z.matrix.copy(be.matrixWorld),z.matrix.invert(),z.matrix.multiply(Z.matrixWorld)),z.matrix.decompose(z.position,z.quaternion,z.scale),z.updateMatrixWorld(!0),z.projectionMatrix.copy(Z.projectionMatrix),z.projectionMatrixInverse.copy(Z.projectionMatrixInverse),z.isPerspectiveCamera&&(z.fov=zr*2*Math.atan(1/z.projectionMatrix.elements[5]),z.zoom=1)}this.getCamera=function(){return O},this.getFoveation=function(){if(!(d===null&&f===null))return c},this.setFoveation=function(z){c=z,d!==null&&(d.fixedFoveation=z),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=z)},this.hasDepthSensing=function(){return m.texture!==null},this.getDepthSensingMesh=function(){return m.getMesh(O)},this.getCameraTexture=function(z){return p[z]};let de=null;function G(z,Z){if(u=Z.getViewerPose(l||a),g=Z,u!==null){let be=u.views;f!==null&&(e.setRenderTargetFramebuffer(y,f.framebuffer),e.setRenderTarget(y));let Pe=!1;be.length!==O.cameras.length&&(O.cameras.length=0,Pe=!0);for(let Me=0;Me<be.length;Me++){let Ce=be[Me],Ze=null;if(f!==null)Ze=f.getViewport(Ce);else{let $=h.getViewSubImage(d,Ce);Ze=$.viewport,Me===0&&(e.setRenderTargetTextures(y,$.colorTexture,$.depthStencilTexture),e.setRenderTarget(y))}let Te=L[Me];Te===void 0&&(Te=new tn,Te.layers.enable(Me),Te.viewport=new Pt,L[Me]=Te),Te.matrix.fromArray(Ce.transform.matrix),Te.matrix.decompose(Te.position,Te.quaternion,Te.scale),Te.projectionMatrix.fromArray(Ce.projectionMatrix),Te.projectionMatrixInverse.copy(Te.projectionMatrix).invert(),Te.viewport.set(Ze.x,Ze.y,Ze.width,Ze.height),Me===0&&(O.matrix.copy(Te.matrix),O.matrix.decompose(O.position,O.quaternion,O.scale)),Pe===!0&&O.cameras.push(Te)}let ye=r.enabledFeatures;if(ye&&ye.includes("depth-sensing")&&r.depthUsage=="gpu-optimized"&&v){h=n.getBinding();let Me=h.getDepthInformation(be[0]);Me&&Me.isValid&&Me.texture&&m.init(Me,r.renderState)}if(ye&&ye.includes("camera-access")&&v){e.state.unbindTexture(),h=n.getBinding();for(let Me=0;Me<be.length;Me++){let Ce=be[Me].camera;if(Ce){let Ze=p[Ce];Ze||(Ze=new Xa,p[Ce]=Ze);let Te=h.getCameraImage(Ce);Ze.sourceTexture=Te}}}}for(let be=0;be<S.length;be++){let Pe=_[be],ye=S[be];Pe!==null&&ye!==void 0&&ye.update(Pe,Z,l||a)}de&&de(z,Z),Z.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:Z}),g=null}let ue=new Dm;ue.setAnimationLoop(G),this.setAnimationLoop=function(z){de=z},this.dispose=function(){}}},tM=new Ye,Hm=new ht;Hm.set(-1,0,0,0,1,0,0,0,1);function nM(i,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function n(m,p){p.color.getRGB(m.fogColor.value,Ih(i)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function r(m,p,b,M,y){p.isNodeMaterial?p.uniformsNeedUpdate=!1:p.isMeshBasicMaterial?s(m,p):p.isMeshLambertMaterial?(s(m,p),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)):p.isMeshToonMaterial?(s(m,p),h(m,p)):p.isMeshPhongMaterial?(s(m,p),u(m,p),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)):p.isMeshStandardMaterial?(s(m,p),d(m,p),p.isMeshPhysicalMaterial&&f(m,p,y)):p.isMeshMatcapMaterial?(s(m,p),g(m,p)):p.isMeshDepthMaterial?s(m,p):p.isMeshDistanceMaterial?(s(m,p),v(m,p)):p.isMeshNormalMaterial?s(m,p):p.isLineBasicMaterial?(a(m,p),p.isLineDashedMaterial&&o(m,p)):p.isPointsMaterial?c(m,p,b,M):p.isSpriteMaterial?l(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function s(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===In&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===In&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let b=e.get(p),M=b.envMap,y=b.envMapRotation;M&&(m.envMap.value=M,m.envMapRotation.value.setFromMatrix4(tM.makeRotationFromEuler(y)).transpose(),M.isCubeTexture&&M.isRenderTargetTexture===!1&&m.envMapRotation.value.premultiply(Hm),m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap&&(m.lightMap.value=p.lightMap,m.lightMapIntensity.value=p.lightMapIntensity,t(p.lightMap,m.lightMapTransform)),p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function a(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function o(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function c(m,p,b,M){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*b,m.scale.value=M*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function l(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function u(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function h(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function d(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function f(m,p,b){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===In&&m.clearcoatNormalScale.value.negate())),p.dispersion>0&&(m.dispersion.value=p.dispersion),p.retroreflectivity>0&&(m.retroreflectivity.value=p.retroreflectivity),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=b.texture,m.transmissionSamplerSize.value.set(b.width,b.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,p){p.matcap&&(m.matcap.value=p.matcap)}function v(m,p){let b=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(b.matrixWorld),m.nearDistance.value=b.shadow.camera.near,m.farDistance.value=b.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:r}}function iM(i,e,t,n){let r={},s={},a=[],o=i.getParameter(i.MAX_UNIFORM_BUFFER_BINDINGS);function c(y,S){let _=S.program;n.uniformBlockBinding(y,_)}function l(y,S){let _=r[y.id];_===void 0&&(m(y),_=u(y),r[y.id]=_,y.addEventListener("dispose",b));let T=S.program;n.updateUBOMapping(y,T);let x=e.render.frame;s[y.id]!==x&&(d(y),s[y.id]=x)}function u(y){let S=h();y.__bindingPointIndex=S;let _=i.createBuffer(),T=y.__size,x=y.usage;return i.bindBuffer(i.UNIFORM_BUFFER,_),i.bufferData(i.UNIFORM_BUFFER,T,x),i.bindBuffer(i.UNIFORM_BUFFER,null),i.bindBufferBase(i.UNIFORM_BUFFER,S,_),_}function h(){for(let y=0;y<o;y++)if(a.indexOf(y)===-1)return a.push(y),y;return lt("WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function d(y){let S=r[y.id],_=y.uniforms,T=y.__cache;i.bindBuffer(i.UNIFORM_BUFFER,S);for(let x=0,E=_.length;x<E;x++){let R=_[x];if(Array.isArray(R))for(let F=0,L=R.length;F<L;F++)f(R[F],x,F,T);else f(R,x,0,T)}i.bindBuffer(i.UNIFORM_BUFFER,null)}function f(y,S,_,T){if(v(y,S,_,T)===!0){let x=y.__offset,E=y.value;if(Array.isArray(E)){let R=0;for(let F=0;F<E.length;F++){let L=E[F],O=p(L);g(L,y.__data,R),typeof L!="number"&&typeof L!="boolean"&&!L.isMatrix3&&!ArrayBuffer.isView(L)&&(R+=O.storage/Float32Array.BYTES_PER_ELEMENT)}}else g(E,y.__data,0);i.bufferSubData(i.UNIFORM_BUFFER,x,y.__data)}}function g(y,S,_){typeof y=="number"||typeof y=="boolean"?S[0]=y:y.isMatrix3?(S[0]=y.elements[0],S[1]=y.elements[1],S[2]=y.elements[2],S[3]=0,S[4]=y.elements[3],S[5]=y.elements[4],S[6]=y.elements[5],S[7]=0,S[8]=y.elements[6],S[9]=y.elements[7],S[10]=y.elements[8],S[11]=0):ArrayBuffer.isView(y)?S.set(new y.constructor(y.buffer,y.byteOffset,S.length)):y.toArray(S,_)}function v(y,S,_,T){let x=y.value,E=S+"_"+_;if(T[E]===void 0)return typeof x=="number"||typeof x=="boolean"?T[E]=x:ArrayBuffer.isView(x)?T[E]=x.slice():T[E]=x.clone(),!0;{let R=T[E];if(typeof x=="number"||typeof x=="boolean"){if(R!==x)return T[E]=x,!0}else{if(ArrayBuffer.isView(x))return!0;if(R.equals(x)===!1)return R.copy(x),!0}}return!1}function m(y){let S=y.uniforms,_=0,T=16;for(let E=0,R=S.length;E<R;E++){let F=Array.isArray(S[E])?S[E]:[S[E]];for(let L=0,O=F.length;L<O;L++){let U=F[L],B=Array.isArray(U.value)?U.value:[U.value];for(let C=0,N=B.length;C<N;C++){let Y=B[C],P=p(Y),V=_%T,k=V%P.boundary,ie=V+k;_+=k,ie!==0&&T-ie<P.storage&&(_+=T-ie),U.__data=new Float32Array(P.storage/Float32Array.BYTES_PER_ELEMENT),U.__offset=_,_+=P.storage}}}let x=_%T;return x>0&&(_+=T-x),y.__size=_,y.__cache={},this}function p(y){let S={boundary:0,storage:0};return typeof y=="number"||typeof y=="boolean"?(S.boundary=4,S.storage=4):y.isVector2?(S.boundary=8,S.storage=8):y.isVector3||y.isColor?(S.boundary=16,S.storage=12):y.isVector4?(S.boundary=16,S.storage=16):y.isMatrix3?(S.boundary=48,S.storage=48):y.isMatrix4?(S.boundary=64,S.storage=64):y.isTexture?st("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(y)?(S.boundary=16,S.storage=y.byteLength):st("WebGLRenderer: Unsupported uniform value type.",y),S}function b(y){let S=y.target;S.removeEventListener("dispose",b);let _=a.indexOf(S.__bindingPointIndex);a.splice(_,1),i.deleteBuffer(r[S.id]),delete r[S.id],delete s[S.id]}function M(){for(let y in r)i.deleteBuffer(r[y]);a=[],r={},s={}}return{bind:c,update:l,dispose:M}}var rM=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),Di=null;function sM(){return Di===null&&(Di=new Gs(rM,16,16,wr,qn),Di.name="DFG_LUT",Di.minFilter=Bt,Di.magFilter=Bt,Di.wrapS=ri,Di.wrapT=ri,Di.generateMipmaps=!1,Di.needsUpdate=!0),Di}var Pc=class{constructor(e={}){let{canvas:t=am(),context:n=null,depth:r=!0,stencil:s=!1,alpha:a=!1,antialias:o=!1,premultipliedAlpha:c=!0,preserveDrawingBuffer:l=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:h=!1,reversedDepthBuffer:d=!1,outputBufferType:f=vn}=e;this.isWebGLRenderer=!0;let g;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");g=n.getContextAttributes().alpha}else g=a;let v=f,m=new Set([Zl,Yl,ql]),p=new Set([vn,mi,ea,ta,Gl,Wl]),b=new Uint32Array(4),M=new Int32Array(4),y=new D,S=null,_=null,T=[],x=[],E=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Wn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let R=this,F=!1,L=null,O=null,U=null,B=null;this._outputColorSpace=Wt;let C=0,N=0,Y=null,P=-1,V=null,k=new Pt,ie=new Pt,ce=null,de=new nt(0),G=0,ue=t.width,z=t.height,Z=1,be=null,Pe=null,ye=new Pt(0,0,ue,z),He=new Pt(0,0,ue,z),ut=!1,Me=new Ws,Ce=!1,Ze=!1,Te=new Ye,$=new D,J=new Pt,re={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},me=!1;function _e(){return Y===null?Z:1}let H=n;function tt(A,X){return t.getContext(A,X)}let Xe,I,w,W,j,se,he,fe,Q,ee,xe,Ae,Ee,Re,je,it,ct,q,Le,pe,Ne,Ie,ae;try{let A={alpha:!0,depth:r,stencil:s,antialias:o,premultipliedAlpha:c,preserveDrawingBuffer:l,powerPreference:u,failIfMajorPerformanceCaveat:h};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"186"}`),t.addEventListener("webglcontextlost",ze,!1),t.addEventListener("webglcontextrestored",ke,!1),t.addEventListener("webglcontextcreationerror",xt,!1),H===null){let X="webgl2";if(H=tt(X,A),H===null)throw tt(X)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}le()}catch(A){throw t.removeEventListener("webglcontextlost",ze,!1),t.removeEventListener("webglcontextrestored",ke,!1),t.removeEventListener("webglcontextcreationerror",xt,!1),lt("WebGLRenderer: "+A.message),A}function le(){Xe=new dv(H),Xe.init(),Ne=new Jb(H,Xe),I=new nv(H,Xe,e,Ne),w=new $b(H,Xe),I.reversedDepthBuffer&&d&&w.buffers.depth.setReversed(!0),O=H.createFramebuffer(),U=H.createFramebuffer(),B=H.createFramebuffer(),W=new mv(H),j=new Fb,se=new jb(H,Xe,w,j,I,Ne,W),he=new hv(R),fe=new xx(H),Ie=new ev(H,fe),Q=new fv(H,fe,W,Ie),ee=new xv(H,Q,fe,Ie,W),q=new gv(H,I,se),je=new iv(j),xe=new Db(R,he,Xe,I,Ie,je),Ae=new nM(R,j),Ee=new Bb,Re=new Wb(Xe),ct=new Q_(R,he,w,ee,g,c),it=new Kb(R,ee,I),ae=new iM(H,W,I,w),Le=new tv(H,Xe,W),pe=new pv(H,Xe,W),W.programs=xe.programs,R.capabilities=I,R.extensions=Xe,R.properties=j,R.renderLists=Ee,R.shadowMap=it,R.state=w,R.info=W}v!==vn&&(E=new _v(v,t.width,t.height,o,r,s));let ve=new Qh(R,H);this.xr=ve,this.getContext=function(){return H},this.getContextAttributes=function(){return H.getContextAttributes()},this.forceContextLoss=function(){let A=Xe.get("WEBGL_lose_context");A&&A.loseContext()},this.forceContextRestore=function(){let A=Xe.get("WEBGL_lose_context");A&&A.restoreContext()},this.getPixelRatio=function(){return Z},this.setPixelRatio=function(A){A!==void 0&&(Z=A,this.setSize(ue,z,!1))},this.getSize=function(A){return A.set(ue,z)},this.setSize=function(A,X,oe=!0){if(ve.isPresenting){st("WebGLRenderer: Can't change size while VR device is presenting.");return}ue=A,z=X,t.width=Math.floor(A*Z),t.height=Math.floor(X*Z),oe===!0&&(t.style.width=A+"px",t.style.height=X+"px"),E!==null&&E.setSize(t.width,t.height),this.setViewport(0,0,A,X)},this.getDrawingBufferSize=function(A){return A.set(ue*Z,z*Z).floor()},this.setDrawingBufferSize=function(A,X,oe){ue=A,z=X,Z=oe,t.width=Math.floor(A*oe),t.height=Math.floor(X*oe),this.setViewport(0,0,A,X)},this.setEffects=function(A){if(v===vn){lt("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(A){for(let X=0;X<A.length;X++)if(A[X].isOutputPass===!0){st("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}E.setEffects(A||[])},this.getCurrentViewport=function(A){return A.copy(k)},this.getViewport=function(A){return A.copy(ye)},this.setViewport=function(A,X,oe,ne){A.isVector4?ye.set(A.x,A.y,A.z,A.w):ye.set(A,X,oe,ne),w.viewport(k.copy(ye).multiplyScalar(Z).round())},this.getScissor=function(A){return A.copy(He)},this.setScissor=function(A,X,oe,ne){A.isVector4?He.set(A.x,A.y,A.z,A.w):He.set(A,X,oe,ne),w.scissor(ie.copy(He).multiplyScalar(Z).round())},this.getScissorTest=function(){return ut},this.setScissorTest=function(A){w.setScissorTest(ut=A)},this.setOpaqueSort=function(A){be=A},this.setTransparentSort=function(A){Pe=A},this.getClearColor=function(A){return A.copy(ct.getClearColor())},this.setClearColor=function(){ct.setClearColor(...arguments)},this.getClearAlpha=function(){return ct.getClearAlpha()},this.setClearAlpha=function(){ct.setClearAlpha(...arguments)},this.clear=function(A=!0,X=!0,oe=!0){let ne=0;if(A){let te=!1;if(Y!==null){let Fe=Y.texture.format;te=m.has(Fe)}if(te){let Fe=Y.texture.type,Ve=p.has(Fe),Oe=ct.getClearColor(),Ke=ct.getClearAlpha(),Qe=Oe.r,dt=Oe.g,pt=Oe.b;Ve?(b[0]=Qe,b[1]=dt,b[2]=pt,b[3]=Ke,H.clearBufferuiv(H.COLOR,0,b)):(M[0]=Qe,M[1]=dt,M[2]=pt,M[3]=Ke,H.clearBufferiv(H.COLOR,0,M))}else ne|=H.COLOR_BUFFER_BIT}X&&(ne|=H.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),oe&&(ne|=H.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),ne!==0&&H.clear(ne)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(A){A.setRenderer(this),L=A},this.dispose=function(){t.removeEventListener("webglcontextlost",ze,!1),t.removeEventListener("webglcontextrestored",ke,!1),t.removeEventListener("webglcontextcreationerror",xt,!1),ct.dispose(),Ee.dispose(),Re.dispose(),j.dispose(),he.dispose(),ee.dispose(),Ie.dispose(),ae.dispose(),xe.dispose(),ve.dispose(),ve.removeEventListener("sessionstart",Ar),ve.removeEventListener("sessionend",ai),$n.stop()};function ze(A){A.preventDefault(),Ua("WebGLRenderer: Context Lost."),F=!0}function ke(){Ua("WebGLRenderer: Context Restored."),F=!1;let A=W.autoReset,X=it.enabled,oe=it.autoUpdate,ne=it.needsUpdate,te=it.type;le(),W.autoReset=A,it.enabled=X,it.autoUpdate=oe,it.needsUpdate=ne,it.type=te}function xt(A){lt("WebGLRenderer: A WebGL context could not be created. Reason: ",A.statusMessage)}function Ct(A){let X=A.target;X.removeEventListener("dispose",Ct),kn(X)}function kn(A){Tr(A),j.remove(A)}function Tr(A){let X=j.get(A).programs;X!==void 0&&(X.forEach(function(oe){xe.releaseProgram(oe)}),A.isShaderMaterial&&xe.releaseShaderCache(A))}this.renderBufferDirect=function(A,X,oe,ne,te,Fe){X===null&&(X=re);let Ve=te.isMesh&&te.matrixWorld.determinantAffine()<0,Oe=ns(A,X,oe,ne,te);w.setMaterial(ne,Ve);let Ke=oe.index,Qe=1;if(ne.wireframe===!0){if(Ke=Q.getWireframeAttribute(oe),Ke===void 0)return;Qe=2}let dt=oe.drawRange,pt=oe.attributes.position,$e=dt.start*Qe,Mt=(dt.start+dt.count)*Qe;Fe!==null&&($e=Math.max($e,Fe.start*Qe),Mt=Math.min(Mt,(Fe.start+Fe.count)*Qe)),Ke!==null?($e=Math.max($e,0),Mt=Math.min(Mt,Ke.count)):pt!=null&&($e=Math.max($e,0),Mt=Math.min(Mt,pt.count));let zt=Mt-$e;if(zt<0||zt===1/0)return;Ie.setup(te,ne,Oe,oe,Ke);let Nt,At=Le;if(Ke!==null&&(Nt=fe.get(Ke),At=pe,At.setIndex(Nt)),te.isMesh)ne.wireframe===!0?(w.setLineWidth(ne.wireframeLinewidth*_e()),At.setMode(H.LINES)):At.setMode(H.TRIANGLES);else if(te.isLine){let Vt=ne.linewidth;Vt===void 0&&(Vt=1),w.setLineWidth(Vt*_e()),te.isLineSegments?At.setMode(H.LINES):te.isLineLoop?At.setMode(H.LINE_LOOP):At.setMode(H.LINE_STRIP)}else te.isPoints?At.setMode(H.POINTS):te.isSprite&&At.setMode(H.TRIANGLES);if(te.isBatchedMesh)if(Xe.get("WEBGL_multi_draw"))At.renderMultiDraw(te._multiDrawStarts,te._multiDrawCounts,te._multiDrawCount);else{let Vt=te._multiDrawStarts,Ge=te._multiDrawCounts,dn=te._multiDrawCount,vt=Ke?fe.get(Ke).bytesPerElement:1,Pn=j.get(ne).currentProgram.getUniforms();for(let jn=0;jn<dn;jn++)Pn.setValue(H,"_gl_DrawID",jn),At.render(Vt[jn]/vt,Ge[jn])}else if(te.isInstancedMesh)At.renderInstances($e,zt,te.count);else if(oe.isInstancedBufferGeometry){let Vt=oe._maxInstanceCount!==void 0?oe._maxInstanceCount:1/0,Ge=Math.min(oe.instanceCount,Vt);At.renderInstances($e,zt,Ge)}else At.render($e,zt)};function zi(A,X,oe,ne){L!==null&&A.isNodeMaterial&&L.setObject(ne,A),Ce===!0&&je.setState(A,oe,!1),A.transparent===!0&&A.side===pn&&A.forceSinglePass===!1?(A.side=In,A.needsUpdate=!0,Sn(A,X,ne),A.side=Dn,A.needsUpdate=!0,Sn(A,X,ne),A.side=pn):Sn(A,X,ne)}this.compile=function(A,X,oe=null){oe===null&&(oe=A),L!==null&&L.renderStart(A,X,oe),_=Re.get(oe),_.init(X),x.push(_),oe.traverseVisible(function(te){te.isLight&&te.layers.test(X.layers)&&(_.pushLight(te),te.castShadow&&_.pushShadow(te))}),A!==oe&&A.traverseVisible(function(te){te.isLight&&te.layers.test(X.layers)&&(_.pushLight(te),te.castShadow&&_.pushShadow(te))}),_.setupLights(),L!==null&&L.updateLights(_.state.lightsArray),Ze=this.localClippingEnabled,Ce=je.init(this.clippingPlanes,Ze),Ce===!0&&je.setGlobalState(this.clippingPlanes,X),L!==null&&it.render(_.state.shadowsArray,oe,X);let ne=new Set;return A.traverse(function(te){if(!(te.isMesh||te.isPoints||te.isLine||te.isSprite))return;let Fe=te.material;if(Fe)if(Array.isArray(Fe))for(let Ve=0;Ve<Fe.length;Ve++){let Oe=Fe[Ve];zi(Oe,oe,X,te),ne.add(Oe)}else zi(Fe,oe,X,te),ne.add(Fe)}),_=x.pop(),L!==null&&L.renderEnd(),ne},this.compileAsync=function(A,X,oe=null){let ne=this.compile(A,X,oe);return new Promise(te=>{function Fe(){if(ne.forEach(function(Ve){let Ke=j.get(Ve).currentProgram;(Ke===void 0||Ke.isReady())&&ne.delete(Ve)}),ne.size===0){te(A);return}setTimeout(Fe,10)}Xe.get("KHR_parallel_shader_compile")!==null?Fe():setTimeout(Fe,10)})};let mn=null;function yi(A){mn&&mn(A)}function Ar(){$n.stop()}function ai(){$n.start()}let $n=new Dm;$n.setAnimationLoop(yi),typeof self<"u"&&$n.setContext(self),this.setAnimationLoop=function(A){mn=A,ve.setAnimationLoop(A),A===null?$n.stop():$n.start()},ve.addEventListener("sessionstart",Ar),ve.addEventListener("sessionend",ai),this.render=function(A,X){if(X!==void 0&&X.isCamera!==!0){lt("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(F===!0)return;L!==null&&L.renderStart(A,X);let oe=ve.enabled===!0&&ve.isPresenting===!0,ne=E!==null&&(Y===null||oe)&&E.begin(R,Y);if(A.matrixWorldAutoUpdate===!0&&A.updateMatrixWorld(),X.parent===null&&X.matrixWorldAutoUpdate===!0&&X.updateMatrixWorld(),ve.enabled===!0&&ve.isPresenting===!0&&(E===null||E.isCompositing()===!1)&&(ve.cameraAutoUpdate===!0&&ve.updateCamera(X),X=ve.getCamera()),A.isScene===!0&&A.onBeforeRender(R,A,X,Y),_=Re.get(A,x.length),_.init(X),_.state.textureUnits=se.getTextureUnits(),x.push(_),Te.multiplyMatrices(X.projectionMatrix,X.matrixWorldInverse),Me.setFromProjectionMatrix(Te,hi,X.reversedDepth),Ze=this.localClippingEnabled,Ce=je.init(this.clippingPlanes,Ze),S=Ee.get(A,T.length),S.init(),T.push(S),ve.enabled===!0&&ve.isPresenting===!0){let Ve=R.xr.getDepthSensingMesh();Ve!==null&&Dt(Ve,X,-1/0,R.sortObjects)}Dt(A,X,0,R.sortObjects),S.finish(),L!==null&&L.updateLights(_.state.lightsArray),R.sortObjects===!0&&S.sort(be,Pe),me=ve.enabled===!1||ve.isPresenting===!1||ve.hasDepthSensing()===!1,me&&ct.addToRenderList(S,A),this.info.render.frame++,this.info.autoReset===!0&&this.info.reset(),Ce===!0&&je.beginShadows();let te=_.state.shadowsArray;if(it.render(te,A,X),Ce===!0&&je.endShadows(),(ne&&E.hasRenderPass())===!1){let Ve=S.opaque,Oe=S.transmissive;if(_.setupLights(),X.isArrayCamera){let Ke=X.cameras;if(Oe.length>0)for(let Qe=0,dt=Ke.length;Qe<dt;Qe++){let pt=Ke[Qe];Cr(Ve,Oe,A,pt)}me&&ct.render(A);for(let Qe=0,dt=Ke.length;Qe<dt;Qe++){let pt=Ke[Qe];Rr(S,A,pt,pt.viewport)}}else Oe.length>0&&Cr(Ve,Oe,A,X),me&&ct.render(A),Rr(S,A,X)}Y!==null&&N===0&&(se.updateMultisampleRenderTarget(Y),se.updateRenderTargetMipmap(Y)),ne&&E.end(R),A.isScene===!0&&A.onAfterRender(R,A,X),Ie.resetDefaultState(),P=-1,V=null,x.pop(),x.length>0?(_=x[x.length-1],se.setTextureUnits(_.state.textureUnits),Ce===!0&&je.setGlobalState(R.clippingPlanes,_.state.camera)):_=null,T.pop(),T.length>0?S=T[T.length-1]:S=null,L!==null&&L.renderEnd()};function Dt(A,X,oe,ne){if(A.visible===!1)return;if(A.layers.test(X.layers)){if(A.isGroup)oe=A.renderOrder;else if(A.isLOD)A.autoUpdate===!0&&A.update(X);else if(A.isLightProbeGrid)_.pushLightProbeGrid(A);else if(A.isLight)_.pushLight(A),A.castShadow&&_.pushShadow(A);else if(A.isSprite){if(!A.frustumCulled||A.intersectsFrustum(Me)){ne&&J.setFromMatrixPosition(A.matrixWorld).applyMatrix4(Te);let Ve=ee.update(A),Oe=A.material;Oe.visible&&S.push(A,Ve,Oe,oe,J.z,null,X)}}else if((A.isMesh||A.isLine||A.isPoints)&&(!A.frustumCulled||A.intersectsFrustum(Me))){let Ve=ee.update(A),Oe=A.material;if(ne&&(A.boundingSphere!==void 0?(A.boundingSphere===null&&A.computeBoundingSphere(),J.copy(A.boundingSphere.center)):(Ve.boundingSphere===null&&Ve.computeBoundingSphere(),J.copy(Ve.boundingSphere.center)),J.applyMatrix4(A.matrixWorld).applyMatrix4(Te)),Array.isArray(Oe)){let Ke=Ve.groups;for(let Qe=0,dt=Ke.length;Qe<dt;Qe++){let pt=Ke[Qe],$e=Oe[pt.materialIndex];$e&&$e.visible&&S.push(A,Ve,$e,oe,J.z,pt,X)}}else Oe.visible&&S.push(A,Ve,Oe,oe,J.z,null,X)}}let Fe=A.children;for(let Ve=0,Oe=Fe.length;Ve<Oe;Ve++)Dt(Fe[Ve],X,oe,ne)}function Rr(A,X,oe,ne){let{opaque:te,transmissive:Fe,transparent:Ve}=A;_.setupLightsView(oe),Ce===!0&&je.setGlobalState(R.clippingPlanes,oe),ne&&w.viewport(k.copy(ne)),te.length>0&&lr(te,X,oe),Fe.length>0&&lr(Fe,X,oe),Ve.length>0&&lr(Ve,X,oe),w.buffers.depth.setTest(!0),w.buffers.depth.setMask(!0),w.buffers.color.setMask(!0),w.setPolygonOffset(!1)}function Cr(A,X,oe,ne){if((oe.isScene===!0?oe.overrideMaterial:null)!==null)return;if(_.state.transmissionRenderTarget[ne.id]===void 0){let $e=Xe.has("EXT_color_buffer_half_float")||Xe.has("EXT_color_buffer_float");_.state.transmissionRenderTarget[ne.id]=new cn(1,1,{generateMipmaps:!0,type:$e?qn:vn,minFilter:pi,samples:Math.max(4,I.samples),stencilBuffer:s,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:gt.workingColorSpace})}let Fe=_.state.transmissionRenderTarget[ne.id],Ve=ne.viewport||k;Fe.setSize(Ve.z*R.transmissionResolutionScale,Ve.w*R.transmissionResolutionScale);let Oe=R.getRenderTarget(),Ke=R.getActiveCubeFace(),Qe=R.getActiveMipmapLevel();R.setRenderTarget(Fe),R.getClearColor(de),G=R.getClearAlpha(),G<1&&R.setClearColor(16777215,.5),R.clear(),me&&ct.render(oe);let dt=R.toneMapping;R.toneMapping=Wn;let pt=ne.viewport;if(ne.viewport!==void 0&&(ne.viewport=void 0),_.setupLightsView(ne),Ce===!0&&je.setGlobalState(R.clippingPlanes,ne),lr(A,oe,ne),se.updateMultisampleRenderTarget(Fe),se.updateRenderTargetMipmap(Fe),Xe.has("WEBGL_multisampled_render_to_texture")===!1){let $e=!1;for(let Mt=0,zt=X.length;Mt<zt;Mt++){let Nt=X[Mt],{object:At,geometry:Vt,material:Ge,group:dn}=Nt;if(Ge.side===pn&&At.layers.test(ne.layers)){let vt=Ge.side;Ge.side=In,Ge.needsUpdate=!0,Hi(At,oe,ne,Vt,Ge,dn),Ge.side=vt,Ge.needsUpdate=!0,$e=!0}}$e===!0&&(se.updateMultisampleRenderTarget(Fe),se.updateRenderTargetMipmap(Fe))}R.setRenderTarget(Oe,Ke,Qe),R.setClearColor(de,G),pt!==void 0&&(ne.viewport=pt),R.toneMapping=dt}function lr(A,X,oe){let ne=X.isScene===!0?X.overrideMaterial:null;for(let te=0,Fe=A.length;te<Fe;te++){let Ve=A[te],{object:Oe,geometry:Ke,group:Qe}=Ve,dt=Ve.material;dt.allowOverride===!0&&ne!==null&&(dt=ne),Oe.layers.test(oe.layers)&&Hi(Oe,X,oe,Ke,dt,Qe)}}function Hi(A,X,oe,ne,te,Fe){L!==null&&te.isNodeMaterial&&L.setObject(A,te),A.onBeforeRender(R,X,oe,ne,te,Fe),A.modelViewMatrix.multiplyMatrices(oe.matrixWorldInverse,A.matrixWorld),A.normalMatrix.getNormalMatrix(A.modelViewMatrix),te.onBeforeRender(R,X,oe,ne,A,Fe),te.transparent===!0&&te.side===pn&&te.forceSinglePass===!1?(te.side=In,te.needsUpdate=!0,R.renderBufferDirect(oe,X,ne,te,A,Fe),te.side=Dn,te.needsUpdate=!0,R.renderBufferDirect(oe,X,ne,te,A,Fe),te.side=pn):R.renderBufferDirect(oe,X,ne,te,A,Fe),A.onAfterRender(R,X,oe,ne,te,Fe)}function Sn(A,X,oe){X.isScene!==!0&&(X=re);let ne=j.get(A),te=_.state.lights,Fe=_.state.shadowsArray,Ve=te.state.version,Oe=xe.getParameters(A,te.state,Fe,X,oe,_.state.lightProbeGridArray),Ke=xe.getProgramCacheKey(Oe),Qe=ne.programs;ne.environment=A.isMeshStandardMaterial||A.isMeshLambertMaterial||A.isMeshPhongMaterial?X.environment:null,ne.fog=X.fog;let dt=A.isMeshStandardMaterial||A.isMeshLambertMaterial&&!A.envMap||A.isMeshPhongMaterial&&!A.envMap;ne.envMap=he.get(A.envMap||ne.environment,dt),ne.envMapRotation=ne.environment!==null&&A.envMap===null?X.environmentRotation:A.envMapRotation,Qe===void 0&&(A.addEventListener("dispose",Ct),Qe=new Map,ne.programs=Qe);let pt=Qe.get(Ke);if(pt!==void 0){if(ne.currentProgram===pt&&ne.lightsStateVersion===Ve)return Mo(A,Oe),pt}else Oe.uniforms=xe.getUniforms(A),L!==null&&A.isNodeMaterial&&L.build(A,oe,Oe),A.onBeforeCompile(Oe,R),pt=xe.acquireProgram(Oe,Ke),Qe.set(Ke,pt),ne.uniforms=Oe.uniforms;let $e=ne.uniforms;return(!A.isShaderMaterial&&!A.isRawShaderMaterial||A.clipping===!0)&&($e.clippingPlanes=je.uniform),Mo(A,Oe),ne.needsLights=pa(A),ne.lightsStateVersion=Ve,ne.needsLights&&($e.ambientLightColor.value=te.state.ambient,$e.lightProbe.value=te.state.probe,$e.sunLights.value=te.state.sun,$e.sunLightShadows.value=te.state.sunShadow,$e.directionalLights.value=te.state.directional,$e.directionalLightShadows.value=te.state.directionalShadow,$e.spotLights.value=te.state.spot,$e.spotLightShadows.value=te.state.spotShadow,$e.rectAreaLights.value=te.state.rectArea,$e.ltc_1.value=te.state.rectAreaLTC1,$e.ltc_2.value=te.state.rectAreaLTC2,$e.pointLights.value=te.state.point,$e.pointLightShadows.value=te.state.pointShadow,$e.hemisphereLights.value=te.state.hemi,$e.sunShadowMatrix.value=te.state.sunShadowMatrix,$e.sunShadowCascade.value=te.state.sunShadowCascade,$e.directionalShadowMatrix.value=te.state.directionalShadowMatrix,$e.spotLightMatrix.value=te.state.spotLightMatrix,$e.spotLightMap.value=te.state.spotLightMap,$e.pointShadowMatrix.value=te.state.pointShadowMatrix),ne.lightProbeGrid=_.state.lightProbeGridArray.length>0,ne.currentProgram=pt,ne.uniformsList=null,pt}function an(A){if(A.uniformsList===null){let X=A.currentProgram.getUniforms();A.uniformsList=sa.seqWithValue(X.seq,A.uniforms)}return A.uniformsList}function Mo(A,X){let oe=j.get(A);oe.outputColorSpace=X.outputColorSpace,oe.batching=X.batching,oe.batchingColor=X.batchingColor,oe.instancing=X.instancing,oe.instancingColor=X.instancingColor,oe.instancingMorph=X.instancingMorph,oe.skinning=X.skinning,oe.morphTargets=X.morphTargets,oe.morphNormals=X.morphNormals,oe.morphColors=X.morphColors,oe.morphTargetsCount=X.morphTargetsCount,oe.numClippingPlanes=X.numClippingPlanes,oe.numIntersection=X.numClipIntersection,oe.vertexAlphas=X.vertexAlphas,oe.vertexTangents=X.vertexTangents,oe.toneMapping=X.toneMapping}function qc(A,X){if(A.length===0)return null;if(A.length===1)return A[0].texture!==null?A[0]:null;y.setFromMatrixPosition(X.matrixWorld);for(let oe=0,ne=A.length;oe<ne;oe++){let te=A[oe];if(te.texture!==null&&te.boundingBox.containsPoint(y))return te}return null}function ns(A,X,oe,ne,te){X.isScene!==!0&&(X=re),se.resetTextureUnits();let Fe=X.fog,Ve=ne.isMeshStandardMaterial||ne.isMeshLambertMaterial||ne.isMeshPhongMaterial?X.environment:null,Oe=Y===null?R.outputColorSpace:Y.isXRRenderTarget===!0?Y.texture.colorSpace:gt.workingColorSpace,Ke=ne.isMeshStandardMaterial||ne.isMeshLambertMaterial&&!ne.envMap||ne.isMeshPhongMaterial&&!ne.envMap,Qe=he.get(ne.envMap||Ve,Ke),dt=ne.vertexColors===!0&&!!oe.attributes.color&&oe.attributes.color.itemSize===4,pt=!!oe.attributes.tangent&&(!!ne.normalMap||ne.anisotropy>0),$e=!!oe.morphAttributes.position,Mt=!!oe.morphAttributes.normal,zt=!!oe.morphAttributes.color,Nt=Wn;ne.toneMapped&&(Y===null||Y.isXRRenderTarget===!0)&&(Nt=R.toneMapping);let At=oe.morphAttributes.position||oe.morphAttributes.normal||oe.morphAttributes.color,Vt=At!==void 0?At.length:0,Ge=j.get(ne),dn=_.state.lights;if(Ce===!0&&(Ze===!0||A!==V)){let Ut=A===V&&ne.id===P;je.setState(ne,A,Ut)}let vt=!1;ne.version===Ge.__version?(Ge.needsLights&&Ge.lightsStateVersion!==dn.state.version||Ge.outputColorSpace!==Oe||te.isBatchedMesh&&Ge.batching===!1||!te.isBatchedMesh&&Ge.batching===!0||te.isBatchedMesh&&Ge.batchingColor===!0&&te._colorsTexture===null||te.isBatchedMesh&&Ge.batchingColor===!1&&te._colorsTexture!==null||te.isInstancedMesh&&Ge.instancing===!1||!te.isInstancedMesh&&Ge.instancing===!0||te.isSkinnedMesh&&Ge.skinning===!1||!te.isSkinnedMesh&&Ge.skinning===!0||te.isInstancedMesh&&Ge.instancingColor===!0&&te.instanceColor===null||te.isInstancedMesh&&Ge.instancingColor===!1&&te.instanceColor!==null||te.isInstancedMesh&&Ge.instancingMorph===!0&&te.morphTexture===null||te.isInstancedMesh&&Ge.instancingMorph===!1&&te.morphTexture!==null||Ge.envMap!==Qe||ne.fog===!0&&Ge.fog!==Fe||Ge.numClippingPlanes!==void 0&&(Ge.numClippingPlanes!==je.numPlanes||Ge.numIntersection!==je.numIntersection)||Ge.vertexAlphas!==dt||Ge.vertexTangents!==pt||Ge.morphTargets!==$e||Ge.morphNormals!==Mt||Ge.morphColors!==zt||Ge.toneMapping!==Nt||Ge.morphTargetsCount!==Vt||!!Ge.lightProbeGrid!=_.state.lightProbeGridArray.length>0)&&(vt=!0):(vt=!0,Ge.__version=ne.version);let Pn=Ge.currentProgram;vt===!0&&(Pn=Sn(ne,X,te),L&&ne.isNodeMaterial&&L.onUpdateProgram(ne,Pn,Ge));let jn=!1,_i=!1,cr=!1,St=Pn.getUniforms(),Ft=Ge.uniforms;if(w.useProgram(Pn.program)&&(jn=!0,_i=!0,cr=!0),ne.id!==P&&(P=ne.id,_i=!0),Ge.needsLights){let Ut=qc(_.state.lightProbeGridArray,te);Ge.lightProbeGrid!==Ut&&(Ge.lightProbeGrid=Ut,_i=!0)}if(jn||V!==A){w.buffers.depth.getReversed()&&A.reversedDepth!==!0&&(A._reversedDepth=!0,A.updateProjectionMatrix()),St.setValue(H,"projectionMatrix",A.projectionMatrix),St.setValue(H,"viewMatrix",A.matrixWorldInverse);let bi=St.map.cameraPosition;bi!==void 0&&bi.setValue(H,$.setFromMatrixPosition(A.matrixWorld)),I.logarithmicDepthBuffer&&St.setValue(H,"logDepthBufFC",2/(Math.log(A.far+1)/Math.LN2)),(ne.isMeshPhongMaterial||ne.isMeshToonMaterial||ne.isMeshLambertMaterial||ne.isMeshBasicMaterial||ne.isMeshStandardMaterial||ne.isShaderMaterial)&&St.setValue(H,"isOrthographic",A.isOrthographicCamera===!0),V!==A&&(V=A,_i=!0,cr=!0)}if(Ge.needsLights&&(dn.state.sunShadowMap.length>0&&St.setValue(H,"sunShadowMap",dn.state.sunShadowMap,se),dn.state.directionalShadowMap.length>0&&St.setValue(H,"directionalShadowMap",dn.state.directionalShadowMap,se),dn.state.spotShadowMap.length>0&&St.setValue(H,"spotShadowMap",dn.state.spotShadowMap,se),dn.state.pointShadowMap.length>0&&St.setValue(H,"pointShadowMap",dn.state.pointShadowMap,se)),te.isSkinnedMesh){St.setOptional(H,te,"bindMatrix"),St.setOptional(H,te,"bindMatrixInverse");let Ut=te.skeleton;Ut&&(Ut.boneTexture===null&&Ut.computeBoneTexture(),St.setValue(H,"boneTexture",Ut.boneTexture,se))}te.isBatchedMesh&&(St.setOptional(H,te,"batchingTexture"),St.setValue(H,"batchingTexture",te._matricesTexture,se),St.setOptional(H,te,"batchingIdTexture"),St.setValue(H,"batchingIdTexture",te._indirectTexture,se),St.setOptional(H,te,"batchingColorTexture"),te._colorsTexture!==null&&St.setValue(H,"batchingColorTexture",te._colorsTexture,se));let vi=oe.morphAttributes;if((vi.position!==void 0||vi.normal!==void 0||vi.color!==void 0)&&q.update(te,oe,Pn),(_i||Ge.receiveShadow!==te.receiveShadow)&&(Ge.receiveShadow=te.receiveShadow,St.setValue(H,"receiveShadow",te.receiveShadow)),(ne.isMeshStandardMaterial||ne.isMeshLambertMaterial||ne.isMeshPhongMaterial)&&ne.envMap===null&&X.environment!==null&&(Ft.envMapIntensity.value=X.environmentIntensity),Ft.dfgLUT!==void 0&&(Ft.dfgLUT.value=sM()),_i){if(St.setValue(H,"toneMappingExposure",R.toneMappingExposure),Ge.needsLights&&fa(Ft,cr),Fe&&ne.fog===!0&&Ae.refreshFogUniforms(Ft,Fe),Ae.refreshMaterialUniforms(Ft,ne,Z,z,_.state.transmissionRenderTarget[A.id]),Ge.needsLights&&Ge.lightProbeGrid){let Ut=Ge.lightProbeGrid;Ft.probesSH.value=Ut.texture,Ft.probesMin.value.copy(Ut.boundingBox.min),Ft.probesMax.value.copy(Ut.boundingBox.max),Ft.probesResolution.value.copy(Ut.resolution)}sa.upload(H,an(Ge),Ft,se)}if(ne.isShaderMaterial&&ne.uniformsNeedUpdate===!0&&(sa.upload(H,an(Ge),Ft,se),ne.uniformsNeedUpdate=!1),ne.isSpriteMaterial&&St.setValue(H,"center",te.center),St.setValue(H,"modelViewMatrix",te.modelViewMatrix),St.setValue(H,"normalMatrix",te.normalMatrix),St.setValue(H,"modelMatrix",te.matrixWorld),ne.uniformsGroups!==void 0){let Ut=ne.uniformsGroups;for(let bi=0,ge=Ut.length;bi<ge;bi++){let K=Ut[bi];ae.update(K,Pn),ae.bind(K,Pn)}}return Pn}function fa(A,X){A.ambientLightColor.needsUpdate=X,A.lightProbe.needsUpdate=X,A.sunLights.needsUpdate=X,A.sunLightShadows.needsUpdate=X,A.directionalLights.needsUpdate=X,A.directionalLightShadows.needsUpdate=X,A.pointLights.needsUpdate=X,A.pointLightShadows.needsUpdate=X,A.spotLights.needsUpdate=X,A.spotLightShadows.needsUpdate=X,A.rectAreaLights.needsUpdate=X,A.hemisphereLights.needsUpdate=X}function pa(A){return A.isMeshLambertMaterial||A.isMeshToonMaterial||A.isMeshPhongMaterial||A.isMeshStandardMaterial||A.isShadowMaterial||A.isShaderMaterial&&A.lights===!0}this.getActiveCubeFace=function(){return C},this.getActiveMipmapLevel=function(){return N},this.getRenderTarget=function(){return Y},this.setRenderTargetTextures=function(A,X,oe){let ne=j.get(A);ne.__autoAllocateDepthBuffer=A.resolveDepthBuffer===!1,ne.__autoAllocateDepthBuffer===!1&&(ne.__useRenderToTexture=!1),j.get(A.texture).__webglTexture=X,j.get(A.depthTexture).__webglTexture=ne.__autoAllocateDepthBuffer?void 0:oe,ne.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(A,X){let oe=j.get(A);oe.__webglFramebuffer=X,oe.__useDefaultFramebuffer=X===void 0},this.setRenderTarget=function(A,X=0,oe=0){Y=A,C=X,N=oe;let ne=null,te=!1,Fe=!1;if(A){let Oe=j.get(A);if(Oe.__useDefaultFramebuffer!==void 0){w.bindFramebuffer(H.FRAMEBUFFER,Oe.__webglFramebuffer),k.copy(A.viewport),ie.copy(A.scissor),ce=A.scissorTest,w.viewport(k),w.scissor(ie),w.setScissorTest(ce),P=-1;return}else if(Oe.__webglFramebuffer===void 0)se.setupRenderTarget(A);else if(Oe.__hasExternalTextures)se.rebindTextures(A,j.get(A.texture).__webglTexture,j.get(A.depthTexture).__webglTexture);else if(A.depthBuffer){let dt=A.depthTexture;if(Oe.__boundDepthTexture!==dt){if(dt!==null&&j.has(dt)&&(A.width!==dt.image.width||A.height!==dt.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");se.setupDepthRenderbuffer(A)}}let Ke=A.texture;(Ke.isData3DTexture||Ke.isDataArrayTexture||Ke.isCompressedArrayTexture)&&(Fe=!0);let Qe=j.get(A).__webglFramebuffer;A.isWebGLCubeRenderTarget?(Array.isArray(Qe[X])?ne=Qe[X][oe]:ne=Qe[X],te=!0):A.samples>0&&se.useMultisampledRTT(A)===!1?ne=j.get(A).__webglMultisampledFramebuffer:Array.isArray(Qe)?ne=Qe[oe]:ne=Qe,k.copy(A.viewport),ie.copy(A.scissor),ce=A.scissorTest}else k.copy(ye).multiplyScalar(Z).floor(),ie.copy(He).multiplyScalar(Z).floor(),ce=ut;if(oe!==0&&(ne=O),w.bindFramebuffer(H.FRAMEBUFFER,ne)&&w.drawBuffers(A,ne),w.viewport(k),w.scissor(ie),w.setScissorTest(ce),te){let Oe=j.get(A.texture);H.framebufferTexture2D(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_CUBE_MAP_POSITIVE_X+X,Oe.__webglTexture,oe)}else if(Fe){let Oe=X;for(let Ke=0;Ke<A.textures.length;Ke++){let Qe=j.get(A.textures[Ke]);H.framebufferTextureLayer(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0+Ke,Qe.__webglTexture,oe,Oe)}}else if(A!==null&&oe!==0){let Oe=j.get(A.texture);H.framebufferTexture2D(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,Oe.__webglTexture,oe)}P=-1};function ma(A){let X=j.get(A);return(X.__readFormat!==A.format||X.__readType!==A.type)&&(X.__readFormat=A.format,X.__readType=A.type,X.__formatReadable=I.textureFormatReadable(A.format),X.__typeReadable=I.textureTypeReadable(A.type)),X}this.readRenderTargetPixels=function(A,X,oe,ne,te,Fe,Ve,Oe=0){if(!(A&&A.isWebGLRenderTarget)){lt("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ke=j.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&Ve!==void 0&&(Ke=Ke[Ve]),Ke){w.bindFramebuffer(H.FRAMEBUFFER,Ke);try{let Qe=A.textures[Oe],dt=Qe.format,pt=Qe.type;A.textures.length>1&&H.readBuffer(H.COLOR_ATTACHMENT0+Oe);let $e=ma(Qe);if($e.__formatReadable===!1){lt("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if($e.__typeReadable===!1){lt("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}X>=0&&X<=A.width-ne&&oe>=0&&oe<=A.height-te&&H.readPixels(X,oe,ne,te,Ne.convert(dt),Ne.convert(pt),Fe)}finally{let Qe=Y!==null?j.get(Y).__webglFramebuffer:null;w.bindFramebuffer(H.FRAMEBUFFER,Qe)}}},this.readRenderTargetPixelsAsync=async function(A,X,oe,ne,te,Fe,Ve,Oe=0){if(!(A&&A.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ke=j.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&Ve!==void 0&&(Ke=Ke[Ve]),Ke)if(X>=0&&X<=A.width-ne&&oe>=0&&oe<=A.height-te){w.bindFramebuffer(H.FRAMEBUFFER,Ke);let Qe=A.textures[Oe],dt=Qe.format,pt=Qe.type;A.textures.length>1&&H.readBuffer(H.COLOR_ATTACHMENT0+Oe);let $e=ma(Qe);if($e.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if($e.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let Mt=H.createBuffer();H.bindBuffer(H.PIXEL_PACK_BUFFER,Mt),H.bufferData(H.PIXEL_PACK_BUFFER,Fe.byteLength,H.STREAM_READ),H.readPixels(X,oe,ne,te,Ne.convert(dt),Ne.convert(pt),0),H.bindBuffer(H.PIXEL_PACK_BUFFER,null);let zt=Y!==null?j.get(Y).__webglFramebuffer:null;w.bindFramebuffer(H.FRAMEBUFFER,zt);let Nt=H.fenceSync(H.SYNC_GPU_COMMANDS_COMPLETE,0);return H.flush(),await lm(H,Nt,4),H.bindBuffer(H.PIXEL_PACK_BUFFER,Mt),H.getBufferSubData(H.PIXEL_PACK_BUFFER,0,Fe),H.bindBuffer(H.PIXEL_PACK_BUFFER,null),H.deleteBuffer(Mt),H.deleteSync(Nt),Fe}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(A,X=null,oe=0){let ne=Math.pow(2,-oe),te=Math.floor(A.image.width*ne),Fe=Math.floor(A.image.height*ne),Ve=X!==null?X.x:0,Oe=X!==null?X.y:0;se.setTexture2D(A,0),H.copyTexSubImage2D(H.TEXTURE_2D,oe,0,0,Ve,Oe,te,Fe),w.unbindTexture()},this.copyTextureToTexture=function(A,X,oe=null,ne=null,te=0,Fe=0){let Ve,Oe,Ke,Qe,dt,pt,$e,Mt,zt,Nt=A.isCompressedTexture?A.mipmaps[Fe]:A.image;if(oe!==null)Ve=oe.max.x-oe.min.x,Oe=oe.max.y-oe.min.y,Ke=oe.isBox3?oe.max.z-oe.min.z:1,Qe=oe.min.x,dt=oe.min.y,pt=oe.isBox3?oe.min.z:0;else{let Ft=Math.pow(2,-te);Ve=Math.floor(Nt.width*Ft),Oe=Math.floor(Nt.height*Ft),A.isDataArrayTexture?Ke=Nt.depth:A.isData3DTexture?Ke=Math.floor(Nt.depth*Ft):Ke=1,Qe=0,dt=0,pt=0}ne!==null?($e=ne.x,Mt=ne.y,zt=ne.z):($e=0,Mt=0,zt=0);let At=Ne.convert(X.format),Vt=Ne.convert(X.type),Ge;X.isData3DTexture?(se.setTexture3D(X,0),Ge=H.TEXTURE_3D):X.isDataArrayTexture||X.isCompressedArrayTexture?(se.setTexture2DArray(X,0),Ge=H.TEXTURE_2D_ARRAY):(se.setTexture2D(X,0),Ge=H.TEXTURE_2D),w.activeTexture(H.TEXTURE0),w.pixelStorei(H.UNPACK_FLIP_Y_WEBGL,X.flipY),w.pixelStorei(H.UNPACK_PREMULTIPLY_ALPHA_WEBGL,X.premultiplyAlpha),w.pixelStorei(H.UNPACK_ALIGNMENT,X.unpackAlignment);let dn=w.getParameter(H.UNPACK_ROW_LENGTH),vt=w.getParameter(H.UNPACK_IMAGE_HEIGHT),Pn=w.getParameter(H.UNPACK_SKIP_PIXELS),jn=w.getParameter(H.UNPACK_SKIP_ROWS),_i=w.getParameter(H.UNPACK_SKIP_IMAGES);w.pixelStorei(H.UNPACK_ROW_LENGTH,Nt.width),w.pixelStorei(H.UNPACK_IMAGE_HEIGHT,Nt.height),w.pixelStorei(H.UNPACK_SKIP_PIXELS,Qe),w.pixelStorei(H.UNPACK_SKIP_ROWS,dt),w.pixelStorei(H.UNPACK_SKIP_IMAGES,pt);let cr=A.isDataArrayTexture||A.isData3DTexture,St=X.isDataArrayTexture||X.isData3DTexture;if(A.isDepthTexture){let Ft=j.get(A),vi=j.get(X),Ut=j.get(Ft.__renderTarget),bi=j.get(vi.__renderTarget);w.bindFramebuffer(H.READ_FRAMEBUFFER,Ut.__webglFramebuffer),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,bi.__webglFramebuffer);for(let ge=0;ge<Ke;ge++)cr&&(H.framebufferTextureLayer(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,j.get(A).__webglTexture,te,pt+ge),H.framebufferTextureLayer(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,j.get(X).__webglTexture,Fe,zt+ge)),H.blitFramebuffer(Qe,dt,Ve,Oe,$e,Mt,Ve,Oe,H.DEPTH_BUFFER_BIT,H.NEAREST);w.bindFramebuffer(H.READ_FRAMEBUFFER,null),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,null)}else if(te!==0||A.isRenderTargetTexture||j.has(A)){let Ft=j.get(A),vi=j.get(X);w.bindFramebuffer(H.READ_FRAMEBUFFER,U),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,B);for(let Ut=0;Ut<Ke;Ut++)cr?H.framebufferTextureLayer(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,Ft.__webglTexture,te,pt+Ut):H.framebufferTexture2D(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,Ft.__webglTexture,te),St?H.framebufferTextureLayer(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,vi.__webglTexture,Fe,zt+Ut):H.framebufferTexture2D(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,vi.__webglTexture,Fe),te!==0?H.blitFramebuffer(Qe,dt,Ve,Oe,$e,Mt,Ve,Oe,H.COLOR_BUFFER_BIT,H.NEAREST):St?H.copyTexSubImage3D(Ge,Fe,$e,Mt,zt+Ut,Qe,dt,Ve,Oe):H.copyTexSubImage2D(Ge,Fe,$e,Mt,Qe,dt,Ve,Oe);w.bindFramebuffer(H.READ_FRAMEBUFFER,null),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,null)}else St?A.isDataTexture||A.isData3DTexture?H.texSubImage3D(Ge,Fe,$e,Mt,zt,Ve,Oe,Ke,At,Vt,Nt.data):X.isCompressedArrayTexture?H.compressedTexSubImage3D(Ge,Fe,$e,Mt,zt,Ve,Oe,Ke,At,Nt.data):H.texSubImage3D(Ge,Fe,$e,Mt,zt,Ve,Oe,Ke,At,Vt,Nt):A.isDataTexture?H.texSubImage2D(H.TEXTURE_2D,Fe,$e,Mt,Ve,Oe,At,Vt,Nt.data):A.isCompressedTexture?H.compressedTexSubImage2D(H.TEXTURE_2D,Fe,$e,Mt,Nt.width,Nt.height,At,Nt.data):H.texSubImage2D(H.TEXTURE_2D,Fe,$e,Mt,Ve,Oe,At,Vt,Nt);w.pixelStorei(H.UNPACK_ROW_LENGTH,dn),w.pixelStorei(H.UNPACK_IMAGE_HEIGHT,vt),w.pixelStorei(H.UNPACK_SKIP_PIXELS,Pn),w.pixelStorei(H.UNPACK_SKIP_ROWS,jn),w.pixelStorei(H.UNPACK_SKIP_IMAGES,_i),Fe===0&&X.generateMipmaps&&H.generateMipmap(Ge),w.unbindTexture()},this.initRenderTarget=function(A){j.get(A).__webglFramebuffer===void 0&&se.setupRenderTarget(A)},this.initTexture=function(A){A.isCubeTexture?se.setTextureCube(A,0):A.isData3DTexture?se.setTexture3D(A,0):A.isDataArrayTexture||A.isCompressedArrayTexture?se.setTexture2DArray(A,0):se.setTexture2D(A,0),w.unbindTexture()},this.resetState=function(){C=0,N=0,Y=null,w.reset(),Ie.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return hi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=gt._getDrawingBufferColorSpace(e),t.unpackColorSpace=gt._getUnpackColorSpace()}};function Vm(i,e,t,n,{maxOffset:r=.16,maxFraction:s=.2,hipLimits:a=[22,15],kneeLimit:o=30,hipTwist:c=0,iterations:l=14}={}){if(e.parent!==i||t.parent!==e)throw new Error("Invalid leg chain");let u=N=>N.getWorldPosition(new D),h=[i,e,t].map(N=>N.quaternion.clone());i.updateWorldMatrix(!0,!0);let d=u(i),f=u(e),g=u(t),v=d.distanceTo(f)+f.distanceTo(g),m=n.clone().sub(g);if(![...n.toArray(),v].every(Number.isFinite)||v<.05)throw new Error("Invalid leg target");m.clampLength(0,Math.min(r,v*s));let p=g.clone().add(m),b=f.clone().sub(d).cross(g.clone().sub(f));if(b.lengthSq()<1e-8)return{accepted:!1,reason:"straight-leg-pole"};b.normalize();function M(N,Y){let P=u(N);return N.worldToLocal(P.clone().add(Y)).sub(N.worldToLocal(P)).normalize()}let y=M(i,b),S=M(e,b),_=f.clone().sub(d).normalize(),T=M(i,new D().crossVectors(b,_).normalize()),x=Math.PI-d.clone().sub(f).angleTo(g.clone().sub(f)),E=c?[0,0,0,0]:[0,0,0],R=[Se.degToRad(a[0]),Se.degToRad(a[1]),...c?[Se.degToRad(c)]:[],Se.degToRad(o)],F=M(i,_);function L(N){return i.quaternion.copy(h[0]).multiply(new qe().setFromAxisAngle(y,N[0])).multiply(new qe().setFromAxisAngle(T,N[1])),c&&i.quaternion.multiply(new qe().setFromAxisAngle(F,N[2])),e.quaternion.copy(h[1]).multiply(new qe().setFromAxisAngle(S,N[N.length-1])),t.quaternion.copy(h[2]),i.updateWorldMatrix(!0,!0),u(t)}function O(){let N=u(i),Y=u(e),P=u(t),V=Y.clone().sub(N).cross(P.clone().sub(Y)),k=Math.PI-N.clone().sub(Y).angleTo(P.clone().sub(Y));return V.dot(b)>0&&k>=Math.min(x,Se.degToRad(5))-.001&&k<=Math.max(x,Se.degToRad(150))+.001}let U=E.slice(),B=g.distanceToSquared(p),C=.001;for(let N=0;N<l;N++){let Y=L(E),P=p.clone().sub(Y);if(P.length()<8e-4)break;let V=E.map((G,ue)=>{let z=E.slice();return z[ue]+=C,L(z).sub(Y).multiplyScalar(1/C)});L(E);let k=new ht().set(...[0,1,2].flatMap(G=>[0,1,2].map(ue=>V.reduce((z,Z)=>z+Z.getComponent(G)*Z.getComponent(ue),0)+(G===ue?5e-4:0)))),ie=P.clone().applyMatrix3(k.invert()),ce=V.map(G=>G.dot(ie)),de=!1;for(let G of[1,.5,.25,.125]){let ue=E.map((Z,be)=>Se.clamp(Z+Se.clamp(ce[be],-.15,.15)*G,-R[be],R[be]));if(L(ue),!O())continue;let z=u(t).distanceToSquared(p);if(!(z>=B)){U=ue.slice(),B=z,E.splice(0,E.length,...ue),de=!0;break}}if(!de)break}return L(U),{accepted:!0,angles:U,offset:m.length(),error:Math.sqrt(B),nativeFlex:x,flex:Math.PI-u(i).sub(u(e)).angleTo(u(t).sub(u(e))),kneePlaneDot:u(e).sub(u(i)).cross(u(t).sub(u(e))).normalize().dot(b)}}function Gm(i,e,t,n,r,s,a="Enya"){let o=r?.schema==="snowbreak-official-scenes/1";if(o&&r.characterId!==a)throw new Error("Scene interaction character mismatch");let c=o||r?.schema==="enya-official-scenes/1"?r.profiles:[];if(!Array.isArray(c)||c.length>16||new Set(c.map($=>$.id)).size!==c.length)throw new Error("Invalid scene profiles");if(o)for(let $ of c){if(typeof $.id!="string"||!Array.isArray($.contacts)||$.contacts.length>16)throw new Error("Invalid source contacts");for(let J of $.contacts){if(typeof J.bone!="string"||!["ik","unsupported"].includes(J.kind))throw new Error("Unknown source contact");if(J.kind==="ik"&&(!i.getObjectByName(J.ikBone)||!J.drag||!J.sizeCm||![J.sizeCm.X,J.sizeCm.Y,J.sizeCm.Z,...Object.values(J.drag.ScreenPercentToWorld||{}),...Object.values(J.drag.WorldSpaceLimit||{}),...Object.values(J.drag.WorldSpaceLmitLeftUp||{}),J.drag.DragRecoverTime].every(Number.isFinite)))throw new Error("Invalid source IK limits")}}let l={},u=[],h=null,d=!1,f=null,g=[],v=null,m={},p="",b=!0,M=new Map,y=new Map,S=new Map,_=new Map,T=new Map,x=$=>$.getWorldPosition(new D),E=()=>c.find($=>$.id===(l.scene?.()||"main")),R=()=>a==="Enya"&&["show_04","show_05"].includes(E()?.id),F=()=>R()||b,L=()=>(E()?.contacts||[]).filter($=>$.kind==="ik"),O=document.createElement("div");O.style.cssText="position:fixed;inset:0;pointer-events:none;z-index:3",document.body.append(O);let U=document.createElement("div");O.append(U);let B=document.createElement("button");B.textContent="\u8FD8\u539F\u817F\u90E8",B.style.cssText="position:fixed;right:5%;top:24%;pointer-events:auto;border:1px solid #8fc9ab;border-radius:18px;background:#203b32dd;color:white;padding:8px",B.onclick=()=>Pe("lower_legs"),O.append(B);function C(){for(let $ of u)$.bone.quaternion.copy($.base);u=[]}function N(){return(E()?.contacts||[]).map($=>{let J=i.getObjectByName($.bone);if(!J)return null;let re=x(J).project(e),me=t.getBoundingClientRect();return{id:$.id,label:/Foot/.test($.bone)?$.bone.includes("-L-")?"\u5DE6\u811A":"\u53F3\u811A":/Hand/.test($.bone)?"\u624B\u90E8":"\u5934\u90E8",x:me.left+(re.x+1)*me.width/2,y:me.top+(1-re.y)*me.height/2,supportedIK:$.kind==="ik"}}).filter(Boolean)}function Y($){let J=i.getObjectByName($.ikBone),re=J?.parent,me=re?.parent;if(!me?.isBone||!re?.isBone)throw Error("\u817F\u90E8\u9AA8\u9ABC\u5C42\u7EA7\u4E0D\u5B8C\u6574");return i.updateWorldMatrix(!0,!0),{contact:$,foot:J,calf:re,thigh:me,base:[me,re,J].map(_e=>_e.quaternion.clone()),anchor:i.worldToLocal(x(J)),offset:new D,dx:0,dy:0}}function P($){if(!$?.alphaVerified)return null;for(let J of L()){let re=i.getObjectByName(J.ikBone),me=re?.worldToLocal(new D().fromArray($.point)),_e=J.sizeCm;if(me&&Math.abs(me.x)<_e.X*.01&&Math.abs(me.y)<_e.Z*.01&&Math.abs(me.z)<_e.Y*.01)return J}for(let J of L()){let re=J.ikBone.includes("-L-")?"L":"R";if(($.skinBones||[]).some(me=>me?.startsWith("Bip001-"+re+"-")&&/Thigh|Calf|Foot/.test(me)))return J}return null}function V($,J){if(!J||t.dataset.snowbreakPaused==="true"||t.dataset.snowbreakFrameEdit==="true"||document.querySelector("#snowSurfaceEdit")?.checked)return;for(let[tt,Xe]of M)Xe.contact.ikBone===J.ikBone&&ie(tt,!0);$.preventDefault(),$.stopImmediatePropagation(),l.beforeDrag?.();let re=y.get(J.ikBone),me=re?i.worldToLocal(x(re.foot)):null;C();let _e=Y(J);re&&(_e.base=re.base,_e.anchor=me),S.delete(J.ikBone);let H=!1;try{t.setPointerCapture($.pointerId),H=!0}catch{}Object.assign(_e,{pointerId:$.pointerId,x:$.clientX,y:$.clientY,dragging:!1,triggered:!1,captured:H,pendingTrigger:null,pendingVoiceId:J.voiceId||null}),M.set($.pointerId,_e),f={contact:J.id,handle:$.target?.dataset?.legHandle||null},l.interacting?.(!0),!b&&J.voiceId&&l.voice?.(J.voiceId)}function k($){V($,P(n($.clientX,$.clientY)))}function ie($,J=!1){let re=M.get($);if(re){M.delete($);try{t.hasPointerCapture($)&&t.releasePointerCapture($)}catch{}M.size===0&&l.interacting?.(!1),re.dragging&&(!J&&(R()||b&&!re.pendingTrigger)?(y.set(re.contact.ikBone,re),p="\u5DF2\u4FDD\u6301\u817F\u90E8\u8C03\u6574\uFF1B\u677E\u624B\u540E\u518D\u56DE\u5E94\uFF0C\u53EF\u968F\u65F6\u8FD8\u539F\u817F\u90E8\u3002"):y.has(re.contact.ikBone)||S.set(re.contact.ikBone,{...re,releasedAt:performance.now()})),J||(re.pendingTrigger?(h=re.pendingTrigger,l.reaction?.(re.pendingTrigger.sampleId)):!re.dragging&&re.pendingVoiceId&&!b&&l.voice?.(re.pendingVoiceId),l.event?.({type:"touch",region:"leg",label:re.contact.ikBone.includes("-L-")?"\u5DE6\u817F\uFF0F\u811A":"\u53F3\u817F\uFF0F\u811A",gesture:re.dragging?"drag":"tap",dx:Math.round(re.dx*10)/10,dy:Math.round(re.dy*10)/10,held:y.has(re.contact.ikBone),source:"bounded-leg-control",confidence:1,completed:!0}))}}function ce($,J,re){return re?.endsWith("::Less")?$<J:re?.endsWith("::Greater")?$>J:null}function de($){let J=M.get($.pointerId);if(!J||($.stopImmediatePropagation(),!J.dragging&&Math.hypot($.clientX-J.x,$.clientY-J.y)<5))return;J.dragging=!0;let re=t.getBoundingClientRect(),me=J.contact.drag,_e=F()?55:0,H=($.clientX-J.x)/Math.max(1,re.width)*(F()?100:me.ScreenPercentToWorld?.X||0),tt=($.clientY-J.y)/Math.max(1,re.height)*(F()?100:me.ScreenPercentToWorld?.Y||0);J.dx=Se.clamp(H,-Math.max(_e,me.WorldSpaceLmitLeftUp?.X||0),Math.max(_e,me.WorldSpaceLimit?.X||0)),J.dy=Se.clamp(tt,-Math.max(_e,me.WorldSpaceLmitLeftUp?.Y||0),Math.max(_e,me.WorldSpaceLimit?.Y||0));let Xe=new D().setFromMatrixColumn(e.matrixWorld,0),I=new D().setFromMatrixColumn(e.matrixWorld,1),w=Xe.multiplyScalar(J.dx*.01).addScaledVector(I,-J.dy*.01);if(J.offset.copy(i.worldToLocal(i.getWorldPosition(new D).add(w))),!R())for(let W of J.contact.thresholds||[]){let j=[ce(J.dx,W.limit.X,W.xCompare),ce(J.dy,W.limit.Y,W.yCompare)].filter(se=>se!==null);if(!J.triggered&&j.length&&j.every(Boolean)){J.triggered=!0;let se={sampleId:W.sampleId,dx:J.dx,dy:J.dy,source:"serialized-drag-threshold"};b?J.pendingTrigger=se:(h=se,ie($.pointerId),l.reaction?.(W.sampleId));break}}}function G($){M.has($.pointerId)&&($.stopImmediatePropagation(),ie($.pointerId))}function ue($){ie($.pointerId,!0)}function z(){for(let $ of[...M.keys()])ie($,!0);C()}function Z(){z(),y.clear(),S.clear(),T.clear(),p=""}function be(){let $=L().map(J=>J.ikBone.includes("-L-")?"left":"right");return[...new Set($.map(J=>"raise_"+J+"_leg")),...$.includes("left")&&$.includes("right")?["spread_legs"]:[],...$.length?["lower_legs"]:[]]}function Pe($){if(!be().includes($))throw Error("\u5F53\u524D\u59FF\u52BF\u672A\u7ED1\u5B9A\u8BE5\u817F\u90E8\u52A8\u4F5C");if(z(),$==="lower_legs"){for(let[me,_e]of y)S.set(me,{..._e,releasedAt:performance.now()});y.clear(),p="\u6B63\u5728\u653E\u4E0B\u53CC\u817F\uFF0C\u6062\u590D\u5F53\u524D\u539F\u4F5C\u59FF\u6001\u3002";return}C();let J=L(),re=J.filter(me=>$==="spread_legs"||$.includes(me.ikBone.includes("-L-")?"left":"right"));for(let me of re){let _e=Y(me),H=i.getObjectByName(me.ikBone.includes("-L-")?"Bip001-R-Thigh":"Bip001-L-Thigh"),tt=x(_e.thigh).sub(x(H||_e.thigh.parent));if(tt.lengthSq()<1e-8)continue;tt.normalize();let Xe=new D(0,1,0).transformDirection(i.matrixWorld),I=x(_e.thigh).distanceTo(x(_e.calf))+x(_e.calf).distanceTo(x(_e.foot)),w=$==="spread_legs"?tt.multiplyScalar(I*(R()?.48:.18)).addScaledVector(Xe,I*.08):Xe.multiplyScalar(I*(R()?.36:.18)).addScaledVector(x(_e.thigh).sub(x(_e.foot)).normalize(),I*(R()?.2:0));_e.offset.copy(i.worldToLocal(i.getWorldPosition(new D).add(w))),_e.startedAt=performance.now(),y.set(me.ikBone,_e),S.delete(me.ikBone)}p=$==="spread_legs"?"\u6B63\u5728\u6309\u5173\u8282\u8303\u56F4\u5206\u5F00\u53CC\u817F\u3002":$.includes("left")?"\u6B63\u5728\u62AC\u8D77\u5DE6\u817F\u3002":"\u6B63\u5728\u62AC\u8D77\u53F3\u817F\u3002"}let ye=new Map;function He($,J=!1){if(!ye.has($.name)){let me=[];i.traverse(_e=>{if(!_e.isSkinnedMesh)return;let H=_e.geometry.getAttribute("skinIndex"),tt=_e.geometry.getAttribute("skinWeight");if(!H||!tt)return;let Xe=new Set(_e.skeleton.bones.map((w,W)=>w.name===$.name||w.name===$.name.replace("-Foot","-Toe0")?W:-1).filter(w=>w>=0)),I=[];for(let w=0;w<H.count;w++){let W=0;for(let j=0;j<4;j++)Xe.has(H.getComponent(w,j))&&(W+=tt.getComponent(w,j));W>.45&&I.push(w)}if(I.length){let w=_e.geometry.getAttribute("position"),W=new Set;for(let j of[-1,0,1])for(let se of[-1,0,1])for(let he of[-1,0,1]){if(j===0&&se===0&&he===0)continue;let fe=-1/0,Q=I[0];for(let ee of I){let xe=w.getX(ee)*j+w.getY(ee)*se+w.getZ(ee)*he;xe>fe&&(fe=xe,Q=ee)}W.add(Q)}me.push({mesh:_e,vertices:I,probes:[...W]})}}),ye.set($.name,me)}let re=[];for(let{mesh:me,vertices:_e,probes:H}of ye.get($.name))for(let tt of J?_e:H)re.push(me.getVertexPosition(tt,new D).applyMatrix4(me.matrixWorld));return re}function ut($,J){let re=x($).dot(J);return Se.clamp(Math.max(.04,...He($).map(me=>re-me.dot(J)))+.015,.055,.16)}function Me(){let $=L(),J=t.dataset.snowbreakFrameEdit==="true"||t.dataset.snowbreakPaused==="true"||document.querySelector("#snowSurfaceEdit")?.checked;for(let[re,me]of _)$.some(_e=>_e.id===re)||(me.remove(),_.delete(re));for(let re of $){let me=i.getObjectByName(re.ikBone);if(!me)continue;let _e=_.get(re.id);_e||(_e=document.createElement("button"),_e.dataset.legHandle=String(re.id),_e.textContent=re.ikBone.includes("-L-")?"\u2195 \u62D6\u52A8\u5DE6\u817F":"\u2195 \u62D6\u52A8\u53F3\u817F",_e.style.cssText="position:fixed;pointer-events:auto;touch-action:none;border:1px solid #8fffc5;border-radius:22px;background:#203b32dd;color:white;font-size:12px;padding:9px;transform:translate(-50%,-50%);margin:0",_e.addEventListener("pointerdown",Xe=>V(Xe,re)),_.set(re.id,_e),O.append(_e));let H=t.getBoundingClientRect(),tt=x(me).lerp(x(me.parent),.5).project(e);_e.hidden=!!J,_e.style.left=Se.clamp(H.left+(tt.x+1)*H.width/2,55,H.right-55)+"px",_e.style.top=Se.clamp(H.top+(1-tt.y)*H.height/2,100,H.bottom-150)+"px"}B.hidden=J||!y.size}function Ce(){let $=performance.now();for(let[re,me]of M)me.captured&&!t.hasPointerCapture(re)&&ie(re,!0);if(Me(),d){U.replaceChildren();for(let re of N()){let me=document.createElement("span");me.textContent=re.label,me.style.cssText=`position:absolute;left:${re.x}px;top:${re.y}px;color:white;background:#222a;border-radius:14px;padding:5px`,U.append(me)}}let J=new Map(y);for(let re of M.values())re.dragging&&J.set(re.contact.ikBone,re);for(let[re,me]of S)me.weight=Math.max(0,1-($-me.releasedAt)/(1e3*Math.max(.15,me.contact.drag.DragRecoverTime||.35))),me.weight===0?S.delete(re):J.has(re)||J.set(re,me);if(R()){for(let re of L())if(!J.has(re.ikBone)){let me=Y(re);me.passive=!0,J.set(re.ikBone,me)}}g=[],m={};for(let re of J.values()){let me=[re.thigh,re.calf,re.foot],_e=me.map(he=>he.quaternion.clone()),H=re.weight??(re.startedAt?Se.smoothstep(Math.min(1,($-re.startedAt)/450),0,1):1);me.forEach((he,fe)=>he.quaternion.copy(re.base[fe])),i.updateWorldMatrix(!0,!0);let tt=x(re.calf),Xe=x(re.foot),I=i.localToWorld(re.anchor.clone().add(re.offset)),w=0,W=.055,j=[...re.thigh.parent.matrixWorld.elements,...re.base.flatMap(he=>he.toArray()),...I.toArray(),...me.flatMap(he=>[...he.position.toArray(),...he.scale.toArray()])],se=T.get(re.contact.ikBone);if(se&&se.key.length===j.length&&j.every((he,fe)=>Math.abs(he-se.key[fe])<1e-4)){me.forEach((he,fe)=>{he.quaternion.copy(_e[fe]).slerp(se.quaternions[fe],H).normalize(),u.push({bone:he,base:_e[fe],applied:he.quaternion.clone()})}),v={...se.report,cached:!0},m[re.contact.ikBone]=v;continue}if(R()&&s){let he=s(Xe);if(he&&he.clearance>-.5&&he.clearance<.5){W=ut(re.foot,he.normal);for(let fe=0;fe<3;fe++){let Q=0,ee=he.normal;for(let xe of[.7,.85,1]){let Ae=s(tt.clone().lerp(I,xe));Ae&&(Q=Math.max(Q,(W-Ae.clearance)/xe),ee=Ae.normal)}if(Q=Se.clamp(Q,0,.65-w),Q<5e-4)break;I.addScaledVector(ee,Q),w+=Q}}}w>0&&g.push({bone:re.foot.name,correction:w,radius:W});try{let he=R()?{maxOffset:.6,maxFraction:.8,hipLimits:[75,65],kneeLimit:95,hipTwist:45,iterations:36}:void 0;for(let fe=0;fe<4&&(me.forEach((xe,Ae)=>xe.quaternion.copy(re.base[Ae])),v=Vm(re.thigh,re.calf,re.foot,I,he),i.updateWorldMatrix(!0,!0),!(!R()||!s));fe++){let Q=1/0,ee=new D(0,1,0);for(let xe of He(re.foot)){let Ae=s(xe);Ae&&Ae.clearance<Q&&(Q=Ae.clearance,ee=Ae.normal)}if(v.footClearance=Number.isFinite(Q)?Q:null,Q>=.012)break;I.addScaledVector(ee,Math.min(.2,.018-Q))}T.set(re.contact.ikBone,{key:j,quaternions:me.map(fe=>fe.quaternion.clone()),report:{...v}}),m[re.contact.ikBone]={...v,target:I.toArray(),actual:x(re.foot).toArray()},me.forEach((fe,Q)=>{let ee=fe.quaternion.clone();fe.quaternion.copy(_e[Q]).slerp(ee,H).normalize(),u.push({bone:fe,base:_e[Q],applied:fe.quaternion.clone()})})}catch(he){me.forEach((fe,Q)=>fe.quaternion.copy(_e[Q])),p="\u817F\u90E8\u8C03\u6574\u53D7\u9650\uFF1A"+he.message}}if(J.size){i.updateWorldMatrix(!0,!0);let re=new Set;i.traverse(me=>{me.isSkinnedMesh&&!re.has(me.skeleton)&&(me.skeleton.update(),re.add(me.skeleton))})}}let Ze=[["pointerdown",k],["pointermove",de],["pointerup",G],["pointercancel",ue],["lostpointercapture",ue]];for(let[$,J]of Ze)t.addEventListener($,J);let Te=()=>z();return window.addEventListener("blur",Te),{configure:$=>l=$,setDeferredFeedback:$=>(b=!!$,b),hitTest:($,J)=>P(n($,J))?.id,restore:C,tick:Ce,cancel:Z,suspend:z,command:Pe,available:be,profile:E,points:N,togglePoints(){return d=!d,d||U.replaceChildren(),N().length},headReaction:()=>E()?.contacts.find($=>/hari|Head/.test($.bone))?.thresholds?.[0]?.sampleId,legState:()=>({legs:y.size?"\u4FDD\u6301\u817F\u90E8\u59FF\u6001\uFF1A"+[...y.keys()].map($=>$.includes("-L-")?"\u5DE6\u817F":"\u53F3\u817F").join("\u3001"):S.size?"\u6B63\u5728\u6062\u590D\u817F\u90E8\u59FF\u6001":"\u539F\u4F5C\u817F\u90E8\u59FF\u6001",lastResult:p,available:be()}),footMeshContacts:()=>Object.fromEntries(L().map($=>{let J=i.getObjectByName($.ikBone),re=J?He(J,!0).map(me=>s?.(me)?.clearance).filter(Number.isFinite):[];return[$.ikBone,{samples:re.length,minClearance:re.length?Math.min(...re):null}]})),snapshot:()=>({scene:E()?.id,deferredFeedback:b,legSolve:v,solves:m,bedCorrections:g,lastPick:f,active:M.size>0,offset:M.size?[M.values().next().value.dx,M.values().next().value.dy]:null,recovering:S.size>0,held:[...y.keys()],lastEvent:h}),dispose(){Z(),O.remove();for(let[$,J]of Ze)t.removeEventListener($,J);window.removeEventListener("blur",Te)}}}var Wm={chest:{frequency:2.8,damping:.38,compression:.0035,limit:.007,radius:.075},hips:{frequency:2.5,damping:.42,compression:.003,limit:.006,radius:.08},head:{frequency:5,damping:.9,compression:5e-4,limit:.001,radius:.045},face:{frequency:5,damping:.9,compression:3e-4,limit:7e-4,radius:.03},body:{frequency:4,damping:.68,compression:.0012,limit:.003,radius:.055}},Uc=class{constructor(e="body"){e={forehead:"head",hair:"head",left_cheek:"face",right_cheek:"face"}[e]||e,this.profile=Wm[e]||Wm.body,this.offset=0,this.velocity=0,this.pressed=!1}press(){this.pressed=!0,this.velocity=Math.min(.12,this.velocity+this.profile.compression*8)}release(){this.pressed=!1}step(e){if(!Number.isFinite(e)||e<=0||e>.15){this.offset=this.velocity=0;return}let t=this.profile,n=2*Math.PI*t.frequency,r=Math.ceil(e*240),s=e/r;for(let a=0;a<r;a++)this.velocity+=((this.pressed?t.compression:0)-this.offset)*n*n*s-2*t.damping*n*this.velocity*s,this.velocity=Math.max(-.12,Math.min(.12,this.velocity)),this.offset+=this.velocity*s,Math.abs(this.offset)>t.limit&&(this.offset=Math.sign(this.offset)*t.limit,this.offset*this.velocity>0&&(this.velocity=0));!this.pressed&&Math.abs(this.offset)+Math.abs(this.velocity)<1e-5&&(this.offset=this.velocity=0)}get active(){return this.pressed||this.offset!==0||this.velocity!==0}};function Xm(i,e,t){let n=new at,r=new at,s=0,a=0,o=!1,c=0,l=0,u=!1,h=!0,d=!1,f=0,g=[],v=new Map,m={value:Array.from({length:4},()=>new D)},p={value:Array.from({length:4},()=>new D)},b={value:[.05,.05,.05,.05]},M=new D,y=null;i.traverse(C=>{C.isMesh&&C.userData.snowbreakSurfaceKey&&v.set(C.userData.snowbreakSurfaceKey,C)});function S(C){let N=C.hit,Y=v.get(N.mesh);if(!Y||!N.barycentric)return new D().fromArray(N.point);let P=Y.geometry.index,V=new D;for(let k=0;k<3;k++){let ie=P?P.getX(N.triangle*3+k):N.triangle*3+k;V.addScaledVector(Y.getVertexPosition(ie,new D),N.barycentric[k])}return Y.localToWorld(V)}let _=[],T=new Map,x=new Set;i.traverse(C=>{if(C.isSkinnedMesh&&x.add(C.skeleton),C.isBone&&/^EyeJoint_[LR]$/.test(C.name)&&_.push(C),!C.isSkinnedMesh||!["skin","cloth-or-room"].includes(C.material?.userData.profile))return;let N=C.material,Y=N.onBeforeCompile,P=N.customProgramCacheKey.bind(N);N.onBeforeCompile=V=>{Y(V),Object.assign(V.uniforms,{senseCenters:m,senseOffsets:p,senseRadii:b}),V.vertexShader=`uniform vec3 senseCenters[4];uniform vec3 senseOffsets[4];uniform float senseRadii[4];
`+V.vertexShader,V.vertexShader=V.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
vec3 senseWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
for(int senseI=0;senseI<4;senseI++){vec3 senseDelta=senseWorld-senseCenters[senseI];float senseWeight=exp(-dot(senseDelta,senseDelta)/(senseRadii[senseI]*senseRadii[senseI]));mvPosition.xyz+=(viewMatrix*vec4(senseOffsets[senseI]*senseWeight,0.0)).xyz;}
gl_Position=projectionMatrix*mvPosition;`)},N.customProgramCacheKey=()=>P()+"-surface-spring-v2",N.needsUpdate=!0});function E(C,N,Y="camera"){Y==="camera"&&(d||performance.now()<f)||!Number.isFinite(C)||!Number.isFinite(N)||(n.set(Se.clamp(C,-1,1),Se.clamp(N,-1,1)),s=performance.now()+1600)}function R(C){if(t.dataset.snowbreakFrameEdit==="true"||t.dataset.snowbreakPaused==="true")return;let N=t.getBoundingClientRect();f=performance.now()+1600,E((C.clientX-N.left)/N.width*2-1,1-(C.clientY-N.top)/N.height*2,"touch")}function F(C,N){if(!h||!C?.alphaVerified||!Array.isArray(C.point)||!v.has(C.mesh))return!1;y?.spring.release();let Y=N?.id||C.anatomy?.id||"body",P=g.find(V=>!V.spring.pressed&&V.region===Y&&S(V).distanceTo(new D().fromArray(C.point))<.04);return P?(y=P,y.hit=C):(g.length===4&&g.shift(),y={hit:C,region:Y,spring:new Uc(Y),direction:e.getWorldDirection(new D)},g.push(y)),y.spring.press(),o=u=!0,!0}let L=C=>{d=!0,R(C)},O=()=>{o=!1,d=!1,y?.spring.release(),y=null,f=performance.now()+1e3};t.addEventListener("pointerdown",L),t.addEventListener("pointermove",R),t.addEventListener("pointerup",O),t.addEventListener("pointercancel",O),t.addEventListener("lostpointercapture",O);function U(C=performance.now()){let N=Math.min(.04,Math.max(0,(C-a)/1e3));a=C,C>s&&n.set(0,0),r.lerp(n,1-Math.exp(-N*12));let Y=new D().setFromMatrixColumn(e.matrixWorld,1),P=new D().setFromMatrixColumn(e.matrixWorld,0);for(let V of _){let k=V.quaternion.clone(),ie=new Ye().extractRotation(V.parent.matrixWorld),ce=new Ye().makeRotationFromQuaternion(new qe().setFromAxisAngle(Y,r.x*.07).multiply(new qe().setFromAxisAngle(P,-r.y*.05))),de=ie.clone().invert().multiply(ce).multiply(ie);V.quaternion.premultiply(new qe().setFromRotationMatrix(de)).normalize(),V.updateWorldMatrix(!1,!0),T.set(V,{base:k,applied:V.quaternion.clone()})}for(let V=g.length-1;V>=0;V--)g[V].spring.step(N),g[V].spring.active||g.splice(V,1);l=0,c=0,u=g.length>0;for(let V=0;V<4;V++){let k=g[V];p.value[V].set(0,0,0),k&&(m.value[V].copy(S(k)),b.value[V]=k.spring.profile.radius,p.value[V].copy(k.direction).multiplyScalar(k.spring.offset),Math.abs(k.spring.offset)>Math.abs(l)&&(l=k.spring.offset),c+=Math.abs(k.spring.velocity))}if(_.length)for(let V of x)V.update()}function B(){for(let[C,N]of T)C.quaternion.angleTo(N.applied)<1e-6&&C.quaternion.copy(N.base);T.clear()}return{gaze:E,touch:F,tick:U,restore:B,reset(){B(),o=u=d=!1,f=0,l=c=0,g.length=0,y=null;for(let C of p.value)C.set(0,0,0);n.set(0,0),r.set(0,0)},snapshot:()=>({eyes:_.length,gaze:r.toArray(),offset:l,pressed:o,active:u,contacts:g.map(C=>({region:C.region,offset:C.spring.offset,velocity:C.spring.velocity,pressed:C.spring.pressed,center:S(C).toArray()}))}),dispose(){for(let[C,N]of[["pointerdown",L],["pointermove",R],["pointerup",O],["pointercancel",O],["lostpointercapture",O]])t.removeEventListener(C,N)}}}function ed(i,e,t,n,r,{minFlex:s=0,maxFlex:a=180}={}){if(!Number.isFinite(s)||!Number.isFinite(a)||s<0||a>180||s>=a)throw new Error("Invalid elbow limits");let o=_=>_.getWorldPosition(new D);i.updateWorldMatrix(!0,!0);for(let _ of[i,e,t]){let T=_.getWorldScale(new D);if(Math.min(T.x,T.y,T.z)<=0||Math.max(T.x,T.y,T.z)-Math.min(T.x,T.y,T.z)>1e-5)throw new Error("Unsupported arm scale")}let c=o(i),l=o(e),u=o(t),h=c.distanceTo(l),d=l.distanceTo(u);if(![...n.toArray(),...r.toArray(),h,d].every(Number.isFinite)||Math.min(h,d)<1e-6)throw new Error("Invalid arm geometry");let f=n.clone().sub(c),g=f.length();if(g<1e-7)throw new Error("Arm target at shoulder");f.normalize();let v=_=>Math.sqrt(Math.max(0,h*h+d*d+2*h*d*Math.cos(Se.degToRad(_)))),m=Se.clamp(g,Math.max(Math.abs(h-d)+1e-6,v(a)),Math.min(h+d-1e-6,v(s))),p=r.clone().sub(c).addScaledVector(f,-r.clone().sub(c).dot(f));if(p.lengthSq()<1e-10)throw new Error("Ambiguous elbow pole");p.normalize();let b=(h*h-d*d+m*m)/(2*m),M=c.clone().addScaledVector(f,b).addScaledVector(p,Math.sqrt(Math.max(0,h*h-b*b))),y=c.clone().addScaledVector(f,m);function S(_,T,x){let E=o(_),R=o(T).sub(E).normalize(),F=x.clone().sub(E).normalize(),L=_.getWorldQuaternion(new qe);L.premultiply(new qe().setFromUnitVectors(R,F)),_.quaternion.copy(_.parent.getWorldQuaternion(new qe).invert().multiply(L)).normalize(),_.updateWorldMatrix(!0,!0)}return S(i,e,M),S(e,t,y),{requested:n.toArray(),reachable:y.toArray(),hand:o(t).toArray(),clamped:Math.abs(m-g)>1e-5,error:o(t).distanceTo(y),elbowFlex:Se.radToDeg(Math.acos(Se.clamp((m*m-h*h-d*d)/(2*h*d),-1,1)))}}var $r=Object.freeze({upper:100,lower:140,wrist:60,minFlex:8,maxFlex:145});function td(i,{side:e="right"}={}){if(!["left","right"].includes(e))throw new Error("Invalid arm side");let t=e==="right"?"R":"L",n=i.getObjectByName(`Bip001-${t}-UpperArm`),r=i.getObjectByName(`Bip001-${t}-Forearm`),s=i.getObjectByName(`Bip001-${t}-Hand`),a=i.getObjectByName("Bip001-Head"),o=!!(n?.isBone&&r?.parent===n&&s?.parent===r&&a?.isBone),c=null,l=null,u=g=>g.getWorldPosition(new D);function h(){c&&(n.quaternion.copy(c.upper),r.quaternion.copy(c.lower),s.quaternion.copy(c.wrist),i.updateWorldMatrix(!0,!0)),c=null}function d(){if(h(),!o)throw new Error("Original arm chain unavailable");i.updateWorldMatrix(!0,!0);let g=u(n),v=u(r),m=u(s),p=u(a),b=g.distanceTo(v)+v.distanceTo(m),M=g.clone().sub(p);if(M.y=0,M.length()<1e-5)throw new Error("Ambiguous shoulder direction");M.normalize();let y=p.clone().addScaledVector(M,b*.55);y.y+=b*.15;let S=g.clone().addScaledVector(M,b);S.y-=b*.35,c={upper:n.quaternion.clone(),lower:r.quaternion.clone(),wrist:s.quaternion.clone(),wristWorld:s.getWorldQuaternion(new qe),start:m,target:y,pole:S},l=null}function f(g){if(!Number.isFinite(g))throw new Error("Invalid arm progress");if(!c)return;n.quaternion.copy(c.upper),r.quaternion.copy(c.lower),s.quaternion.copy(c.wrist),i.updateWorldMatrix(!0,!0);let v=Se.clamp(g,0,1),m=v<.3?v/.3:v>.7?(1-v)/.3:1,p=m*m*(3-2*m);if(p<1e-6)return;l=ed(n,r,s,c.target,c.pole,$r);let b={},M=[];function y(S,_,T,x,E){let R=S.quaternion.clone(),F=_.angleTo(R),L=Se.degToRad(T);F>L&&M.push(E),S.quaternion.copy(_).slerp(R,x*Math.min(1,L/Math.max(F,1e-10))).normalize(),b[E]=Se.radToDeg(_.angleTo(S.quaternion))}y(n,c.upper,$r.upper,p,"upper"),y(r,c.lower,$r.lower,p,"lower"),i.updateWorldMatrix(!0,!0),s.quaternion.copy(s.parent.getWorldQuaternion(new qe).invert().multiply(c.wristWorld)),y(s,c.wrist,$r.wrist,1,"wrist"),i.updateWorldMatrix(!0,!0),l={...l,solverError:l.error,hand:u(s).toArray(),error:u(s).distanceTo(c.target),angles:b,limited:M,weight:p}}return{begin:d,apply:f,restore:h,snapshot:()=>({available:o,active:!!c,side:"anatomical-"+e,experimental:!0,limits:$r,result:l,hand:o?u(s).toArray():null,wrist:o?s.quaternion.toArray():null})}}function qm(i,e,t=()=>0){let n={};for(let[C,N]of[["left","L"],["right","R"]]){let Y=i.getObjectByName(`Bip001-${N}-UpperArm`),P=i.getObjectByName(`Bip001-${N}-Forearm`),V=i.getObjectByName(`Bip001-${N}-Hand`);Y?.isBone&&P?.parent===Y&&V?.parent===P&&(n[C]={upper:Y,lower:P,hand:V})}let r=i.getObjectByName("Bip001-Head")||i.getObjectByName("Bone_head"),s=[],a=new Set;i.traverse(C=>{C.isSkinnedMesh&&a.add(C.skeleton)}),i.traverse(C=>{if(C.isMesh&&C.morphTargetInfluences){let N=C.morphTargetDictionary||{},Y=N.L_Eye_close??N.L_eye_close??N.eyecloseL??N.L_Eye_close_Spcl_Ty_neg_1,P=N.R_Eye_close??N.R_eye_close??N.eyecloseR??N.R_Eye_close_Spcl_Ty_neg_1;Number.isInteger(Y)&&s.push({mesh:C,index:Y,name:"L_Eye_close"}),Number.isInteger(P)&&s.push({mesh:C,index:P,name:"R_Eye_close"})}});let o=["turn_left","turn_right","turn_back","face_front"];r&&n.left&&o.push("raise_left_hand"),r&&n.right&&o.push("raise_right_hand"),r&&n.left&&n.right&&o.push("raise_both_hands","lower_hands"),s.some(C=>C.name==="L_Eye_close")&&s.some(C=>C.name==="R_Eye_close")&&o.push("close_eyes","open_eyes"),r&&o.push("gesture_shy","gesture_nod","gesture_shake","gesture_tilt_left","gesture_tilt_right","gesture_look_left","gesture_look_right","gesture_bow"),r&&n.left&&n.right&&o.push("gesture_open_arms","gesture_wave_left","gesture_wave_right");let c=i.getObjectByName("Bip001-Spine2")||i.getObjectByName("Bip001-Spine"),l=null,u=0,h=0,d=[],f=[];i.traverse(C=>{if(C.isMesh&&C.morphTargetDictionary&&C.morphTargetInfluences){let N=C.morphTargetDictionary.Viseme_A;if(!Number.isInteger(N))return;let Y=0,P=C.geometry?.morphAttributes?.position?.[N];if(P)for(let k=0;k<P.count;k++){let ie=Math.hypot(P.getX(k),P.getY(k),P.getZ(k));ie>Y&&(Y=ie)}let V=Y>.001?Se.clamp(.0125/Y,.85,2.2):.85;f.push({mesh:C,index:N,gain:V})}});function g(C,N){if(!o.includes(C)||!C.startsWith("gesture_")||!Number.isFinite(N?.duration)||N.duration<1||N.duration>8||!Array.isArray(N.poses)||N.poses.length<2||N.poses.length>8)throw new Error("\u65E0\u6548\u80A2\u4F53\u52A8\u4F5C");let Y=-1;for(let P of N.poses){if(P.smile!==void 0&&(!Number.isFinite(P.smile)||P.smile<0||P.smile>1))throw new Error("\u8868\u60C5\u8D8A\u754C");if(!Number.isFinite(P.time)||P.time<=Y||P.time<0||P.time>N.duration)throw new Error("\u52A8\u4F5C\u65F6\u95F4\u65E0\u6548");Y=P.time;for(let[V,k]of[["head",[45,25,20]],["torso",[20,15,15]],["leftHand",[1.5,2,1.5]],["rightHand",[1.5,2,1.5]]])if(P[V]&&(!Array.isArray(P[V])||P[V].length!==3||P[V].some((ie,ce)=>!Number.isFinite(ie)||Math.abs(ie)>k[ce])))throw new Error("\u52A8\u4F5C\u76EE\u6807\u8D8A\u754C")}if(N.poses[0].time!==0||Y!==N.duration)throw new Error("\u52A8\u4F5C\u9996\u5C3E\u65E0\u6548");m.clear(),l={id:C,plan:N,start:performance.now()},S="\u6B63\u5728\u6267\u884C\uFF1A"+C}function v(C){if(!l)return null;let{plan:N}=l,Y=(C-l.start)/1e3;if(Y>=N.duration)return S="\u5DF2\u5B8C\u6210\uFF1A"+l.id,l=null,null;let P=Math.max(0,N.poses.findIndex(G=>G.time>=Y)-1),V=N.poses[P],k=N.poses[P+1],ie=Se.clamp((Y-V.time)/(k.time-V.time),0,1),ce=ie*ie*(3-2*ie),de={};for(let G of["head","torso","leftHand","rightHand"])(V[G]||k[G])&&(de[G]=[0,1,2].map(ue=>(V[G]?.[ue]||0)+((k[G]?.[ue]||0)-(V[G]?.[ue]||0))*ce));return de.smile=(V.smile||0)+((k.smile||0)-(V.smile||0))*ce,de}let m=new Set,p=!1,b=0,M=0,y=performance.now(),S="\u5C1A\u65E0\u52A8\u4F5C\u56DE\u6267",_={left:0,right:0},T=0,x=[],E=[],R={left:!1,right:!1};function F(){for(let C of x)C.bone.quaternion.angleTo(C.applied)<1e-6&&C.bone.quaternion.copy(C.base);x.length=0;for(let C of[...E,...d])Math.abs(C.mesh.morphTargetInfluences[C.index]-C.applied)<1e-6&&(C.mesh.morphTargetInfluences[C.index]=C.base);E.length=d.length=0}function L(C){if(!o.includes(C))throw new Error("\u5F53\u524D\u6A21\u578B\u4E0D\u652F\u6301\u8BE5\u8EAB\u4F53\u6307\u4EE4");return l=null,C==="raise_left_hand"&&m.add("left"),C==="raise_right_hand"&&m.add("right"),C==="raise_both_hands"&&(m=new Set(["left","right"])),C==="lower_hands"&&m.clear(),C==="close_eyes"&&(p=!0),C==="open_eyes"&&(p=!1),C==="turn_left"&&(M+=90),C==="turn_right"&&(M-=90),C==="turn_back"&&(M=180-t()),C==="face_front"&&(M=-t()),S="\u5DF2\u63A5\u6536\uFF1A"+C,U()}function O(){let C=performance.now(),N=Math.min(.25,(C-y)/1e3);y=C;let Y=1-Math.exp(-9*N),P=v(C);if(P){i.updateWorldMatrix(!0,!0);let de=ye=>ye.getWorldPosition(new D),G=i.getObjectByName("Bip001-Pelvis"),ue=r&&G?de(r).sub(de(G)).normalize():new D(0,1,0),z=new D(0,0,1).applyQuaternion(i.getWorldQuaternion(new qe)),Z=i.getObjectByName("EyeJoint_L"),be=i.getObjectByName("EyeJoint_R");if(r&&Z&&be){let ye=de(Z).add(de(be)).multiplyScalar(.5).sub(de(r));ye.addScaledVector(ue,-ye.dot(ue)),ye.length()>1e-5&&(z=ye.normalize())}let Pe=new D().crossVectors(ue,z).normalize();z.crossVectors(Pe,ue).normalize();for(let[ye,He]of[[r,P.head],[c,P.torso]])if(ye&&He){let ut=ye.quaternion.clone(),Me=ye.parent.getWorldQuaternion(new qe),Ce=new qe().setFromAxisAngle(ue,Se.degToRad(-He[0])).multiply(new qe().setFromAxisAngle(Pe,Se.degToRad(He[1]))).multiply(new qe().setFromAxisAngle(z,Se.degToRad(He[2])));ye.quaternion.premultiply(Me.clone().invert().multiply(Ce).multiply(Me)).normalize(),x.push({bone:ye,base:ut,applied:ye.quaternion.clone()}),ye.updateWorldMatrix(!1,!0)}}b+=(M-b)*Y,e(b),R={left:!1,right:!1},i.updateWorldMatrix(!0,!0);let V=new D(0,1,0),k=i.getObjectByName("EyeJoint_L"),ie=i.getObjectByName("EyeJoint_R"),ce=new D(0,0,1).applyQuaternion(i.getWorldQuaternion(new qe));r&&k&&ie&&(ce.copy(k.getWorldPosition(new D).add(ie.getWorldPosition(new D)).multiplyScalar(.5).sub(r.getWorldPosition(new D))),ce.y=0,ce.length()<1e-5&&ce.set(0,0,1),ce.normalize());for(let de of["left","right"]){_[de]+=((m.has(de)?1:0)-_[de])*Y;let G=P?.[de+"Hand"],ue=G?Se.smoothstep(Math.hypot(...G),0,.25):_[de],z=n[de];if(!z||!r||ue<.001)continue;let Z=Te=>Te.getWorldPosition(new D),be=Z(r),Pe=Z(z.upper),ye=Pe.distanceTo(Z(z.lower))+Z(z.lower).distanceTo(Z(z.hand)),He=Pe.clone().sub(be);if(He.y=0,He.length()<1e-6)continue;He.normalize();let ut=be.clone().addScaledVector(He,ye*.45);ut.y+=ye*.18,G&&(ut.copy(Z(z.hand)).addScaledVector(He,Math.abs(G[0])*ye),ut.y+=G[1]*ye,ut.addScaledVector(ce,G[2]*ye));let Me=Pe.clone().addScaledVector(ce,ye*.7).addScaledVector(He,ye*.2).addScaledVector(V,-ye*.2),Ce=z.hand.getWorldQuaternion(new qe),Ze=[z.upper,z.lower,z.hand].map(Te=>({bone:Te,base:Te.quaternion.clone()}));try{ed(z.upper,z.lower,z.hand,ut,Me,$r);for(let[tt,Xe]of[z.upper,z.lower].entries()){let I=Ze[tt].base,w=Xe.quaternion.clone(),W=I.angleTo(w),j=Se.degToRad([100,140][tt]);Xe.quaternion.copy(I).slerp(w,ue*Math.min(1,j/Math.max(W,1e-8))).normalize(),Xe.updateWorldMatrix(!1,!0)}let Te=Ce.clone(),$=tt=>i.getObjectByName(`Bip001-${de==="left"?"L":"R"}-Finger${tt}`),J=$(1),re=$(2),me=$(4);if(J&&re&&me){let tt=Z(J).sub(Z(me)).normalize(),Xe=Z(re).sub(Z(z.hand));Xe.addScaledVector(tt,-Xe.dot(tt)).normalize();let I=new Ye().makeBasis(tt,Xe,new D().crossVectors(tt,Xe).normalize()),w=l?.id==="gesture_open_arms"?He.clone():V.clone(),W=ce.clone().multiplyScalar(de==="left"?1:-1),j=new D().crossVectors(w,W).normalize();w.crossVectors(W,j).normalize();let se=new Ye().makeBasis(j,w,new D().crossVectors(j,w).normalize());Te=new qe().setFromRotationMatrix(se.multiply(I.invert())).multiply(z.hand.getWorldQuaternion(new qe));let he=Te.clone().multiply(z.hand.getWorldQuaternion(new qe).invert()),fe=Z(z.hand).sub(Z(z.lower)).normalize(),Q=new D(he.x,he.y,he.z).dot(fe),ee=Se.clamp(2*Math.atan2(Q,he.w),-Math.PI/2,Math.PI/2)*.6*ue;z.lower.quaternion.multiply(new qe().setFromAxisAngle(z.hand.position.clone().normalize(),ee)).normalize(),z.lower.updateWorldMatrix(!1,!0)}let _e=z.hand.parent.getWorldQuaternion(new qe).invert().multiply(Te),H=Ze[2].base.angleTo(_e);z.hand.quaternion.copy(Ze[2].base).slerp(_e,ue*Math.min(1,Se.degToRad(90)/Math.max(H,1e-8))).normalize(),z.hand.updateWorldMatrix(!1,!0);for(let tt of Ze)x.push({...tt,applied:tt.bone.quaternion.clone()});R[de]=Z(z.hand).y>Pe.y+ye*.25}catch(Te){for(let $ of Ze)$.bone.quaternion.copy($.base);S="\u4E3E\u624B\u5931\u8D25\uFF1A"+Te.message,m.delete(de)}}T+=((p?1:0)-T)*Y;for(let de of s){let G=de.mesh.morphTargetInfluences[de.index]||0,ue=Se.lerp(G,p?1:0,T);E.push({...de,base:G,applied:ue}),de.mesh.morphTargetInfluences[de.index]=ue}P?.smile&&i.traverse(de=>{if(!de.isMesh||!de.morphTargetInfluences)return;let G=de.morphTargetDictionary||{};for(let ue of[G.L_Eye_smile??G.L_eye_smile??G.eyemileL??G.eyesmileL,G.R_Eye_smile??G.R_eye_smile??G.eyemileR??G.eyesmileR]){if(!Number.isInteger(ue))continue;let z=de.morphTargetInfluences[ue]||0,Z=Math.max(z,Math.min(.5,P.smile));d.push({mesh:de,index:ue,base:z,applied:Z}),de.morphTargetInfluences[ue]=Z}}),h+=(u-h)*(1-Math.exp(-N*(u>h?24:16)));for(let de of f){let G=de.mesh.morphTargetInfluences[de.index]||0,ue=Math.max(G,h*(de.gain||.85));d.push({...de,base:G,applied:ue}),de.mesh.morphTargetInfluences[de.index]=ue}i.updateWorldMatrix(!0,!0);for(let de of a)de.update()}function U(){i.updateWorldMatrix(!0,!0);for(let Y of["left","right"]){let P=n[Y];if(!P)continue;let V=P.upper.getWorldPosition(new D),k=P.lower.getWorldPosition(new D),ie=P.hand.getWorldPosition(new D);R[Y]=ie.y>V.y+(V.distanceTo(k)+k.distanceTo(ie))*.25}let C=s.length?s.reduce((Y,P)=>Y+(P.mesh.morphTargetInfluences[P.index]||0),0)/s.length:0,N=b+t();return{available:[...o],eyes:s.length?C>.95?"\u5DF2\u95ED\u5408":C<.1?"\u7741\u5F00\u6216\u81EA\u7136\u7728\u773C":"\u534A\u95ED\u6216\u7728\u773C":"\u672A\u7ED1\u5B9A\u95ED\u773C\u5F62\u6001",handRaised:{...R},hands:R.left&&R.right?"\u53CC\u624B\u62AC\u8D77":R.left?"\u5DE6\u624B\u62AC\u8D77":R.right?"\u53F3\u624B\u62AC\u8D77":m.size?"\u6B63\u5728\u62AC\u624B\u6216\u53D7\u5173\u8282\u9650\u5236":"\u672A\u4FDD\u6301\u4E3E\u624B",facing:Math.abs(b-M)>2?"\u6B63\u5728\u8F6C\u8EAB":Math.abs((N%360+360)%360-180)<3?"\u80CC\u5411\u955C\u5934":Math.abs(N%360)<3?"\u9762\u5411\u955C\u5934":`\u76F8\u5BF9\u6B63\u9762\u8F6C\u5411${Math.round(N)}\u5EA6`,yaw:N,lastResult:S}}function B(){F(),u=h=0,l=null,m.clear(),p=!1,_.left=_.right=T=0,b=M=0,e(0),S="\u5DF2\u505C\u6B62\u5E76\u590D\u4F4D"}return{command:L,playGesture:g,tick:O,restore:F,snapshot:U,reset:B,setSpeechLevel:C=>{u=Number.isFinite(C)?Se.clamp(C,0,1):0},speechState:()=>({level:h,targets:f.length,weights:f.map(C=>C.mesh.morphTargetInfluences[C.index])}),releaseHands:()=>{m.clear(),l=null}}}function Ym(i){return/UpperArm|Forearm|Hand|Finger/.test(i.bone)?{...i,keys:i.keys.map(()=>i.keys[0])}:nd(i)}function nd(i){let e=i.keys.length-1;if(e<3)return i;let t=/BONE_(hari|hair|PD)_/.test(i.bone)?.22:.6,n=i.keys[0],r=i.keys.map((s,a)=>{let o=i.keys[(a-1+e)%e],c=i.keys[a%e],l=i.keys[(a+1)%e],u=s.slice();for(let d=0;d<3;d++)u[d]=n[d]+(.2*o[d]+.6*c[d]+.2*l[d]-n[d])*t;let h=new qe().fromArray(o,3).slerp(new qe().fromArray(c,3),.75).slerp(new qe().fromArray(l,3),.2);return new qe().fromArray(n,3).slerp(h,t).normalize().toArray(u,3),u});return r[e]=r[0].slice(),{...i,keys:r}}function Zm(i,e,t,n,r=null,s=null){if(n.opacity===0){let b=new hn({visible:!1,transparent:!0,opacity:0,depthWrite:!1});return b.userData.profile="hidden",b}let a=/eye01/.test(i),o=/eye01_shadow/.test(i),c=/face01_inst_2/.test(i),l=/face01/.test(i),u=/hair01/.test(i),h=/body00(?:_ma)?_inst|face01/.test(i),d=n.surface||"",f=d==="black-stocking",g=d==="white-stocking",v=f||g;if(n.opacity!==void 0&&(!Number.isFinite(n.opacity)||n.opacity<0||n.opacity>1))throw new Error("Invalid material opacity");let m={opacity:n.opacity??1,color:e?16777215:13289411,map:e,transparent:!!n.transparent,depthWrite:!n.transparent,alphaTest:e&&n.alphaCutoff||0,side:n.doubleSided===!1?Dn:pn},p;if(a&&!o)p=new hn(m),p.onBeforeCompile=b=>{b.vertexShader=b.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vEyeNormal;
varying vec3 vEyeViewDir;`).replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
vec3 eyeObjNormal=objectNormal;`).replace("#include <project_vertex>",`#include <project_vertex>
vEyeNormal=normalize(normalMatrix*eyeObjNormal);
vEyeViewDir=normalize(-mvPosition.xyz);`),b.fragmentShader=b.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 vEyeNormal;
varying vec3 vEyeViewDir;`).replace("#include <dithering_fragment>",`
     vec3 eN=normalize(vEyeNormal);
     vec3 eV=normalize(vEyeViewDir);
     vec3 eL1=normalize(vec3(-0.38,0.62,0.68));
     vec3 eL2=normalize(vec3(0.45,0.32,0.83));
     vec3 eH1=normalize(eL1+eV);
     vec3 eH2=normalize(eL2+eV);
     float wetGlint=pow(max(dot(eN,eH1),0.0),110.0)*0.65+pow(max(dot(eN,eH2),0.0),36.0)*0.16;
     float wetRim=pow(1.0-clamp(abs(dot(eN,eV)),0.0,1.0),4.2)*0.14;
     gl_FragColor.rgb+=vec3(1.0,0.98,0.96)*wetGlint+vec3(0.88,0.94,1.0)*wetRim;
     #include <dithering_fragment>
    `)},p.customProgramCacheKey=()=>"snowbreak-wet-eye-v1";else if(o)p=new hn(m);else{let b=l?.2:h?.28:v?.34:.58,M={...m,normalMap:t||null,normalScale:new at(b,-b)};if(u?Object.assign(M,{roughness:.3,metalness:.05,clearcoat:.52,clearcoatRoughness:.22,sheen:.45,sheenRoughness:.4,sheenColor:new nt(16777215),envMapIntensity:1.15}):l?Object.assign(M,{roughness:.48,metalness:0,clearcoat:.16,clearcoatRoughness:.38,sheen:.24,sheenRoughness:.52,sheenColor:new nt(16770778),envMapIntensity:.48}):h?Object.assign(M,{roughness:.42,metalness:0,clearcoat:.28,clearcoatRoughness:.34,sheen:.32,sheenRoughness:.44,sheenColor:new nt(16769748),envMapIntensity:.68}):f?Object.assign(M,{roughness:r?.9:.34,metalness:r?.3:.04,roughnessMap:r||null,metalnessMap:r||null,clearcoat:.42,clearcoatRoughness:.24,sheen:.75,sheenRoughness:.34,sheenColor:new nt(11058400),envMapIntensity:1.15}):g?Object.assign(M,{roughness:r?.9:.32,metalness:r?.18:.02,roughnessMap:r||null,metalnessMap:r||null,clearcoat:.44,clearcoatRoughness:.24,sheen:.78,sheenRoughness:.32,sheenColor:new nt(16185599),envMapIntensity:1.15}):r?Object.assign(M,{roughness:.92,metalness:.98,roughnessMap:r,metalnessMap:r,clearcoat:.55,clearcoatRoughnessMap:r,clearcoatRoughness:.52,envMapIntensity:1.55}):Object.assign(M,{roughness:.4,metalness:.12,clearcoat:.32,clearcoatRoughness:.32,envMapIntensity:1.05}),p=new _n(M),l||h){let y=!!(l&&s);p.onBeforeCompile=S=>{y&&(S.uniforms.uFaceShadowMap={value:s},S.fragmentShader=S.fragmentShader.replace("#include <common>",`#include <common>
uniform sampler2D uFaceShadowMap;`)),S.fragmentShader=S.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
normal=normalize(mix(normal,vec3(0.0,0.0,1.0),${l?"0.72":"0.22"}));`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
      {
       float dLuma=dot(reflectedLight.directDiffuse,vec3(0.299,0.587,0.114));
       float sssBand=smoothstep(0.02,0.40,dLuma)*(1.0-smoothstep(0.40,0.96,dLuma));
       // Official Snowbreak Ramp_skin warm peach-rose subsurface scatter along light-shadow terminator
       reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.0,0.46,0.38)*sssBand*${l?"0.15":"0.26"};
       // Lift shadowed skin toward warm porcelain rose (never muddy cold grey)
       vec3 warmLift=mix(vec3(1.06,0.93,0.91),vec3(1.0),smoothstep(0.06,0.68,dLuma));
       reflectedLight.indirectDiffuse*=warmLift;
       // Delicate studio backlit skin contour rim (RimLightRange)
       float skinNdv=clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.0,1.0);
       float skinRim=pow(1.0-skinNdv,3.3)*smoothstep(-0.35,0.85,normal.y+0.35)*${l?"0.12":"0.24"};
       reflectedLight.indirectSpecular+=vec3(1.0,0.91,0.86)*skinRim;
       ${y?`
       #ifdef USE_MAP
        vec3 fSdf=texture2D(uFaceShadowMap,vMapUv).rgb;
        float jawSoft=mix(0.92,1.0,smoothstep(0.0,0.65,1.0-fSdf.b));
        reflectedLight.indirectDiffuse*=jawSoft;
       #endif`:""}
      }`)},p.customProgramCacheKey=()=>l?y?"sb-face-sss-sdf-v3":"sb-face-sss-v3":"sb-skin-sss-v3"}else if(u){let y=!!s;p.onBeforeCompile=S=>{y&&(S.uniforms.uHairHighlightMap={value:s},S.fragmentShader=S.fragmentShader.replace("#include <common>",`#include <common>
uniform sampler2D uHairHighlightMap;`)),S.fragmentShader=S.fragmentShader.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
     {
      vec3 hN=normalize(normal);
      vec3 hV=normalize(vViewPosition);
      float hNdv=clamp(abs(dot(hN,hV)),0.0,1.0);
      // View-responsive Angel-Ring crown band (matches matcap_hair01.png)
      float bandPos=hN.y-0.36+hN.x*0.08;
      float ringWave=sin(hN.x*26.0+hN.z*14.0)*0.032;
      float angelRing=exp(-pow((bandPos+ringWave)*7.2,2.0))*smoothstep(0.15,0.65,hN.z+0.35)*smoothstep(0.08,0.45,hNdv);
      float hairPaint=0.0;
      ${y?`
      #ifdef USE_MAP
       hairPaint=texture2D(uHairHighlightMap,vMapUv).r;
      #endif`:""}
      vec3 ringTint=mix(diffuseColor.rgb,vec3(1.0),0.62);
      float combinedSpec=angelRing*0.42+hairPaint*(0.38+angelRing*0.65);
      reflectedLight.directSpecular+=ringTint*combinedSpec*0.95;
      // Luminous anime hair rim backlight
      float hairRim=pow(1.0-hNdv,2.9)*smoothstep(-0.2,0.8,hN.y+0.4)*0.34;
      reflectedLight.indirectSpecular+=mix(diffuseColor.rgb,vec3(1.0,0.96,1.0),0.7)*hairRim;
     }`)},p.customProgramCacheKey=()=>y?"sb-hair-angelring-hl-v1":"sb-hair-angelring-v1"}else f?(p.onBeforeCompile=y=>{y.fragmentShader=y.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      {
       vec3 sN=normalize(normal);
       vec3 sV=normalize(vViewPosition);
       float ndv=clamp(abs(dot(sN,sV)),0.0,1.0);
       // 5-stop Ramp_siwa_ui exact curve (linearized): velvety black edge -> charcoal navy -> warm skin peach center
       vec3 r0=vec3(0.002,0.003,0.006);
       vec3 r1=vec3(0.014,0.022,0.040);
       vec3 r2=vec3(0.240,0.185,0.168);
       vec3 r3=vec3(0.760,0.585,0.495);
       vec3 rampCol=ndv<0.45?mix(r0,r1,smoothstep(0.14,0.45,ndv)):(ndv<0.78?mix(r1,r2,smoothstep(0.45,0.78,ndv)):mix(r2,r3,smoothstep(0.78,1.0,ndv)));
       float baseLuma=dot(diffuseColor.rgb,vec3(0.299,0.587,0.114));
       // Preserve dark lace band texture while giving sheer nylon legs authentic deep 20D Ramp_siwa_ui skin-through depth
       vec3 sheerLeg=diffuseColor.rgb*0.18+rampCol*mix(0.16,0.34,smoothstep(0.03,0.28,baseLuma));
       diffuseColor.rgb=mix(diffuseColor.rgb*0.36,sheerLeg,smoothstep(0.02,0.16,baseLuma));
      }`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
      {
       vec3 sN=normalize(normal);
       vec3 sV=normalize(vViewPosition);
       float ndv=clamp(abs(dot(sN,sV)),0.0,1.0);
       // Vertical silky nylon shin/thigh sheen strip + delicate rim luster
       float silkStrip=pow(max(0.0,1.0-abs(sN.x+0.14)),9.0)*smoothstep(0.18,0.85,ndv)*0.24;
       float silkRim=pow(1.0-ndv,3.2)*0.18;
       reflectedLight.directSpecular+=vec3(0.95,0.92,0.98)*silkStrip+vec3(0.75,0.82,0.96)*silkRim;
      }`)},p.customProgramCacheKey=()=>"sb-black-stocking-v2"):g?(p.onBeforeCompile=y=>{y.fragmentShader=y.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      {
       vec3 sN=normalize(normal);
       vec3 sV=normalize(vViewPosition);
       float ndv=clamp(abs(dot(sN,sV)),0.0,1.0);
       vec3 coolEdge=vec3(0.36,0.50,0.76);
       vec3 warmMid=vec3(0.98,0.90,0.87);
       vec3 whitePeak=vec3(1.0,0.99,0.99);
       vec3 tint=ndv<0.55?mix(coolEdge,warmMid,smoothstep(0.05,0.55,ndv)):mix(warmMid,whitePeak,smoothstep(0.55,1.0,ndv));
       diffuseColor.rgb*=mix(vec3(1.0),tint,0.48);
      }`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
      {
       vec3 sN=normalize(normal);
       vec3 sV=normalize(vViewPosition);
       float ndv=clamp(abs(dot(sN,sV)),0.0,1.0);
       float silkStrip=pow(max(0.0,1.0-abs(sN.x+0.12)),8.0)*smoothstep(0.2,0.9,ndv)*0.22;
       float silkRim=pow(1.0-ndv,3.0)*0.24;
       reflectedLight.directSpecular+=vec3(1.0,0.99,1.0)*(silkStrip+silkRim);
      }`)},p.customProgramCacheKey=()=>"sb-white-stocking-v2"):(p.onBeforeCompile=y=>{y.fragmentShader=y.fragmentShader.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
     {
      vec3 eN=normalize(normal);
      vec3 eV=normalize(vViewPosition);
      float ndv=clamp(abs(dot(eN,eV)),0.0,1.0);
      float isGlossy=smoothstep(0.42,0.16,roughnessFactor)*(1.0-smoothstep(0.2,0.5,metalnessFactor));
      float isMetal=smoothstep(0.25,0.65,metalnessFactor);
      // Wet latex / patent leather crisp dual Fresnel gleam (Mia suit, Cherno shoes/straps)
      float latexRim=pow(1.0-ndv,3.4)*isGlossy*0.48;
      // Polished metal & jewelry HDR highlight glint (triggers soft optical bloom)
      vec3 mH=normalize(normalize(vec3(-0.42,0.62,0.66))+eV);
      float metalSpark=pow(max(dot(eN,mH),0.0),72.0)*isMetal*1.15;
      // Delicate anime contour rim separation on outfits (RimLightRange)
      float clothRim=pow(1.0-ndv,3.5)*smoothstep(-0.3,0.8,eN.y+0.35)*0.22;
      reflectedLight.directSpecular+=vec3(1.0,0.97,0.95)*(latexRim+metalSpark)+vec3(0.92,0.94,1.0)*clothRim;
     }`)},p.customProgramCacheKey=()=>r?"sb-equip-orm-v2":"sb-equip-v2")}return c?(p.polygonOffset=!0,p.polygonOffsetFactor=-1.5,p.polygonOffsetUnits=-1.5):n.transparent&&!o&&(p.polygonOffset=!0,p.polygonOffsetFactor=-.25,p.polygonOffsetUnits=-.25),p.userData.profile=a?"eye":l?"soft-face":u?"hair":h?"skin":"cloth-or-room",p}function Km(i,e){e.outputColorSpace=Wt,e.toneMapping=eo,e.toneMappingExposure=1.06;let t=new Za(16774896,7242408,.94);i.add(t);let n=new rr(16772569,2.25);n.position.set(-2.6,3.8,4.6),i.add(n),i.add(n.target),n.castShadow=!0,n.shadow.mapSize.set(2048,2048),n.shadow.bias=-12e-5,n.shadow.normalBias=.006,n.shadow.radius=2.2,e.shadowMap.enabled=!0,e.shadowMap.type=Bl;let r=new rr(13689599,.84);r.position.set(3.6,1.8,3.8),i.add(r);let s=new rr(16773375,1.55);s.position.set(1.2,3.4,-4.2),i.add(s);let a=new Ji;a.background=new nt(.07,.08,.11);let o=new fi(1,1),c=[];for(let[m,p,b,M]of[[[-4.2,4,4.8],[3.8,7.2],16773858,7.5],[[5,2.2,3.4],[3.2,6.2],14084351,4.8],[[0,6.2,1.6],[6,1.8],16777215,5.8],[[-2.8,4.5,-4.6],[3.5,5.5],16770294,5.5],[[3.2,4.2,-4.4],[3.5,5.5],15003391,5.2],[[0,-3.5,2.5],[9,9],16771808,.45]]){let y=new hn({color:b,side:pn});y.color.multiplyScalar(M),c.push(y);let S=new kt(o,y);S.position.fromArray(m),S.scale.set(p[0],p[1],1),S.lookAt(0,1,0),a.add(S)}let l=new aa(e),u=l.fromScene(a,.025,.1,30);l.dispose(),o.dispose();for(let m of c)m.dispose();i.environment=u.texture;let h=2048;function d(m){n.shadow.mapSize.x!==m&&(n.shadow.mapSize.set(m,m),n.shadow.map?.dispose(),n.shadow.map=null,n.shadow.needsUpdate=!0)}let f={exposure:1.06,warmth:.5,reflection:1,shadows:!0,shadowSize:2048,key:2.25,fill:.84,rim:1.55};function g(m){let p={...f,...m};if(![p.exposure,p.warmth,p.reflection].every(Number.isFinite)||typeof p.shadows!="boolean"||p.exposure<.65||p.exposure>1.45||p.warmth<0||p.warmth>1||p.reflection<0||p.reflection>1.5)throw new Error("Invalid lighting settings");if(![512,1024,2048].includes(p.shadowSize)||![p.key,p.fill,p.rim].every(b=>Number.isFinite(b)&&b>=0&&b<=3))throw new Error("Invalid light quality");return d(Math.min(p.shadowSize,h)),f={exposure:p.exposure,warmth:p.warmth,reflection:p.reflection,shadows:p.shadows,shadowSize:p.shadowSize,key:p.key,fill:p.fill,rim:p.rim},n.intensity=f.key,r.intensity=f.fill,s.intensity=f.rim,e.toneMappingExposure=f.exposure,e.shadowMap.enabled=f.shadows,n.color.set(15331839).lerp(new nt(16769214),f.warmth),i.environmentIntensity=f.reflection,{...f}}function v(m){let p=m.getCenter(new D),b=Math.max(1.5,m.getSize(new D).length()*.7);n.target.position.copy(p),n.position.copy(p).add(new D(-2.6,3.8,4.6).normalize().multiplyScalar(b*3)),Object.assign(n.shadow.camera,{left:-b,right:b,top:b,bottom:-b,near:.1,far:b*6}),n.shadow.camera.updateProjectionMatrix(),n.target.updateMatrixWorld()}return{set:g,frame:v,setBudget(m){let p=m.mode==="quality"||m.mode==="performance",b=m.mode==="battery"||m.mode==="powersave";h=p?2048:b||m.thermal==="critical"?512:m.thermal==="serious"||m.lowPower?1024:2048;let M=p?2048:b?512:f.shadowSize;d(Math.min(M,h))},snapshot:()=>({...f,environment:!0,shadowMapSize:n.shadow.mapSize.x}),dispose(){i.environment=null,u.dispose(),n.shadow.dispose(),n.target.removeFromParent();for(let m of[t,n,r,s])m.removeFromParent()}}}var id=`
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`,aM=`
uniform sampler2D tDiffuse;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  // Premultiply by alpha so transparent background never leaks bloom
  vec3 rgb = c.rgb * c.a;
  float br = max(rgb.r, max(rgb.g, rgb.b));
  float soft = br - uThreshold + uKnee;
  soft = clamp(soft, 0.0, 2.0 * uKnee);
  soft = soft * soft / max(4.0 * uKnee, 1e-5);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-5);
  gl_FragColor = vec4(rgb * max(contrib, 0.0), 1.0);
}
`,oM=`
uniform sampler2D tDiffuse;
uniform vec2 uStep;
varying vec2 vUv;
void main(){
  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.22702703;
  sum += (texture2D(tDiffuse, vUv + uStep * 1.38461538).rgb + texture2D(tDiffuse, vUv - uStep * 1.38461538).rgb) * 0.31621622;
  sum += (texture2D(tDiffuse, vUv + uStep * 3.23076923).rgb + texture2D(tDiffuse, vUv - uStep * 3.23076923).rgb) * 0.07027027;
  gl_FragColor = vec4(sum, 1.0);
}
`,lM=`
uniform sampler2D tScene;
uniform sampler2D tBloom1;
uniform sampler2D tBloom2;
uniform sampler2D tBloom3;
uniform vec2 uTexelSize;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uVibrance;
uniform float uSharpness;
varying vec2 vUv;

// Narkowicz / UE4 ACES Filmic fit (keeps highlights pearlescent and colors saturated)
vec3 acesFilmic(vec3 x){
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSRGB(vec3 c){
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

vec3 sampleTone(vec2 uv){
  vec4 b = texture2D(tScene, uv);
  vec3 bl = texture2D(tBloom1, uv).rgb * 0.48
          + texture2D(tBloom2, uv).rgb * 0.34
          + texture2D(tBloom3, uv).rgb * 0.18;
  return acesFilmic((b.rgb + bl * uBloomStrength) * uExposure);
}

void main(){
  vec4 base = texture2D(tScene, vUv);
  vec3 bloom = texture2D(tBloom1, vUv).rgb * 0.48
             + texture2D(tBloom2, vUv).rgb * 0.34
             + texture2D(tBloom3, vUv).rgb * 0.18;
  float alpha = clamp(base.a, 0.0, 1.0);
  vec3 c = acesFilmic((base.rgb + bloom * uBloomStrength) * uExposure);
  // FidelityFX-style Contrast-Adaptive Sharpening (CAS) inside opaque character pixels (zero background halo!)
  if (uSharpness > 0.001 && alpha > 0.96) {
    vec3 n = sampleTone(vUv + vec2(0.0, uTexelSize.y));
    vec3 s = sampleTone(vUv - vec2(0.0, uTexelSize.y));
    vec3 e = sampleTone(vUv + vec2(uTexelSize.x, 0.0));
    vec3 w = sampleTone(vUv - vec2(uTexelSize.x, 0.0));
    float aN = texture2D(tScene, vUv + vec2(0.0, uTexelSize.y)).a;
    float aS = texture2D(tScene, vUv - vec2(0.0, uTexelSize.y)).a;
    float aE = texture2D(tScene, vUv + vec2(uTexelSize.x, 0.0)).a;
    float aW = texture2D(tScene, vUv - vec2(uTexelSize.x, 0.0)).a;
    float interior = step(0.95, min(min(aN, aS), min(aE, aW)));
    vec3 mn = min(c, min(min(n, s), min(e, w)));
    vec3 mx = max(c, max(max(n, s), max(e, w)));
    vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0);
    vec3 weight = sqrt(amp) * (-0.18 * uSharpness * interior);
    c = clamp((c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight), 0.0, 1.0);
  }
  // Subtle anime vibrance & clean contrast polish (preserves skin porcelain warmth)
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(luma), c, 1.0 + uVibrance * (1.0 - sat));
  c = clamp(c, 0.0, 1.0);
  vec3 srgb = linearToSRGB(c);
  float bloomAlpha = clamp(max(bloom.r, max(bloom.g, bloom.b)) * uBloomStrength * 0.85, 0.0, 1.0);
  float outAlpha = clamp(max(alpha, bloomAlpha), 0.0, 1.0);
  gl_FragColor = vec4(srgb, outAlpha);
}
`;function $m(i){let e=i.getContext(),t=i.capabilities.isWebGL2,n=t&&(!!e.getExtension("EXT_color_buffer_float")||!!e.getExtension("EXT_color_buffer_half_float")),r=n?qn:vn,s=t?Math.min(4,i.capabilities.maxSamples||0):0,a=n,o=0,c=0,l=null,u=[],h=new Ji,d=new Ni(-1,1,1,-1,0,1),f=new fi(2,2),g=new fn({vertexShader:id,fragmentShader:aM,uniforms:{tDiffuse:{value:null},uThreshold:{value:1.04},uKnee:{value:.36}},depthTest:!1,depthWrite:!1}),v=new fn({vertexShader:id,fragmentShader:oM,uniforms:{tDiffuse:{value:null},uStep:{value:new at(1,0)}},depthTest:!1,depthWrite:!1}),m=new fn({vertexShader:id,fragmentShader:lM,uniforms:{tScene:{value:null},tBloom1:{value:null},tBloom2:{value:null},tBloom3:{value:null},uTexelSize:{value:new at(1/1e3,1/1e3)},uExposure:{value:1.06},uBloomStrength:{value:.24},uVibrance:{value:.08},uSharpness:{value:.85}},depthTest:!1,depthWrite:!1}),p=new kt(f,m);h.add(p);function b(){l?.dispose(),l=null;for(let S of u)S.a.dispose(),S.b.dispose();u=[]}function M(S,_){if(a&&(S=Math.max(1,Math.round(S)),_=Math.max(1,Math.round(_)),!(l&&o===S&&c===_))){b(),o=S,c=_,l=new cn(S,_,{type:r,format:bn,minFilter:Bt,magFilter:Bt,depthBuffer:!0,stencilBuffer:!1,samples:s});for(let T of[2,4,8]){let x=Math.max(1,Math.round(S/T)),E=Math.max(1,Math.round(_/T)),R={type:r,format:bn,minFilter:Bt,magFilter:Bt,depthBuffer:!1,stencilBuffer:!1};u.push({a:new cn(x,E,R),b:new cn(x,E,R),w:x,h:E})}}}function y(S,_){if(!a){i.render(S,_);return}let T=i.getDrawingBufferSize(new at);M(T.x,T.y);let x=i.toneMapping,E=i.autoClear;i.toneMapping=Wn,i.setRenderTarget(l),i.clear(!0,!0,!1),i.render(S,_),i.autoClear=!1,p.material=g,g.uniforms.tDiffuse.value=l.texture,i.setRenderTarget(u[0].a),i.clear(!0,!1,!1),i.render(h,d),p.material=v;for(let R=0;R<u.length;R++){let F=R===0?u[0].a.texture:u[R-1].a.texture;v.uniforms.tDiffuse.value=F,v.uniforms.uStep.value.set(1/u[R].w,0),i.setRenderTarget(u[R].b),i.render(h,d),v.uniforms.tDiffuse.value=u[R].b.texture,v.uniforms.uStep.value.set(0,1/u[R].h),i.setRenderTarget(u[R].a),i.render(h,d)}p.material=m,m.uniforms.tScene.value=l.texture,m.uniforms.tBloom1.value=u[0].a.texture,m.uniforms.tBloom2.value=u[1].a.texture,m.uniforms.tBloom3.value=u[2].a.texture,m.uniforms.uTexelSize.value.set(1/o,1/c),m.uniforms.uExposure.value=i.toneMappingExposure,i.setRenderTarget(null),i.clear(!0,!1,!1),i.render(h,d),i.toneMapping=x,i.autoClear=E}return{render:y,setEnabled(S){let _=n&&!!S;a!==_&&(a=_,a||b())},setBloom(S){Number.isFinite(S)&&(m.uniforms.uBloomStrength.value=Se.clamp(S,0,.8))},snapshot:()=>({enabled:a,hasFloat:n,msaaSamples:a?s:0,bloomStrength:m.uniforms.uBloomStrength.value}),dispose(){b(),f.dispose(),g.dispose(),v.dispose(),m.dispose()}}}function jm(i,e,t,n,r=null){let s=[t,r].filter(Boolean);if(!s.length)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};let a=L=>["companion-upper-body-transfer/1","companion-upper-body-transfer/2","companion-upper-body-transfer/3"].includes(L.schema)&&["Yuki","UniversalMMD","SnowbreakAR"].includes(L.sourceCharacter)&&/^[A-Za-z0-9_-]{1,64}$/.test(L.targetCharacter)&&Array.isArray(L.clips)&&L.clips.length<=24;for(let L of s){if(!a(L))throw new Error("Invalid learned motion catalog");if(L.schema.endsWith("/3")&&L.targetCharacter!=="Universal"&&(L.stance!=="standing"||n!=="standing"))throw new Error("Standing motion requires standing source")}let o=n==="standing",c=L=>{let O=[];if(i.traverse(U=>{U.isBone&&U.name===L&&O.push(U)}),O.length!==1)throw new Error("Learned motion bone missing/ambiguous: "+L);return O[0]},l=L=>{let O=[];return i.traverse(U=>{U.isBone&&U.name===L&&O.push(U)}),O.length===1?O[0]:null},u=l("Bip001-Head")||l("Bone_head");if(!u)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};let h=l("Bip001-Spine3")||l("Bip001-Spine2")||l("Bip001-Spine");if(!h)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};let d={};for(let[L,O]of[["left","L"],["right","R"]]){let U=l(`Bip001-${O}-UpperArm`),B=l(`Bip001-${O}-Forearm`),C=l(`Bip001-${O}-Hand`);if(!U||!B||!C||B.parent!==U||C.parent!==B)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};d[L]={upper:U,lower:B,hand:C}}let f=L=>L.getWorldPosition(new D);i.updateWorldMatrix(!0,!0);let g=1,v=f(d.right.upper).sub(f(d.left.upper)).normalize(),m=f(u).sub(f(h)).normalize();new D().crossVectors(v,m).dot(e.position.clone().sub(f(h)))<0&&(g=-1);let p=new Map;for(let L of s){let O=L.schema.endsWith("/3")&&L.stance==="standing",U=L.targetCharacter==="Universal";for(let B of L.clips){if(!(["yuki_hello","yuki_Yes","yuki_No","yuki_Peace_hand","yuki_dance_90bpm","yuki_dance_120bpm","yuki_f_vibe_dance_60_bpm_002"].includes(B.id)||/^(mmd|ar)_[a-zA-Z0-9_-]{1,48}$/.test(B.id))||p.has(B.id)||!Number.isInteger(B.frames)||B.frames<2||B.frames>1800||!Number.isFinite(B.fps)||B.fps<=0||B.fps>60)throw new Error("Invalid learned clip");let N={};for(let[ce,de]of Object.entries(B.channels||{})){let G=/^(left|right)(Curl[0-4]_[0-2]|Spread[0-4])$/.test(ce)?1:["headDelta","chestDelta",...O?["pelvisDelta","leftFootDelta","rightFootDelta"]:[]].includes(ce)?4:["leftUpper","leftLower","rightUpper","rightLower","rightHandWidth","rightHandForward","leftHandWidth","leftHandForward",...O?["leftThigh","rightThigh","leftCalf","rightCalf"]:[]].includes(ce)||/^(left|right)Finger[0-4]_[0-2]$/.test(ce)?3:0;if(!G||typeof de!="string")throw new Error("Invalid learned channel");let ue=Uint8Array.from(atob(de),Z=>Z.charCodeAt(0));if(ue.byteLength!==B.frames*G*4)throw new Error("Learned channel truncated");let z=new Float32Array(ue.buffer);if(!z.every(Number.isFinite))throw new Error("Non-finite learned pose");if(G===1&&z.some(Z=>Z<-.31||Z>1.11))throw new Error("Invalid learned finger angle");for(let Z=0;G>1&&Z<B.frames;Z++){let be=0;for(let Pe=0;Pe<G;Pe++)be+=z[Z*G+Pe]**2;if(Math.abs(be-1)>.01)throw new Error("Invalid learned direction/quaternion")}N[ce]={values:z,width:G}}if(!N.headDelta)throw new Error("Missing learned head reference");let Y=B.id.startsWith("mmd_")||B.id.startsWith("ar_"),P=B.id.includes("dance")||Y,V=P?O?"standing-dance":"seated-dance":B.id==="yuki_Peace_hand"?"peace":B.id==="yuki_hello"?"greeting":"head",k=P?["left","right"]:V==="head"?[]:["right"];if(!L.schema.endsWith("/1")&&(B.motionKind!==V||JSON.stringify(B.arms)!==JSON.stringify(k)))throw new Error("Invalid learned action capability");if(P&&!o&&!U)continue;let ie=P?o&&O?"standing-dance":"seated-dance":V;if(ie==="standing-dance"&&["pelvisDelta","leftThigh","rightThigh","leftCalf","rightCalf","leftFootDelta","rightFootDelta"].some(ce=>!N[ce]))throw new Error("Missing standing body channels");p.set(B.id,{...B,kind:ie,arms:k,channels:N,duration:(B.frames-1)/B.fps})}}let b=Object.fromEntries([["left","L"],["right","R"]].map(([L,O])=>[L,Array.from({length:5},(U,B)=>[l(`Bip001-${O}-Finger${B}`),l(`Bip001-${O}-Finger${B}1`),l(`Bip001-${O}-Finger${B}2`)])])),M=o?l("Bip001-Pelvis"):null,y=o?Object.fromEntries([["left","L"],["right","R"]].map(([L,O])=>[L,{thigh:l(`Bip001-${O}-Thigh`),calf:l(`Bip001-${O}-Calf`),foot:l(`Bip001-${O}-Foot`),toe:l(`Bip001-${O}-Toe0`)}])):{},S=!!M&&Object.values(y).every(L=>L.thigh&&L.calf&&L.foot&&L.calf.parent===L.thigh&&L.foot.parent===L.calf),_={available:!0,mappedArmBones:4,mappedHeadBones:1,limited:0,legWrites:0,fingerWrites:0};function T(){let L=f(d.right.upper).sub(f(d.left.upper)).normalize(),O=f(u).sub(f(h));O.addScaledVector(L,-O.dot(L)).normalize();let U=new D().crossVectors(L,O).multiplyScalar(g).normalize();return{right:L,up:O,front:U,vector:B=>L.clone().multiplyScalar(B[0]).addScaledVector(O,B[1]).addScaledVector(U,B[2])}}let x=new Map,E=null,R=-1;function F(L,O,U,B={}){let C=p.get(L);if(!C||U<=0)return;let N=C.kind==="standing-dance"&&S,Y=N&&Number.isFinite(B.amplitude)?Se.clamp(B.amplitude,.5,1.2):1;_.fingerWrites=0,_.armWrites=0,_.chestWrites=0,_.workspaceAdjusted=0,(L!==E||O<=R||O-R>.2)&&x.clear(),E=L,R=O,i.updateWorldMatrix(!0,!0);let P=T(),V=Se.clamp(O*C.fps,0,C.frames-1),k=Math.floor(V),ie=Math.min(k+1,C.frames-1),ce=V-k;function de(Me){let Ce=C.channels[Me];if(!Ce)return null;if(N&&Ce.width===1)return[Se.lerp(Ce.values[k],Ce.values[ie],ce)];if(N&&Ce.width===3)return new D().fromArray(Ce.values,k*3).lerp(new D().fromArray(Ce.values,ie*3),ce).normalize().toArray();if(Ce.width===1){let Te=0;for(let $ of[-2,-1,0,1,2]){let J=Se.clamp(V+$,0,C.frames-1),re=Math.floor(J),me=Math.min(re+1,C.frames-1);Te+=(Ce.values[re]+(Ce.values[me]-Ce.values[re])*(J-re))*($===0?.4:Math.abs($)===1?.2:.1)}return[Te]}if(Ce.width===4)return new qe().fromArray(Ce.values,k*4).slerp(new qe().fromArray(Ce.values,ie*4),ce).normalize().toArray();let Ze=new D;for(let Te of[-2,-1,0,1,2]){let $=Se.clamp(V+Te,0,C.frames-1),J=Math.floor($),re=Math.min(J+1,C.frames-1);Ze.add(new D().fromArray(Ce.values,J*3).lerp(new D().fromArray(Ce.values,re*3),$-J).multiplyScalar(Te===0?.4:Math.abs(Te)===1?.2:.1))}return Ze.normalize().toArray()}function G(Me,Ce,Ze,Te,$=U){let J=Ce.angleTo(Ze),re=Se.degToRad(Te);J>re&&_.limited++,Me.quaternion.copy(Ce).slerp(Ze,$*Math.min(Y,re/Math.max(J,1e-8))).normalize()}function ue(Me,Ce,Ze,Te,$=U){Me.parent.updateWorldMatrix(!0,!1);let J=Me.quaternion.clone(),re=J.clone(),me=(Ce?Ce.position.clone():new D(1,0,0)).multiply(Me.scale).applyQuaternion(re).normalize(),_e=Ze.clone().transformDirection(Me.parent.matrixWorld.clone().invert()),H=new qe().setFromUnitVectors(me,_e).multiply(re).normalize();x.set(Me,H.clone()),G(Me,J,H,Te,$),Me.updateWorldMatrix(!1,!0)}function z(Me,Ce,Ze,Te){let $=new Ye().makeBasis(P.right,P.up,P.front),J=new Ye().makeRotationFromQuaternion(new qe(...Ce)),re=$.clone().multiply(J).multiply($.clone().invert());Me.parent.updateWorldMatrix(!0,!1);let me=new Ye().extractRotation(Me.parent.matrixWorld),_e=me.clone().invert().multiply(re).multiply(me),H=Me.quaternion.clone(),tt=new qe().setFromRotationMatrix(_e).multiply(H).normalize();G(Me,H,tt,Ze,Te),Me.updateWorldMatrix(!1,!0)}let Z=new D(0,1,0).transformDirection(i.parent.matrixWorld),be=N?Math.min(...Object.values(y).map(Me=>f(Me.foot).dot(Z))):0;_.legWrites=0,_.groundCorrection=0,_.sourceTime=O,_.sourceFrame=V,_.sourceFPS=C.fps,_.amplitude=Y,_.sourceBPM=N?L.includes("90bpm")?90:L.includes("120bpm")?120:60:null,N&&(z(M,de("pelvisDelta"),30,U),P=T());let Pe=de("chestDelta");if(Pe&&(z(h,Pe,N?35:10,U*(N?1:.35)),P=T(),_.chestWrites=1),N){for(let[$,J]of Object.entries(y)){if(J.calf.parent!==J.thigh||J.foot.parent!==J.calf)throw new Error("Standing leg hierarchy mismatch");ue(J.thigh,J.calf,P.vector(de($+"Thigh")),110,U),ue(J.calf,J.foot,P.vector(de($+"Calf")),150,U),z(J.foot,de($+"FootDelta"),45,U),_.legWrites+=3}let Me=Se.clamp(be-Math.min(...Object.values(y).map($=>f($.foot).dot(Z))),-.18,.18),Ce=f(M),Ze=M.parent.matrixWorld.clone().invert(),Te=Ce.clone().addScaledVector(Z,Me).applyMatrix4(Ze).sub(Ce.clone().applyMatrix4(Ze));M.position.add(Te),M.updateWorldMatrix(!1,!0),_.groundCorrection=Me}function ye(Me,Ce,Ze,Te){let $=f(Me.upper),J=f(Me.lower).distanceTo($),re=f(Me.hand).distanceTo(f(Me.lower)),me=$.clone().addScaledVector(P.vector(Ce),J),_e=me.clone().addScaledVector(P.vector(Ze),re),H=f(h),tt=_e.clone().sub(H),Xe=tt.dot(P.right),I=tt.dot(P.up),w=tt.dot(P.front),W=[Xe,I,w];I=Se.clamp(I,-.16,.6);let j=(1-Se.smoothstep(Math.abs(Xe),.16,.28))*Se.smoothstep(I,-.42,-.32)*(1-Se.smoothstep(I,.18,.32));w+=Math.max(0,.23-w)*j,_e.copy(H).addScaledVector(P.right,Xe).addScaledVector(P.up,I).addScaledVector(P.front,w);let se=_e.clone().sub(f(u));se.length()<.14&&_e.copy(f(u)).add(se.length()>.001?se.setLength(.14):P.front.clone().multiplyScalar(.14)),(W[1]!==I||W[2]!==w)&&_.workspaceAdjusted++;let he=_e.clone().sub($),fe=Se.clamp(he.length(),Math.abs(J-re)+.015,(J+re)*.98);he.normalize(),_e.copy($).addScaledVector(he,fe);let Q=P.right.clone().multiplyScalar(Te==="right"?1:-1),ee=Q.clone().addScaledVector(P.front,.3).addScaledVector(P.up,.2);ee.addScaledVector(he,-ee.dot(he)),ee.length()<1e-4&&ee.copy(P.front).addScaledVector(he,-P.front.dot(he)),ee.normalize();let xe=(J*J-re*re+fe*fe)/(2*fe),Ae=Math.sqrt(Math.max(0,J*J-xe*xe)),Ee=$.clone().addScaledVector(he,xe).addScaledVector(ee,Ae);return{upper:Ee.clone().sub($).normalize(),lower:_e.sub(Ee).normalize()}}for(let Me of C.arms){let tt=function(){let ee=f(Ze[1][0]).sub(f(Ze[4][0])).normalize(),xe=f(Ze[2][0]).sub(f(Ce.hand));return xe.addScaledVector(ee,-xe.dot(ee)).normalize(),new Ye().makeBasis(ee,xe,new D().crossVectors(ee,xe).normalize())},Ce=d[Me],Ze=b[Me],Te=de(Me+"Upper"),$=de(Me+"Lower");if(!Te||!$)continue;let J=["greeting","peace"].includes(C.kind)?U*Se.smoothstep($[1],-1,1):U*(N?1:.72),re=C.kind==="seated-dance"?ye(Ce,Te,$,Me):{upper:P.vector(Te),lower:P.vector($)};ue(Ce.upper,Ce.lower,re.upper,120,J),ue(Ce.lower,Ce.hand,re.lower,170,J),_.armWrites+=2;let me=de(Me+"HandWidth"),_e=de(Me+"HandForward"),H=Ze[1]?.[0]&&Ze[2]?.[0]&&Ze[4]?.[0];if(!me||!_e||!H)continue;i.updateWorldMatrix(!0,!0);let Xe=P.vector(me).normalize(),I=P.vector(_e);I.addScaledVector(Xe,-I.dot(Xe)).normalize();let w=new Ye().makeBasis(Xe,I,new D().crossVectors(Xe,I).normalize()),W=w.multiply(tt().invert()),j=Ce.hand,se=new Ye().extractRotation(j.parent.matrixWorld),he=se.clone().invert().multiply(W).multiply(se),fe=j.quaternion.clone(),Q=new qe().setFromRotationMatrix(he).multiply(fe).normalize();G(j,fe,Q,C.kind==="greeting"?110:C.kind==="seated-dance"?75:110,J*(C.kind==="seated-dance"?.7:1)),j.updateWorldMatrix(!1,!0);for(let ee=0;ee<5;ee++)for(let xe=0;xe<3;xe++){let Ae=Ze[ee]?.[xe];if(!Ae)continue;let Ee=de(`${Me}Finger${ee}_${xe}`);if(!Ee)continue;let Re=new D(...Ee).normalize(),je=xe?new D(...de(`${Me}Finger${ee}_${xe-1}`)).normalize():new D(0,1,0),it=Se.clamp(Math.atan2(-Re.z,Math.max(.1,Re.y))-Math.atan2(-je.z,Math.max(.1,je.y)),-.15,ee===0?.45:1.1),ct=xe===0&&ee!==0?Se.clamp(Math.atan2(Re.x,Re.y),-.3,.3):0,q=de(`${Me}Curl${ee}_${xe}`),Le=de(`${Me}Spread${ee}`);q&&(it=q[0]),xe===0&&ee!==0&&Le&&(ct=Le[0]),C.kind==="peace"&&(it=ee===1||ee===2?.02:ee===0?.4:.95,xe===0&&(ct=ee===1?.14:ee===2?-.08:0));let pe=Me==="left"?-1:1,Ne=Ae.quaternion.clone(),ae=new qe().fromArray(Ae.userData.bindLocalQuaternion||Ne.toArray()).multiply(new qe().setFromAxisAngle(new D(0,0,1),ct*pe)).multiply(new qe().setFromAxisAngle(new D(0,1,0),it*pe));Ae.quaternion.copy(Ne).slerp(ae,U).normalize(),_.fingerWrites++}}let He=de("headDelta");if(He){let Me=new Ye().makeBasis(P.right,P.up,P.front),Ce=new Ye().makeRotationFromQuaternion(new qe(...He)),Ze=Me.clone().multiply(Ce).multiply(Me.clone().invert());u.parent.updateWorldMatrix(!0,!1);let Te=new Ye().extractRotation(u.parent.matrixWorld),$=Te.clone().invert().multiply(Ze).multiply(Te),J=u.quaternion.clone(),re=new qe().setFromRotationMatrix($).multiply(J).normalize();G(u,J,re,40)}i.updateWorldMatrix(!0,!0);let ut=new Set;i.traverse(Me=>{Me.isSkinnedMesh&&!ut.has(Me.skeleton)&&(Me.skeleton.update(),ut.add(Me.skeleton))})}return{available:()=>[...p.values()].map(L=>({id:L.id,label:L.label,duration:L.duration,arms:[...L.arms],kind:L.kind})),apply:F,snapshot:()=>{i.updateWorldMatrix(!0,!0);let L=T(),O=d.right;return{..._,parentDeterminant:O.upper.parent.matrixWorld.determinant(),rightUpper:f(O.lower).sub(f(O.upper)).normalize().toArray(),rightLower:f(O.hand).sub(f(O.lower)).normalize().toArray(),handHeight:f(O.hand).sub(f(O.lower)).dot(L.up)}}}}function rd(i,e){if(e===Eh)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),i;if(e===na||e===lo){let t=i.getIndex();if(t===null){let s=[],a=i.getAttribute("position");if(a!==void 0){for(let o=0;o<a.count;o++)s.push(o);i.setIndex(s),t=i.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),i}let n=t.count-2,r=[];if(e===na)for(let s=1;s<=n;s++)r.push(t.getX(0)),r.push(t.getX(s)),r.push(t.getX(s+1));else for(let s=0;s<n;s++)s%2===0?(r.push(t.getX(s)),r.push(t.getX(s+1)),r.push(t.getX(s+2))):(r.push(t.getX(s+2)),r.push(t.getX(s+1)),r.push(t.getX(s)));return r.length/3!==n&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles."),i.setIndex(r),i.clearGroups(),i}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),i}function Jm(i){let e=new Map,t=new Map,n=i.clone();return Qm(i,n,function(r,s){e.set(s,r),t.set(r,s)}),n.traverse(function(r){if(!r.isSkinnedMesh)return;let s=r,a=e.get(r),o=a.skeleton.bones;s.skeleton=a.skeleton.clone(),s.bindMatrix.copy(a.bindMatrix),s.skeleton.bones=o.map(function(c){return t.get(c)}),s.bind(s.skeleton,s.bindMatrix)}),n}function Qm(i,e,t){t(i,e);for(let n=0;n<i.children.length;n++)Qm(i.children[n],e.children[n],t)}var Jr=class extends Pi{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(t){return new hd(t)}),this.register(function(t){return new dd(t)}),this.register(function(t){return new bd(t)}),this.register(function(t){return new Md(t)}),this.register(function(t){return new Sd(t)}),this.register(function(t){return new pd(t)}),this.register(function(t){return new md(t)}),this.register(function(t){return new gd(t)}),this.register(function(t){return new xd(t)}),this.register(function(t){return new ud(t)}),this.register(function(t){return new yd(t)}),this.register(function(t){return new fd(t)}),this.register(function(t){return new vd(t)}),this.register(function(t){return new _d(t)}),this.register(function(t){return new ld(t)}),this.register(function(t){return new Dc(t,yt.EXT_MESHOPT_COMPRESSION)}),this.register(function(t){return new Dc(t,yt.KHR_MESHOPT_COMPRESSION)}),this.register(function(t){return new wd(t)})}load(e,t,n,r){let s=this,a;if(this.resourcePath!=="")a=this.resourcePath;else if(this.path!==""){let l=sr.extractUrlBase(e);a=sr.resolveURL(l,this.path)}else a=sr.extractUrlBase(e);this.manager.itemStart(e);let o=function(l){r?r(l):console.error(l),s.manager.itemError(e),s.manager.itemEnd(e)},c=new Ks(this.manager);c.setPath(this.path),c.setResponseType("arraybuffer"),c.setRequestHeader(this.requestHeader),c.setWithCredentials(this.withCredentials),c.load(e,function(l){try{s.parse(l,a,function(u){t(u),s.manager.itemEnd(e)},o)}catch(u){o(u)}},n,o)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,n,r){let s,a={},o={},c=new TextDecoder;if(typeof e=="string")s=JSON.parse(e);else if(e instanceof ArrayBuffer)if(c.decode(new Uint8Array(e,0,4))===rg){try{a[yt.KHR_BINARY_GLTF]=new Ed(e)}catch(h){r&&r(h);return}s=JSON.parse(a[yt.KHR_BINARY_GLTF].content)}else s=JSON.parse(c.decode(e));else s=e;if(s.asset===void 0||s.asset.version[0]<2){r&&r(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}let l=new Ld(s,{path:t||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});l.fileLoader.setRequestHeader(this.requestHeader);for(let u=0;u<this.pluginCallbacks.length;u++){let h=this.pluginCallbacks[u](l);h.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),o[h.name]=h,a[h.name]=!0}if(s.extensionsUsed)for(let u=0;u<s.extensionsUsed.length;++u){let h=s.extensionsUsed[u],d=s.extensionsRequired||[];switch(h){case yt.KHR_MATERIALS_UNLIT:a[h]=new cd;break;case yt.KHR_DRACO_MESH_COMPRESSION:a[h]=new Td(s,this.dracoLoader);break;case yt.KHR_TEXTURE_TRANSFORM:a[h]=new Ad;break;case yt.KHR_MESH_QUANTIZATION:a[h]=new Rd;break;default:d.indexOf(h)>=0&&o[h]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+h+'".')}}l.setExtensions(a),l.setPlugins(o),l.parse(n,r)}parseAsync(e,t){let n=this;return new Promise(function(r,s){n.parse(e,t,r,s)})}};function cM(){let i={};return{get:function(e){return i[e]},add:function(e,t){i[e]=t},remove:function(e){delete i[e]},removeAll:function(){i={}}}}function Jt(i,e,t){let n=i.json.materials[e];return n.extensions&&n.extensions[t]?n.extensions[t]:null}var yt={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",KHR_MESHOPT_COMPRESSION:"KHR_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"},ld=class{constructor(e){this.parser=e,this.name=yt.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,t=this.parser.json.nodes||[];for(let n=0,r=t.length;n<r;n++){let s=t[n];s.extensions&&s.extensions[this.name]&&s.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,s.extensions[this.name].light)}}_loadLight(e){let t=this.parser,n="light:"+e,r=t.cache.get(n);if(r)return r;let s=t.json,c=((s.extensions&&s.extensions[this.name]||{}).lights||[])[e],l,u=new nt(16777215);c.color!==void 0&&u.setRGB(c.color[0],c.color[1],c.color[2],Rn);let h=c.range!==void 0?c.range:0;switch(c.type){case"directional":l=new rr(u),l.target.position.set(0,0,-1),l.add(l.target);break;case"point":l=new ja(u),l.distance=h;break;case"spot":l=new $a(u),l.distance=h,c.spot=c.spot||{},c.spot.innerConeAngle=c.spot.innerConeAngle!==void 0?c.spot.innerConeAngle:0,c.spot.outerConeAngle=c.spot.outerConeAngle!==void 0?c.spot.outerConeAngle:Math.PI/4,l.angle=c.spot.outerConeAngle,l.penumbra=1-c.spot.innerConeAngle/c.spot.outerConeAngle,l.target.position.set(0,0,-1),l.add(l.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+c.type)}return l.position.set(0,0,0),Oi(l,c),c.intensity!==void 0&&(l.intensity=c.intensity),l.name=t.createUniqueName(c.name||"light_"+e),r=Promise.resolve(l),t.cache.add(n,r),r}getDependency(e,t){if(e==="light")return this._loadLight(t)}createNodeAttachment(e){let t=this,n=this.parser,s=n.json.nodes[e],o=(s.extensions&&s.extensions[this.name]||{}).light;return o===void 0?null:this._loadLight(o).then(function(c){return n._getNodeRef(t.cache,o,c)})}},cd=class{constructor(){this.name=yt.KHR_MATERIALS_UNLIT}getMaterialType(){return hn}extendParams(e,t,n){let r=[];e.color=new nt(1,1,1),e.opacity=1;let s=t.pbrMetallicRoughness;if(s){if(Array.isArray(s.baseColorFactor)){let a=s.baseColorFactor;e.color.setRGB(a[0],a[1],a[2],Rn),e.opacity=a[3]}s.baseColorTexture!==void 0&&r.push(n.assignTexture(e,"map",s.baseColorTexture,Wt))}return Promise.all(r)}},ud=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);return n===null||n.emissiveStrength!==void 0&&(t.emissiveIntensity=n.emissiveStrength),Promise.resolve()}},hd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(n.clearcoatFactor!==void 0&&(t.clearcoat=n.clearcoatFactor),n.clearcoatTexture!==void 0&&r.push(this.parser.assignTexture(t,"clearcoatMap",n.clearcoatTexture)),n.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=n.clearcoatRoughnessFactor),n.clearcoatRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,"clearcoatRoughnessMap",n.clearcoatRoughnessTexture)),n.clearcoatNormalTexture!==void 0&&(r.push(this.parser.assignTexture(t,"clearcoatNormalMap",n.clearcoatNormalTexture)),n.clearcoatNormalTexture.scale!==void 0)){let s=n.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new at(s,s)}return Promise.all(r)}},dd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_DISPERSION}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);return n===null||(t.dispersion=n.dispersion!==void 0?n.dispersion:0),Promise.resolve()}},fd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.iridescenceFactor!==void 0&&(t.iridescence=n.iridescenceFactor),n.iridescenceTexture!==void 0&&r.push(this.parser.assignTexture(t,"iridescenceMap",n.iridescenceTexture)),n.iridescenceIor!==void 0&&(t.iridescenceIOR=n.iridescenceIor),t.iridescenceThicknessRange===void 0&&(t.iridescenceThicknessRange=[100,400]),n.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessRange[0]=n.iridescenceThicknessMinimum),n.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessRange[1]=n.iridescenceThicknessMaximum),n.iridescenceThicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,"iridescenceThicknessMap",n.iridescenceThicknessTexture)),Promise.all(r)}},pd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_SHEEN}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(t.sheenColor=new nt(0,0,0),t.sheenRoughness=0,t.sheen=1,n.sheenColorFactor!==void 0){let s=n.sheenColorFactor;t.sheenColor.setRGB(s[0],s[1],s[2],Rn)}return n.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=n.sheenRoughnessFactor),n.sheenColorTexture!==void 0&&r.push(this.parser.assignTexture(t,"sheenColorMap",n.sheenColorTexture,Wt)),n.sheenRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,"sheenRoughnessMap",n.sheenRoughnessTexture)),Promise.all(r)}},md=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.transmissionFactor!==void 0&&(t.transmission=n.transmissionFactor),n.transmissionTexture!==void 0&&r.push(this.parser.assignTexture(t,"transmissionMap",n.transmissionTexture)),Promise.all(r)}},gd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_VOLUME}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.thickness=n.thicknessFactor!==void 0?n.thicknessFactor:0,n.thicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,"thicknessMap",n.thicknessTexture)),t.attenuationDistance=n.attenuationDistance||1/0;let s=n.attenuationColor||[1,1,1];return t.attenuationColor=new nt().setRGB(s[0],s[1],s[2],Rn),Promise.all(r)}},xd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_IOR}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);return n===null||(t.ior=n.ior!==void 0?n.ior:1.5,t.ior===0&&(t.ior=1e3)),Promise.resolve()}},yd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_SPECULAR}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.specularIntensity=n.specularFactor!==void 0?n.specularFactor:1,n.specularTexture!==void 0&&r.push(this.parser.assignTexture(t,"specularIntensityMap",n.specularTexture));let s=n.specularColorFactor||[1,1,1];return t.specularColor=new nt().setRGB(s[0],s[1],s[2],Rn),n.specularColorTexture!==void 0&&r.push(this.parser.assignTexture(t,"specularColorMap",n.specularColorTexture,Wt)),Promise.all(r)}},_d=class{constructor(e){this.parser=e,this.name=yt.EXT_MATERIALS_BUMP}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.bumpScale=n.bumpFactor!==void 0?n.bumpFactor:1,n.bumpTexture!==void 0&&r.push(this.parser.assignTexture(t,"bumpMap",n.bumpTexture)),Promise.all(r)}},vd=class{constructor(e){this.parser=e,this.name=yt.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return Jt(this.parser,e,this.name)!==null?_n:null}extendMaterialParams(e,t){let n=Jt(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.anisotropyStrength!==void 0&&(t.anisotropy=n.anisotropyStrength),n.anisotropyRotation!==void 0&&(t.anisotropyRotation=n.anisotropyRotation),n.anisotropyTexture!==void 0&&r.push(this.parser.assignTexture(t,"anisotropyMap",n.anisotropyTexture)),Promise.all(r)}},bd=class{constructor(e){this.parser=e,this.name=yt.KHR_TEXTURE_BASISU}loadTexture(e){let t=this.parser,n=t.json,r=n.textures[e];if(!r.extensions||!r.extensions[this.name])return null;let s=r.extensions[this.name],a=t.options.ktx2Loader;if(!a){if(n.extensionsRequired&&n.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return t.loadTextureImage(e,s.source,a)}},Md=class{constructor(e){this.parser=e,this.name=yt.EXT_TEXTURE_WEBP}loadTexture(e){let t=this.name,n=this.parser,r=n.json,s=r.textures[e];if(!s.extensions||!s.extensions[t])return null;let a=s.extensions[t],o=r.images[a.source],c=n.textureLoader;if(o.uri){let l=n.options.manager.getHandler(o.uri);l!==null&&(c=l)}return n.loadTextureImage(e,a.source,c)}},Sd=class{constructor(e){this.parser=e,this.name=yt.EXT_TEXTURE_AVIF}loadTexture(e){let t=this.name,n=this.parser,r=n.json,s=r.textures[e];if(!s.extensions||!s.extensions[t])return null;let a=s.extensions[t],o=r.images[a.source],c=n.textureLoader;if(o.uri){let l=n.options.manager.getHandler(o.uri);l!==null&&(c=l)}return n.loadTextureImage(e,a.source,c)}},Dc=class{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){let t=this.parser.json,n=t.bufferViews[e];if(n.extensions&&n.extensions[this.name]){let r=n.extensions[this.name],s=this.parser.getDependency("buffer",r.buffer),a=this.parser.options.meshoptDecoder;if(!a||!a.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return s.then(function(o){let c=r.byteOffset||0,l=r.byteLength||0,u=r.count,h=r.byteStride,d=new Uint8Array(o,c,l);return a.decodeGltfBufferAsync?a.decodeGltfBufferAsync(u,h,d,r.mode,r.filter).then(function(f){return f.buffer}):a.ready.then(function(){let f=new ArrayBuffer(u*h);return a.decodeGltfBuffer(new Uint8Array(f),u,h,d,r.mode,r.filter),f})})}else return null}},wd=class{constructor(e){this.name=yt.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let t=this.parser.json,n=t.nodes[e];if(!n.extensions||!n.extensions[this.name]||n.mesh===void 0)return null;let r=t.meshes[n.mesh];for(let l of r.primitives)if(l.mode!==si.TRIANGLES&&l.mode!==si.TRIANGLE_STRIP&&l.mode!==si.TRIANGLE_FAN&&l.mode!==void 0)return null;let a=n.extensions[this.name].attributes,o=[],c={};for(let l in a)o.push(this.parser.getDependency("accessor",a[l]).then(u=>(c[l]=u,c[l])));return o.length<1?null:(o.push(this.parser.createNodeMesh(e)),Promise.all(o).then(l=>{let u=l.pop(),h=u.isGroup?u.children:[u],d=l[0].count,f=[];for(let g of h){let v=new Ye,m=new D,p=new qe,b=new D(1,1,1),M=new za(g.geometry,g.material,d);for(let S=0;S<d;S++)c.TRANSLATION&&m.fromBufferAttribute(c.TRANSLATION,S),c.ROTATION&&p.fromBufferAttribute(c.ROTATION,S),c.SCALE&&b.fromBufferAttribute(c.SCALE,S),M.setMatrixAt(S,v.compose(m,p,b));let y=null;for(let S in c)if(S==="_COLOR_0"){let _=c[S];M.instanceColor=new Qi(_.array,_.itemSize,_.normalized)}else if(S!=="TRANSLATION"&&S!=="ROTATION"&&S!=="SCALE"){if(y===null){let T=M.geometry;y=new un,y.name=T.name;for(let x in T.attributes)y.setAttribute(x,T.attributes[x]);for(let x in T.morphAttributes)y.morphAttributes[x]=T.morphAttributes[x];T.index!==null&&y.setIndex(T.index),y.morphTargetsRelative=T.morphTargetsRelative;for(let x of T.groups)y.addGroup(x.start,x.count,x.materialIndex);T.boundingBox!==null&&(y.boundingBox=T.boundingBox.clone()),T.boundingSphere!==null&&(y.boundingSphere=T.boundingSphere.clone()),y.drawRange.start=T.drawRange.start,y.drawRange.count=T.drawRange.count,y.userData=Object.assign({},T.userData),M.geometry=y}let _=c[S];y.setAttribute(S,new Qi(_.array,_.itemSize,_.normalized))}Ht.prototype.copy.call(M,g),this.parser.assignFinalMaterial(M),f.push(M)}return u.isGroup?(u.clear(),u.add(...f),u):f[0]}))}},rg="glTF",fo=12,eg={JSON:1313821514,BIN:5130562},Ed=class{constructor(e){this.name=yt.KHR_BINARY_GLTF,this.content=null,this.body=null;let t=new DataView(e,0,fo),n=new TextDecoder;if(this.header={magic:n.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==rg)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");let r=this.header.length-fo,s=new DataView(e,fo),a=0;for(;a<r;){let o=s.getUint32(a,!0);a+=4;let c=s.getUint32(a,!0);if(a+=4,c===eg.JSON){let l=new Uint8Array(e,fo+a,o);this.content=n.decode(l)}else if(c===eg.BIN){let l=fo+a;this.body=e.slice(l,l+o)}a+=o}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}},Td=class{constructor(e,t){if(!t)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=yt.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){let n=this.json,r=this.dracoLoader,s=e.extensions[this.name].bufferView,a=e.extensions[this.name].attributes,o={},c={},l={};for(let u in a){let h=Id[u]||u.toLowerCase();o[h]=a[u]}for(let u in e.attributes){let h=Id[u]||u.toLowerCase();if(a[u]!==void 0){let d=n.accessors[e.attributes[u]],f=la[d.componentType];l[h]=f.name,c[h]=d.normalized===!0}}return t.getDependency("bufferView",s).then(function(u){return new Promise(function(h,d){r.decodeDracoFile(u,function(f){for(let g in f.attributes){let v=f.attributes[g],m=c[g];m!==void 0&&(v.normalized=m)}h(f)},o,l,Rn,d)})})}},Ad=class{constructor(){this.name=yt.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){if((t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0)return e;if(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),t.rotation!==void 0){let n=Math.cos(e.rotation),r=Math.sin(e.rotation);e.matrix.set(e.repeat.x*n,e.repeat.y*r,e.offset.x,-e.repeat.x*r,e.repeat.y*n,e.offset.y,0,0,1),e.matrixAutoUpdate=!1}return e.needsUpdate=!0,e}},Rd=class{constructor(){this.name=yt.KHR_MESH_QUANTIZATION}},Fc=class extends Ci{constructor(e,t,n,r){super(e,t,n,r)}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,s=e*r*3+r;for(let a=0;a!==r;a++)t[a]=n[s+a];return t}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=o*2,l=o*3,u=r-t,h=(n-t)/u,d=h*h,f=d*h,g=e*l,v=g-l,m=-2*f+3*d,p=f-d,b=1-m,M=p-d+h;for(let y=0;y!==o;y++){let S=a[v+y+o],_=a[v+y+c]*u,T=a[g+y+o],x=a[g+y]*u;s[y]=b*S+M*_+m*T+p*x}return s}},uM=new qe,Cd=class extends Fc{interpolate_(e,t,n,r){let s=super.interpolate_(e,t,n,r);return uM.fromArray(s).normalize().toArray(s),s}},si={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},la={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},tg={9728:$t,9729:Bt,9984:Hl,9985:Qs,9986:Yr,9987:pi},ng={33071:ri,33648:Ns,10497:Gn},sd={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},Id={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},Er={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},hM={CUBICSPLINE:void 0,LINEAR:kr,STEP:Br},ad={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function dM(i){return i.DefaultMaterial===void 0&&(i.DefaultMaterial=new Vr({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:Dn})),i.DefaultMaterial}function jr(i,e,t){for(let n in t.extensions)i[n]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[n]=t.extensions[n])}function Oi(i,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(i.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function fM(i,e,t){let n=!1,r=!1,s=!1;for(let l=0,u=e.length;l<u;l++){let h=e[l];if(h.POSITION!==void 0&&(n=!0),h.NORMAL!==void 0&&(r=!0),h.COLOR_0!==void 0&&(s=!0),n&&r&&s)break}if(!n&&!r&&!s)return Promise.resolve(i);let a=[],o=[],c=[];for(let l=0,u=e.length;l<u;l++){let h=e[l];if(n){let d=h.POSITION!==void 0?t.getDependency("accessor",h.POSITION):i.attributes.position;a.push(d)}if(r){let d=h.NORMAL!==void 0?t.getDependency("accessor",h.NORMAL):i.attributes.normal;o.push(d)}if(s){let d=h.COLOR_0!==void 0?t.getDependency("accessor",h.COLOR_0):i.attributes.color;c.push(d)}}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(c)]).then(function(l){let u=l[0],h=l[1],d=l[2];return n&&(i.morphAttributes.position=u),r&&(i.morphAttributes.normal=h),s&&(i.morphAttributes.color=d),i.morphTargetsRelative=!0,i})}function pM(i,e){if(i.updateMorphTargets(),e.weights!==void 0)for(let t=0,n=e.weights.length;t<n;t++)i.morphTargetInfluences[t]=e.weights[t];if(e.extras&&Array.isArray(e.extras.targetNames)){let t=e.extras.targetNames;if(i.morphTargetInfluences.length===t.length){i.morphTargetDictionary={};for(let n=0,r=t.length;n<r;n++)i.morphTargetDictionary[t[n]]=n}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function mM(i){let e,t=i.extensions&&i.extensions[yt.KHR_DRACO_MESH_COMPRESSION];if(t?e="draco:"+t.bufferView+":"+t.indices+":"+od(t.attributes):e=i.indices+":"+od(i.attributes)+":"+i.mode,i.targets!==void 0)for(let n=0,r=i.targets.length;n<r;n++)e+=":"+od(i.targets[n]);return e}function od(i){let e="",t=Object.keys(i).sort();for(let n=0,r=t.length;n<r;n++)e+=t[n]+":"+i[t[n]]+";";return e}function Pd(i){switch(i){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function gM(i){return i.search(/\.jpe?g($|\?)/i)>0||i.search(/^data\:image\/jpeg/)===0?"image/jpeg":i.search(/\.webp($|\?)/i)>0||i.search(/^data\:image\/webp/)===0?"image/webp":i.search(/\.ktx2($|\?)/i)>0||i.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}var xM=new Ye,Ld=class{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new cM,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let n=!1,r=-1,s=!1,a=-1;if(typeof navigator<"u"&&typeof navigator.userAgent<"u"){let o=navigator.userAgent;n=/^((?!chrome|android).)*safari/i.test(o)===!0;let c=o.match(/Version\/(\d+)/);r=n&&c?parseInt(c[1],10):-1,s=o.indexOf("Firefox")>-1,a=s?o.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||n&&r<17||s&&a<98?this.textureLoader=new Li(this.options.manager):this.textureLoader=new Ja(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new Ks(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){let n=this,r=this.json,s=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(a){return a._markDefs&&a._markDefs()}),Promise.all(this._invokeAll(function(a){return a.beforeRoot&&a.beforeRoot()})).then(function(){return Promise.all([n.getDependencies("scene"),n.getDependencies("animation"),n.getDependencies("camera")])}).then(function(a){let o={scene:a[0][r.scene||0],scenes:a[0],animations:a[1],cameras:a[2],asset:r.asset,parser:n,userData:{}};return jr(s,o,r),Oi(o,r),Promise.all(n._invokeAll(function(c){return c.afterRoot&&c.afterRoot(o)})).then(function(){for(let c of o.scenes)c.updateMatrixWorld();e(o)})}).catch(t)}_markDefs(){let e=this.json.nodes||[],t=this.json.skins||[],n=this.json.meshes||[];for(let r=0,s=t.length;r<s;r++){let a=t[r].joints;for(let o=0,c=a.length;o<c;o++)e[a[o]].isBone=!0}for(let r=0,s=e.length;r<s;r++){let a=e[r];a.mesh!==void 0&&(this._addNodeRef(this.meshCache,a.mesh),a.skin!==void 0&&(n[a.mesh].isSkinnedMesh=!0)),a.camera!==void 0&&this._addNodeRef(this.cameraCache,a.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,n){if(e.refs[t]<=1)return n;let r=n.clone(),s=(a,o)=>{let c=this.associations.get(a);c!=null&&this.associations.set(o,c);for(let[l,u]of a.children.entries())s(u,o.children[l])};return s(n,r),r.name+="_instance_"+e.uses[t]++,r}_invokeOne(e){let t=Object.values(this.plugins);t.push(this);for(let n=0;n<t.length;n++){let r=e(t[n]);if(r)return r}return null}_invokeAll(e){let t=Object.values(this.plugins);t.unshift(this);let n=[];for(let r=0;r<t.length;r++){let s=e(t[r]);s&&n.push(s)}return n}getDependency(e,t){let n=e+":"+t,r=this.cache.get(n);if(!r){switch(e){case"scene":r=this.loadScene(t);break;case"node":r=this._invokeOne(function(s){return s.loadNode&&s.loadNode(t)});break;case"mesh":r=this._invokeOne(function(s){return s.loadMesh&&s.loadMesh(t)});break;case"accessor":r=this.loadAccessor(t);break;case"bufferView":r=this._invokeOne(function(s){return s.loadBufferView&&s.loadBufferView(t)});break;case"buffer":r=this.loadBuffer(t);break;case"material":r=this._invokeOne(function(s){return s.loadMaterial&&s.loadMaterial(t)});break;case"texture":r=this._invokeOne(function(s){return s.loadTexture&&s.loadTexture(t)});break;case"skin":r=this.loadSkin(t);break;case"animation":r=this._invokeOne(function(s){return s.loadAnimation&&s.loadAnimation(t)});break;case"camera":r=this.loadCamera(t);break;default:if(r=this._invokeOne(function(s){return s!=this&&s.getDependency&&s.getDependency(e,t)}),!r)throw new Error("Unknown type: "+e);break}this.cache.add(n,r)}return r}getDependencies(e){let t=this.cache.get(e);if(!t){let n=this,r=this.json[e+(e==="mesh"?"es":"s")]||[];t=Promise.all(r.map(function(s,a){return n.getDependency(e,a)})),this.cache.add(e,t)}return t}loadBuffer(e){let t=this.json.buffers[e],n=this.fileLoader;if(t.type&&t.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+t.type+" buffer type is not supported.");if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[yt.KHR_BINARY_GLTF].body);let r=this.options;return new Promise(function(s,a){n.load(sr.resolveURL(t.uri,r.path),s,void 0,function(){a(new Error('THREE.GLTFLoader: Failed to load buffer "'+t.uri+'".'))})})}loadBufferView(e){let t=this.json.bufferViews[e];return this.getDependency("buffer",t.buffer).then(function(n){let r=t.byteLength||0,s=t.byteOffset||0;return n.slice(s,s+r)})}loadAccessor(e){let t=this,n=this.json,r=this.json.accessors[e];if(r.bufferView===void 0&&r.sparse===void 0){let a=sd[r.type],o=la[r.componentType],c=r.normalized===!0,l=new o(r.count*a);return Promise.resolve(new Xt(l,a,c))}let s=[];return r.bufferView!==void 0?s.push(this.getDependency("bufferView",r.bufferView)):s.push(null),r.sparse!==void 0&&(s.push(this.getDependency("bufferView",r.sparse.indices.bufferView)),s.push(this.getDependency("bufferView",r.sparse.values.bufferView))),Promise.all(s).then(function(a){let o=a[0],c=sd[r.type],l=la[r.componentType],u=l.BYTES_PER_ELEMENT,h=u*c,d=r.byteOffset||0,f=r.bufferView!==void 0?n.bufferViews[r.bufferView].byteStride:void 0,g=r.normalized===!0,v,m;if(f&&f!==h){let p=Math.floor(d/f),b="InterleavedBuffer:"+r.bufferView+":"+r.componentType+":"+p+":"+r.count,M=t.cache.get(b);M||(v=new l(o,p*f,r.count*f/u),M=new zs(v,f/u),t.cache.add(b,M)),m=new Hs(M,c,d%f/u,g)}else o===null?v=new l(r.count*c):v=new l(o,d,r.count*c),m=new Xt(v,c,g);if(r.sparse!==void 0){let p=sd.SCALAR,b=la[r.sparse.indices.componentType],M=r.sparse.indices.byteOffset||0,y=r.sparse.values.byteOffset||0,S=new b(a[1],M,r.sparse.count*p),_=new l(a[2],y,r.sparse.count*c);o!==null&&(m=new Xt(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let T=0,x=S.length;T<x;T++){let E=S[T];if(m.setX(E,_[T*c]),c>=2&&m.setY(E,_[T*c+1]),c>=3&&m.setZ(E,_[T*c+2]),c>=4&&m.setW(E,_[T*c+3]),c>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}m.normalized=g}return m})}loadTexture(e){let t=this.json,n=this.options,s=t.textures[e].source,a=t.images[s],o=this.textureLoader;if(a.uri){let c=n.manager.getHandler(a.uri);c!==null&&(o=c)}return this.loadTextureImage(e,s,o)}loadTextureImage(e,t,n){let r=this,s=this.json,a=s.textures[e],o=s.images[t],c=(o.uri||o.bufferView)+":"+a.sampler;if(this.textureCache[c])return this.textureCache[c];let l=this.loadImageSource(t,n).then(function(u){u.flipY=!1,u.name=a.name||o.name||"",u.name===""&&typeof o.uri=="string"&&o.uri.startsWith("data:image/")===!1&&(u.name=o.uri);let d=(s.samplers||{})[a.sampler]||{};return u.magFilter=tg[d.magFilter]||Bt,u.minFilter=tg[d.minFilter]||pi,u.wrapS=ng[d.wrapS]||Gn,u.wrapT=ng[d.wrapT]||Gn,u.generateMipmaps=!u.isCompressedTexture&&u.minFilter!==$t&&u.minFilter!==Bt,r.associations.set(u,{textures:e}),u}).catch(function(){return null});return this.textureCache[c]=l,l}loadImageSource(e,t){let n=this,r=this.json,s=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(h=>h.clone());let a=r.images[e],o=self.URL||self.webkitURL,c=a.uri||"",l=!1;if(a.bufferView!==void 0)c=n.getDependency("bufferView",a.bufferView).then(function(h){l=!0;let d=new Blob([h],{type:a.mimeType});return c=o.createObjectURL(d),c});else if(a.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");let u=Promise.resolve(c).then(function(h){return new Promise(function(d,f){let g=d;t.isImageBitmapLoader===!0&&(g=function(v){let m=new ln(v);m.needsUpdate=!0,d(m)}),t.load(sr.resolveURL(h,s.path),g,void 0,f)})}).then(function(h){return l===!0&&o.revokeObjectURL(c),Oi(h,a),h.userData.mimeType=a.mimeType||gM(a.uri),h}).catch(function(h){throw console.error("THREE.GLTFLoader: Couldn't load texture",c),h});return this.sourceCache[e]=u,u}assignTexture(e,t,n,r){let s=this;return this.getDependency("texture",n.index).then(function(a){if(!a)return null;if(n.texCoord!==void 0&&n.texCoord>0&&(a=a.clone(),a.channel=n.texCoord),s.extensions[yt.KHR_TEXTURE_TRANSFORM]){let o=n.extensions!==void 0?n.extensions[yt.KHR_TEXTURE_TRANSFORM]:void 0;if(o){let c=s.associations.get(a);a=s.extensions[yt.KHR_TEXTURE_TRANSFORM].extendTexture(a,o),s.associations.set(a,c)}}return r!==void 0&&(a.colorSpace=r),e[t]=a,a})}assignFinalMaterial(e){let t=e.geometry,n=e.material,r=t.attributes.tangent===void 0,s=t.attributes.color!==void 0,a=t.attributes.normal===void 0;if(e.isPoints){let o="PointsMaterial:"+n.uuid,c=this.cache.get(o);c||(c=new qs,Cn.prototype.copy.call(c,n),c.color.copy(n.color),c.map=n.map,c.sizeAttenuation=!1,this.cache.add(o,c)),n=c}else if(e.isLine){let o="LineBasicMaterial:"+n.uuid,c=this.cache.get(o);c||(c=new Xs,Cn.prototype.copy.call(c,n),c.color.copy(n.color),c.map=n.map,this.cache.add(o,c)),n=c}if(r||s||a){let o="ClonedMaterial:"+n.uuid+":";r&&(o+="derivative-tangents:"),s&&(o+="vertex-colors:"),a&&(o+="flat-shading:");let c=this.cache.get(o);c||(c=n.clone(),s&&(c.vertexColors=!0),a&&(c.flatShading=!0),r&&(c.normalScale&&(c.normalScale.y*=-1),c.clearcoatNormalScale&&(c.clearcoatNormalScale.y*=-1)),this.cache.add(o,c),this.associations.set(c,this.associations.get(n))),n=c}e.material=n}getMaterialType(){return Vr}loadMaterial(e){let t=this,n=this.json,r=this.extensions,s=n.materials[e],a,o={},c=s.extensions||{},l=[];if(c[yt.KHR_MATERIALS_UNLIT]){let h=r[yt.KHR_MATERIALS_UNLIT];a=h.getMaterialType(),l.push(h.extendParams(o,s,t))}else{let h=s.pbrMetallicRoughness||{};if(o.color=new nt(1,1,1),o.opacity=1,Array.isArray(h.baseColorFactor)){let d=h.baseColorFactor;o.color.setRGB(d[0],d[1],d[2],Rn),o.opacity=d[3]}h.baseColorTexture!==void 0&&l.push(t.assignTexture(o,"map",h.baseColorTexture,Wt)),o.metalness=h.metallicFactor!==void 0?h.metallicFactor:1,o.roughness=h.roughnessFactor!==void 0?h.roughnessFactor:1,h.metallicRoughnessTexture!==void 0&&(l.push(t.assignTexture(o,"metalnessMap",h.metallicRoughnessTexture)),l.push(t.assignTexture(o,"roughnessMap",h.metallicRoughnessTexture))),a=this._invokeOne(function(d){return d.getMaterialType&&d.getMaterialType(e)}),l.push(Promise.all(this._invokeAll(function(d){return d.extendMaterialParams&&d.extendMaterialParams(e,o)})))}s.doubleSided===!0&&(o.side=pn);let u=s.alphaMode||ad.OPAQUE;if(u===ad.BLEND?(o.transparent=!0,o.depthWrite=!1):(o.transparent=!1,u===ad.MASK&&(o.alphaTest=s.alphaCutoff!==void 0?s.alphaCutoff:.5)),s.normalTexture!==void 0&&a!==hn&&(l.push(t.assignTexture(o,"normalMap",s.normalTexture)),o.normalScale=new at(1,1),s.normalTexture.scale!==void 0)){let h=s.normalTexture.scale;o.normalScale.set(h,h)}if(s.occlusionTexture!==void 0&&a!==hn&&(l.push(t.assignTexture(o,"aoMap",s.occlusionTexture)),s.occlusionTexture.strength!==void 0&&(o.aoMapIntensity=s.occlusionTexture.strength)),s.emissiveFactor!==void 0&&a!==hn){let h=s.emissiveFactor;o.emissive=new nt().setRGB(h[0],h[1],h[2],Rn)}return s.emissiveTexture!==void 0&&a!==hn&&l.push(t.assignTexture(o,"emissiveMap",s.emissiveTexture,Wt)),Promise.all(l).then(function(){let h=new a(o);return s.name&&(h.name=s.name),Oi(h,s),t.associations.set(h,{materials:e}),s.extensions&&jr(r,h,s),h})}createUniqueName(e){let t=Ot.sanitizeNodeName(e||"");return t in this.nodeNamesUsed?t+"_"+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){let t=this,n=this.extensions,r=this.primitiveCache;function s(o){return n[yt.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(o,t).then(function(c){return ig(c,o,t)})}let a=[];for(let o=0,c=e.length;o<c;o++){let l=e[o],u=mM(l),h=r[u];if(h)a.push(h.promise);else{let d;l.extensions&&l.extensions[yt.KHR_DRACO_MESH_COMPRESSION]?d=s(l):d=ig(new un,l,t),l.mode===si.TRIANGLE_STRIP?d=d.then(f=>rd(f,lo)):l.mode===si.TRIANGLE_FAN&&(d=d.then(f=>rd(f,na))),r[u]={primitive:l,promise:d},a.push(d)}}return Promise.all(a)}loadMesh(e){let t=this,n=this.json,r=this.extensions,s=n.meshes[e],a=s.primitives,o=[];for(let c=0,l=a.length;c<l;c++){let u=a[c].material===void 0?dM(this.cache):this.getDependency("material",a[c].material);o.push(u)}return o.push(t.loadGeometries(a)),Promise.all(o).then(async function(c){let l=c.slice(0,c.length-1),u=c[c.length-1],h=[];for(let f=0,g=u.length;f<g;f++){let v=u[f],m=a[f],p,b=l[f];if(m.mode===si.TRIANGLES||m.mode===si.TRIANGLE_STRIP||m.mode===si.TRIANGLE_FAN||m.mode===void 0){let M=s.isSkinnedMesh===!0,y=v.hasAttribute("skinIndex")&&v.hasAttribute("skinWeight");M&&y===!1&&console.warn("THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled."),p=M&&y?new Ba(v,b):new kt(v,b),p.isSkinnedMesh===!0&&p.normalizeSkinWeights()}else if(m.mode===si.LINES)p=new Ha(v,b);else if(m.mode===si.LINE_STRIP)p=new Hr(v,b);else if(m.mode===si.LINE_LOOP)p=new Va(v,b);else if(m.mode===si.POINTS)p=new Ga(v,b);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+m.mode);Object.keys(p.geometry.morphAttributes).length>0&&pM(p,s),p.name=t.createUniqueName(s.name||"mesh_"+e),Oi(p,s),m.extensions&&jr(r,p,m),t.assignFinalMaterial(p),h.push(p)}for(let f=0,g=h.length;f<g;f++)t.associations.set(h[f],{meshes:e,primitives:f});if(h.length===1)return s.extensions&&jr(r,h[0],s),h[0];let d=new Kt;s.extensions&&jr(r,d,s),t.associations.set(d,{meshes:e});for(let f=0,g=h.length;f<g;f++)d.add(h[f]);return d})}loadCamera(e){let t,n=this.json.cameras[e],r=n[n.type];if(!r){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return n.type==="perspective"?t=new tn(Se.radToDeg(r.yfov),r.aspectRatio||1,r.znear||1,r.zfar||2e6):n.type==="orthographic"&&(t=new Ni(-r.xmag,r.xmag,r.ymag,-r.ymag,r.znear,r.zfar)),n.name&&(t.name=this.createUniqueName(n.name)),Oi(t,n),Promise.resolve(t)}loadSkin(e){let t=this.json.skins[e],n=[];for(let r=0,s=t.joints.length;r<s;r++)n.push(this._loadNodeShallow(t.joints[r]));return t.inverseBindMatrices!==void 0?n.push(this.getDependency("accessor",t.inverseBindMatrices)):n.push(null),Promise.all(n).then(function(r){let s=r.pop(),a=r,o=[],c=[];for(let l=0,u=a.length;l<u;l++){let h=a[l];if(h){o.push(h);let d=new Ye;s!==null&&d.fromArray(s.array,l*16),c.push(d)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',t.joints[l])}return new ka(o,c)})}loadAnimation(e){let t=this.json,n=this,r=t.animations[e],s=r.name?r.name:"animation_"+e,a=[],o=[],c=[],l=[],u=[];for(let h=0,d=r.channels.length;h<d;h++){let f=r.channels[h],g=r.samplers[f.sampler],v=f.target,m=v.node,p=r.parameters!==void 0?r.parameters[g.input]:g.input,b=r.parameters!==void 0?r.parameters[g.output]:g.output;v.node!==void 0&&(a.push(this.getDependency("node",m)),o.push(this.getDependency("accessor",p)),c.push(this.getDependency("accessor",b)),l.push(g),u.push(v))}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(c),Promise.all(l),Promise.all(u)]).then(function(h){let d=h[0],f=h[1],g=h[2],v=h[3],m=h[4],p=[];for(let M=0,y=d.length;M<y;M++){let S=d[M],_=f[M],T=g[M],x=v[M],E=m[M];if(S===void 0)continue;S.updateMatrix&&S.updateMatrix();let R=n._createAnimationTracks(S,_,T,x,E);if(R)for(let F=0;F<R.length;F++)p.push(R[F])}let b=new Zs(s,void 0,p);return Oi(b,r),b})}createNodeMesh(e){let t=this.json,n=this,r=t.nodes[e];return r.mesh===void 0?null:n.getDependency("mesh",r.mesh).then(function(s){let a=n._getNodeRef(n.meshCache,r.mesh,s);return r.weights!==void 0&&a.traverse(function(o){if(o.isMesh)for(let c=0,l=r.weights.length;c<l;c++)o.morphTargetInfluences[c]=r.weights[c]}),a})}loadNode(e){let t=this.json,n=this,r=t.nodes[e],s=n._loadNodeShallow(e),a=[],o=r.children||[];for(let l=0,u=o.length;l<u;l++)a.push(n.getDependency("node",o[l]));let c=r.skin===void 0?Promise.resolve(null):n.getDependency("skin",r.skin);return Promise.all([s,Promise.all(a),c]).then(function(l){let u=l[0],h=l[1],d=l[2];d!==null&&u.traverse(function(f){f.isSkinnedMesh&&f.bind(d,xM)});for(let f=0,g=h.length;f<g;f++)u.add(h[f]);if(u.userData.pivot!==void 0&&h.length>0){let f=u.userData.pivot,g=h[0];u.pivot=new D().fromArray(f),u.position.x-=f[0],u.position.y-=f[1],u.position.z-=f[2],g.position.set(0,0,0),delete u.userData.pivot}return u})}_loadNodeShallow(e){let t=this.json,n=this.extensions,r=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let s=t.nodes[e],a=s.name?r.createUniqueName(s.name):"",o=[],c=r._invokeOne(function(l){return l.createNodeMesh&&l.createNodeMesh(e)});return c&&o.push(c),s.camera!==void 0&&o.push(r.getDependency("camera",s.camera).then(function(l){return r._getNodeRef(r.cameraCache,s.camera,l)})),r._invokeAll(function(l){return l.createNodeAttachment&&l.createNodeAttachment(e)}).forEach(function(l){o.push(l)}),this.nodeCache[e]=Promise.all(o).then(function(l){let u;if(s.isBone===!0?u=new Vs:l.length>1?u=new Kt:l.length===1?u=l[0]:u=new Ht,u!==l[0])for(let h=0,d=l.length;h<d;h++)u.add(l[h]);if(s.name&&(u.userData.name=s.name,u.name=a),Oi(u,s),s.extensions&&jr(n,u,s),s.matrix!==void 0){let h=new Ye;h.fromArray(s.matrix),u.applyMatrix4(h)}else s.translation!==void 0&&u.position.fromArray(s.translation),s.rotation!==void 0&&u.quaternion.fromArray(s.rotation),s.scale!==void 0&&u.scale.fromArray(s.scale);if(!r.associations.has(u))r.associations.set(u,{});else if(s.mesh!==void 0&&r.meshCache.refs[s.mesh]>1){let h=r.associations.get(u);r.associations.set(u,{...h})}return r.associations.get(u).nodes=e,u}),this.nodeCache[e]}loadScene(e){let t=this.extensions,n=this.json.scenes[e],r=this,s=new Kt;n.name&&(s.name=r.createUniqueName(n.name)),Oi(s,n),n.extensions&&jr(t,s,n);let a=n.nodes||[],o=[];for(let c=0,l=a.length;c<l;c++)o.push(r.getDependency("node",a[c]));return Promise.all(o).then(function(c){for(let u=0,h=c.length;u<h;u++){let d=c[u];d.parent!==null?s.add(Jm(d)):s.add(d)}let l=u=>{let h=new Map;for(let[d,f]of r.associations)(d instanceof Cn||d instanceof ln)&&h.set(d,f);return u.traverse(d=>{let f=r.associations.get(d);f!=null&&h.set(d,f)}),h};return r.associations=l(s),s})}_createAnimationTracks(e,t,n,r,s){let a=[],o=e.name?e.name:e.uuid,c=[];function l(f){f.morphTargetInfluences&&c.push(f.name?f.name:f.uuid)}Er[s.path]===Er.weights?(l(e),e.isGroup&&e.children.forEach(l)):c.push(o);let u;switch(Er[s.path]){case Er.weights:u=tr;break;case Er.rotation:u=Ii;break;case Er.translation:case Er.scale:u=ir;break;default:n.itemSize===1?u=tr:u=ir;break}let h=r.interpolation!==void 0?hM[r.interpolation]:kr,d=this._getArrayFromAccessor(n);for(let f=0,g=c.length;f<g;f++){let v=new u(c[f]+"."+Er[s.path],t.array,d,h);r.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(v),a.push(v)}return a}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){let n=Pd(t.constructor),r=new Float32Array(t.length);for(let s=0,a=t.length;s<a;s++)r[s]=t[s]*n;t=r}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(n){let r=this instanceof Ii?Cd:Fc;return new r(this.times,this.values,this.getValueSize()/3,n)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function yM(i,e,t){let n=e.attributes,r=new jt;if(n.POSITION!==void 0){let o=t.json.accessors[n.POSITION],c=o.min,l=o.max;if(c!==void 0&&l!==void 0){if(r.set(new D(c[0],c[1],c[2]),new D(l[0],l[1],l[2])),o.normalized){let u=Pd(la[o.componentType]);r.min.multiplyScalar(u),r.max.multiplyScalar(u)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;let s=e.targets;if(s!==void 0){let o=new D,c=new D;for(let l=0,u=s.length;l<u;l++){let h=s[l];if(h.POSITION!==void 0){let d=t.json.accessors[h.POSITION],f=d.min,g=d.max;if(f!==void 0&&g!==void 0){if(c.setX(Math.max(Math.abs(f[0]),Math.abs(g[0]))),c.setY(Math.max(Math.abs(f[1]),Math.abs(g[1]))),c.setZ(Math.max(Math.abs(f[2]),Math.abs(g[2]))),d.normalized){let v=Pd(la[d.componentType]);c.multiplyScalar(v)}o.max(c)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}r.expandByVector(o)}i.boundingBox=r;let a=new Nn;r.getCenter(a.center),a.radius=r.min.distanceTo(r.max)/2,i.boundingSphere=a}function ig(i,e,t){let n=e.attributes,r=[];function s(a,o){return t.getDependency("accessor",a).then(function(c){i.setAttribute(o,c)})}for(let a in n){let o=Id[a]||a.toLowerCase();o in i.attributes||r.push(s(n[a],o))}if(e.indices!==void 0&&!i.index){let a=t.getDependency("accessor",e.indices).then(function(o){i.setIndex(o)});r.push(a)}return gt.workingColorSpace!==Rn&&"COLOR_0"in n&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${gt.workingColorSpace}" not supported.`),Oi(i,e),yM(i,e,t),Promise.all(r).then(function(){return e.targets!==void 0?fM(i,e.targets,t):i})}function sg({Pitch:i,Yaw:e,Roll:t}){if(![i,e,t].every(Number.isFinite))throw new Error("Invalid rotator");let n=Math.PI/360,r=Math.sin(i*n),s=Math.cos(i*n),a=Math.sin(e*n),o=Math.cos(e*n),c=Math.sin(t*n),l=Math.cos(t*n),u=l*r*a-c*s*o,h=-l*r*o-c*s*a,d=l*s*a-c*r*o,f=l*s*o+c*r*a;return[-u,-d,-h,f]}function ag(i){if(!i.isSkinnedMesh)return()=>null;let e=new Map(i.skeleton.bones.map((d,f)=>[d.name,new D().setFromMatrixPosition(i.skeleton.boneInverses[f].clone().invert())])),t=e.get("Bip001-Pelvis"),n=e.get("Bip001-Neck"),r=e.get("Bip001-L-UpperArm"),s=e.get("Bip001-R-UpperArm");if(!t||!n||!r||!s)return()=>null;let a=n.distanceTo(t);if(a<.05)return()=>null;let o=n.clone().sub(t).normalize(),c=s.clone().sub(r).normalize(),l=new D().crossVectors(c,o).normalize(),u=new D;for(let d of["L","R"]){let f=e.get("Bip001-"+d+"-Foot"),g=e.get("Bip001-"+d+"-Toe0");f&&g&&u.add(g.clone().sub(f))}u.dot(l)<0&&l.negate();let h=i.geometry.getAttribute("position");return(d,f,g)=>{if(!f||!["torso","leg","chest","hips",void 0].includes(g?.id))return null;let v=new D;for(let S=0;S<3;S++)v.addScaledVector(new D().fromBufferAttribute(h,d[S]),f.getComponent(S));let m=v.sub(t),p=Math.abs(m.dot(c))/a,b=m.dot(o)/a,M=m.dot(l)/a;if(p>.72)return null;let y=null;return b>-.38&&b<-.04&&p<.23&&M>.025?y="pelvis_front":b>-.35&&b<.18&&M<-.025?y="hips":b>.43&&b<1.02&&M>.025&&p<.67?y="chest":b>.1&&b<=.43&&M>.025?y=p>.48?"waist":"abdomen":b>.16&&b<1.02&&M<-.025&&(y="back"),y?{id:y,confidence:.85,source:"bind-pose-surface",coordinates:[p,b,M]}:null}}function _M(i=""){let e=i.toLowerCase();return/breast|bust|tit(?:for|_|\b)|oppai/.test(e)?"chest":/butt|glute/.test(e)?"hips":/eye|jaw|cheek|face|lip/.test(e)?"face":/head|hair/.test(e)?"head":/neck/.test(e)?"neck":/hand|finger|thumb|index|middle|ring|pinky/.test(e)?/(?:-l-|_l\b|left)/.test(e)?"left_hand":/(?:-r-|_r\b|right)/.test(e)?"right_hand":"hand":/upperarm|forearm|clavicle/.test(e)?"arm":/foot|toe/.test(e)?"foot":/thigh|calf|knee/.test(e)?"leg":/spine|pelvis|hip/.test(e)?"torso":null}function og(i){let e=new Map,t=0;for(let{name:r,weight:s}of i){if(!Number.isFinite(s)||s<=0)continue;t+=s;let a=_M(r);a&&e.set(a,(e.get(a)||0)+s)}let n=[...e].sort((r,s)=>s[1]-r[1])[0];return!n||t<=0||n[1]/t<.7?null:{id:n[0],confidence:Math.min(.95,n[1]/t),source:"weighted-skinned-triangle"}}function lg(i,e,t,n=null){let r=new Wr,s=new WeakMap,a=new Map,o=new WeakMap,c=0,l=document.createElement("canvas");l.width=l.height=32;let u=l.getContext("2d",{willReadFrequently:!0});function h(g,v){if(!["torso","leg"].includes(g?.id))return g;let m=V=>i.getObjectByName(V),p=V=>m(V)?.getWorldPosition(new D),b=p("Bip001-Pelvis"),M=p("Bip001-Neck"),y=p("Bip001-L-UpperArm"),S=p("Bip001-R-UpperArm"),_=p("Bip001-Head"),T=p("EyeJoint_L"),x=p("EyeJoint_R");if(!b||!M||!y||!S||!_||!T||!x)return g;let E=M.distanceTo(b);if(E<1e-5)return g;let R=M.clone().sub(b).normalize(),F=S.clone().sub(y).normalize(),L=new D().crossVectors(F,R).normalize(),U=T.add(x).multiplyScalar(.5).sub(_).dot(L);if(Math.abs(U)<E*.002)return g;U<0&&L.negate();let B=v.clone().sub(b),C=B.dot(R)/E,N=B.dot(L)/E;if(Math.abs(B.dot(F))/E>.7)return g;let P=null;return C>-.4&&C<.16&&N<-.025?P="hips":g.id==="torso"&&(C>.45&&C<.95&&N>.06?P="chest":C>.05&&C<.46&&N>.06?P="abdomen":C>.16&&C<.95&&N<-.06&&(P="back")),P?{id:P,confidence:.75,source:"rig-surface-estimate"}:g}function d(g){for(let v=g;v;v=v.parent)if(!v.visible)return!1;return!0}function f(g,v){if(!g||!v)return 1;try{let m=g.image,p=m.width,b=m.height;if(!p||!b||!u)return null;let M=v.clone();g.transformUv(M);let y=Math.min(p-1,Math.max(0,Math.floor(M.x*p))),S=Math.min(b-1,Math.max(0,Math.floor(M.y*b))),_=Math.floor(y/32)*32,T=Math.floor(S/32)*32;s.has(g)||s.set(g,++c);let x=s.get(g)+":"+_+":"+T,E=a.get(x);if(E)a.delete(x),a.set(x,E);else{u.clearRect(0,0,32,32),u.drawImage(m,_,T,Math.min(32,p-_),Math.min(32,b-T),0,0,Math.min(32,p-_),Math.min(32,b-T));let R=u.getImageData(0,0,32,32).data;E=new Uint8Array(1024);for(let F=0;F<1024;F++)E[F]=R[F*4+3];a.set(x,E),a.size>128&&a.delete(a.keys().next().value)}return E[(S-T)*32+y-_]/255}catch{return null}}return(g,v)=>{let m=t.getBoundingClientRect();if(!Number.isFinite(g)||!Number.isFinite(v)||!m.width||!m.height||g<m.left||g>m.right||v<m.top||v>m.bottom)return null;i.updateWorldMatrix(!0,!0),e.updateMatrixWorld();let p=[];i.traverse(M=>{M.isMesh&&d(M)&&(M.isSkinnedMesh&&(M.skeleton.update(),M.computeBoundingSphere(),M.computeBoundingBox()),p.push(M))});let b=new Set;n?.traverse(M=>{M.isMesh&&d(M)&&(p.push(M),b.add(M))}),r.setFromCamera(new at((g-m.left)/m.width*2-1,-(v-m.top)/m.height*2+1),e);for(let M of r.intersectObjects(p,!1)){let y=M.object,S=y.material,_=f(y.userData.previewMap,M.uv),T=S.alphaTest||(S.transparent?.1:0);if(S.clippingPlanes?.some(N=>N.distanceToPoint(M.point)<0)||_!==null&&_<T)continue;if(b.has(y))return null;let x=[M.face.a,M.face.b,M.face.c],E=x.map(N=>y.getVertexPosition(N,new D)),R=y.worldToLocal(M.point.clone()),F=Ei.getBarycoord(R,...E,new D),L=[],O=y.geometry.getAttribute("skinIndex"),U=y.geometry.getAttribute("skinWeight");if(y.isSkinnedMesh&&O&&U&&F)for(let N=0;N<3;N++)for(let Y=0;Y<4;Y++)L.push({name:y.skeleton.bones[O.getComponent(x[N],Y)]?.name,weight:U.getComponent(x[N],Y)*F.getComponent(N)});o.has(y)||o.set(y,ag(y));let B=og(L),C=o.get(y)(x,F,B)||h(B,M.point);return{skinBones:L.filter(N=>N.weight>.05).map(N=>N.name),mesh:y.userData.snowbreakSurfaceKey,triangle:M.faceIndex,barycentric:F?.toArray(),anatomy:C,uv:M.uv?.toArray()||null,point:M.point.toArray(),distance:M.distance,alphaVerified:_!==null,material:y.userData.snowbreakMaterialName}}return null}}var ar={head:"\u5934\u90E8",forehead:"\u989D\u5934",hair:"\u5934\u53D1",left_cheek:"\u5DE6\u8138\u988A",right_cheek:"\u53F3\u8138\u988A",left_shoulder:"\u5DE6\u80A9",right_shoulder:"\u53F3\u80A9",face:"\u8138\u90E8",neck:"\u9888\u90E8",chest:"\u80F8\u90E8",pelvis_front:"\u9AA8\u76C6\u524D\u90E8",hips:"\u81C0\u90E8",torso:"\u8EAF\u5E72",waist:"\u8170\u90E8",abdomen:"\u8179\u90E8",back:"\u80CC\u90E8",arm:"\u624B\u81C2",hand:"\u624B",left_hand:"\u5DE6\u624B",right_hand:"\u53F3\u624B",leg:"\u817F\u90E8",foot:"\u811A"};function po(i){return!i||typeof i.mesh!="string"||!Number.isInteger(i.triangle)||i.triangle<0?null:i.mesh+":"+i.triangle}function Qr(i,e){let t=po(i),n=t&&e[t],r=typeof n=="string"?n:n?.id;if(!i?.alphaVerified)return null;if(n===void 0&&["weighted-skinned-triangle","rig-surface-estimate","bind-pose-surface"].includes(i.anatomy?.source)&&i.anatomy.confidence>=.7&&Object.hasOwn(ar,i.anatomy.id))return{...i.anatomy,label:ar[i.anatomy.id]+(i.anatomy.source==="rig-surface-estimate"?"\uFF08\u9AA8\u9ABC\u4F30\u8BA1\uFF09":""),group:i.anatomy.id};if(!Object.hasOwn(ar,r))return null;let s=r==="left_hand"?{group:"hand",side:"left"}:r==="right_hand"?{group:"hand",side:"right"}:{group:r};return typeof n=="string"?{id:r,label:ar[r],...s,confidence:1,source:"manual-skinned-triangle"}:n?.source!=="vision-reviewed"||n.visible!==!0||!Number.isFinite(n.confidence)||n.confidence<.7||n.confidence>1?null:{id:r,label:ar[r],...s,confidence:n.confidence,source:"vision-reviewed-skinned-triangle"}}var Nd={pelvis_front:11701503,head:16765286,forehead:16765286,hair:14531430,left_cheek:16748451,right_cheek:16748451,left_shoulder:48121,right_shoulder:48121,face:16748451,neck:16041877,chest:15817653,hips:11640025,torso:14262374,waist:15119718,abdomen:16747586,back:10182117,arm:48121,hand:62932,left_hand:54964,right_hand:6553568,leg:9485933,foot:16704576};function cg(i,e,t){let n=new Kt;n.visible=!1,e.add(n);let r=new Map;i.traverse(p=>{p.isMesh&&p.userData.snowbreakSurfaceKey&&r.set(p.userData.snowbreakSurfaceKey,p)});let s={},a=!1,o=!0,c=[],l=0,u=!1;function h(){for(let p of c)p.overlay.geometry.dispose(),p.overlay.material.dispose(),p.overlay.removeFromParent();c=[],l=0}function d(){h(),u=!1;let p=new Map;for(let[b,M]of Object.entries(s)){let y=/^(surface_\d+):(\d+)$/.exec(b);if(!y)continue;let S=r.get(y[1]),_=Number(y[2]);if(!S)continue;let T=S.geometry,x=T.getAttribute("position"),E=T.index,R=T.getAttribute("uv"),F=Qr({mesh:y[1],triangle:_,alphaVerified:!0},{[b]:M});if(!F||_*3+2>=(E?E.count:x.count)||S.userData.previewMap&&!R)continue;if(l>=5e3){u=!0;continue}l++;let L=y[1]+":"+F.id,O=p.get(L);O||(O={source:S,region:F.id,vertices:[],keys:[]},p.set(L,O)),O.keys.push(b);for(let U=0;U<3;U++)O.vertices.push(E?E.getX(_*3+U):_*3+U)}for(let b of p.values()){let M=new un;M.setAttribute("position",new Xt(new Float32Array(b.vertices.length*3),3).setUsage(Ah));let y=b.source.geometry.getAttribute("uv");if(y){let x=new Float32Array(b.vertices.length*2);b.vertices.forEach((E,R)=>{x[R*2]=y.getX(E),x[R*2+1]=y.getY(E)}),M.setAttribute("uv",new Xt(x,2))}let S=b.source.material,_=new hn({color:Nd[b.region],map:b.source.userData.previewMap||null,transparent:!0,opacity:.7,alphaTest:(S.alphaTest||(S.transparent?.1:0))*.7,depthTest:!0,depthWrite:!1,side:S.side,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:!1}),T=new kt(M,_);T.frustumCulled=!1,T.renderOrder=100,n.add(T),c.push({...b,overlay:T})}o=!1}function f(p){for(let b=p;b;b=b.parent)if(!b.visible)return!1;return!0}function g(){if(n.visible=a,!a)return;o&&d(),i.updateWorldMatrix(!0,!0);let p=new D,b=new Map;for(let M of c){let{source:y,overlay:S}=M;if(S.visible=f(y),!S.visible)continue;y.updateMatrixWorld(!0),y.isSkinnedMesh&&y.skeleton.update();let _=b.get(y);_||(_=new Map,b.set(y,_));let T=S.geometry.getAttribute("position");M.vertices.forEach((x,E)=>{let R=_.get(x);R||(y.getVertexPosition(x,p).applyMatrix4(y.matrixWorld),R=p.toArray(),_.set(x,R)),T.setXYZ(E,...R)}),T.needsUpdate=!0}}function v(){let p=c.find(M=>M.overlay.visible),b=p?.overlay.geometry.getAttribute("position");return{enabled:a,triangles:l,truncated:u,first:p&&b?{key:p.keys[0],vertices:[0,1,2].map(M=>new D().fromBufferAttribute(b,M).toArray()),screen:[0,1,2].map(M=>new D().fromBufferAttribute(b,M).project(t).toArray())}:null}}function m(p){let b=n.visible;n.visible=!1;try{return p()}finally{n.visible=b}}return{set(p,b=a){return s=p,a=!!b,o=!0,a||h(),g(),v()},update:g,snapshot:v,hideForCapture:m,dispose(){h(),n.removeFromParent()}}}function Oc(i){let e=(t,n,r)=>Array.isArray(t)&&t.length===n&&t.every(s=>Number.isFinite(s)&&Math.abs(s)<=r);if(!i||!e(i.position,3,1e3)||!e(i.quaternion,4,1.01)||!e(i.scale,3,20)||i.scale.some(t=>t<.001)||Math.abs(i.quaternion.reduce((t,n)=>t+n*n,0)-1)>.001)throw new Error("Invalid scene transform");return new Ye().compose(new D(...i.position),new qe(...i.quaternion).normalize(),new D(...i.scale))}async function ug(i,e,t){let n=i.getAsset("localScene")?.data;if(!n)return{root:null,setVisible(){},setRoomVisible(){},setCutaway(){},updateView(){},snapshot:()=>({available:!1,originalSceneVerified:!1})};if(!["snowbreak-local-scene/1","snowbreak-local-scene/2"].includes(n.schema)||n.characterId!==i.current.characterId||n.originalSceneVerified!==!1||!/^[a-f0-9]{64}$/.test(n.sourceMapSha256)||!Array.isArray(n.objects)||!n.objects.length||n.objects.length>16)throw new Error("Invalid local scene");let r=Oc(n.characterWorld).invert(),s=new Kt,a=new Kt,o=new Set,c=[],l=[],u=[],h=new Map,d=null;if(n.schema==="snowbreak-local-scene/2"){if(!Array.isArray(n.anchors)||!n.anchors.length||n.anchors.length>16)throw new Error("Invalid scene anchors");for(let _ of n.anchors){if(typeof _.id!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(_.id)||h.has(_.id)||!Number.isFinite(_.viewYawDegrees)||Math.abs(_.viewYawDegrees)>180)throw new Error("Invalid scene anchor");h.set(_.id,{inverse:Oc(_.characterWorld).invert(),viewYawDegrees:_.viewYawDegrees})}if(!h.has(n.defaultAnchorId))throw new Error("Missing default scene anchor")}s.add(a);let f=new Vn,g=!0;for(let _ of n.objects){let T=i.getAsset(_.assetRole);if(typeof _.id!="string"||!/^[a-zA-Z0-9_-]{1,96}$/.test(_.id)||o.has(_.id)||T?.kind!=="geometry")throw new Error("Invalid scene object");if(_.group!==void 0&&!["room","furniture"].includes(_.group)||_.cutaway!==void 0&&typeof _.cutaway!="boolean")throw new Error("Invalid scene display group");o.add(_.id);let x=r.clone().multiply(Oc(_.world)),E=(await new Jr().parseAsync(T.bytes.slice().buffer,"")).scene,R=0;E.traverse(L=>{if(L.isSkinnedMesh)throw new Error("Animated scene needs a separate binding");L.isMesh&&(R+=(L.geometry.index?.count||L.geometry.attributes.position.count)/3)});let F=new Kt;F.name=_.id,F.matrixAutoUpdate=!1,F.matrix.copy(x),F.add(E),(_.group==="room"?a:s).add(F),t(E),E.traverse(L=>{L.isMesh&&(_.group==="room"&&(L.material.side=Dn),_.cutaway&&(L.material.clippingPlanes=[f],n.schema==="snowbreak-local-scene/2"&&_.group==="furniture"&&(L.material.side=pn),l.push(L.material)),(_.group==="room"||_.cutaway)&&(L.material.needsUpdate=!0))}),_.group!=="room"&&E.traverse(L=>{L.isMesh&&u.push(L)}),c.push({id:_.id,assetRole:_.assetRole,group:_.group||"furniture",cutaway:!!_.cutaway,triangles:R,matrix:x.toArray(),holder:F,world:Oc(_.world)})}e.add(s),s.updateMatrixWorld(!0);function v(_,T){if(!l.length)return;let x=_.position.clone().sub(T),E=x.length();if(E<.001)return;x.divideScalar(E);let R=T.clone().addScaledVector(x,Math.min(n.schema==="snowbreak-local-scene/2"?.08:.65,E*.5));f.setFromNormalAndCoplanarPoint(x.negate(),R)}function m(_){let T=!!_;if(T!==g){g=T;for(let x of l)x.clippingPlanes=g?[f]:null,x.needsUpdate=!0}}let p=new Map,b=new Wr,M=new D(0,1,0);function y(_){if(!h.size)return null;let T=h.get(_);if(!T)throw new Error("Unknown source scene anchor");if(d!==_){d=_;for(let x of c)x.holder.matrix.copy(T.inverse).multiply(x.world),x.matrix=x.holder.matrix.toArray();s.updateWorldMatrix(!0,!0),p.clear()}return T.viewYawDegrees}h.size&&y(n.defaultAnchorId);function S(_){if(!s.visible)return null;s.updateWorldMatrix(!0,!0);let T=s.worldToLocal(_.clone()),x=Math.round(T.x/.015)+":"+Math.round(T.z/.015),E=p.get(x);if(E===void 0){let R=new jt().setFromObject(s).applyMatrix4(s.matrixWorld.clone().invert()),F=s.localToWorld(new D(T.x,R.max.y+.3,T.z)),L=M.clone().transformDirection(s.matrixWorld).negate();b.set(F,L),E=null;for(let O of b.intersectObjects(u,!1)){let U=O.face?.normal.clone().transformDirection(O.object.matrixWorld);if(U&&Math.abs(U.dot(L))>.65){E=s.worldToLocal(O.point.clone()).y;break}}p.set(x,E),p.size>512&&p.delete(p.keys().next().value)}return E===null?null:{clearance:T.y-E,normal:M.clone().transformDirection(s.matrixWorld),height:E}}return{root:s,contactSurface:S,setAnchor:y,hasCutaway:l.length>0,updateView:v,setRoomVisible:_=>{a.visible=!!_},setCutaway:m,setVisible:_=>{s.visible=!!_},snapshot:()=>({available:!0,visible:s.visible,activeAnchor:d,roomAvailable:a.children.length>0,roomVisible:a.visible,cutawayAvailable:l.length>0,cutaway:g,clipPlane:[...f.normal.toArray(),f.constant],objects:c.map(({holder:_,world:T,...x})=>({...x,matrix:[...x.matrix]})),originalSceneVerified:!1})}}var vM=new Set(["head","left_hand","right_hand"]),bM=new Set(["tap","double_tap","long_press","stroke"]);function hg(i){if(i?.touchBindings===void 0)return[];if(!Array.isArray(i.touchBindings)||i.touchBindings.length>16)throw new Error("Invalid touch reaction bindings");let e=new Set;return i.touchBindings.map(t=>{let n=i.samples.find(r=>r.id===t.sampleId);if(!vM.has(t.region)||e.has(t.region)||!n||t.source!=="local-confirmed-surface"||t.nativeTriggerVerified!==!1||!Array.isArray(t.gestures)||!t.gestures.length||t.gestures.some(r=>!bM.has(r))||new Set(t.gestures).size!==t.gestures.length)throw new Error("Invalid confirmed surface binding");return e.add(t.region),{...t,gestures:[...t.gestures]}})}function dg(i,e){return i?.schema!=="body-touch/1"||i.source!=="skinned-surface"||!["manual-skinned-triangle","vision-reviewed-skinned-triangle"].includes(i.regionSource)||!Number.isFinite(i.confidence)||i.confidence<.7||i.confidence>1||i.surface?.alphaVerified!==!0||!Number.isInteger(i.surface.triangle)||i.surface.triangle<0?null:e.find(t=>t.region===i.region&&t.gestures.includes(i.gesture))||null}function MM(i,e){if(e<=i[0][0])return i[0][1];if(e>=i.at(-1)[0])return i.at(-1)[1];let t=0,n=i.length-1;for(;n-t>1;){let u=t+n>>1;e<i[u][0]?n=u:t=u}let r=i[t],s=i[n],a=s[0]-r[0],o=(e-r[0])/a;if(r[4]===0)return r[1];if(r[4]===1)return r[1]+(s[1]-r[1])*o;let c=o*o,l=c*o;return(2*l-3*c+1)*r[1]+(l-2*c+o)*a*r[3]+(-2*l+3*c)*s[1]+(l-c)*a*s[2]}function fg(i,e,t){if(!i)return{apply(){},snapshot:()=>({available:!1,originalExpressionFidelity:!1})};if(i.schema!=="snowbreak-morph-curves/1"||i.characterId!==e.current.characterId||i.originalExpressionFidelity!==!1||!Array.isArray(i.clips)||!i.clips.length||i.clips.length>24||!t)throw new Error("Invalid morph curve config");let n=new Map,r=new WeakMap,s=new Set,a=0;for(let d of i.clips){let f=e.getAsset(d.animationRole),g=e.current.resources.find(p=>p.role===d.animationRole);if(f?.kind!=="animation"||d.sourceSha256!==(f.data.generatorMetadata?.sourceSha256||g?.assetId)||!/^[a-f0-9]{64}$/.test(d.sourceSha256)||d.frames!==f.data.frames||d.fps!==f.data.fps||!Array.isArray(d.curves)||d.curves.length>64)throw new Error("Morph curve animation mismatch");let v=n.get(d.sourceSha256);if(v){if(v.frames!==d.frames||v.fps!==d.fps||JSON.stringify(v.curves)!==JSON.stringify(d.curves))throw new Error("Conflicting morph curve alias");r.set(f.data,d.sourceSha256);continue}let m=new Set;for(let p of d.curves){if(typeof p.name!="string"||!p.name.length||p.name.length>128||m.has(p.name)||!Array.isArray(p.keys)||!p.keys.length||p.keys.length>4096)throw new Error("Invalid morph curve identity");m.add(p.name),s.add(p.name);let b=-1/0;for(let M of p.keys){if(!Array.isArray(M)||M.length!==5||!M.every(Number.isFinite)||M[0]<-120||M[0]>120||M[0]<=b||Math.abs(M[1])>4||Math.abs(M[2])>1e6||Math.abs(M[3])>1e6||![0,1,2].includes(M[4]))throw new Error("Invalid morph curve key");if(b=M[0],++a>1e5)throw new Error("Morph curve key limit")}}n.set(d.sourceSha256,d),r.set(f.data,d.sourceSha256)}let o=[];if(t.traverse(d=>{if(!d.isMesh||!d.morphTargetDictionary||!d.morphTargetInfluences)return;let f=new Map;for(let g of s){let v=d.morphTargetDictionary[g];if(v!==void 0){if(!Number.isInteger(v)||v<0||v>=d.morphTargetInfluences.length)throw new Error("Invalid morph target index");f.set(g,v)}}f.size&&o.push({mesh:d,indices:f})}),[...s].some(d=>!o.some(f=>f.indices.has(d))))throw new Error("Missing exact morph target");let c=null,l=0,u={};function h(d,f){l=f,c=d&&r.get(d)||null,u={};let g=n.get(c);for(let v of g?.curves||[])u[v.name]=MM(v.keys,f);for(let{mesh:v,indices:m}of o)for(let[p,b]of m)v.morphTargetInfluences[b]=u[p]??0}return{apply:h,snapshot:()=>({available:!0,clips:n.size,targets:s.size,boundMeshes:o.length,totalKeys:a,activeSource:c,time:l,values:{...u},weights:o.map(({mesh:d,indices:f})=>Object.fromEntries([...f].map(([g,v])=>[g,d.morphTargetInfluences[v]]))),originalExpressionFidelity:!1})}}function Ud(i){let e=new Map;return{name:"SnowbreakMorphTargetNames",beforeRoot(){for(let[t,n]of(i.json.meshes||[]).entries()){if(typeof n.extras!="string"||!n.extras.trimStart().startsWith("{"))continue;if(n.extras.length>65536)throw new Error("Morph metadata size limit");let r=JSON.parse(n.extras);if(!Object.hasOwn(r,"targetNames"))continue;let s=r.targetNames;if(Array.isArray(s)&&s.length===0&&n.primitives?.length&&n.primitives.every(c=>!c.targets?.length)){let{targetNames:c,...l}=r;n.extras=l;continue}if(!Array.isArray(s)||!s.length||s.length>128||new Set(s).size!==s.length||s.some(c=>typeof c!="string"||!c.length||c.length>128)||!n.primitives?.length||n.primitives.some(c=>(c.targets?.length||0)>s.length))throw new Error("Invalid exported morph names");e.set(t,s);let{targetNames:a,...o}=r;n.extras=o}},afterRoot(t){for(let n of t.scenes)n.traverse(r=>{if(!r.isMesh||!r.morphTargetInfluences)return;let s=i.associations.get(r),a=e.get(s?.meshes);if(!a)return;let o=i.json.meshes[s.meshes].primitives[s.primitives].targets?.length||0;if(r.morphTargetInfluences.length!==o)throw new Error("Morph primitive index mismatch");r.morphTargetDictionary=Object.fromEntries(a.slice(0,o).map((c,l)=>[c,l]))})}}}async function pg(i,e,{isCurrent:t=()=>!0,universalMotions:n=null,performanceMode:r=null}={}){let s=()=>{if(!t())throw new DOMException("Character selection superseded","AbortError")};s();let a=e.getAsset("viewOrientation")?.data;if(a&&(a.schema!=="snowbreak-view-orientation/1"||!Number.isFinite(a.yawDegrees)||Math.abs(a.yawDegrees)>180))throw new Error("Invalid view orientation");let o=-Math.PI/2+Se.degToRad(a?.yawDegrees||0),c=new Pc({canvas:i,alpha:!0,antialias:!0,powerPreference:"high-performance"}),l=new Ji,u=new Kt,h=new Kt,d=new tn(32,1,.15,100);u.rotation.y=o,l.add(u),u.add(h);let f=Km(l,c),g=$m(c),v=ae=>{try{return localStorage.getItem(ae)}catch{return null}},m=Kd();m.configure({mode:r||v("snowRenderMode")||"adaptive"}),g.setEnabled(m.snapshot().mode!=="battery");let p=0;function b(ae){m.configure(ae);let le=m.snapshot();return f.setBudget(le),g.setEnabled(le.mode!=="battery"),p=0,Ie(),y()}function M(){C||c.renderLists?.dispose?.()}function y(){return{...m.snapshot(),postFx:g.snapshot(),backend:"WebGL2 / GPU skinning",drawingBuffer:[i.width,i.height],pixelRatio:c.getPixelRatio(),drawCalls:c.info.render.calls,triangles:c.info.render.triangles,gpuResources:{textures:c.info.memory.textures,geometries:c.info.memory.geometries},gpuTimingAvailable:!1}}let S=null,_,T,x,E,R,F,L=null,O=null,U=null,B=null,C=!1,N=null,Y=0,P=[],V=new Set,k=new Set,ie=new Set,ce=new Map,de=new Map,G=new Map,ue=new Map,z=new Map,Z=new Set,be=new Map,Pe=e.getAsset("rootMotionPolicy")?.data,ye=0,He=0,ut=0,Me=0,Ce=null,Ze=null,Te=!1,$=!0,J=null,re=null,me=null,_e=1.06,H=.5,tt=0,Xe="normal",I=0,w=0,W=[],j=new fi(8,8);j.rotateX(-Math.PI/2);let se=new qa({opacity:.34,depthWrite:!1}),he=new kt(j,se);he.receiveShadow=!0,he.visible=!1,he.renderOrder=-1,u.add(he),V.add(j),k.add(se);let fe={scale:1,x:0,y:0,yaw:0,pitch:0,roll:0,stretchX:1,stretchY:1},Q=0,ee=0,xe=null;function Ae(){Te?(u.rotation.set(0,o+Q,0),h.rotation.set(0,Se.degToRad(ee),0)):(u.rotation.set(Se.degToRad(fe.pitch),o+Q+Se.degToRad(fe.yaw),Se.degToRad(fe.roll)),h.rotation.set(Se.degToRad(Ee.pitch),Se.degToRad(Ee.yaw+ee),Se.degToRad(Ee.roll))),u.updateMatrixWorld(!0)}let Ee={scale:1,x:0,y:0,depth:0,yaw:0,pitch:0,roll:0,stretchX:1,stretchY:1};function Re(ae){let le={...Ee,...ae};if(Object.values(le).some(ke=>!Number.isFinite(ke)))throw new Error("Invalid character placement");for(let ke of["x","y","depth"])le[ke]=Se.clamp(le[ke],-1.5,1.5);le.scale=Se.clamp(le.scale,.3,4),le.yaw=Se.clamp(le.yaw,-180,180),le.pitch=Se.clamp(le.pitch,-65,65),le.roll=Se.clamp(le.roll,-45,45),le.stretchX=le.stretchY=1,Ee=le,u.updateWorldMatrix(!0,!1),d.updateMatrixWorld();let ve=new D(le.x,le.y,le.depth).applyQuaternion(d.quaternion),ze=u.matrixWorld.clone().invert();return h.position.copy(ve.transformDirection(ze).multiplyScalar(Math.hypot(le.x,le.y,le.depth))),h.scale.setScalar(le.scale),Ae(),{...Ee}}function je(ae){let le={...fe,...ae};for(let ve of["scale","x","y","yaw","pitch","roll","stretchX","stretchY"])if(!Number.isFinite(le[ve]))throw new Error("Invalid framing");return fe={scale:Se.clamp(le.scale,.3,4),x:Se.clamp(le.x,-1.5,1.5),y:Se.clamp(le.y,-1.5,1.5),yaw:((le.yaw+180)%360+360)%360-180,pitch:Se.clamp(le.pitch,-65,65),roll:Se.clamp(le.roll,-45,45),stretchX:Se.clamp(le.stretchX,.65,1.5),stretchY:Se.clamp(le.stretchY,.65,1.5)},Ae(),Ie(),{...fe}}function it(){if(x){u.rotation.y=o,u.updateMatrixWorld(!0);let ve=x.getObjectByName("Bip001-L-UpperArm"),ze=x.getObjectByName("Bip001-R-UpperArm");if(ve&&ze){let ke=ve.getWorldPosition(new D).sub(ze.getWorldPosition(new D)),xt=new D().crossVectors(ke,new D(0,1,0));if(Math.hypot(xt.x,xt.z)>.02){Q=-Math.atan2(xt.x,xt.z),Ae();return}}}if(!xe)return;u.rotation.y=o,u.updateMatrixWorld(!0);let ae=xe.bone.getWorldQuaternion(new qe),le=xe.axis.clone().applyQuaternion(ae);Math.hypot(le.x,le.z)>.1&&(Q=xe.heading-Math.atan2(le.x,le.z)),Ae()}function ct(){return fe.yaw=0,it(),Ie(),{...fe}}function q(ae){ae.traverse(le=>{if(le.isBone&&(le.userData.bindLocalQuaternion=le.quaternion.toArray()),!le.isMesh)return;V.add(le.geometry);for(let xt of Array.isArray(le.material)?le.material:[le.material]){k.add(xt);for(let Ct of Object.values(xt))Ct?.isTexture&&ie.add(Ct)}let ve=le.material.name,ze=ce.get(ve)||null,ke=z.get(ve)||{};if(le.userData.snowbreakSurfaceKey="surface_"+He++,le.userData.snowbreakMaterialName=ve,le.userData.previewMap=ze,ke.transparent!==void 0&&typeof ke.transparent!="boolean")throw new Error("Invalid transparent override");if(ke.renderOrder!==void 0&&(!Number.isInteger(ke.renderOrder)||Math.abs(ke.renderOrder)>100))throw new Error("Invalid material sorting");le.renderOrder=ke.renderOrder||0,le.material=Zm(ve,ze,de.get(ve),ke,G.get(ve)||null,ue.get(ve)||null),k.add(le.material),le.castShadow=le.isSkinnedMesh&&!ke.transparent,le.receiveShadow=le.material.userData.profile==="cloth-or-room"})}function Le(ae,le){if(!le)return;let ve=new Map(le.tracks.map(ze=>[ze.bone,ze]));ae.traverse(ze=>{if(!ze.isBone)return;let ke=ve.get(ze.name)?.keys?.[0];if(!ke||ke.length!==10||!ke.every(Number.isFinite))throw new Error("\u9AA8\u9ABC\u521D\u59CB\u59FF\u6001\u7F3A\u5931");ze.position.fromArray(ke),ze.quaternion.fromArray(ke,3),ze.scale.fromArray(ke,7)})}function pe(ae,le,ve=P,ze=!1){if(!le)return;let ke=new Map(le.tracks.map(xt=>[xt.bone,xt]));if(ke.size!==le.tracks.length)throw new Error("Duplicate animation bones");ae.traverse(xt=>{if(!xt.isBone||ae===x&&!Z.has(xt)||ze&&!/^Bip001-(Spine[0-9]*|Neck|Head|[LR]-(Clavicle|UpperArm|Forearm|Hand|Finger[0-9]*))$/.test(xt.name))return;let Ct=ke.get(xt.name);if(!(ze&&!Ct)){if(!Ct||Ct.keys.length!==le.frames||Ct.keys.some(kn=>kn.length!==10||!kn.every(Number.isFinite)||Math.abs(kn.slice(3,7).reduce((Tr,zi)=>Tr+zi*zi,0)-1)>.05))throw new Error("Invalid bone animation");ve.push({bone:xt,track:Ct,clip:le})}})}function Ne(){if(!C){C=!0,removeEventListener("resize",Ie),c.setAnimationLoop(null),F?.dispose(),_?.dispose(),T?.dispose(),g.dispose(),f.dispose();for(let ae of V)ae.dispose();for(let ae of k)ae.dispose();for(let ae of ie){ae.dispose();let le=ae.image;le?.close?le.close():le?.tagName==="CANVAS"?le.width=le.height=0:le?.tagName==="IMG"&&(le.src=""),ae.image=null}ce.clear(),de.clear(),G.clear(),ue.clear(),z.clear(),ie.clear(),k.clear(),V.clear(),P.length=0,x?.removeFromParent(),R?.root?.removeFromParent(),c.renderLists?.dispose?.(),c.dispose()}}function Ie(){if(C||!x)return;Me++;let ae=i.clientWidth||innerWidth,le=i.clientHeight||innerHeight,ve=m.ratio(ae,le,devicePixelRatio||1);(!Ce||Ce.w!==ae||Ce.h!==le||Ce.ratio!==ve)&&(c.setPixelRatio(ve),c.setSize(ae,le,!1),Ce={w:ae,h:le,ratio:ve},ut++),u.updateMatrixWorld(!0),!L&&!Ze&&(x.traverse(yi=>{yi.isSkinnedMesh&&(yi.skeleton.update(),yi.computeBoundingBox())}),Ze=new jt().setFromObject(x).applyMatrix4(u.matrixWorld.clone().invert()));let ze=(O||L||Ze).clone().applyMatrix4(u.matrixWorld),ke=ze.getSize(new D),xt=ze.getCenter(new D);if(f.frame(ze),Te)return;d.aspect=ae/le;let Ct=Math.tan(Se.degToRad(16)),kn=Math.max(ke.y/(2*Ct),ke.x/(2*Ct*d.aspect))*1.25+ke.z;if(L){kn=0;for(let yi of[ze.min.x,ze.max.x])for(let Ar of[ze.min.y,ze.max.y])for(let ai of[ze.min.z,ze.max.z])kn=Math.max(kn,ai-xt.z+Math.max(Math.abs(yi-xt.x)/(Ct*d.aspect),Math.abs(Ar-xt.y)/Ct)*1.12)}let Tr=e.getAsset("localScene")?.data.schema==="snowbreak-local-scene/2",zi=!!R?.snapshot?.().available,mn=!!O&&zi&&!Tr;d.position.copy(xt).add(new D(0,0,kn)),d.lookAt(xt),d.zoom=mn?1.05:fe.scale,d.setViewOffset(ae,le,mn?0:-fe.x*ae,mn?0:-fe.y*le,ae,le),d.updateProjectionMatrix(),d.projectionMatrix.elements[0]*=fe.stretchX,d.projectionMatrix.elements[5]*=fe.stretchY,d.projectionMatrixInverse.copy(d.projectionMatrix).invert(),R?.updateView(d,xt)}try{let qc=function(ge){let K=Sn.get(ge);if(!K)throw new Error("Unknown sample");Hi=K.overlay?ai==="sample"&&Hi?Hi:{bindings:ai==="standby"?$n:Rr,duration:ai==="standby"?mn:Cr,time:Y,envelope:O}:null,lr=ge,Rr=K.bindings,Cr=K.duration;let De=Sn.get(K.sceneOf)||K,et=K.overlay?Hi.envelope:De.sceneFraming?be.get(De.sourceSha256):null;if(K.sceneFraming&&!et)throw new Error("Scene framing envelope missing");let Ue=R.setAnchor?.(De.id??ge),Je=O!==et;if(Ue!=null){let bt=-Math.PI/2+Se.degToRad(Ue);Je||=Math.abs(o-bt)>1e-8,o=bt,Q=0,Ae()}return O=et,ns(0),Te&&(dt=!0),!R.snapshot().available&&De.sceneFraming&&(it(),Je=!0),Je&&Ie(),{id:ge,label:K.label,duration:K.duration}},ns=function(ge,K=Rr,De=Cr){if(C||!Number.isFinite(ge))return;let et=Hi&&K===Rr?Hi:null;et&&et.duration>0&&ns((et.time+ge)%et.duration,et.bindings,et.duration);let Ue=ai;B=K[0]?.clip?.generatorMetadata?.sourceSha256||null,ai=K===$n&&mn>0?"standby":"sample",Y=Math.max(0,Math.min(De,ge));for(let{bone:Je,track:bt,clip:We}of K){let qt=Y*We.fps,Qt=Math.min(Math.floor(qt),We.frames-1),Yt=Math.min(Qt+1,We.frames-1),Gt=qt-Qt,gn=bt.keys[Qt],Ir=bt.keys[Yt];(!et||!Z.has(Je))&&Je.position.set(Se.lerp(gn[0],Ir[0],Gt),Se.lerp(gn[1],Ir[1],Gt),Se.lerp(gn[2],Ir[2],Gt)),Je.quaternion.copy(Tr.fromArray(gn,3).slerp(zi.fromArray(Ir,3),Gt)),(!et||!Z.has(Je))&&Je.scale.set(Se.lerp(gn[7],Ir[7],Gt),Se.lerp(gn[8],Ir[8],Gt),Se.lerp(gn[9],Ir[9],Gt))}if(xt.apply((K.find(Je=>!Z.has(Je.bone))||K[0])?.clip,Y),Pe){x.position.x=x.position.z=0,u.updateMatrixWorld(!0);let Je=x.getObjectByName(Pe.bone).getWorldPosition(new D).applyMatrix4(x.matrixWorld.clone().invert());x.position.x=Pe.reference[0]-Je.x,x.position.z=Pe.reference[1]-Je.z}u.updateMatrixWorld(!0),ye=Ct.length;for(let Je of Ct)Je.update()},Ve=function(){for(let ge of W)ge.bone.scale.copy(ge.base);W=[],te&&(x.position.copy(ne),te=!1)},Oe=function(){let ge=performance.now(),K=Math.min(.25,Math.max(.001,(ge-Fe)/1e3));if(Fe=ge,I+=(w-I)*(1-Math.exp(-K*10)),Math.abs(I-w)<.002&&(I=w),I<=.001||!A.length)return;let De=I*I*(3-2*I);u.updateMatrixWorld(!0);let et=X&&oe?Math.min(X.getWorldPosition(new D).y,oe.getWorldPosition(new D).y):null;ne.copy(x.position),te=!0;for(let{bone:Je,factor:bt}of A){let We=Je.scale.clone();W.push({bone:Je,base:We}),Je.scale.multiplyScalar(Se.lerp(1,bt,De))}if(u.updateMatrixWorld(!0),et!==null){let Je=Math.min(X.getWorldPosition(new D).y,oe.getWorldPosition(new D).y),bt=et-Je;x.position.y+=bt*(Te?1:.88)}u.updateMatrixWorld(!0);let Ue=new Set;x.traverse(Je=>{Je.isSkinnedMesh&&!Ue.has(Je.skeleton)&&(Je.skeleton.update(),Ue.add(Je.skeleton))})},Ke=function(ge){return Xe=ge==="chibi"?"chibi":"normal",w=Xe==="chibi"?1:0,{mode:Xe,blend:I}},Qe=function(){Ve();let ge=h.position.clone(),K=h.scale.clone();h.position.set(0,0,0),h.scale.setScalar(1),u.updateMatrixWorld(!0);let De=1/0,et=new D;if(x.traverse(Ue=>{if(!Ue.isSkinnedMesh||!Ue.geometry?.attributes?.position)return;Ue.skeleton.update();let Je=Ue.geometry.attributes.position.count,bt=Math.max(1,Math.floor(Je/900));for(let We=0;We<Je;We+=bt)Ue.getVertexPosition(We,et).applyMatrix4(Ue.matrixWorld),Number.isFinite(et.y)&&et.y<De&&(De=et.y)}),!Number.isFinite(De)){let Ue=new jt().setFromObject(x);De=Ue.isEmpty()?0:Ue.min.y}return h.position.copy(ge),h.scale.copy(K),u.updateMatrixWorld(!0),Number.isFinite(De)?-De:0},pt=function(){!Te||C||(tt=Qe(),h.position.set(0,tt,0),h.scale.setScalar(1),he.position.set(0,0,0),Ae(),dt=!1)},$e=function(ge,{hideRoom:K=!0}={}){let De=!!ge;if(De===Te)return De&&K!==$&&($=!!K,R?.snapshot?.().available&&(R.setVisible(!$),R.setRoomVisible(!$))),De&&pt(),zt();if(Te=De,Te){$=!!K;let et=R?.snapshot?.();et?.available&&(re=et.visible,J=et.roomVisible,$&&(R.setVisible(!1),R.setRoomVisible(!1))),me=f.snapshot(),_e=me.exposure,H=me.warmth,d.matrixAutoUpdate=!1,d.clearViewOffset?.(),d.zoom=1,he.position.set(0,0,0),he.visible=!0,pt(),dt=!0;let Ue=new jt(new D(-.9,0,-.9),new D(.9,1.8,.9));f.frame(Ue)}else{if(d.matrixAutoUpdate=!0,he.visible=!1,dt=!1,re!==null&&(R?.setVisible?.(re),re=null),J!==null&&(R?.setRoomVisible?.(J),J=null),me){try{f.set({exposure:me.exposure,warmth:me.warmth})}catch{}me=null}Re(Ee),Ae(),Ie()}return zt()},Mt=function(ge,K,De,et){if(!(!Te||C)){if(Array.isArray(ge)&&ge.length===16&&ge.every(Number.isFinite)){let Ue=new Ye().fromArray(ge);Math.abs(Ue.determinant())>1e-10&&(d.projectionMatrix.copy(Ue),d.projectionMatrixInverse.copy(Ue).invert())}if(Array.isArray(K)&&K.length===16&&K.every(Number.isFinite)){let Ue=new Ye().fromArray(K);Math.abs(Ue.determinant())>1e-10&&(d.matrixWorldInverse.copy(Ue),d.matrixWorld.copy(Ue).invert(),d.matrixWorld.decompose(d.position,d.quaternion,d.scale))}if(Number.isFinite(De)&&Number.isFinite(et)){let Ue=Se.clamp(De,.78,1.32),Je=Se.clamp(et,.12,.88);_e+=(Ue-_e)*.12,H+=(Je-H)*.12;let bt=f.snapshot();if(Math.abs(bt.exposure-_e)>.006||Math.abs(bt.warmth-H)>.008)try{f.set({exposure:_e,warmth:H})}catch{}}}},At=function(){C||(m.resetClock(),c.setAnimationLoop(null),c.setAnimationLoop(Nt))},vi=function(ge){return Ft=St(ge),Ft.available()},Ut=function(){let ge=[];return x.updateWorldMatrix(!0,!0),x.traverse(K=>{K.userData.sourceAttachment&&K.traverse(De=>{if(!De.isSkinnedMesh)return;De.skeleton.update();let et=new D,Ue=De.geometry.attributes.position.count;for(let Je=0;Je<Ue;Je++)et.add(De.getVertexPosition(Je,new D).applyMatrix4(De.matrixWorld));ge.push({kind:K.userData.sourceAttachment,vertices:Ue,center:et.divideScalar(Ue).toArray(),sharedBones:De.skeleton.bones.every(Je=>x.getObjectByName(Je.name)===Je)})})}),ge};if(Pe&&(Pe.schema!=="snowbreak-home-root-lock/1"||Pe.bone!=="Bip001"||!Array.isArray(Pe.reference)||Pe.reference.length!==2||!Pe.reference.every(ge=>Number.isFinite(ge)&&Math.abs(ge)<10)))throw new Error("Invalid home root motion policy");let ae=e.getAsset("materials")?.data;if(ae){if(ae.schema!=="snowbreak-material-preview/1"||ae.originalShaderVerified!==!1||!Array.isArray(ae.materials)||ae.materials.length>64)throw new Error("Invalid material preview");S=Hf(ae,e,v("snowTextureLimit")==="2048"?2048:4096,m.snapshot().mode);let ge=new Map;for(let K of ae.materials){if(s(),typeof K.name!="string"||K.name.length>256||z.has(K.name))throw new Error("Invalid material identity");let De=K.renderState||{};if(De.alphaCutoff!==void 0&&(!Number.isFinite(De.alphaCutoff)||De.alphaCutoff<0||De.alphaCutoff>1))throw new Error("Invalid material alpha");if(De.doubleSided!==void 0&&typeof De.doubleSided!="boolean")throw new Error("Invalid material sidedness");if(z.set(K.name,De),De.opacity===0||!K.diffuseAssetId)continue;let et=e.getAsset("texture_"+K.diffuseAssetId);if(et?.kind!=="texture")throw new Error("Missing local diffuse texture");let Ue=ge.get(K.diffuseAssetId);if(!Ue){let bt=URL.createObjectURL(new Blob([et.bytes],{type:et.data?.mime||"image/png"}));try{Ue=await new Li().loadAsync(bt)}finally{URL.revokeObjectURL(bt)}let We=S.limitFor(K.diffuseAssetId);if(Ue.image.width>We||Ue.image.height>We){let qt=document.createElement("canvas"),Qt=Math.min(We/Ue.image.width,We/Ue.image.height);qt.width=Math.round(Ue.image.width*Qt),qt.height=Math.round(Ue.image.height*Qt),qt.getContext("2d").drawImage(Ue.image,0,0,qt.width,qt.height);let Yt=Ue.image;Ue.image=qt,Yt.src="",Ue.needsUpdate=!0}Ue.colorSpace=Wt,Ue.anisotropy=c.capabilities.getMaxAnisotropy(),Ue.wrapS=Ue.wrapT=Gn,Ue.flipY=!1,ge.set(K.diffuseAssetId,Ue),ie.add(Ue)}if(ce.set(K.name,Ue),K.normalAssetId){if(!/^[a-f0-9]{64}$/.test(K.normalAssetId)||ae.normalConvention!=="unreal-directx-green-down")throw new Error("Invalid normal texture declaration");let bt=e.getAsset("texture_"+K.normalAssetId);if(bt?.kind!=="texture")throw new Error("Missing original normal texture");let We=ge.get("normal:"+K.normalAssetId);if(!We){let qt=URL.createObjectURL(new Blob([bt.bytes],{type:bt.data?.mime||"image/png"}));try{We=await new Li().loadAsync(qt)}finally{URL.revokeObjectURL(qt)}let Qt=S.limitFor(K.normalAssetId,!0);if(We.image.width>Qt||We.image.height>Qt){let Yt=We.image,Gt=document.createElement("canvas"),gn=Qt/Math.max(Yt.width,Yt.height);Gt.width=Math.round(Yt.width*gn),Gt.height=Math.round(Yt.height*gn),Gt.getContext("2d").drawImage(Yt,0,0,Gt.width,Gt.height),We.image=Gt,Yt.src="",We.needsUpdate=!0}We.flipY=!1,We.wrapS=We.wrapT=Gn,We.colorSpace=Yn,We.anisotropy=c.capabilities.getMaxAnisotropy(),ge.set("normal:"+K.normalAssetId,We),ie.add(We)}de.set(K.name,We)}if(K.ormAssetId){if(!/^[a-f0-9]{64}$/.test(K.ormAssetId))throw new Error("Invalid ORM texture declaration");let bt=e.getAsset("texture_"+K.ormAssetId);if(bt?.kind!=="texture")throw new Error("Missing ORM material texture");let We=ge.get("orm:"+K.ormAssetId);if(!We){let qt=URL.createObjectURL(new Blob([bt.bytes],{type:bt.data?.mime||"image/webp"}));try{We=await new Li().loadAsync(qt)}finally{URL.revokeObjectURL(qt)}let Qt=S.limitFor(K.ormAssetId,!0);if(We.image.width>Qt||We.image.height>Qt){let Yt=We.image,Gt=document.createElement("canvas"),gn=Qt/Math.max(Yt.width,Yt.height);Gt.width=Math.round(Yt.width*gn),Gt.height=Math.round(Yt.height*gn),Gt.getContext("2d").drawImage(Yt,0,0,Gt.width,Gt.height),We.image=Gt,Yt.src="",We.needsUpdate=!0}We.flipY=!1,We.wrapS=We.wrapT=Gn,We.colorSpace=Yn,We.anisotropy=c.capabilities.getMaxAnisotropy(),ge.set("orm:"+K.ormAssetId,We),ie.add(We)}G.set(K.name,We)}let Je=K.hairHighlightAssetId||K.faceShadowAssetId;if(Je){if(!/^[a-f0-9]{64}$/.test(Je))throw new Error("Invalid auxiliary shader texture declaration");let bt=e.getAsset("texture_"+Je);if(bt?.kind!=="texture")throw new Error("Missing auxiliary shader texture");let We=ge.get("extra:"+Je);if(!We){let qt=URL.createObjectURL(new Blob([bt.bytes],{type:bt.data?.mime||"image/webp"}));try{We=await new Li().loadAsync(qt)}finally{URL.revokeObjectURL(qt)}We.flipY=!1,We.wrapS=We.wrapT=Gn,We.colorSpace=Yn,We.anisotropy=c.capabilities.getMaxAnisotropy(),ge.set("extra:"+Je,We),ie.add(We)}ue.set(K.name,We)}}}let le=e.getAsset("body");if(!le)throw new Error("\u7F3A\u5C11\u8EAB\u4F53\u6A21\u578B");let ve=e.getAsset("framingBounds")?.data;if(ve){let ge=K=>Array.isArray(K)&&K.length===3&&K.every(De=>Number.isFinite(De)&&Math.abs(De)<=100);if(ve.schema!=="snowbreak-framing-bounds/1"||ve.coordinateSchema!=="matching-glb-xzy-metres-reflection-v2"||ve.bodySha256!==e.current.resources.find(K=>K.role==="body")?.assetId||!ge(ve.min)||!ge(ve.max)||ve.min.some((K,De)=>K>=ve.max[De])||!Number.isInteger(ve.evaluatedFrames)||ve.evaluatedFrames<1)throw new Error("Invalid framing envelope");if(L=new jt(new D(...ve.min),new D(...ve.max)),U=ve,ve.clips){if(!Array.isArray(ve.clips)||ve.clips.length>16)throw new Error("Invalid clip envelopes");for(let K of ve.clips){if(!/^[a-f0-9]{64}$/.test(K.sourceSha256)||be.has(K.sourceSha256)||!ge(K.min)||!ge(K.max)||K.min.some((De,et)=>De>=K.max[et]))throw new Error("Invalid clip envelope");be.set(K.sourceSha256,new jt(new D(...K.min),new D(...K.max)))}}}x=(await new Jr().register(Ud).parseAsync(le.bytes.slice().buffer,"")).scene,h.add(x),s(),q(x),x.traverse(ge=>{ge.isBone&&Z.add(ge)});let ze=e.getAsset("bodyAnimation")?.data;B=ze?.generatorMetadata?.sourceSha256||null,Le(x,ze),pe(x,ze);let ke=e.getAsset("faceAttachment")?.data;if(ke){if(ke.schema!=="snowbreak-face-attachment/1"||ke.candidateOnly!==!0||ke.originalAssemblyVerified!==!1||ke.boneName!=="Bip001-Head"||ke.socketName!=="socket_face01")throw new Error("Invalid face attachment candidate");let ge=x.getObjectByName(ke.boneName),K=ke.relativeLocationCm;if(!ge?.isBone||!K||![K.X,K.Y,K.Z].every(Je=>Number.isFinite(Je)&&Math.abs(Je)<100))throw new Error("Invalid socket parent or position");let De=e.getAsset("face");if(!De)throw new Error("Missing face geometry");E=(await new Jr().register(Ud).parseAsync(De.bytes.slice().buffer,"")).scene,s(),q(E),Le(E,e.getAsset("faceAnimation")?.data);let et=e.getAsset("faceAnimation")?.data;if(!et||!ze||et.frames!==ze.frames||et.fps!==ze.fps)throw new Error("Face/body sample timing mismatch");pe(E,et);let Ue=new Kt;if(Ue.position.set(K.X*.01,K.Z*.01,K.Y*.01),Ue.quaternion.fromArray(sg(ke.relativeRotationDegrees)),ge.add(Ue),Ue.add(E),ke.defaultVisible!==void 0&&typeof ke.defaultVisible!="boolean")throw new Error("Invalid face visibility");E.visible=ke.defaultVisible===!0}R=await ug(e,u,q),s(),c.localClippingEnabled=!!R.hasCutaway;let xt=fg(e.getAsset("morphCurves")?.data,e,E||x),Ct=[];x.traverse(ge=>{ge.isSkinnedMesh&&!Ct.includes(ge.skeleton)&&Ct.push(ge.skeleton),ge.isSkinnedMesh&&(ge.frustumCulled=!1)});let kn=ze?(ze.frames-1)/ze.fps:0,Tr=new qe,zi=new qe,mn=0,yi="D\u5F85\u673A",Ar=!1,ai="sample",$n=[],Dt=e.getAsset("stateTransition")?.data;if(Dt){let ge=Dt.schema==="snowbreak-state-preview/1"&&Dt.show==="Sc01_Hand_A_D"&&Dt.fromState==="A"&&Dt.toState==="D",K=Dt.schema==="snowbreak-standby-preview/1"&&Dt.characterId===e.current.characterId&&Number.isInteger(Dt.standbyConfigId)&&Dt.standbyConfigId>0&&Number.isInteger(Dt.sourceSkinId)&&/^[a-f0-9]{64}$/.test(Dt.sourceTableSha256)&&typeof Dt.label=="string"&&Dt.label.length<=40&&typeof Dt.startAsStandby=="boolean",De=Dt.schema==="snowbreak-standby-preview/2"&&Dt.stance==="standing"&&Dt.characterId===e.current.characterId&&Dt.sourceBodySha256===e.getAsset("standbyBody")?.data.generatorMetadata?.sourceSha256&&Dt.startAsStandby===!0;if(!ge&&!K&&!De||Dt.nativeInitializationVerified!==!1)throw new Error("Invalid destination state preview");(K||De)&&(yi=Dt.label,Ar=Dt.startAsStandby);let et=e.getAsset("standbyBody")?.data,Ue=E?e.getAsset("standbyFace")?.data:null;if(!et||E&&(!Ue||et.frames!==Ue.frames||et.fps!==Ue.fps))throw new Error("Standby clip timing mismatch");let Je=new Map(et.tracks.map(We=>[We.bone,We])),bt=Ue?new Map(Ue.tracks.map(We=>[We.bone,We])):new Map;$n=P.map(We=>{let qt=We.clip===ze?et:Ue,Qt=(We.clip===ze?Je:bt).get(We.bone.name);if(!Qt||Qt.keys.length!==qt.frames||Qt.keys.some(Yt=>Yt.length!==10||!Yt.every(Number.isFinite)||Math.abs(Yt.slice(3,7).reduce((Gt,gn)=>Gt+gn*gn,0)-1)>.05))throw new Error("Invalid standby bone");return{bone:We.bone,track:Z.has(We.bone)?nd(Qt):Qt,clip:qt}}),mn=(et.frames-1)/et.fps}let Rr=P,Cr=kn,lr="default",Hi=null,Sn=new Map([["default",{bindings:P,duration:kn,label:"\u539F\u59CB\u52A8\u753B\u6837\u672C"}]]),an=e.getAsset("sampleCatalog")?.data;if(an){if(!["snowbreak-sample-catalog/1","snowbreak-sample-catalog/2"].includes(an.schema)||an.characterId!==e.current.characterId||an.originalInteractionVerified!==!1||!Array.isArray(an.samples)||!an.samples.length||an.samples.length>24||!/^[a-f0-9]{64}$/.test(an.sourceTableSha256))throw new Error("Invalid sample catalog");Sn.clear();for(let K of an.samples){if(typeof K.id!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(K.id)||Sn.has(K.id)||typeof K.label!="string"||K.label.length>64||an.schema.endsWith("/1")&&(!Number.isInteger(K.sourceShowElementId)||K.sourceShowElementId<1))throw new Error("Invalid sample identity");let De=e.getAsset(K.bodyRole),et=K.faceRole?e.getAsset(K.faceRole):null;if(De?.kind!=="animation"||E&&(et?.kind!=="animation"||(De.data.frames!==et.data.frames||De.data.fps!==et.data.fps)&&!(K.independentFaceTiming===!0&&Number.isInteger(K.sourceShowElementId)&&K.sourceShowElementId>0)))throw new Error("Sample body/face mismatch");if(an.schema.endsWith("/2")&&K.sourceBodySha256!==(De.data.generatorMetadata?.sourceSha256||e.current.resources.find(Je=>Je.role===K.bodyRole)?.assetId))throw new Error("Sample source mismatch");let Ue=P;if((K.bodyRole!=="bodyAnimation"||E&&K.faceRole!=="faceAnimation")&&(Ue=[],pe(x,De.data,Ue,K.overlay==="upper-body"),E)){if(!et)throw new Error("Sample requires face");pe(E,et.data,Ue)}if(K.persistentState===!0&&e.current.characterId==="Fenny")for(let Je=0;Je<Ue.length;Je++)Z.has(Ue[Je].bone)&&(Ue[Je]={...Ue[Je],track:Ym(Ue[Je].track)});if(K.persistentState!==void 0&&typeof K.persistentState!="boolean")throw new Error("Invalid persistent scene flag");if(K.endPolicy!==void 0&&!["hold","loop"].includes(K.endPolicy))throw new Error("Invalid scene end policy");Sn.set(K.id,{id:K.id,bindings:Ue,duration:Math.max((De.data.frames-1)/De.data.fps,et?(et.data.frames-1)/et.data.fps:0),overlay:K.overlay==="upper-body",label:K.label,sourceShowElementId:K.sourceShowElementId,sceneFraming:K.sceneFraming===!0,sourceSha256:De.data.generatorMetadata?.sourceSha256,sceneOf:K.sceneOf,persistentState:K.persistentState===!0,endPolicy:K.endPolicy,afterScene:K.afterScene})}let ge=Sn.get(an.defaultId);if(!ge||ge.bindings!==P)throw new Error("Default sample must reference primary clip");lr=an.defaultId;for(let K of Sn.values()){if(K.sceneOf!==void 0&&(typeof K.sceneOf!="string"||!Sn.has(K.sceneOf)))throw new Error("Missing reaction scene");if(K.afterScene!==void 0&&(typeof K.afterScene!="string"||!Sn.get(K.afterScene)?.persistentState))throw new Error("Invalid reaction destination scene")}}let Mo=hg(an);u.updateMatrixWorld(!0);let fa=x.getObjectByName("Bip001-Pelvis")||x.getObjectByName("Bip001");if(fa){let ge=fa.getWorldQuaternion(new qe),K=[new D(1,0,0),new D(0,1,0),new D(0,0,1)].sort((et,Ue)=>{let Je=et.clone().applyQuaternion(ge),bt=Ue.clone().applyQuaternion(ge);return Math.hypot(bt.x,bt.z)-Math.hypot(Je.x,Je.z)})[0],De=K.clone().applyQuaternion(ge);xe={bone:fa,axis:K,heading:Math.atan2(De.x,De.z)}}F=cg(x,l,d);let pa=qm(x,ge=>{ee=ge,Ae()},()=>fe.yaw+Ee.yaw),ma=lg(x,d,i,R.root);T=Gm(x,d,i,ma,e.getAsset("sceneInteractions")?.data,R.contactSurface,e.current.characterId),_=Xm(x,d,i);let A=[["Bip001-Pelvis",.66],["Bip001-L-Thigh",.8],["Bip001-R-Thigh",.8],["Bip001-L-Foot",1.24],["Bip001-R-Foot",1.24],["Bip001-L-UpperArm",.84],["Bip001-R-UpperArm",.84],["Bip001-L-Hand",1.22],["Bip001-R-Hand",1.22],["Bip001-Neck",.86],["Bip001-Head",2.22]].map(([ge,K])=>({bone:x.getObjectByName(ge),factor:K})).filter(ge=>ge.bone),X=x.getObjectByName("Bip001-L-Foot"),oe=x.getObjectByName("Bip001-R-Foot"),ne=new D,te=!1,Fe=performance.now(),dt=!1,zt=()=>({active:Te,roomHidden:$,shadowCatcher:he.visible,groundOffsetY:tt,proportionMode:Xe,chibiBlend:I}),Nt=()=>{if(C||i.dataset.snowbreakPaused==="true"||document.hidden){m.resetClock();return}if(!m.begin())return;let ge=m.ratio(i.clientWidth||innerWidth,i.clientHeight||innerHeight,devicePixelRatio||1);Math.abs(ge-p)>.02&&(p=ge,Ie()),Ve(),pa.restore(),T.restore(),_.restore(),N?.(),pa.tick(),T.tick(),_.tick(),Te&&dt&&pt(),Oe(),F.update(),g.render(l,d)},Vt=()=>{!C&&!document.hidden&&i.dataset.snowbreakPaused!=="true"&&At()};document.addEventListener("visibilitychange",Vt),addEventListener("focus",Vt),addEventListener("pageshow",Vt),Ie(),await c.compileAsync(l,d),s(),addEventListener("resize",Ie),c.setAnimationLoop(Nt);let Ge=()=>{let ge=[];return x.traverse(K=>{K.isMesh&&ge.push({name:K.userData.snowbreakMaterialName,textured:!!K.userData.previewMap,normalMapped:!!K.material.normalMap,diffuseSize:K.material.map?[K.material.map.image.width,K.material.map.image.height]:null,normalSize:K.material.normalMap?[K.material.normalMap.image.width,K.material.normalMap.image.height]:null,anisotropy:K.material.map?.anisotropy||0,profile:K.material.userData.profile,alphaTest:K.material.alphaTest})}),ge},dn=ge=>x.traverse(K=>{K.isMesh&&(K.material.map=ge?K.userData.previewMap:null,K.material.color.set(K.material.map?16777215:13289411),K.material.needsUpdate=!0)}),vt=()=>({available:!!E,visible:!!E?.visible,originalAssemblyVerified:!1}),Pn=ge=>(E&&(E.visible=!!ge,Ie()),vt()),jn=(ge,K,De)=>{if(C)throw new Error("Renderer disposed");F.hideForCapture(()=>{g.render(l,d),ge.drawImage(i,0,0,K,De)})},_i=td(x),cr=td(x,{side:"left"}),St=ge=>{try{return jm(x,d,e.getAsset("learnedMotions")?.data,Dt?.stance,ge)}catch{return{available:()=>[],apply(){},snapshot:()=>({available:!1})}}},Ft=St(n),bi=()=>{document.removeEventListener("visibilitychange",Vt),removeEventListener("focus",Vt),removeEventListener("pageshow",Vt),Ne()};return{kickLoop:At,setARMode:$e,setARFrame:Mt,arState:zt,setProportionMode:Ke,proportionState:()=>({mode:Xe,blend:I}),textureBudgetState:()=>S?.snapshot(),attachmentState:Ut,performanceState:y,setRenderBudget:b,releaseCache:M,setUniversalMotions:vi,projectedBone:ge=>{let K=x.getObjectByName(ge)?.getWorldPosition(new D).project(d),De=i.getBoundingClientRect();return K?[De.left+(K.x+1)*De.width/2,De.top+(1-K.y)*De.height/2]:null},modelDragScale:()=>{let ge=x.getObjectByName("Bip001-Pelvis")||x.getObjectByName("Bone_pelvis")||x.getObjectByName("Bone_root")||x,K=Math.max(.05,ge.getWorldPosition(new D).sub(d.position).dot(d.getWorldDirection(new D))),De=2*K*Math.tan(Se.degToRad(d.fov/2))/d.zoom;return{x:De*d.aspect/fe.stretchX,y:De/fe.stretchY}},furnitureContacts:ge=>Object.fromEntries(ge.map(K=>{let De=x.getObjectByName(K);return[K,De?R.contactSurface?.(De.getWorldPosition(new D)):null]})),setModelFrame:Re,modelFrameState:()=>({...Ee}),placementState:()=>({model:h.matrixWorld.toArray(),room:R.root?.matrixWorld.toArray(),camera:d.matrixWorld.toArray()}),embodiment:pa,sceneInteractions:T,sensesState:_.snapshot,setGaze:_.gaze,senseTouch:_.touch,resetSenses:_.reset,postureState:()=>Object.fromEntries(["Bip001-Pelvis","Bip001-Head","Bip001-L-Thigh","Bip001-L-Calf","Bip001-L-Foot","Bip001-R-Thigh","Bip001-R-Calf","Bip001-R-Foot"].map(ge=>[ge,x.getObjectByName(ge)?.getWorldPosition(new D).toArray()])),presentationDefault:e.getAsset("presentationDefault")?.data,lightingState:f.snapshot,setLighting:f.set,boneWorldPoints:ge=>Object.fromEntries(ge.slice(0,32).map(K=>[K,x.getObjectByName(K)?.getWorldPosition(new D).toArray()])),bonePoseState:()=>{let ge=[];return x.traverse(K=>{K.isBone&&ge.push({name:K.name,position:K.position.toArray(),quaternion:K.quaternion.toArray(),scale:K.scale.toArray()})}),ge},cameraState:()=>({position:d.position.toArray(),projection:d.projectionMatrix.toArray()}),learnedOptions:()=>Ft.available(),applyLearnedMotion:(...ge)=>Ft.apply(...ge),learnedDiagnostics:()=>Ft.snapshot(),presentationDiagnostics:()=>({resizeCount:ut,fitCount:Me}),touchBindings:()=>Mo.map(ge=>({...ge,gestures:[...ge.gestures]})),setRoomVisible:R.setRoomVisible,setSceneCutaway:R.setCutaway,sceneState:R.snapshot,setSceneVisible:R.setVisible,morphState:xt.snapshot,framingEnvelopeState:()=>({precomputed:!!L,evaluatedFrames:U?.evaluatedFrames||0,perClip:be.size,activeSource:B}),resourceState:()=>({sourceTextures:ie.size,drawCalls:c.info.render.calls,triangles:c.info.render.triangles,geometries:c.info.memory.geometries,textures:c.info.memory.textures}),setSurfaceLabels:F.set,surfaceOverlayState:F.snapshot,armPreview:_i,leftArmPreview:cr,dispose:bi,pickSurface:ma,drawSnapshot:jn,faceViewer:ct,setFrame:je,frameState:()=>({...fe}),displayOnly:!0,originalShaderVerified:!1,originalInteractionVerified:!1,materialState:Ge,setTexturePreview:dn,faceCandidateState:vt,showFaceCandidate:Pn,selectSample:qc,sampleOptions:()=>[...Sn].map(([ge,K])=>({id:ge,label:K.label,duration:K.duration,sourceShowElementId:K.sourceShowElementId,persistentState:K.persistentState,endPolicy:K.endPolicy,afterScene:K.afterScene})),get duration(){return Cr},seek:ns,standbyDuration:mn,standbyLabel:yi,startAsStandby:Ar,seekStandby:ge=>{O&&(O=null,Ie());let K=R.setAnchor?.(an?.defaultId);K!=null&&(o=-Math.PI/2+Se.degToRad(K),Q=0,Ae()),mn>0&&ns(ge%mn,$n,mn)},setFrameHandler:ge=>N=ge,sampleState:()=>({lastSkeletonUpdates:ye,sampleId:lr,time:Y,poseMode:ai,standbyDuration:mn,nativeInitializationVerified:!1,viewYaw:u.rotation.y,autoYaw:Q,bodyBones:P.filter(ge=>ge.clip===ze).length,faceBones:P.filter(ge=>ge.clip!==ze).length,hand:x.getObjectByName("Bip001-R-Hand")?.getWorldPosition(new D).toArray()})}}catch(ae){throw Ne(),ae}}var SM="action-plan/1",wM=["nod","shake","tilt","look_at","wave","hug","stretch","hands_on_hips","pet_head","lean_in","lean_back","laugh","shy","close_eyes","smile","think","raise_hand"],EM={wave:"wave",hug:"hug",stretch:"stretch",hands_on_hips:"hips"},TM={pet_head:["headpat","pethead","pathead","petting","strokehead"],hug:["hug","embrace"],wave:["wave","handwave","bye"],stretch:["stretch"],hands_on_hips:["handsonhips","hips"],nod:["nod"],shake:["shake","deny"],laugh:["laugh","giggle"],shy:["shy","blush","embarrass"],smile:["smile","grin"],tilt:["tilt","headtilt"],close_eyes:["closeeyes","eyesclose","blink"],think:["think","ponder"],look_at:["lookat","gaze"],lean_in:["leanin"],lean_back:["leanback"]},AM=/^(tap|touch|special|idle|wait|loop)(body|head|special|face|hair|hand|arm|chest|leg|foot)?\d*$/i,RM={nod:{headY:[[0,0],[.28,-7],[.62,4],[1,0]],eyeSmile:[[0,0],[.5,.25],[1,0]]},shake:{headX:[[0,0],[.2,6],[.45,-6],[.7,4],[1,0]]},tilt:{headZ:[[0,0],[.4,9],[.8,7],[1,0]],browY:[[0,0],[.4,.2],[1,0]]},pet_head:{headY:[[0,0],[.15,-8],[.8,-6],[1,0]],headZ:[[0,0],[.2,5],[.8,4],[1,0]],bodyX:[[0,0],[.2,2.5],[.8,2],[1,0]],cheek:[[0,0],[.2,.65],[1,0]],eyeSmile:[[0,0],[.25,.5],[.9,.45],[1,0]]},hug:{bodyX:[[0,0],[.3,4],[.8,3],[1,0]],eyeSmile:[[0,0],[.4,.5],[1,0]]},wave:{headZ:[[0,0],[.3,-6],[.7,-5],[1,0]],eyeSmile:[[0,0],[.3,.4],[1,0]]},lean_in:{bodyX:[[0,0],[.4,5],[1,0]],headY:[[0,0],[.4,-3],[1,0]]},lean_back:{bodyX:[[0,0],[.4,-5],[1,0]],headY:[[0,0],[.4,4],[1,0]]},laugh:{eyeSmile:[[0,0],[.3,.85],[1,0]],headY:[[0,0],[.25,-4],[.7,3],[1,0]]},shy:{headZ:[[0,0],[.3,-8],[1,0]],cheek:[[0,0],[.3,1],[1,0]]},smile:{eyeSmile:[[0,0],[.2,.9],[1,0]],mouthForm:[[0,0],[.2,.8],[1,0]]},think:{headY:[[0,0],[.4,4],[1,0]],headZ:[[0,0],[.5,8],[1,0]]},look_at:{gazeX:[[0,0],[.4,.6],[1,0]],gazeY:[[0,0],[.4,-.3],[1,0]]}},CM={nod:900,shake:1e3,tilt:1400,pet_head:1800,hug:2200,wave:2e3,stretch:2200,hands_on_hips:1600,laugh:1500,shy:1600,smile:2e3,close_eyes:3e3,think:2e3,look_at:1200,lean_in:1200,lean_back:1200},mg={shy:["shy","embarrass","blush","hot"],happy:["happy","smile","joy","fun"],warm:["smile","gentle","warm","normal"],sad:["sad","down","cry"],angry:["angry","mad","anger"],surprised:["surprise","shock"]},Bc=(i,e,t)=>Math.max(e,Math.min(t,i));function IM(i){let e=2166136261;for(let t=0;t<i.length;t++)e^=i.charCodeAt(t),e=Math.imul(e,16777619)>>>0;return e.toString(36)}function PM(i){let e=Object.keys(i.channels||{}).sort().map(r=>r+"="+i.channels[r]).join("|"),t=(i.motions||[]).map(r=>r.group+"#"+r.index).sort().join("|"),n=(i.expressions||[]).map(r=>r.name).sort().join("|");return e+"||"+t+"||"+n+"||"+JSON.stringify(i.localActions||{})}function LM(i){return[i.type,i.target,i.intensity,i.duration,i.priority,i.blend,i.emotion&&i.emotion.name,i.emotion&&i.emotion.intensity,i.speech&&i.speech.text,...i.type==="surface_reaction"?[i.source,i.withOriginalVoice]:[]].join("~")}function Dd(i){let e=i&&typeof i=="object"?i:{},t=String(e.type||e.name||"").trim().toLowerCase(),n=String(e.target||"").trim().toLowerCase();return(t==="raise_left_hand"||t==="raise_right_hand")&&(n=t==="raise_left_hand"?"left":"right",t="raise_hand"),{type:t,target:n,intensity:Bc(Number.isFinite(e.intensity)?e.intensity:.7,0,1),duration:Number.isFinite(e.duration)&&e.duration>0?e.duration:0,priority:Number.isFinite(e.priority)?e.priority:50,blend:e.blend==="queue"||e.blend==="additive"?e.blend:"replace",emotion:e.emotion&&typeof e.emotion=="object"?e.emotion:null,speech:e.speech&&typeof e.speech=="object"?e.speech:null,source:String(e.source||"ai"),...typeof e.withOriginalVoice=="boolean"?{withOriginalVoice:e.withOriginalVoice}:{}}}var yg=i=>!!i&&AM.test(i);function NM(i,e){let t=Array.isArray(e&&e.motions)?e.motions:[],n=t.find(s=>s&&s.semantic&&s.semantic!=="unknown"&&s.semantic===i.type);if(n)return{motion:n,tier:"confirmed",matchedBy:"semantic",confidence:.95};let r=TM[i.type]||[];for(let s of r){let a=t.find(o=>!o||!o.nameHint||yg(o.nameHint)?!1:o.nameHint===s||o.nameHint.includes(s));if(a)return{motion:a,tier:"inferred",matchedBy:"name-hint:"+s,confidence:.75}}return null}function gg(i,e,t){let n=Array.isArray(e&&e.motions)?e.motions:[],r=[];for(let s of n){if(!s||t&&s.group===t.group&&s.index===t.index||s.idle)continue;let a=yg(s.nameHint),o=s.nameHint?a?"generic-group":"unconfirmed-name":"unnamed-group";if(r.push({group:s.group,index:s.index,nameHint:s.nameHint||"",reason:o,requiresConfirmation:!0}),r.length>=8)break}return r}function xg(i,e){let t=Array.isArray(e&&e.expressions)?e.expressions:[];if(!t.length)return null;let n=i.emotion&&i.emotion.name?[String(i.emotion.name).toLowerCase()]:[],r=[];for(let s of n)for(let a of mg[s]||[])r.push(a);for(let s of mg[i.type]||[])r.push(s);for(let s of r){let a=t.find(o=>{let c=String(o.name||"").toLowerCase(),l=Array.isArray(o.tags)?o.tags:[];return c.includes(s)||l.includes(s)});if(a)return a}return null}function UM(i,e){let t=e&&e.channels||{},n=RM[i.type];if(!n)return[];let r=[];for(let s of Object.keys(n)){let a=t[s];a&&r.push({ch:s,id:a,blend:"add",weight:1,curve:n[s].map(([o,c])=>[o,+(c*i.intensity).toFixed(4)])})}return r}function DM(i,e){let t=i&&i.channels||{},n=i&&i.channelMeta||{},r=.35+.35*Bc(Number.isFinite(e)?e:.7,0,1),s=[];for(let a of["eyeL","eyeR"]){let o=t[a];if(!o)continue;let c=n[a]||null,l=c&&Number.isFinite(c.default)?c.default:1,u=c&&Number.isFinite(c.min)?c.min:0,h=Bc(u+(l-u)*r,Math.min(l,u),Math.max(l,u));s.push({ch:a,id:o,blend:"set",weight:1,from:l,to:h,curve:[[0,l],[.18,h],[.75,h],[1,l]]})}return s}function FM(i){let e=i&&i.channels||{},t=i&&i.channelMeta||{},n=[];for(let r of["eyeL","eyeR"]){let s=e[r];if(!s)continue;let a=t[r]||null,o=a&&Number.isFinite(a.default)?a.default:1,c=a&&Number.isFinite(a.min)?a.min:0,l=c<o?c:o;n.push({ch:r,id:s,blend:"set",weight:1,from:o,to:l,curve:[[0,o],[.12,l],[.88,l],[1,o]]})}return n}function mo(i,e,t={}){let n=Dd(i),r=[],s=[],a=e&&typeof e=="object"?e:null,o={schema:SM,action:n,planId:"",tracks:[],owns:[],candidates:[],semanticStatus:"none",duration:n.duration||CM[n.type]||1600,fadeIn:150,fadeOut:200,confidence:0,stopped:!1,warnings:r,degraded:s};if(o.planId=typeof t.planId=="string"&&t.planId?t.planId:"plan-"+(n.type||"none")+"-"+IM(LM(n)+"||"+(a?PM(a):"")),!n.type)return r.push("\u52A8\u4F5C\u7C7B\u578B\u4E3A\u7A7A"),o.stopped=!0,o;if(!wM.includes(n.type)&&n.type!=="surface_reaction")return r.push('\u672A\u77E5\u8BED\u4E49\u52A8\u4F5C "'+n.type+'"'),o.stopped=!0,o;if(!a||a.ok===!1)return r.push("\u80FD\u529B\u63CF\u8FF0\u4E0D\u53EF\u7528\uFF0C\u964D\u7EA7\u4E3A\u7EAF\u8BED\u97F3"),s.push("speech-only"),n.speech&&o.tracks.push({ch:"speech",text:n.speech.text||"",startAt:0}),o;if(o.candidates=gg(n,a,null),n.type==="surface_reaction"){let l=a.localActions?.surface_reaction,u=l?.bindings?.[n.target];return a.kind!=="snowbreak"||l?.enabled!==!0||n.source!=="confirmed-surface-touch"||u?.nativeTriggerVerified!==!1||typeof u.sampleId!="string"||!Number.isFinite(u.animationDuration)||u.animationDuration<=0||u.animationDuration>6e4||!Number.isFinite(u.voiceDuration)||u.voiceDuration<0||u.voiceDuration>6e4?(o.stopped=!0,r.push("\u7F3A\u5C11\u672C\u5730\u786E\u8BA4\u7684\u8868\u9762\u53CD\u5E94\u80FD\u529B\u6216\u89E6\u78B0\u6765\u6E90"),o):(o.duration=n.withOriginalVoice===!1?u.animationDuration:Math.max(u.animationDuration,u.voiceDuration),o.fadeIn=0,o.fadeOut=0,o.semanticStatus="local-confirmed-surface",o.confidence=1,o.localReaction={sampleId:u.sampleId,nativeTriggerVerified:!1},o.owns=n.withOriginalVoice===!1?["motion"]:["motion","speech"],o.tracks=[{ch:"motion",group:"surface-reaction",index:0}],o)}if(n.type==="raise_hand"){let l=a.localActions?.raise_hand;return a.kind!=="snowbreak"||l?.enabled!==!0||l.experimental!==!0||!["left","right"].includes(n.target)||!Array.isArray(l.sides)||!l.sides.includes(n.target)?(o.stopped=!0,r.push("\u672C\u5730\u4E3E\u624B\u672A\u542F\u7528\u3001\u4FA7\u522B\u4E0D\u660E\u786E\u6216\u539F\u9AA8\u9ABC\u94FE\u7F3A\u5931"),o):(o.duration=3600,o.fadeIn=0,o.fadeOut=0,o.semanticStatus="experimental",o.confidence=.6,o.owns=["motion",n.target==="left"?"armL":"armR"],o.tracks.push({ch:"pose",name:"snowbreak-raise-hand",side:n.target}),o)}if(n.type==="close_eyes"){let l=FM(a);if(l.length)return s.push("param-set"),o.confidence=.6,o.tracks.push(...l),o.owns=l.map(u=>u.ch),n.speech&&n.speech.text&&o.tracks.push({ch:"speech",text:n.speech.text,startAt:n.speech.startAt||0}),o;r.push("\u6A21\u578B\u6CA1\u6709 eyeL/eyeR \u901A\u9053\uFF0Cclose_eyes \u65E0\u6CD5\u6267\u884C")}let c=NM(n,a);if(c){o.semanticStatus=c.tier,o.confidence=c.confidence,s.push("motion");let l=["motion"],u=a.parameterUsage&&a.parameterUsage.byGroup,h=u&&u[c.motion.group]&&u[c.motion.group][c.motion.index];Array.isArray(h)&&l.push(...h),o.tracks.push({ch:"motion",group:c.motion.group,index:c.motion.index,weight:1,fadeIn:o.fadeIn,fadeOut:o.fadeOut,matchedBy:c.matchedBy,semanticTier:c.tier}),o.owns=Array.from(new Set(l)),o.candidates=gg(n,a,c.motion)}else{let l=EM[n.type],u=a.poses||{};if(!!l&&(u[l]===!0||Array.isArray(u)&&u.includes(l)))s.push("pose"),o.confidence=.6,o.tracks.push({ch:"pose",name:l,weight:1,fadeIn:200,fadeOut:260}),o.owns=["pose","armL","armR"];else{let d=UM(n,a);if(d.length){if(s.push("param-track"),o.confidence=.45,n.type==="pet_head"){let f=DM(a,n.intensity);f.length&&o.tracks.push(...f)}o.tracks.push(...d),o.owns=o.tracks.filter(f=>f.id).map(f=>f.ch)}else{let f=xg(n,a);f?(s.push("expression"),o.confidence=.3,o.tracks.push({ch:"expression",name:f.name,index:f.index,weight:n.intensity,hold:o.duration}),o.owns=["expression"]):(s.push("speech-only"),o.confidence=.1)}}}if(n.emotion&&n.emotion.name&&!o.tracks.some(l=>l.ch==="expression")){let l=xg(n,a);l&&(o.tracks.push({ch:"expression",name:l.name,index:l.index,weight:Bc(Number(n.emotion.intensity)||.6,0,1),hold:Number(n.emotion.holdMs)||2200,blend:"additive"}),o.owns.includes("expression")||o.owns.push("expression"))}return n.speech&&n.speech.text&&o.tracks.push({ch:"speech",text:n.speech.text,startAt:n.speech.startAt||0}),o.tracks.length||r.push("\u8BE5\u80FD\u529B\u4E0B\u6CA1\u6709\u4EFB\u4F55\u53EF\u7528\u8868\u73B0\uFF08\u53EA\u5269\u6587\u672C\uFF09"),o.candidates.length&&r.push("\u5B58\u5728 "+o.candidates.length+" \u4E2A\u672A\u786E\u8BA4\u8BED\u4E49\u7684\u52A8\u4F5C\u7EC4\uFF0C\u672A\u81EA\u52A8\u6267\u884C"),o}var kc=(i,e,t)=>Math.max(e,Math.min(t,i));function OM(i){return i*i*(3-2*i)}function BM(i,e){if(!Array.isArray(i)||!i.length)return 0;if(e<=i[0][0])return i[0][1];for(let t=1;t<i.length;t++){let[n,r]=i[t];if(e<=n){let[s,a]=i[t-1],o=n===s?0:(e-s)/(n-s);return a+(r-a)*OM(kc(o,0,1))}}return i[i.length-1][1]}function _g(i={}){let e=typeof i.now=="function"?i.now:()=>typeof performance<"u"?performance.now():Date.now(),t=i.handlers||{},n=Number.isFinite(i.maxQueue)?i.maxQueue:2,r=[],s=[],a=[],o={t:0,channels:{},actions:[],finished:[]};function c(M,y,S){a.push({at:e(),kind:M,planId:y.planId,type:y.action.type,...S||{}}),a.length>40&&a.shift()}function l(M,y,...S){if(typeof y=="function")try{y(...S)}catch{}}function u(M,y){let S={plan:M,t0:y,done:!1};r.push(S),c("start",M);for(let _ of M.tracks)_.ch==="motion"?l("motion",t.onMotion,_.group,_.index,M):_.ch==="pose"?l("pose",t.onPose,_.name,M):_.ch==="expression"?l("expression",t.onExpression,_,M):_.ch==="speech"&&l("speech",t.onSpeech,_.text,M);return S}function h(M,y,S){if(M.done)return;M.done=!0;let _=r.indexOf(M);_>=0&&r.splice(_,1),c("end",M.plan,{reason:S}),l("end",t.onEnd,M.plan,S)}function d(M,y,S){let _=e(),T=S||mo(M,y);if(!T||T.stopped||!T.tracks.length)return{accepted:!1,reason:"no-usable-plan",planId:T&&T.planId};let x=Number.isFinite(T.action.priority)?T.action.priority:50,E=r[0];if(E){let R=Number.isFinite(E.plan.action.priority)?E.plan.action.priority:50;if(x<R)return s.length>=n&&s.shift(),s.push({plan:T,at:_}),c("queued",T,{behind:E.plan.planId}),{accepted:!0,queued:!0,planId:T.planId};h(E,_,"preempted")}return u(T,_),{accepted:!0,queued:!1,planId:T.planId,plan:T}}function f(M,y){let S=Math.max(1,M.duration),_=Math.max(0,Math.min(M.fadeIn||0,S*.5)),T=Math.max(0,Math.min(M.fadeOut||0,S*.5)),x=y*S,E=S-T,R=1;return _>0&&x<_&&(R=x/_),T>0&&x>E&&(R=Math.min(R,(S-x)/T)),kc(R,0,1)}function g(M,y,S,_){for(let T of y.tracks){if(!T.curve||!T.id)continue;let E=BM(T.curve,S)*(T.weight===void 0?1:T.weight)*_,R=M[T.id];T.blend==="set"?(!R||_>=R.weight)&&(M[T.id]={id:T.id,value:E,blend:"set",weight:_,ch:T.ch}):R&&R.blend==="set"?R.value+=E:M[T.id]={id:T.id,value:(R?R.value:0)+E,blend:"add",weight:Math.max(R?R.weight:0,_),ch:T.ch}}}function v(M){let y=e(),S={t:y,channels:{},actions:[],finished:[]};for(let _ of r.slice()){let T=kc((y-_.t0)/Math.max(1,_.plan.duration),0,1),x=f(_.plan,T);x>0&&g(S.channels,_.plan,T,x),S.actions.push({planId:_.plan.planId,type:_.plan.action.type,progress:T,weight:x}),T>=1&&(S.finished.push(_.plan.planId),h(_,y,"done"))}if(!r.length&&s.length){let _=s.shift();u(_.plan,y),c("dequeued",_.plan)}return o=S,S}function m(M,y){let S=r.find(_=>_.plan.planId===M);return S?(h(S,e(),y||"interrupt"),!0):!1}function p(M){for(let y of r.slice())h(y,e(),M||"clear");s.length=0}function b(){return{active:r.map(M=>({planId:M.plan.planId,type:M.plan.action.type,progress:kc((e()-M.t0)/Math.max(1,M.plan.duration),0,1)})),queue:s.map(M=>({planId:M.plan.planId,type:M.plan.action.type})),lastFrame:{channels:Object.keys(o.channels).length,actions:o.actions.length},log:a.slice(-10)}}return{dispatch:d,tick:v,interrupt:m,clear:p,snapshot:b,get frame(){return o},get activeCount(){return r.length},get queuedCount(){return s.length}}}var kM={invite_pet:"pet_head",pet:"pet_head",hips:"hands_on_hips",look_media:"look_at",close_eyes:"close_eyes",smile:"smile",nod:"nod",shake:"shake",tilt:"tilt",hug:"hug",wave:"wave",stretch:"stretch",laugh:"laugh",shy:"shy",think:"think",lean_in:"lean_in",lean_back:"lean_back"};function Fd(i,e={}){let t=kM[i]||i;return Dd({type:t,...e})}function vg(i,{now:e=()=>performance.now(),audio:t=null,audioForSample:n=null,beforeVoice:r=()=>{},onVoiceBusy:s=()=>{},onReactionEvent:a=()=>{}}={}){if(!Number.isFinite(i.duration)||i.duration<=0)throw new Error("Sample clip unavailable");let o=null,c=null,l=null,u=0,h="stopped",d=0,f=!1,g=!1,v=null,m=null,p=null,b=i.touchBindings?.()||[],M=()=>t?Math.max(i.duration,t.duration):i.duration;if(!Number.isFinite(M())||M()<=0)throw new Error("Audio metadata unavailable");let y=()=>f?t.ended?t.duration>=i.duration?M()*1e3:(v||(v={at:e(),time:t.duration*1e3}),Math.min(M()*1e3,v.time+Math.max(0,e()-v.at))):t.currentTime*1e3:e(),S={schema:"character-capability/1",ok:!0,kind:"snowbreak",channels:{},motions:[],expressions:[],localActions:{raise_hand:{enabled:!1,experimental:!0,sides:["left","right"].filter(G=>(G==="left"?i.leftArmPreview:i.armPreview)?.snapshot().available)}}},_=i.sampleOptions?.()||[],T=_.find(G=>G.persistentState)?.id||null;S.localActions.surface_reaction={enabled:b.length>0,bindings:Object.fromEntries(b.map(G=>{let ue=_.find(Z=>Z.id===G.sampleId),z=n?.(G.sampleId);return[G.region,{sampleId:G.sampleId,animationDuration:(ue?.duration||0)*1e3,voiceDuration:(z?.duration||0)*1e3,nativeTriggerVerified:!1}]}))};function x(G,ue,z="",Z=!1){p={schema:"local-surface-reaction/1",id:ue.id,kind:G,sampleId:ue.sampleId,region:ue.touch.region,touch:ue.touch,withOriginalVoice:ue.withVoice,recovered:Z,reason:z,source:"local-confirmed-surface",nativeTriggerVerified:!1};try{a(p)}catch{}}let E=_g({now:y,handlers:{onMotion:G=>h=G==="local-arm-preview"?"local-arm-preview":G==="standby-D"||G==="standby-local"?"standby-preview":"playing",onPose:(G,ue)=>{if(G!=="snowbreak-raise-hand")return;let z=ue.action.target==="left"?i.leftArmPreview:i.armPreview;try{i.seek(0),z.begin(),o=z,h="local-arm-preview"}catch{z?.restore(),h="arm-failed"}},onEnd:(G,ue)=>{if(d++,G.action.type==="surface_reaction"&&m?.id===G.planId){let z=m;if(m=null,f&&(t.pause(),ue!=="done"&&(t.currentTime=0),f=!1,v=null,s(!1)),ue==="done"){let Z=!1;try{Z=!!U().accepted&&h==="standby-preview"}catch{E.clear("restore-failed"),h="restore-failed"}x(Z?"completed":"failed",z,Z?"local-standby-restored":"local-standby-failed",Z)}else x(ue.startsWith("audio-")?"failed":"cancelled",z,ue);return}if(G.action.type==="snowbreak_standby"&&ue==="done"){U();return}if(G.action.type==="snowbreak_arm_preview"||G.action.type==="raise_hand"){o?.restore(),o=null,h="stopped",i.seek(0),ue==="done"&&i.startAsStandby&&U();return}if(f&&(t.pause(),ue!=="done"&&(t.currentTime=0),f=!1,v=null,s(!1)),ue==="done"&&l){let z=l;l=null,F(z.id,z.time);return}h=ue==="done"?"sample-ended":"stopped",i.seek(ue==="done"?i.duration:0),ue==="done"&&(G.action.type==="snowbreak_standby"||g)&&U()}}});function R(){if(h==="standby-preview"&&B(),E.activeCount)return{accepted:!1,reason:"sample-busy"};let G={type:"snowbreak_sample",source:"manual-preview",priority:80};return E.dispatch(G,S,{schema:"action-plan/1",planId:"snowbreak-sample-"+ ++u,action:G,duration:(f?M():i.duration)*1e3,fadeIn:0,fadeOut:0,tracks:[{ch:"motion",group:"sample-body-face",index:0}]})}function F(G,ue=0){return _.find(z=>z.id===G)?.persistentState&&(T=G),B(),i.selectSample(G),c={id:G,time:ue},h="scene-preview",i.seek(Math.min(ue,i.duration)),{accepted:!0}}async function L(G,{withVoice:ue=!0}={}){let z=c||l;if(!z)return{accepted:!1};B(),i.selectSample(z.id),i.seek(z.time%i.duration),i.selectSample(G),de(n?.(G));let Z=i.sampleOptions?.().find(be=>be.id===G)?.afterScene;return l=Z?{id:Z,time:0}:z,g=!1,ue&&t?k():R()}function O(G){if(c&&h==="scene-preview")return c.time+=Math.max(0,Math.min(100,G))/1e3,i.seek(c.id==="show_03"||i.sampleOptions?.().find(Z=>Z.id===c.id)?.endPolicy==="hold"?Math.min(c.time,i.duration):c.time%i.duration),{actions:[]};let ue=f?y()/1e3:null,z=E.tick(G);if(h==="arm-failed")return B(),h="arm-failed",z;if(z.actions.length){let Z=z.actions[0];if(Z.type==="snowbreak_arm_preview"||Z.type==="raise_hand"){if(h==="local-arm-preview")try{o.apply(Z.progress)}catch{B(),h="arm-failed"}return z}Z.type==="snowbreak_standby"&&h==="standby-preview"?i.seekStandby(Z.progress*i.standbyDuration):h!=="standby-preview"&&i.seek(ue===null?Z.progress*i.duration:Math.min(i.duration,ue))}return z}function U(){if(T)return F(T);if(!(i.standbyDuration>0))return{accepted:!1,reason:"standby-unavailable"};E.clear("standby-switch");let G={type:"snowbreak_standby",source:"manual-preview",priority:10};return i.seekStandby(0),E.dispatch(G,S,{schema:"action-plan/1",planId:"snowbreak-standby-"+ ++u,action:G,duration:i.standbyDuration*1e3,tracks:[{ch:"motion",group:i.startAsStandby?"standby-local":"standby-D",index:0}]})}function B(G="sample-stop"){c=null,l=null,o?.restore(),o=null,d++,E.clear(G),t&&(t.pause(),t.currentTime=0),f=!1,v=null,s(!1),i.startAsStandby?i.seekStandby(0):i.seek(0),h="stopped"}function C(G="right"){if(!["left","right"].includes(G))return{accepted:!1,reason:"invalid-arm-side"};let ue=G==="left"?i.leftArmPreview:i.armPreview;if(!ue?.snapshot().available)return{accepted:!1,reason:"arm-chain-unavailable"};if(h==="standby-preview"&&B(),E.activeCount)return{accepted:!1,reason:"sample-busy"};i.seek(0);try{ue.begin(),o=ue}catch{return ue.restore(),o=null,{accepted:!1,reason:"arm-geometry-unavailable"}}let z={type:"snowbreak_arm_preview",side:G,source:"manual-preview",priority:80};return E.dispatch(z,S,{schema:"action-plan/1",planId:"snowbreak-arm-"+ ++u,action:z,duration:3600,tracks:[{ch:"motion",group:"local-arm-preview",index:0}]})}function N(G){S.localActions.raise_hand.enabled=!!G,!G&&o&&B()}function Y(G,ue={}){let z=Fd(G,ue);if(z.type==="surface_reaction")return{accepted:!1,reason:"surface-event-required"};let Z=mo(z,S);if(Z.stopped||!Z.tracks.length)return{accepted:!1,reason:"unsupported-local-action",plan:Z};if(h==="standby-preview"&&B(),E.activeCount)return{accepted:!1,reason:"sample-busy",plan:Z};let be=E.dispatch(z,S,Z);return h==="arm-failed"?(B(),h="arm-failed",{accepted:!1,reason:"arm-geometry-unavailable",plan:Z}):be}async function P(G,{withVoice:ue=!0}={}){if(!b.length)return{accepted:!1,handled:!1,reason:"surface-binding-unavailable"};if(E.activeCount&&h!=="standby-preview")return{accepted:!1,handled:!0,reason:"sample-busy"};let z=dg(G,b);if(!z)return{accepted:!1,handled:!1,reason:"unmapped-confirmed-surface"};if(!Number.isInteger(G.frequency)||G.frequency<1||G.frequency>=4)return{accepted:!1,handled:!0,reason:"touch-frequency"};let Z=n?.(z.sampleId)||null;if(ue&&!Z)return{accepted:!1,handled:!1,reason:"voice-unavailable"};let be=Fd("surface_reaction",{target:z.region,source:"confirmed-surface-touch",priority:80,withOriginalVoice:!!ue}),Pe=mo(be,S,{planId:"surface-reaction-"+ ++u});if(Pe.stopped||!Pe.tracks.length)return{accepted:!1,handled:!1,reason:"unsupported-surface-reaction"};B();try{i.selectSample(z.sampleId),de(Z)}catch{try{U()}catch{}return{accepted:!1,handled:!1,reason:"sample-selection-failed"}}let ye={id:Pe.planId,sampleId:z.sampleId,touch:G,withVoice:!!ue},He=++d;m=ye,v=null,f=!!ue,ue&&(r(),t.currentTime=0,s(!0));let ut=E.dispatch(be,S,Pe);if(!ut.accepted)return m=null,f=!1,s(!1),{...ut,handled:!1};if(x("started",ye),!ue)return{...ut,handled:!0};try{return await t.play(),He!==d?{accepted:!1,handled:!0,reason:"superseded"}:{...ut,handled:!0}}catch{return He===d&&(B("audio-play-failed"),h="audio-failed"),{accepted:!1,handled:!0,reason:"audio-play-failed"}}}function V(G){if(t&&!n||!i.selectSample)return{accepted:!1,reason:"sample-selection-unavailable"};B();try{let ue=i.selectSample(G);return n&&de(n(G)),i.startAsStandby&&U(),{accepted:!0,...ue}}catch{return{accepted:!1,reason:"unknown-sample"}}}async function k(){if(!t)return{accepted:!1,reason:"voice-unavailable"};if(h==="standby-preview"&&B(),E.activeCount||f)return{accepted:!1,reason:"sample-busy"};let G=++d;r(),t.currentTime=0,v=null,f=!0,s(!0);let ue=R();try{return await t.play(),G!==d?{accepted:!1,reason:"superseded"}:ue}catch{return G===d&&(B("audio-play-failed"),h="audio-failed"),{accepted:!1,reason:"audio-play-failed"}}}let ie=()=>{f&&O(0)},ce=()=>{f&&(B("audio-error"),h="audio-failed")};function de(G){if(G&&(!Number.isFinite(G.duration)||G.duration<=0))throw new Error("Audio metadata unavailable");t?.removeEventListener("ended",ie),t?.removeEventListener("error",ce),t=G||null,v=null,t?.addEventListener("ended",ie),t?.addEventListener("error",ce)}return de(t),{bus:E,capability:S,enterScene:F,playSceneReaction:L,dispatchSurfaceTouch:P,selectSample:V,setLocalActionsEnabled:N,dispatchSemantic:Y,playArmPreview:C,playSample:R,playWithVoice:k,tick:O,stop:B,enterStandby:U,setStandbyAfterSample:G=>g=!!G,snapshot:()=>({sceneId:c?.id||l?.id||null,sceneTime:c?.time||0,localReaction:p?{...p,touch:void 0}:null,sampleDuration:i.duration,status:h,active:E.activeCount,voiceMode:f,standbyAfterSample:g,audioTime:t?.currentTime||0,audioDuration:t?.duration||0,audioTail:!!v,originalInteractionVerified:!1})}}async function bg(i){if(i?.kind!=="audio")throw new Error("Missing original voice");let e=URL.createObjectURL(new Blob([i.bytes],{type:"audio/wav"})),t=new Audio;t.preload="auto";try{if(await new Promise((n,r)=>{let s=setTimeout(()=>{a(),r(new Error("Voice metadata timeout"))},1e4),a=()=>{clearTimeout(s),t.removeEventListener("loadedmetadata",o),t.removeEventListener("error",c)},o=()=>{a(),n()},c=()=>{a(),r(new Error("Voice decode failed"))};t.addEventListener("loadedmetadata",o),t.addEventListener("error",c),t.src=e,t.load()}),!Number.isFinite(t.duration)||t.duration<=0)throw new Error("Invalid voice duration");return{audio:t,dispose(){t.pause(),t.removeAttribute("src"),t.load(),URL.revokeObjectURL(e)}}}catch(n){throw t.removeAttribute("src"),t.load(),URL.revokeObjectURL(e),n}}async function Mg(i){let e=i.getAsset("voiceCatalog")?.data,t=i.getAsset("sampleCatalog")?.data;if(e?.schema==="snowbreak-voice-catalog/2")return zM(i,e,t);if(e?.schema!=="snowbreak-voice-catalog/1"||e.characterId!==i.current.characterId||e.originalSyncVerified!==!1||!Array.isArray(e.samples)||!e.samples.length||e.samples.length>24||!["snowbreak-sample-catalog/1","snowbreak-sample-catalog/2"].includes(t?.schema)||e.defaultId!==t.defaultId||!/^[a-f0-9]{64}$/.test(e.sourceTableSha256)||e.sourceTableSha256!==t.sourceTableSha256)throw new Error("Invalid voice catalog");let n=new Set,r=[];for(let c of e.samples){let l=t.samples.find(h=>h.id===c.id),u=i.getAsset(c.assetRole);if(n.has(c.id)||!l||l.sourceShowElementId!==c.sourceShowElementId||u?.kind!=="audio"||c.language!=="Chinese"||c.originalSyncVerified!==!1||!Number.isInteger(c.eventId)||c.eventId<=0||!Number.isInteger(c.voiceCharacterId)||c.voiceCharacterId<=0||typeof c.voiceId!="string"||c.voiceId.length>64)throw new Error("Voice sample identity mismatch");n.add(c.id),r.push({id:c.id,asset:u})}if(e.events!==void 0){if(!Array.isArray(e.events)||e.events.length>24)throw new Error("Invalid interaction voice events");for(let c of e.events){let l=i.getAsset(c.assetRole);if(n.has(c.id)||l?.kind!=="audio"||!Number.isInteger(c.eventId)||c.eventId<=0||c.language!=="Chinese")throw new Error("Invalid interaction voice");n.add(c.id),r.push({id:c.id,asset:l})}}if(!n.has(e.defaultId))throw new Error("Missing default voice");let s=await Promise.allSettled(r.map(c=>bg(c.asset))),a=new Map,o=[];for(let c=0;c<s.length;c++){let l=s[c];l.status==="fulfilled"?a.set(r[c].id,l.value):o.push(r[c].id)}return{get audio(){return a.get(e.defaultId)?.audio||null},getAudio:c=>a.get(c)?.audio||null,failures:o,snapshot:()=>({available:[...a.keys()],failures:[...o],originalSyncVerified:!1}),dispose(){for(let c of a.values())c.dispose();a.clear()}}}async function zM(i,e,t){if(e.characterId!==i.current.characterId||e.originalSyncVerified!==!1||!Number.isInteger(e.sourceSkinId)||e.sourceSkinId<=0||!Array.isArray(e.samples)||e.samples.length>64||!["snowbreak-sample-catalog/1","snowbreak-sample-catalog/2"].includes(t?.schema)||e.defaultId!==t.defaultId||!/^[a-f0-9]{64}$/.test(e.sourceTableSha256)||e.sourceTableSha256!==t.sourceTableSha256||!Array.isArray(e.events)||e.events.length>64)throw new Error("Invalid bilingual voice catalog");let n=new Map,r=new Set,s=new Map,a=new Map,o=[];for(let[g,v]of[[e.samples,!0],[e.events,!1]])for(let m of g){let p=t.samples.find(_=>_.id===m.id),b=i.getAsset(m.assetRole),M=i.current.resources.find(_=>_.role===m.assetRole);if(typeof m.id!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(m.id)||b?.kind!=="audio"||!M||!["Chinese","Japanese"].includes(m.language)||m.sourceSkinId!==e.sourceSkinId||m.originalSyncVerified!==!1||!Number.isInteger(m.eventId)||m.eventId<=0||m.eventId>4294967295||typeof m.voiceId!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(m.voiceId)||!Number.isFinite(m.weight)||m.weight<=0||m.weight>1e6||v&&(!p||p.sourceShowElementId!==void 0&&(!Number.isInteger(m.sourceShowElementId)||m.sourceShowElementId<=0||p.sourceShowElementId!==m.sourceShowElementId)))throw new Error("Bilingual voice identity mismatch");let y=m.language+":"+m.id+":"+m.eventId;if(r.has(y))throw new Error("Duplicate bilingual voice choice");r.add(y);let S=m.language+":"+m.id;n.has(S)||n.set(S,[]),n.get(S).push({hash:M.assetId,weight:m.weight,eventId:m.eventId}),s.set(M.assetId,b)}if(!r.size)throw new Error("Empty bilingual voice catalog");let c=[...s],l=0;await Promise.all(Array.from({length:Math.min(4,c.length)},async()=>{for(;l<c.length;){let[g,v]=c[l++];try{a.set(g,await bg(v))}catch{o.push(g)}}}));let u="Chinese",h=!1;function d(){for(let g of a.values())g.audio.pause(),g.audio.currentTime=0}function f(g){if(h)return null;let v=(n.get(u+":"+g)||[]).filter(b=>a.has(b.hash)),m=v.reduce((b,M)=>b+M.weight,0);if(!v.length||!Number.isFinite(m)||m<=0)return null;let p=Math.random()*m;for(let b of v)if(p-=b.weight,p<0)return a.get(b.hash).audio;return a.get(v.at(-1).hash).audio}return{get audio(){return f(e.defaultId)},getAudio:f,stop:d,failures:o,setLanguage(g){if(!["Chinese","Japanese"].includes(g))throw new Error("Unsupported original voice language");u!==g&&(d(),u=g)},snapshot:()=>({language:u,available:[...n].filter(([g,v])=>g.startsWith(u+":")&&v.some(m=>a.has(m.hash))).map(([g])=>g.slice(u.length+1)),failures:[...o],originalSyncVerified:!1}),dispose(){h=!0;for(let g of a.values())g.dispose();a.clear()}}}var Sg=(i,e)=>JSON.stringify(i)===JSON.stringify(e);function wg(i={},e=3e4){let t=new Map,n=[],r=[],s=null;function a(f,g){let v=/^(surface_\d+):(\d+)$/.exec(f);return!!v&&!!Qr({mesh:v[1],triangle:Number(v[2]),alphaVerified:!0},{[f]:g})}for(let[f,g]of Object.entries(i||{})){if(t.size>=e)break;a(f,g)&&t.set(f,typeof g=="object"?Object.freeze({...g}):g)}function o(f,g){g===void 0?t.delete(f):t.set(f,g)}function c(){if(s)throw new Error("\u5DF2\u6709\u6807\u6CE8\u64CD\u4F5C\u672A\u7ED3\u675F");s=new Map}function l(f,g){if(!s)throw new Error("\u6807\u6CE8\u64CD\u4F5C\u5C1A\u672A\u5F00\u59CB");if(g!==void 0&&!a(f,g))throw new Error("\u65E0\u6548\u8868\u9762\u6807\u7B7E");if(g!==void 0&&!t.has(f)&&t.size>=e)throw new Error("\u6807\u6CE8\u6570\u91CF\u8FBE\u5230\u4E0A\u9650");let v=t.get(f);if(Sg(v,g))return!1;g&&typeof g=="object"&&(g=Object.freeze({...g})),s.has(f)?s.get(f).after=g:s.set(f,{key:f,before:v,after:g});let m=s.get(f);return Sg(m.before,m.after)&&s.delete(f),o(f,g),!0}function u(){if(!s)return!1;let f=[...s.values()];return s=null,f.length?(n.push(f),n.length>30&&n.shift(),r.length=0,!0):!1}function h(){if(s){for(let f of s.values())o(f.key,f.before);s=null}}function d(f,g,v){if(s)throw new Error("\u8BF7\u5148\u7ED3\u675F\u5F53\u524D\u6807\u6CE8");let m=f.pop();if(!m)return!1;for(let p of m)o(p.key,p[v]);return g.push(m),!0}return{begin:c,set:l,commit:u,cancel:h,undo:()=>d(n,r,"before"),redo:()=>d(r,n,"after"),get:f=>t.get(f),has:f=>t.has(f),snapshot:()=>Object.fromEntries(t),state:()=>({count:t.size,undo:n.length,redo:r.length,editing:!!s})}}function Eg(i,e,t,{load:n,save:r,tracker:s,onEvent:a,onInteracting:o,enabled:c}){let l={};try{l=n()}catch{}let u=wg(l),h=document.createElement("h3");h.textContent="\u7CBE\u7EC6\u89E6\u78B0\u8868\u9762\u6807\u6CE8",t.appendChild(h);let d=document.createElement("label"),f=document.createElement("input");f.type="checkbox",f.id="snowSurfaceEdit",d.append(f,document.createTextNode("\u6807\u6CE8\u6A21\u5F0F\uFF1A\u70B9\u6309\u6216\u62D6\u8FC7\u6A21\u578B\u8868\u9762\u5199\u5165\u90E8\u4F4D")),t.appendChild(d);let g=document.createElement("select");g.id="snowSurfaceRegion";for(let[k,ie]of Object.entries(ar))g.add(new Option(ie,k));g.add(new Option("\u64E6\u9664\u6807\u6CE8","")),t.appendChild(g);let v=document.createElement("label"),m=document.createElement("input");m.type="checkbox",m.id="snowSurfaceShow",v.append(m,document.createTextNode("\u663E\u793A\u5DF2\u6807\u6CE8\u8868\u9762\u989C\u8272\uFF08\u4EC5\u672C\u5730\u7F16\u8F91\u9884\u89C8\uFF09")),t.appendChild(v);let p=document.createElement("div");for(let[k,ie]of Object.entries(ar)){let ce=document.createElement("span");ce.textContent="\u25A0 "+ie+" ",ce.style.color="#"+Nd[k].toString(16).padStart(6,"0"),p.appendChild(ce)}t.appendChild(p);let b=document.createElement("button"),M=document.createElement("button");b.id="snowSurfaceUndo",M.id="snowSurfaceRedo",b.textContent="\u64A4\u9500\u6807\u6CE8",M.textContent="\u91CD\u505A\u6807\u6CE8",t.append(b,M);let y=document.createElement("p");y.id="snowSurfaceOverlayInfo",t.appendChild(y);let S=document.createElement("button");S.id="snowSurfaceReset",S.textContent="\u91CD\u65B0\u81EA\u52A8\u8BC6\u522B\u90E8\u4F4D\uFF08\u53EF\u64A4\u9500\uFF09",t.append(S);let _=document.createElement("p");_.id="snowSurfaceStatus",_.textContent="\u989C\u8272\u53EA\u8868\u793A\u5DF2\u786E\u8BA4\u6807\u7B7E\uFF0C\u4E0D\u4EE3\u8868\u81EA\u52A8\u8BC6\u522B\u6B63\u786E\uFF1B\u672A\u6807\u6CE8\u8868\u9762\u6309\u7ED1\u5B9A\u59FF\u6001\u5206\u533A\u53CA\u8499\u76AE\u6743\u91CD\u8BC6\u522B\uFF0C\u4E0D\u786E\u5B9A\u65F6\u4FDD\u6301\u672A\u77E5\u3002",t.appendChild(_);let T=null,x=0,E=!1,R=k=>{let ie=po(k);return Qr(k,ie?{[ie]:u.get(ie)}:{})};function F(){if(E)return;let k=u.state();b.disabled=!k.undo,M.disabled=!k.redo;let ie=i.setSurfaceLabels?.(u.snapshot(),m.checked);y.textContent=m.checked?`\u5DF2\u663E\u793A ${ie?.triangles||0} \u4E2A\u6807\u7B7E\u4E09\u89D2\u5F62${ie?.truncated?"\uFF08\u663E\u793A\u4E0A\u96505000\uFF0C\u5176\u4F59\u6807\u7B7E\u4ECD\u4FDD\u7559\uFF09":""}\uFF1B\u989C\u8272\u4E0D\u662F\u81EA\u52A8\u8BC6\u522B\u51C6\u786E\u7387\u3002`:"\u663E\u793A\u989C\u8272\u9ED8\u8BA4\u5173\u95ED\uFF1B\u64A4\u9500\u5386\u53F2\u4EC5\u4FDD\u7559\u672C\u6B21\u9875\u9762\u6700\u8FD130\u6B21\u64CD\u4F5C\u3002"}function L(){x||(x=requestAnimationFrame(()=>{x=0,F()}))}function O(){r(u.snapshot()),F()}function U(){if(!T)return;T.mode==="paint"?u.cancel():T.known&&o?.(!1),s.cancel();let k=T.id;T=null,e.hasPointerCapture(k)&&e.releasePointerCapture(k),F()}f.onchange=()=>{U(),f.checked&&(m.checked=!0),F()},g.onchange=U,m.onchange=F,b.onclick=()=>{U(),u.undo()&&(O(),_.textContent="\u5DF2\u64A4\u9500\u4E00\u6B21\u6807\u6CE8\u64CD\u4F5C\u3002")},M.onclick=()=>{U(),u.redo()&&(O(),_.textContent="\u5DF2\u91CD\u505A\u4E00\u6B21\u6807\u6CE8\u64CD\u4F5C\u3002")},S.onclick=()=>{U(),u.begin();for(let k of Object.keys(u.snapshot()))u.set(k,void 0);u.commit()&&O(),_.textContent="\u5DF2\u79FB\u9664\u5F53\u524D\u6A21\u578B\u7684\u65E7\u6807\u6CE8\uFF0C\u6539\u7528\u7ED1\u5B9A\u59FF\u6001\u5206\u533A\uFF1B\u53EF\u64A4\u9500\u3002"};function B(k){let ie=po(k);!ie||!k.alphaVerified||(u.set(ie,T.region||void 0),L(),_.textContent=`\u5F53\u524D\u5171 ${u.state().count} \u4E2A\u8868\u9762\u4E09\u89D2\u5F62\uFF1B${ar[T.region]||"\u64E6\u9664"}\uFF0C\u677E\u624B\u4FDD\u5B58\u3002`)}function C(k){if(T||e.dataset.snowbreakFrameEdit==="true"||!f.checked&&!c())return;k.stopPropagation();let ie=i.pickSurface(k.clientX,k.clientY);T={id:k.pointerId,mode:f.checked?"paint":"touch",region:g.value};try{e.setPointerCapture(k.pointerId)}catch{}if(T.mode==="paint"){u.begin();try{B(ie)}catch(ce){_.textContent=ce.message}}else{let ce=R(ie);i.senseTouch?.(ie,ce),ce?(s.begin({pointerId:k.pointerId,x:k.clientX,y:k.clientY,region:ce,source:"skinned-surface"}),T.known=!0,T.hit=ie,o?.(!0)):ie?.alphaVerified?(s.begin({pointerId:k.pointerId,x:k.clientX,y:k.clientY,region:{id:"body",label:"\u8EAB\u4F53\uFF08\u5177\u4F53\u90E8\u4F4D\u672A\u786E\u8BA4\uFF09",confidence:0,source:"unknown-skinned-triangle"},source:"skinned-surface"}),T.known=!0,T.hit=ie,o?.(!0)):_.textContent="\u80CC\u666F\uFF1A\u672A\u547D\u4E2D\u89D2\u8272\u3002"}}function N(k){if(T?.id===k.pointerId){if(e.dataset.snowbreakFrameEdit==="true"){U();return}if(k.stopPropagation(),T.mode==="paint")try{B(i.pickSurface(k.clientX,k.clientY))}catch(ie){_.textContent=ie.message}else T.known&&s.move({pointerId:k.pointerId,x:k.clientX,y:k.clientY})}}function Y(k){if(T?.id!==k.pointerId)return;k.stopPropagation();let ie=T;if(T=null,ie.mode==="paint")u.commit()&&O(),_.textContent=`\u5DF2\u4FDD\u5B58 ${u.state().count} \u4E2A\u8868\u9762\u4E09\u89D2\u5F62\uFF1B\u53EF\u64A4\u9500\u672C\u6B21\u7B14\u5212\u3002`;else if(ie.known&&c()){o?.(!1);let ce=s.finish({pointerId:k.pointerId,x:k.clientX,y:k.clientY});ce&&(ce.surface=ie.hit,_.textContent="\u547D\u4E2D\u5DF2\u786E\u8BA4\u90E8\u4F4D\uFF1A"+ce.regionLabel,a(ce))}else ie.known&&o?.(!1),s.cancel();e.hasPointerCapture(k.pointerId)&&e.releasePointerCapture(k.pointerId)}function P(k){T?.id===k.pointerId&&U()}for(let[k,ie]of[["pointerdown",C],["pointermove",N],["pointerup",Y],["pointercancel",P],["lostpointercapture",P]])e.addEventListener(k,ie);function V(k){if(!Array.isArray(k)||k.length>80)throw new Error("\u5019\u9009\u6570\u91CF\u65E0\u6548");U(),u.begin();let ie=0;try{for(let ce of k){let de=po(ce.hit);if(!de||!ce.hit.alphaVerified||u.has(de)||u.state().count>=3e4)continue;let G={id:ce.id,source:"vision-reviewed",confidence:ce.confidence,model:String(ce.model||"").slice(0,128),visible:!0};Qr(ce.hit,{[de]:G})&&(u.set(de,G),ie++)}u.commit()&&O()}catch(ce){throw u.cancel(),F(),ce}return _.textContent=`\u5DF2\u91C7\u7528 ${ie} \u4E2A\u7ECF\u786E\u8BA4\u7684\u89C6\u89C9\u5019\u9009\uFF1B\u4FDD\u7559\u6240\u6709\u5DF2\u6709\u6807\u6CE8\uFF0C\u53EF\u6574\u6279\u64A4\u9500\u3002`,ie}return F(),{applyReviewed:V,classify:R,state:u.state,dispose(){U(),E=!0,x&&cancelAnimationFrame(x);for(let[k,ie]of[["pointerdown",C],["pointermove",N],["pointerup",Y],["pointercancel",P],["lostpointercapture",P]])e.removeEventListener(k,ie)}}}var Lt=(i,e,t,n,r,s,a=!1)=>({id:i,label:e,group:t,side:n,priority:r,rect:s,sensitive:a}),Ag=[Lt("head_top","\u5934\u9876","head","",58,[.3,0,.4,.06]),Lt("hair","\u5934\u53D1","head","",40,[.22,.015,.56,.1]),Lt("forehead","\u989D\u5934","face","",64,[.3,.08,.4,.06]),Lt("eyes","\u773C\u775B","face","",76,[.28,.15,.44,.06],!0),Lt("left_cheek","\u5DE6\u8138\u988A","face","L",72,[.57,.175,.14,.065],!0),Lt("right_cheek","\u53F3\u8138\u988A","face","R",72,[.29,.175,.14,.065],!0),Lt("left_ear","\u5DE6\u8033","face","L",68,[.72,.165,.06,.07],!0),Lt("right_ear","\u53F3\u8033","face","R",68,[.22,.165,.06,.07],!0),Lt("mouth","\u5634\u90E8","face","",78,[.43,.235,.14,.05],!0),Lt("face","\u9762\u90E8\uFF08\u6574\u4F53\uFF09","face","",22,[.24,.07,.52,.22]),Lt("neck","\u8116\u9888","neck","",62,[.42,.285,.16,.055],!0),Lt("left_shoulder","\u5DE6\u80A9","arm","L",60,[.62,.315,.23,.065]),Lt("right_shoulder","\u53F3\u80A9","arm","R",60,[.15,.315,.23,.065]),Lt("chest","\u80F8\u524D","torso","",54,[.34,.35,.32,.12],!0),Lt("belly","\u8179\u90E8","torso","",52,[.37,.46,.26,.095],!0),Lt("waist","\u8170\u90E8","torso","",56,[.35,.545,.3,.065],!0),Lt("hips","\u81C0\u90E8","torso","",58,[.31,.6,.38,.09],!0),Lt("left_upper_arm","\u5DE6\u4E0A\u81C2","arm","L",66,[.755,.34,.125,.28]),Lt("right_upper_arm","\u53F3\u4E0A\u81C2","arm","R",66,[.12,.34,.125,.28]),Lt("left_hand","\u5DE6\u624B","arm","L",74,[.79,.61,.12,.095],!0),Lt("right_hand","\u53F3\u624B","arm","R",74,[.09,.61,.12,.095],!0),Lt("left_thigh","\u5DE6\u5927\u817F","leg","L",62,[.525,.675,.145,.135]),Lt("right_thigh","\u53F3\u5927\u817F","leg","R",62,[.33,.675,.145,.135]),Lt("left_knee","\u5DE6\u819D","leg","L",64,[.53,.8,.13,.055]),Lt("right_knee","\u53F3\u819D","leg","R",64,[.34,.8,.13,.055]),Lt("left_calf","\u5DE6\u5C0F\u817F","leg","L",62,[.535,.845,.115,.095]),Lt("right_calf","\u53F3\u5C0F\u817F","leg","R",62,[.35,.845,.115,.095]),Lt("left_foot","\u5DE6\u811A","foot","L",68,[.535,.93,.145,.07],!0),Lt("right_foot","\u53F3\u811A","foot","R",68,[.33,.93,.145,.07],!0)],Tg=Object.freeze(Object.fromEntries(Ag.map(i=>[i.id,Object.freeze({...i})]))),NT=Object.freeze(Ag.map(i=>i.id));function Rg(i){return Tg[i]&&Tg[i].label||String(i||"\u8EAB\u4F53")}var HM="body-touch/1",VM={tapMaxMs:340,doubleGapMs:320,longMinMs:520,strokeMinPx:42,strokeMinMs:110,moveTolerancePx:16,frequencyWindowMs:1600,maxPath:80};function Cg(i={}){let e=typeof i.now=="function"?i.now:()=>typeof performance<"u"?performance.now():Date.now(),t={...VM,...i},n=null,r=null,s=[],a=i.modelId||"",o=i.source||"screen";function c(p){a=String(p||"")}function l(p){o=String(p||"screen")}function u(p){return p?(n={pointerId:p.pointerId,x0:Number(p.x)||0,y0:Number(p.y)||0,x:Number(p.x)||0,y:Number(p.y)||0,t0:e(),path:[[Number(p.x)||0,Number(p.y)||0]],region:p.region||null,confidence:Number(p.confidence)||0,source:p.source||o},{...n}):null}function h(p){if(!n||!p)return null;let b=Number(p.x)||0,M=Number(p.y)||0;return n.x=b,n.y=M,n.path.length<t.maxPath&&n.path.push([b,M]),{x:b,y:M,moved:Math.hypot(b-n.x0,M-n.y0)}}function d(){let p=0;for(let b=1;b<n.path.length;b++)p+=Math.hypot(n.path[b][0]-n.path[b-1][0],n.path[b][1]-n.path[b-1][1]);return{length:p,points:n.path.length}}function f(p,b){if(!n)return null;p&&h(p);let M=e(),y=Math.max(0,M-n.t0),S=n.x-n.x0,_=n.y-n.y0,T=Math.hypot(S,_),x=d(),E=b||"";if(!E)if(y>=t.longMinMs&&T<=t.moveTolerancePx)E="long_press";else if(T>=t.strokeMinPx&&y>=t.strokeMinMs&&x.length>=t.strokeMinPx)E="stroke";else if(T<=t.moveTolerancePx&&y<=t.tapMaxMs){let U=n.region&&(n.region.id||n.region)||"body";r&&M-r.at<=t.doubleGapMs&&r.region===U?(E="double_tap",r=null):(E="tap",r={at:M,region:U})}else E="drag";let R=n.region||{id:"body",label:"\u8EAB\u4F53",confidence:0,source:"fallback"},F=typeof R=="string"?R:R.id||"body";s.push({at:M,region:F}),s=s.filter(U=>M-U.at<=t.frequencyWindowMs);let L=s.filter(U=>U.region===F).length,O={schema:HM,type:"body_touch",modelId:a,region:F,regionLabel:R.label||Rg(F),side:R.side||"",group:R.group||"",gesture:E,durationMs:Math.round(y),confidence:Number(R.confidence)||0,regionSource:R.source||"fallback",source:n.source||o,frequency:L,start:{x:+n.x0.toFixed(1),y:+n.y0.toFixed(1)},end:{x:+n.x.toFixed(1),y:+n.y.toFixed(1)},delta:{x:+S.toFixed(1),y:+_.toFixed(1)},distance:+T.toFixed(1),pathLength:+x.length.toFixed(1),at:Math.round(M)};return n=null,O}function g(){n=null}function v(){n=null,r=null,s=[]}function m(){return{active:!!n,region:n&&n.region&&(n.region.id||n.region)||null,lastTap:r,history:s.slice()}}return{begin:u,move:h,finish:f,cancel:g,reset:v,state:m,setModelId:c,setSource:l,config:t}}var go=Object.freeze({scale:1,x:0,y:0,yaw:0,pitch:0,roll:0,stretchX:1,stretchY:1}),Od=Object.freeze({...go,scale:3,x:-.12,y:-.02});function Bd(i){return i&&Object.keys(go).every(e=>Number.isFinite(i[e]))&&i.scale>=.3&&i.scale<=4&&Math.abs(i.x)<=1.5&&Math.abs(i.y)<=1.5&&Math.abs(i.yaw)<=180&&Math.abs(i.pitch)<=65&&Math.abs(i.roll)<=45&&i.stretchX>=.65&&i.stretchX<=1.5&&i.stretchY>=.65&&i.stretchY<=1.5}function kd(i,e,t,{onEditing:n=()=>{},initialFrame:r=Od,title:s="\u5C55\u793A\u7F16\u8F91",idPrefix:a="presentation",allowDepth:o=!1,allowStretch:c=!0,verticalSign:l=1,dragScale:u=()=>({x:1,y:1})}={}){let h;try{h=JSON.parse(localStorage.getItem(t))}catch{}i.setFrame(Bd(h)&&(!o||Number.isFinite(h.depth)&&Math.abs(h.depth)<=1.5)?h:Bd(r)?r:Od);let d=document.createElement("section");d.id=a+"Editor",d.hidden=!0,d.style.cssText="position:fixed;bottom:18%;left:4%;right:4%;max-height:28%;overflow:auto;background:#201e29f2;padding:12px;border:1px solid #777;border-radius:18px;z-index:8";let f=document.createElement("button");f.id=a==="presentation"?"finishPresentation":"finishModel",f.textContent="\u5B8C\u6210"+s+"\u8C03\u6574",f.hidden=!0,f.style.cssText="position:fixed;bottom:19%;left:10%;right:10%;z-index:7",document.body.append(d,f);let g=!1,v=null,m=0,p=null,b=null,M=new Map,y=new Map,S=document.createElement("select");S.id=a+"DragMode",S.add(new Option("\u5355\u6307\u79FB\u52A8 / \u53CC\u6307\u7F29\u653E","move")),S.add(new Option("\u5355\u6307\u81EA\u7531\u65CB\u8F6C / \u53CC\u6307\u7F29\u653E","rotate"));let _=document.createElement("div");_.textContent=s,d.append(_,S);let T=(P,V,k)=>{let ie=document.createElement("button");return ie.textContent=P,ie.id=V.replace("presentation",a),ie.onclick=k,d.append(ie),ie};function x(){localStorage.setItem(t,JSON.stringify(i.frameState()))}function E(){let P=i.frameState();for(let[V,k]of y)k.value=P[V]}function R(P){i.setFrame({...i.frameState(),...P}),E()}function F(){m=0,p&&(R(p),p=null)}function L(P){p={...p||{},...P},m||(m=requestAnimationFrame(F))}function O(P){m&&(cancelAnimationFrame(m),F()),!P&&v&&R(v),x(),g=!1,d.hidden=!0,f.hidden=!0;for(let V of M.keys())e.hasPointerCapture(V)&&e.releasePointerCapture(V);M.clear(),b=null,e.dataset.snowbreakFrameEdit="false",n(!1)}T("\u4E3B\u9875\u8FD1\u666F","presentationHome",()=>{R(Bd(r)?r:Od),x()}),T("\u5B8C\u6574\u5165\u753B","presentationFull",()=>{R(go),x()}),T("\u6536\u8D77\u5DE5\u5177\uFF0C\u7EE7\u7EED\u624B\u52BF\u8C03\u6574","presentationFold",()=>{d.hidden=!0,f.hidden=!1}),T("\u4FDD\u5B58\u5E76\u9000\u51FA","presentationSave",()=>O(!0)),T("\u53D6\u6D88\u672C\u6B21\u8C03\u6574","presentationCancel",()=>O(!1)),f.onclick=()=>O(!0);for(let[P,V,k,ie,ce]of[["scale","\u5927\u5C0F",.3,4,.01],["x","\u5DE6\u53F3\u4F4D\u7F6E",-1.5,1.5,.01],["y","\u4E0A\u4E0B\u4F4D\u7F6E",-1.5,1.5,.01],["yaw","\u5DE6\u53F3\u8F6C\u5411",-180,180,1],["pitch","\u4FEF\u4EF0",-65,65,1],["roll","\u4FA7\u8F6C",-45,45,1],...o?[["depth","\u524D\u540E\u4F4D\u79FB",-1.5,1.5,.01]]:[],...c?[["stretchX","\u6A2A\u5411\u62C9\u4F38",.65,1.5,.01],["stretchY","\u7EB5\u5411\u62C9\u4F38",.65,1.5,.01]]:[]]){let de=document.createElement("label");de.textContent=V;let G=document.createElement("input");G.type="range",G.min=k,G.max=ie,G.step=ce,G.id=a+"_"+P,G.style.width="100%",G.oninput=()=>L({[P]:Number(G.value)}),G.onchange=()=>{F(),x()},y.set(P,G),de.append(G),d.append(de)}let U=P=>({x:P.clientX,y:P.clientY});function B(P){g&&(P.preventDefault(),P.stopImmediatePropagation(),M.set(P.pointerId,U(P)),e.setPointerCapture(P.pointerId),b={frame:i.frameState(),points:[...M.values()]})}function C(P){if(!g||!M.has(P.pointerId)||!b)return;P.preventDefault(),P.stopImmediatePropagation(),M.set(P.pointerId,U(P));let V=[...M.values()],k=b.points,ie=b.frame;if(V.length>=2&&k.length>=2){let ce=de=>Math.hypot(de[0].x-de[1].x,de[0].y-de[1].y);L({scale:ie.scale*ce(V)/Math.max(5,ce(k))})}else if(V.length===1&&k.length===1){let ce=(V[0].x-k[0].x)/e.clientWidth,de=(V[0].y-k[0].y)/e.clientHeight;L(S.value==="rotate"?{yaw:ie.yaw+ce*300,pitch:ie.pitch+de*100}:{x:ie.x+ce*u().x,y:ie.y+de*l*u().y})}}function N(P){!g||!M.has(P.pointerId)||(P.preventDefault(),P.stopImmediatePropagation(),M.delete(P.pointerId),e.hasPointerCapture(P.pointerId)&&e.releasePointerCapture(P.pointerId),m&&(cancelAnimationFrame(m),F()),x(),b={frame:i.frameState(),points:[...M.values()]})}let Y=[["pointerdown",B],["pointermove",C],["pointerup",N],["pointercancel",N]];for(let[P,V]of Y)e.addEventListener(P,V,!0);return{get active(){return g},toggle(){if(g){O(!0);return}g=!0,v=i.frameState(),E(),d.hidden=!1,f.hidden=!0,e.dataset.snowbreakFrameEdit="true",n(!0)},close:()=>{g&&O(!0)},dispose(){g&&O(!0);for(let[P,V]of Y)e.removeEventListener(P,V,!0);d.remove(),f.remove()},state:()=>i.frameState()}}var Ug=!0,Hc=!1,Hd=!0,Vc="normal",Vd=!0,xo=0;function Ig(i){try{return localStorage.getItem(i)}catch{return null}}function Gc(i,e){try{localStorage.setItem(i,e)}catch{}}var gi=document.querySelector("#stage"),Pg=document.querySelector("#status"),or=document.querySelector("#editor"),Kn=null,yo=null,ua=null,Lg=Promise.resolve(),_o={},Gd="Chinese",Wd=null,xi=0,es="",Xd,we,ot,Bn,Wc,Zn,Bi,bo,Tt,zc=0,On=!1,vo=!0;function Ng(i){let e=xo>0;xo=Math.max(0,xo+(i?1:-1));let t=xo>0;e!==t&&nn({type:"interacting",active:t})}function qd(){let i=Hc||!we?.sceneState?.().available?"transparent":"#201d29";document.body.style.background=i,document.documentElement.style.background=i}var ts=Zd(i=>Yd(Tt,i.tempo,performance.now())),ki=document.createElement("button");ki.id="finishPaint";ki.hidden=!0;ki.style.cssText="position:fixed;bottom:23%;left:8%;right:8%;z-index:5";document.body.appendChild(ki);function da(){let i=document.querySelector("#snowSurfaceEdit"),e=document.querySelector("#snowSurfaceShow");i&&(i.checked=!1,i.dispatchEvent(new Event("change"))),e&&(e.checked=!1,e.dispatchEvent(new Event("change"))),ki.hidden=!0,or.classList.remove("open")}ki.onclick=da;var nn=i=>{let e={...i,nonce:es};window.webkit?.messageHandlers?.snowbreak?.postMessage(e),window.dispatchEvent(new CustomEvent("snowbreak-event",{detail:e}))},zd=i=>{Pg.textContent=i,Pg.hidden=!i};function Xc(){xo=0,window.__snowbreakMigration=null,ua=null,Bi?.dispose(),Bi=null,ts.close(),Tt=null,ki.hidden=!0,Zn?.dispose(),bo?.dispose(),Wc?.dispose(),ot?.stop("renderer-close"),Bn?.dispose(),we?.dispose(),Xd?.dispose(),bo=Zn=Wc=ot=Bn=we=Xd=null,or.replaceChildren()}function ca(i,e,t,n){let r=++xi,s=Lg.catch(()=>{}).then(()=>r===xi?GM(i,e,t,r,n):void 0);return Lg=s,s}async function GM(i,e,t,n,r){if(es=e,On=!1,gi.dataset.snowbreakPaused="false",t&&Kn?.manifest?.characterId)try{localStorage.setItem(Kn.manifest.characterId.toLowerCase()+"-collection-selection",t)}catch{}if(Xc(),zd("\u6B63\u5728\u52A0\u8F7D\u672C\u5730\u89D2\u8272\u2026"),t&&await new Promise(c=>setTimeout(c,120)),n!==xi)return;let s,a,o;try{if(t){if(!Kn)throw new Error("\u8BF7\u5148\u5BFC\u5165\u89D2\u8272\u6574\u5408\u5305");s=await Kn.selectVariant(t)}else{Kn=null,yo=i;let y=typeof i=="string"?i.match(/^companion-snowbreak:\/\/local\/package\/([A-Za-z0-9._-]+)$/):null,S=!y&&typeof i=="string"?i.match(/^\/package\/([A-Za-z0-9._-]+\.snowbreak)$/):null;if(y)s=await vu(y[1],"companion-snowbreak://local");else if(S)try{s=await vu(S[1],"")}catch(_){if(_?.status!==404)throw _;let T=await fetch(i);if(!T.ok)throw new Error("\u672C\u5730\u89D2\u8272\u5305\u8BFB\u53D6\u5931\u8D25");s=await bu(new Uint8Array(await T.arrayBuffer()))}else{let _=await fetch(i);if(!_.ok)throw new Error("\u672C\u5730\u89D2\u8272\u5305\u8BFB\u53D6\u5931\u8D25");s=await bu(new Uint8Array(await _.arrayBuffer()))}r&&s.variants?.some(_=>_.id===r)&&s.selection?.id!==r&&(s.runtime.dispose(),s=await s.selectVariant(r))}if(!/^[A-Za-z0-9_-]{1,64}$/.test(s.manifest.characterId))throw new Error("\u4E0D\u652F\u6301\u7684\u672C\u5730\u89D2\u8272\u5305");if(a=await pg(gi,s.runtime,{isCurrent:()=>n===xi,universalMotions:Wd,performanceMode:_o.mode||null}),o=s.runtime.getAsset("voiceCatalog")?await Mg(s.runtime):{getAudio:()=>null,snapshot:()=>({available:[]}),dispose(){}},n!==xi){a.dispose(),o.dispose(),s.runtime.dispose();return}Kn=s.variants.length?s:null,s.selection&&Gc(s.manifest.characterId.toLowerCase()+"-collection-selection",s.selection.id),Xd=s.runtime,we=a,Bn=o,we.setRenderBudget(_o),Bn.setLanguage?.(Gd),qd(),ot=vg(we,{audioForSample:y=>Bn.getAudio(y)}),we.sceneInteractions.setDeferredFeedback?.(Vd),we.sceneInteractions.configure({beforeDrag:()=>{Tt=null,we.embodiment.releaseHands(),we.resetSenses()},interacting:Ng,scene:()=>ot.snapshot().sceneId||we.editingScene,reaction:y=>{ot.playSceneReaction(y,{withVoice:vo})},voice:y=>{if(vo){let S=Bn.getAudio(y);S&&(S.currentTime=0,S.play().catch(()=>{}))}},event:nn}),we.showFaceCandidate(!0);let c=we.sampleOptions().find(y=>y.id===we.sampleState().sampleId),l="resting-scene:"+s.manifest.characterId+":"+s.selection?.mode,u=Ig(l);c?.persistentState?ot.enterScene(we.sampleOptions().some(y=>y.id===u&&y.persistentState)?u:c.id):ot.enterStandby(),we.sceneSelectionKey=l,we.faceViewer(),Vc!=="normal"&&we.setProportionMode?.(Vc),Hc&&(we.setARMode?.(!0,{hideRoom:Hd}),qd()),zc=performance.now();let h=null,d=y=>{if(nn({type:"editing",active:y}),y){let S=ot.snapshot();h=S.sceneId?{id:S.sceneId,time:S.sceneTime}:null,we.editingScene=h?.id||null,we.sceneInteractions.cancel(),ot.stop("placement-edit"),h&&(we.selectSample(h.id),we.seek(h.time%we.duration)),da()}else On||(h?ot.enterScene(h.id,h.time):ot.enterStandby(),h=null,we.editingScene=null)},f=()=>{Bi?.dispose();let y=s.manifest.characterId==="Enya"?"":s.manifest.characterId.toLowerCase()+":";Bi=kd({setFrame:we.setModelFrame,frameState:we.modelFrameState},gi,"model-placement:"+y+s.selection?.mode+":"+(ot.snapshot().sceneId||"main"),{initialFrame:{...go,depth:0},title:"\u4EC5\u79FB\u52A8\u89D2\u8272",idPrefix:"model",allowDepth:!0,allowStretch:!1,verticalSign:-1,dragScale:we.modelDragScale,onEditing:d})};we.setupModelEditor=f,f(),Zn=kd(we,gi,"presentation:"+(s.selection?s.manifest.characterId.toLowerCase()+"-"+s.selection.mode:s.manifest.skinId),{initialFrame:we.presentationDefault,onEditing:d}),bo=$d(we,"lighting:"+(s.selection?s.manifest.characterId.toLowerCase()+"-"+s.selection.mode:s.manifest.skinId));let g="";we.setFrameHandler(()=>{let y=performance.now();if(On||ot.tick(Math.min(100,Math.max(0,y-zc))),zc=y,!On&&Tt){let x=So(Tt,y),E=Tt.duration,R=Tt.stop===void 0?1:Math.max(0,1-(y-Tt.stop)/300);if(x>=E||R===0)Tt=null;else{let F=Math.max(0,Math.min(1,x/.3,(E-x)/(.3*Tt.rate),R)),L=F*F*(3-2*F);we.applyLearnedMotion(Tt.id,x,L,{amplitude:ts.get().amplitude})}}let S=ot.snapshot(),_=Tt?"learned:"+Tt.id:S.status,T=_+":"+(S.sceneId||"")+":"+we.sampleState().sampleId;T!==g&&(g=T,nn({type:"selfState",state:ha()}),nn({type:"playback",active:!!Tt||["playing","scene-preview","local-arm-preview"].includes(S.status),status:_,label:Tt?we.learnedOptions().find(x=>x.id===Tt.id)?.label:we.sampleOptions().find(x=>x.id===we.sampleState().sampleId)?.label}))});let v=s.manifest.resources.filter(y=>y.kind==="geometry").map(y=>y.assetId).join("-"),m="surface:"+s.manifest.skinId+":"+v;Wc=Eg(we,gi,or,{load:()=>{try{return JSON.parse(Ig(m)||"{}")}catch{return{}}},save:y=>Gc(m,JSON.stringify(y)),tracker:Cg({modelId:s.manifest.skinId,source:"skinned-surface"}),enabled:()=>!On,onInteracting:Ng,onEvent:async y=>{n!==xi||On||(nn({type:"touch",region:y.region,label:y.regionLabel,gesture:y.gesture,confidence:y.confidence,source:y.regionSource,durationMs:y.durationMs,frequency:y.frequency,completed:!0}),Ug||await ot.dispatchSurfaceTouch(y,{withVoice:vo}))}});let p=document.createElement("button");p.textContent="\u5173\u95ED\u5DE5\u5177",p.onclick=da,or.prepend(p);let b=or.querySelector("#snowSurfaceRegion"),M=or.querySelector("#snowSurfaceEdit");M.addEventListener("change",()=>{M.checked&&(or.classList.remove("open"),ki.textContent="\u5B8C\u6210"+b.selectedOptions[0].textContent+"\u6807\u6CE8",ki.hidden=!1)}),zd(""),nn({type:"ready",bodyActions:[...we.embodiment.snapshot().available,...we.sceneInteractions.available()],selection:s.selection,variants:s.variants,characterId:s.manifest.characterId,skinId:s.manifest.skinId,stance:s.runtime.getAsset("stateTransition")?.data.stance||"seated",samples:we.sampleOptions().map(y=>y.id),sampleLabels:Object.fromEntries(we.sampleOptions().map(y=>[y.id,y.label])),voices:Bn.snapshot().available,learned:we.learnedOptions().map(y=>y.id),learnedLabels:Object.fromEntries(we.learnedOptions().map(y=>[y.id,y.label]))}),window.__snowbreakMigration={display:we,adapter:ot,voices:Bn,editor:Wc,presentation:Zn,manifest:s.manifest}}catch(c){if(n!==xi){a?.dispose(),o?.dispose(),s?.runtime.dispose();return}Xc(),a?.dispose(),o?.dispose(),s?.runtime.dispose(),zd("\u89D2\u8272\u52A0\u8F7D\u5931\u8D25\uFF1A"+String(c.message||c)),nn({type:"error",message:String(c.message||c)})}}async function WM(i){if(i.type==="hardwareBudget"){let e=wo(_o.mode||we?.performanceState?.()?.mode||"adaptive"),t=i.mode?wo(i.mode):e;if(_o={thermal:i.thermal,lowPower:i.lowPower,...i.mode?{mode:i.mode}:{}},i.mode&&Gc("snowRenderMode",i.mode),we?.setRenderBudget(_o),we&&i.reloadOnTierChange&&i.mode&&e!==t){if(Kn?.selection?.id)return ca(null,es,Kn.selection.id);if(yo)return ca(yo,es)}return}if(i.type==="releaseMemory"){if(Bn?.stop?.(),we?.releaseCache?.(),i.reload){if(Kn?.selection?.id)return ca(null,es,Kn.selection.id);if(yo)return ca(yo,es)}return}if(i.type==="universalMotions"){if(Wd=i.catalog||null,we){let e=we.setUniversalMotions(Wd);nn({type:"universalReady",learned:e.map(t=>t.id),learnedLabels:Object.fromEntries(e.map(t=>[t.id,t.label]))})}return}if(i.type==="arMode"){if(Hc=!!i.enabled,i.hideRoom!==void 0&&(Hd=!!i.hideRoom),we){let e=we.setARMode(Hc,{hideRoom:Hd});qd(),nn({type:"arState",...e})}return}if(i.type==="proportionMode"){if(Vc=i.mode==="chibi"?"chibi":"normal",we){let e=we.setProportionMode(Vc);nn({type:"proportionState",...e})}return}if(i.type==="deferredFeedback"){Vd=!!i.enabled,we?.sceneInteractions.setDeferredFeedback?.(Vd);return}if(i.type==="dispose"){xi++,Xc();return}if(i.type==="load")return ca(i.url,i.nonce,null,i.preferredVariant||null);if(i.type==="variant")return Kn?.variants.some(e=>e.id===i.id)?ca(null,es,i.id):void 0;if(i.type==="voiceLanguage"){if(!["zh","ja"].includes(i.language))throw new Error("\u4E0D\u652F\u6301\u7684\u539F\u58F0\u8BED\u8A00");if(Gd=i.language==="ja"?"Japanese":"Chinese",ot){let e=ot.snapshot();ot.stop("voice-language-change"),Bn?.setLanguage?.(Gd),e.sceneId?ot.enterScene(e.sceneId,e.sceneTime):ot.enterStandby()}return}if(ot){if(["body","gesture","sample","learned","stop"].includes(i.type)){Bn?.stop?.();let e=we.sceneInteractions.snapshot();if(i.automatic&&(Bi?.active||Zn?.active||e.active||e.recovering)){nn({type:"notice",message:"\u7F16\u8F91\u671F\u95F4\u5DF2\u6682\u505C\u81EA\u52A8\u52A8\u4F5C\uFF0C\u8BF7\u5B8C\u6210\u8C03\u6574\u540E\u518D\u4E92\u52A8\u3002"});return}Bi?.close(),Zn?.close()}if(i.type==="body"){if(On)throw new Error("\u6A21\u578B\u6682\u505C\u4E2D");if(we.sceneInteractions.available().includes(i.id)){we.sceneInteractions.command(i.id),nn({type:"selfState",state:ha(),requestId:i.requestId});return}let e=xi;if(Tt=null,ot.snapshot().sceneId||(ot.stop("body-command"),ot.enterStandby()),we.embodiment.command(i.id),await new Promise(t=>setTimeout(t,750)),e!==xi)return;nn({type:"selfState",state:ha(),requestId:i.requestId});return}if(i.type==="gesture"){if(On)throw new Error("\u6A21\u578B\u6682\u505C\u4E2D");Tt=null,ot.snapshot().sceneId||(ot.stop("ai-gesture"),ot.enterStandby()),we.embodiment.playGesture(i.id,i.plan),nn({type:"selfState",state:ha()});return}if(i.type==="touchPolicy"){Ug=!!i.aiControlled;return}if(i.type==="danceSettings"){ts.set(i);return}if(i.type==="danceEdit"){ts.toggle();return}if(i.type==="speechLevel"){we.embodiment.setSpeechLevel(i.value);return}if(i.type==="gaze"){we.setGaze(i.x,i.y);return}if(i.type==="pause"){if(On)return;Bn?.stop?.(),Bi?.close(),ts.close();let e=ot.snapshot();ua=e.sceneId?{id:e.sceneId,time:e.sceneTime}:null,we.sceneInteractions.suspend(),we.embodiment.reset(),we.resetSenses(),Tt=null,On=!0,bo?.close(),Zn?.close(),gi.dataset.snowbreakPaused="true",ot.stop("background"),da();return}if(i.type==="resume"){let e=On;On=!1,gi.dataset.snowbreakPaused="false",zc=performance.now(),we?.kickLoop?.(),(e||ot.snapshot().status==="stopped")&&(ua?(ot.enterScene(ua.id,ua.time),ua=null):ot.enterStandby());return}if(i.type==="stop"){if(we.embodiment.reset(),Tt){Tt.stop=performance.now();return}ot.stop(),ot.enterStandby();return}if(i.type==="officialTouchPoints"){we.sceneInteractions.togglePoints()||nn({type:"notice",message:"\u5F53\u524D\u5305\uFF0F\u573A\u666F\u6CA1\u6709\u5DF2\u79FB\u690D\u7684\u539F\u4F5C\u89E6\u70B9\uFF1B\u4E92\u52A84\u30015\u9700\u4F7F\u7528\u65B0\u7248\u4E92\u52A8\u5305\u3002"});return}if(i.type==="edit"){Tt=null,Zn.close(),or.classList.contains("open")||!ki.hidden?da():or.classList.add("open");return}if(i.type==="lightingEdit"){Zn.close(),da(),bo.toggle();return}if(i.type==="modelEdit"){Tt=null,Zn.close(),Bi.toggle();return}if(i.type==="modelFrame"){we.setModelFrame(i.frame);return}if(i.type==="frameEdit"){Tt=null,Bi.close(),Zn.toggle();return}if(i.type==="scene")return we.setSceneVisible(!!i.visible);if(i.type==="room")return we.setRoomVisible(!!i.visible);if(i.type==="voice"){if(vo=!!i.enabled,!vo){Bn?.stop?.();let e=ot.snapshot().sceneId;ot.stop("voice-disabled"),e?ot.enterScene(e):ot.enterStandby()}return}if(i.type==="sample"&&we.sampleOptions().some(e=>e.id===i.id)){if(we.sceneInteractions.cancel(),/^show_0[2345]$/.test(i.id)||we.sampleOptions().find(t=>t.id===i.id)?.persistentState){Tt=null,Bi.close(),we.embodiment.reset(),ot.enterScene(i.id),we.sampleOptions().find(t=>t.id===i.id)?.persistentState&&Gc(we.sceneSelectionKey,i.id),we.setupModelEditor(),nn({type:"selfState",state:ha()});return}if(ot.snapshot().sceneId){let t=i.id==="head"?we.sceneInteractions.headReaction():null;await ot.playSceneReaction(t||i.id,{withVoice:!!i.withVoice});return}we.embodiment.releaseHands(),Tt=null,Zn.close(),On=!1,ot.stop(),ot.selectSample(i.id),ot.setStandbyAfterSample(!0),(i.withVoice&&Bn.getAudio(i.id)?await ot.playWithVoice():ot.playSample()).accepted||nn({type:"notice",message:"\u52A8\u4F5C\u6216\u539F\u58F0\u6682\u65F6\u65E0\u6CD5\u64AD\u653E\uFF0C\u53EF\u5173\u95ED\u539F\u58F0\u540E\u91CD\u8BD5\u3002"})}if(i.type==="learned"){we.embodiment.releaseHands();let e=we.learnedOptions().find(t=>t.id===i.id);if(!e)return;Zn.close(),ot.stop("learned-motion"),ot.enterStandby(),Tt={id:e.id,kind:e.kind,duration:e.duration,start:performance.now(),offset:0,rate:e.kind==="standing-dance"?ts.get().tempo:1}}}}function ha(){if(!we)return null;let i=we.embodiment.snapshot(),e=ot?.snapshot(),t=we.sampleOptions().find(r=>r.id===we.sampleState().sampleId),n=we.sceneInteractions.legState();return{...i,legs:n.legs,available:[...i.available,...n.available],lastResult:e?.status==="playing"&&t?"\u6B63\u5728\u64AD\u653E\u539F\u4F5C\u52A8\u4F5C\uFF1A"+t.label:i.lastResult,legResult:n.lastResult,sourceAction:e?.status==="playing"?t?.id:null,learnedMotion:Tt?{id:Tt.id,time:So(Tt,performance.now()),rate:Tt.rate,amplitude:ts.get().amplitude}:null,interactionScene:e?.sceneId||null,outfit:Kn?.selection?.outfit||"unknown",mode:Kn?.selection?.mode||"unknown"}}function XM(){if(!we||On)throw new Error("\u6A21\u578B\u5C1A\u672A\u5C31\u7EEA");let i=document.createElement("canvas"),e=1024/Math.max(gi.width,gi.height);i.width=Math.round(gi.width*e),i.height=Math.round(gi.height*e);let t=i.getContext("2d");return t.fillStyle="#22202a",t.fillRect(0,0,i.width,i.height),we.drawSnapshot(t,i.width,i.height),i.toDataURL("image/jpeg",.65)}window.SnowbreakHost={inspect:ha,portrait:XM,performance:()=>we?.performanceState(),arFrame:(i,e,t,n)=>we?.setARFrame?.(i,e,t,n),receive:i=>{WM(i).catch(e=>nn({type:"notice",message:String(e.message||e)}))}};addEventListener("pagehide",()=>{xi++,Xc()});nn({type:"pageReady"});})();
/*!
fflate - fast JavaScript compression/decompression
<https://101arrowz.github.io/fflate>
Licensed under MIT. https://github.com/101arrowz/fflate/blob/master/LICENSE
version 0.8.2
*/
/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 */
