(()=>{var jg=Object.defineProperty;var Kg=(i,e,t)=>()=>{if(t)throw t[0];try{return i&&(e=i(i=0)),e}catch(n){throw t=[n],n}};var $g=(i,e)=>{for(var t in e)jg(i,t,{get:e[t],enumerable:!0})};var Gd={};$g(Gd,{AsyncCompress:()=>a0,AsyncDecompress:()=>u0,AsyncDeflate:()=>Id,AsyncGunzip:()=>Ld,AsyncGzip:()=>a0,AsyncInflate:()=>_u,AsyncUnzipInflate:()=>b0,AsyncUnzlib:()=>Dd,AsyncZipDeflate:()=>g0,AsyncZlib:()=>l0,Compress:()=>su,DecodeUTF8:()=>d0,Decompress:()=>cu,Deflate:()=>ai,EncodeUTF8:()=>p0,FlateErrorCode:()=>r0,Gunzip:()=>Uo,Gzip:()=>su,Inflate:()=>Bn,Unzip:()=>M0,UnzipInflate:()=>v0,UnzipPassThrough:()=>Vd,Unzlib:()=>Oo,Zip:()=>x0,ZipDeflate:()=>m0,ZipPassThrough:()=>Ma,Zlib:()=>ou,compress:()=>o0,compressSync:()=>au,decompress:()=>h0,decompressSync:()=>f0,deflate:()=>Pd,deflateSync:()=>Ta,gunzip:()=>Nd,gunzipSync:()=>Fo,gzip:()=>o0,gzipSync:()=>au,inflate:()=>vu,inflateSync:()=>Ms,strFromU8:()=>Mu,strToU8:()=>yr,unzip:()=>S0,unzipSync:()=>w0,unzlib:()=>Ud,unzlibSync:()=>Bo,zip:()=>y0,zipSync:()=>_0,zlib:()=>c0,zlibSync:()=>lu});function Fr(i,e){return typeof i=="function"&&(e=i,i={}),this.ondata=e,i}function Pd(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),vs(i,e,[_s],function(n){return _r(Ta(n.data[0],n.data[1]))},0,t)}function Ta(i,e){return Ur(i,e||{},0,0)}function vu(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),vs(i,e,[ys],function(n){return _r(Ms(n.data[0],du(n.data[1])))},1,t)}function Ms(i,e){return wa(i,{i:2},e&&e.out,e&&e.dictionary)}function o0(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),vs(i,e,[_s,Ed,function(){return[au]}],function(n){return _r(au(n.data[0],n.data[1]))},2,t)}function au(i,e){e||(e={});var t=xs(),n=i.length;t.p(i);var r=Ur(i,e,gu(e),8),s=r.length;return pu(r,e),At(r,s-8,t.d()),At(r,s-4,n),r}function Nd(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),vs(i,e,[ys,Td,function(){return[Fo]}],function(n){return _r(Fo(n.data[0],n.data[1]))},3,t)}function Fo(i,e){var t=mu(i);return t+8>i.length&&nt(6,"invalid gzip data"),wa(i.subarray(t,-8),{i:2},e&&e.out||new mt(Cd(i)),e&&e.dictionary)}function c0(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),vs(i,e,[_s,Ad,function(){return[lu]}],function(n){return _r(lu(n.data[0],n.data[1]))},4,t)}function lu(i,e){e||(e={});var t=zo();t.p(i);var n=Ur(i,e,e.dictionary?6:2,4);return xu(n,e),At(n,n.length-4,t.d()),n}function Ud(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),vs(i,e,[ys,Rd,function(){return[Bo]}],function(n){return _r(Bo(n.data[0],du(n.data[1])))},5,t)}function Bo(i,e){return wa(i.subarray(yu(i,e&&e.dictionary),-4),{i:2},e&&e.out,e&&e.dictionary)}function h0(i,e,t){return t||(t=e,e={}),typeof t!="function"&&nt(7),i[0]==31&&i[1]==139&&i[2]==8?Nd(i,e,t):(i[0]&15)!=8||i[0]>>4>7||(i[0]<<8|i[1])%31?vu(i,e,t):Ud(i,e,t)}function f0(i,e){return i[0]==31&&i[1]==139&&i[2]==8?Fo(i,e):(i[0]&15)!=8||i[0]>>4>7||(i[0]<<8|i[1])%31?Ms(i,e):Bo(i,e)}function yr(i,e){if(e){for(var t=new mt(i.length),n=0;n<i.length;++n)t[n]=i.charCodeAt(n);return t}if(hd)return hd.encode(i);for(var r=i.length,s=new mt(i.length+(i.length>>1)),a=0,o=function(u){s[a++]=u},n=0;n<r;++n){if(a+5>s.length){var c=new mt(a+8+(r-n<<1));c.set(s),s=c}var l=i.charCodeAt(n);l<128||e?o(l):l<2048?(o(192|l>>6),o(128|l&63)):l>55295&&l<57344?(l=65536+(l&1047552)|i.charCodeAt(++n)&1023,o(240|l>>18),o(128|l>>12&63),o(128|l>>6&63),o(128|l&63)):(o(224|l>>12),o(128|l>>6&63),o(128|l&63))}return si(s,0,a)}function Mu(i,e){if(e){for(var t="",n=0;n<i.length;n+=16384)t+=String.fromCharCode.apply(null,i.subarray(n,n+16384));return t}else{if(uu)return uu.decode(i);var r=Od(i),s=r.s,t=r.r;return t.length&&nt(8),s}}function y0(i,e,t){t||(t=e,e={}),typeof t!="function"&&nt(7);var n={};bu(i,"",n,e);var r=Object.keys(n),s=r.length,a=0,o=0,c=s,l=new Array(s),u=[],h=function(){for(var m=0;m<u.length;++m)u[m]()},f=function(m,d){ko(function(){t(m,d)})};ko(function(){f=t});var p=function(){var m=new mt(o+22),d=a,b=o-a;o=0;for(var v=0;v<c;++v){var y=l[v];try{var S=y.c.length;ds(m,o,y,y.f,y.u,S);var M=30+y.f.length+xr(y.extra),E=o+M;m.set(y.c,E),ds(m,a,y,y.f,y.u,S,o,y.m),a+=16+M+(y.m?y.m.length:0),o=E+S}catch(x){return f(x,null)}}Su(m,a,l.length,b,d),f(null,m)};s||p();for(var g=function(m){var d=r[m],b=n[d],v=b[0],y=b[1],S=xs(),M=v.length;S.p(v);var E=yr(d),x=E.length,T=y.comment,A=T&&yr(T),O=A&&A.length,P=xr(y.extra),B=y.level==0?0:8,C=function(U,I){if(U)h(),f(U,null);else{var D=I.length;l[m]=Ea(y,{size:M,crc:S.d(),c:I,f:E,m:A,u:x!=d.length||A&&T.length!=O,compression:B}),a+=30+x+P+D,o+=76+2*(x+P)+(O||0)+D,--s||p()}};if(x>65535&&C(nt(11,0,1),null),!B)C(null,v);else if(M<16e4)try{C(null,Ta(v,y))}catch(U){C(U,null)}else u.push(Pd(v,y,C))},_=0;_<c;++_)g(_);return h}function _0(i,e){e||(e={});var t={},n=[];bu(i,"",t,e);var r=0,s=0;for(var a in t){var o=t[a],c=o[0],l=o[1],u=l.level==0?0:8,h=yr(a),f=h.length,p=l.comment,g=p&&yr(p),_=g&&g.length,m=xr(l.extra);f>65535&&nt(11);var d=u?Ta(c,l):c,b=d.length,v=xs();v.p(c),n.push(Ea(l,{size:c.length,crc:v.d(),c:d,f:h,m:g,u:f!=a.length||g&&p.length!=_,o:r,compression:u})),r+=30+f+m+b,s+=76+2*(f+m)+(_||0)+b}for(var y=new mt(s+22),S=r,M=s-r,E=0;E<n.length;++E){var h=n[E];ds(y,h.o,h,h.f,h.u,h.c.length);var x=30+h.f.length+xr(h.extra);y.set(h.c,h.o+x),ds(y,r,h,h.f,h.u,h.c.length,h.o,h.m),r+=16+x+(h.m?h.m.length:0)}return Su(y,r,n.length,M,S),y}function S0(i,e,t){t||(t=e,e={}),typeof t!="function"&&nt(7);var n=[],r=function(){for(var m=0;m<n.length;++m)n[m]()},s={},a=function(m,d){ko(function(){t(m,d)})};ko(function(){a=t});for(var o=i.length-22;$t(i,o)!=101010256;--o)if(!o||i.length-o>65558)return a(nt(13,0,1),null),r;var c=Cn(i,o+8);if(c){var l=c,u=$t(i,o+16),h=u==4294967295||l==65535;if(h){var f=$t(i,o-12);h=$t(i,f)==101075792,h&&(l=c=$t(i,f+32),u=$t(i,f+48))}for(var p=e&&e.filter,g=function(m){var d=zd(i,u,h),b=d[0],v=d[1],y=d[2],S=d[3],M=d[4],E=d[5],x=kd(i,E);u=M;var T=function(O,P){O?(r(),a(O,null)):(P&&(s[S]=P),--c||a(null,s))};if(!p||p({name:S,size:v,originalSize:y,compression:b}))if(!b)T(null,si(i,x,x+v));else if(b==8){var A=i.subarray(x,x+v);if(y<524288||v>.8*y)try{T(null,Ms(A,{out:new mt(y)}))}catch(O){T(O,null)}else n.push(vu(A,{size:y},T))}else T(nt(14,"unknown compression type "+b,1),null);else T(null,null)},_=0;_<l;++_)g(_)}else a(null,{});return r}function w0(i,e){for(var t={},n=i.length-22;$t(i,n)!=101010256;--n)(!n||i.length-n>65558)&&nt(13);var r=Cn(i,n+8);if(!r)return{};var s=$t(i,n+16),a=s==4294967295||r==65535;if(a){var o=$t(i,n-12);a=$t(i,o)==101075792,a&&(r=$t(i,o+32),s=$t(i,o+48))}for(var c=e&&e.filter,l=0;l<r;++l){var u=zd(i,s,a),h=u[0],f=u[1],p=u[2],g=u[3],_=u[4],m=u[5],d=kd(i,m);s=_,(!c||c({name:g,size:f,originalSize:p,compression:h}))&&(h?h==8?t[g]=Ms(i.subarray(d,d+f),{out:new mt(p)}):nt(14,"unknown compression type "+h):t[g]=si(i,d,d+f))}return t}var cd,i0,mt,In,Sa,ps,ms,va,fd,dd,hu,No,pd,md,nu,ba,Zi,Rt,ri,ji,Rt,Rt,Rt,Rt,fs,Rt,gd,xd,yd,_d,Io,ii,Po,gs,si,r0,vd,nt,wa,Ri,us,Lo,Do,iu,hs,fu,ru,bd,gr,Md,Sd,xs,zo,Ur,Ea,ud,Co,s0,wd,ys,_s,Ed,Td,Ad,Rd,_r,du,vs,oi,bs,Cn,$t,tu,At,pu,mu,Cd,gu,xu,yu,ai,Id,Bn,_u,su,a0,Uo,Ld,ou,l0,Oo,Dd,cu,u0,bu,hd,uu,Fd,Od,d0,p0,Bd,kd,zd,Hd,xr,ds,Su,Ma,m0,g0,x0,Vd,v0,b0,M0,ko,Wd=Kg(()=>{cd={},i0=(function(i,e,t,n,r){var s=new Worker(cd[e]||(cd[e]=URL.createObjectURL(new Blob([i+';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})'],{type:"text/javascript"}))));return s.onmessage=function(a){var o=a.data,c=o.$e$;if(c){var l=new Error(c[0]);l.code=c[1],l.stack=c[2],r(l,null)}else r(null,o)},s.postMessage(t,n),s}),mt=Uint8Array,In=Uint16Array,Sa=Int32Array,ps=new mt([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),ms=new mt([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),va=new mt([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),fd=function(i,e){for(var t=new In(31),n=0;n<31;++n)t[n]=e+=1<<i[n-1];for(var r=new Sa(t[30]),n=1;n<30;++n)for(var s=t[n];s<t[n+1];++s)r[s]=s-t[n]<<5|n;return{b:t,r}},dd=fd(ps,2),hu=dd.b,No=dd.r;hu[28]=258,No[258]=28;pd=fd(ms,0),md=pd.b,nu=pd.r,ba=new In(32768);for(Rt=0;Rt<32768;++Rt)Zi=(Rt&43690)>>1|(Rt&21845)<<1,Zi=(Zi&52428)>>2|(Zi&13107)<<2,Zi=(Zi&61680)>>4|(Zi&3855)<<4,ba[Rt]=((Zi&65280)>>8|(Zi&255)<<8)>>1;ri=(function(i,e,t){for(var n=i.length,r=0,s=new In(e);r<n;++r)i[r]&&++s[i[r]-1];var a=new In(e);for(r=1;r<e;++r)a[r]=a[r-1]+s[r-1]<<1;var o;if(t){o=new In(1<<e);var c=15-e;for(r=0;r<n;++r)if(i[r])for(var l=r<<4|i[r],u=e-i[r],h=a[i[r]-1]++<<u,f=h|(1<<u)-1;h<=f;++h)o[ba[h]>>c]=l}else for(o=new In(n),r=0;r<n;++r)i[r]&&(o[r]=ba[a[i[r]-1]++]>>15-i[r]);return o}),ji=new mt(288);for(Rt=0;Rt<144;++Rt)ji[Rt]=8;for(Rt=144;Rt<256;++Rt)ji[Rt]=9;for(Rt=256;Rt<280;++Rt)ji[Rt]=7;for(Rt=280;Rt<288;++Rt)ji[Rt]=8;fs=new mt(32);for(Rt=0;Rt<32;++Rt)fs[Rt]=5;gd=ri(ji,9,0),xd=ri(ji,9,1),yd=ri(fs,5,0),_d=ri(fs,5,1),Io=function(i){for(var e=i[0],t=1;t<i.length;++t)i[t]>e&&(e=i[t]);return e},ii=function(i,e,t){var n=e/8|0;return(i[n]|i[n+1]<<8)>>(e&7)&t},Po=function(i,e){var t=e/8|0;return(i[t]|i[t+1]<<8|i[t+2]<<16)>>(e&7)},gs=function(i){return(i+7)/8|0},si=function(i,e,t){return(e==null||e<0)&&(e=0),(t==null||t>i.length)&&(t=i.length),new mt(i.subarray(e,t))},r0={UnexpectedEOF:0,InvalidBlockType:1,InvalidLengthLiteral:2,InvalidDistance:3,StreamFinished:4,NoStreamHandler:5,InvalidHeader:6,NoCallback:7,InvalidUTF8:8,ExtraFieldTooLong:9,InvalidDate:10,FilenameTooLong:11,StreamFinishing:12,InvalidZipData:13,UnknownCompressionMethod:14},vd=["unexpected EOF","invalid block type","invalid length/literal","invalid distance","stream finished","no stream handler",,"no callback","invalid UTF-8 data","extra field too long","date not in range 1980-2099","filename too long","stream finishing","invalid zip data"],nt=function(i,e,t){var n=new Error(e||vd[i]);if(n.code=i,Error.captureStackTrace&&Error.captureStackTrace(n,nt),!t)throw n;return n},wa=function(i,e,t,n){var r=i.length,s=n?n.length:0;if(!r||e.f&&!e.l)return t||new mt(0);var a=!t,o=a||e.i!=2,c=e.i;a&&(t=new mt(r*3));var l=function(ge){var ke=t.length;if(ge>ke){var ft=new mt(Math.max(ke*2,ge));ft.set(t),t=ft}},u=e.f||0,h=e.p||0,f=e.b||0,p=e.l,g=e.d,_=e.m,m=e.n,d=r*8;do{if(!p){u=ii(i,h,1);var b=ii(i,h+1,3);if(h+=3,b)if(b==1)p=xd,g=_d,_=9,m=5;else if(b==2){var M=ii(i,h,31)+257,E=ii(i,h+10,15)+4,x=M+ii(i,h+5,31)+1;h+=14;for(var T=new mt(x),A=new mt(19),O=0;O<E;++O)A[va[O]]=ii(i,h+O*3,7);h+=E*3;for(var P=Io(A),B=(1<<P)-1,C=ri(A,P,1),O=0;O<x;){var U=C[ii(i,h,B)];h+=U&15;var v=U>>4;if(v<16)T[O++]=v;else{var I=0,D=0;for(v==16?(D=3+ii(i,h,3),h+=2,I=T[O-1]):v==17?(D=3+ii(i,h,7),h+=3):v==18&&(D=11+ii(i,h,127),h+=7);D--;)T[O++]=I}}var W=T.subarray(0,M),L=T.subarray(M);_=Io(W),m=Io(L),p=ri(W,_,1),g=ri(L,m,1)}else nt(1);else{var v=gs(h)+4,y=i[v-4]|i[v-3]<<8,S=v+y;if(S>r){c&&nt(0);break}o&&l(f+y),t.set(i.subarray(v,S),f),e.b=f+=y,e.p=h=S*8,e.f=u;continue}if(h>d){c&&nt(0);break}}o&&l(f+131072);for(var z=(1<<_)-1,j=(1<<m)-1,K=h;;K=h){var I=p[Po(i,h)&z],ae=I>>4;if(h+=I&15,h>d){c&&nt(0);break}if(I||nt(2),ae<256)t[f++]=ae;else if(ae==256){K=h,p=null;break}else{var oe=ae-254;if(ae>264){var O=ae-257,V=ps[O];oe=ii(i,h,(1<<V)-1)+hu[O],h+=V}var ce=g[Po(i,h)&j],k=ce>>4;ce||nt(3),h+=ce&15;var L=md[k];if(k>3){var V=ms[k];L+=Po(i,h)&(1<<V)-1,h+=V}if(h>d){c&&nt(0);break}o&&l(f+131072);var Y=f+oe;if(f<L){var _e=s-L,Pe=Math.min(L,Y);for(_e+f<0&&nt(3);f<Pe;++f)t[f]=n[_e+f]}for(;f<Y;++f)t[f]=t[f-L]}}e.l=p,e.p=K,e.b=f,e.f=u,p&&(u=1,e.m=_,e.d=g,e.n=m)}while(!u);return f!=t.length&&a?si(t,0,f):t.subarray(0,f)},Ri=function(i,e,t){t<<=e&7;var n=e/8|0;i[n]|=t,i[n+1]|=t>>8},us=function(i,e,t){t<<=e&7;var n=e/8|0;i[n]|=t,i[n+1]|=t>>8,i[n+2]|=t>>16},Lo=function(i,e){for(var t=[],n=0;n<i.length;++n)i[n]&&t.push({s:n,f:i[n]});var r=t.length,s=t.slice();if(!r)return{t:gr,l:0};if(r==1){var a=new mt(t[0].s+1);return a[t[0].s]=1,{t:a,l:1}}t.sort(function(S,M){return S.f-M.f}),t.push({s:-1,f:25001});var o=t[0],c=t[1],l=0,u=1,h=2;for(t[0]={s:-1,f:o.f+c.f,l:o,r:c};u!=r-1;)o=t[t[l].f<t[h].f?l++:h++],c=t[l!=u&&t[l].f<t[h].f?l++:h++],t[u++]={s:-1,f:o.f+c.f,l:o,r:c};for(var f=s[0].s,n=1;n<r;++n)s[n].s>f&&(f=s[n].s);var p=new In(f+1),g=Do(t[u-1],p,0);if(g>e){var n=0,_=0,m=g-e,d=1<<m;for(s.sort(function(M,E){return p[E.s]-p[M.s]||M.f-E.f});n<r;++n){var b=s[n].s;if(p[b]>e)_+=d-(1<<g-p[b]),p[b]=e;else break}for(_>>=m;_>0;){var v=s[n].s;p[v]<e?_-=1<<e-p[v]++-1:++n}for(;n>=0&&_;--n){var y=s[n].s;p[y]==e&&(--p[y],++_)}g=e}return{t:new mt(p),l:g}},Do=function(i,e,t){return i.s==-1?Math.max(Do(i.l,e,t+1),Do(i.r,e,t+1)):e[i.s]=t},iu=function(i){for(var e=i.length;e&&!i[--e];);for(var t=new In(++e),n=0,r=i[0],s=1,a=function(c){t[n++]=c},o=1;o<=e;++o)if(i[o]==r&&o!=e)++s;else{if(!r&&s>2){for(;s>138;s-=138)a(32754);s>2&&(a(s>10?s-11<<5|28690:s-3<<5|12305),s=0)}else if(s>3){for(a(r),--s;s>6;s-=6)a(8304);s>2&&(a(s-3<<5|8208),s=0)}for(;s--;)a(r);s=1,r=i[o]}return{c:t.subarray(0,n),n:e}},hs=function(i,e){for(var t=0,n=0;n<e.length;++n)t+=i[n]*e[n];return t},fu=function(i,e,t){var n=t.length,r=gs(e+2);i[r]=n&255,i[r+1]=n>>8,i[r+2]=i[r]^255,i[r+3]=i[r+1]^255;for(var s=0;s<n;++s)i[r+s+4]=t[s];return(r+4+n)*8},ru=function(i,e,t,n,r,s,a,o,c,l,u){Ri(e,u++,t),++r[256];for(var h=Lo(r,15),f=h.t,p=h.l,g=Lo(s,15),_=g.t,m=g.l,d=iu(f),b=d.c,v=d.n,y=iu(_),S=y.c,M=y.n,E=new In(19),x=0;x<b.length;++x)++E[b[x]&31];for(var x=0;x<S.length;++x)++E[S[x]&31];for(var T=Lo(E,7),A=T.t,O=T.l,P=19;P>4&&!A[va[P-1]];--P);var B=l+5<<3,C=hs(r,ji)+hs(s,fs)+a,U=hs(r,f)+hs(s,_)+a+14+3*P+hs(E,A)+2*E[16]+3*E[17]+7*E[18];if(c>=0&&B<=C&&B<=U)return fu(e,u,i.subarray(c,c+l));var I,D,W,L;if(Ri(e,u,1+(U<C)),u+=2,U<C){I=ri(f,p,0),D=f,W=ri(_,m,0),L=_;var z=ri(A,O,0);Ri(e,u,v-257),Ri(e,u+5,M-1),Ri(e,u+10,P-4),u+=14;for(var x=0;x<P;++x)Ri(e,u+3*x,A[va[x]]);u+=3*P;for(var j=[b,S],K=0;K<2;++K)for(var ae=j[K],x=0;x<ae.length;++x){var oe=ae[x]&31;Ri(e,u,z[oe]),u+=A[oe],oe>15&&(Ri(e,u,ae[x]>>5&127),u+=ae[x]>>12)}}else I=gd,D=ji,W=yd,L=fs;for(var x=0;x<o;++x){var V=n[x];if(V>255){var oe=V>>18&31;us(e,u,I[oe+257]),u+=D[oe+257],oe>7&&(Ri(e,u,V>>23&31),u+=ps[oe]);var ce=V&31;us(e,u,W[ce]),u+=L[ce],ce>3&&(us(e,u,V>>5&8191),u+=ms[ce])}else us(e,u,I[V]),u+=D[V]}return us(e,u,I[256]),u+D[256]},bd=new Sa([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),gr=new mt(0),Md=function(i,e,t,n,r,s){var a=s.z||i.length,o=new mt(n+a+5*(1+Math.ceil(a/7e3))+r),c=o.subarray(n,o.length-r),l=s.l,u=(s.r||0)&7;if(e){u&&(c[0]=s.r>>3);for(var h=bd[e-1],f=h>>13,p=h&8191,g=(1<<t)-1,_=s.p||new In(32768),m=s.h||new In(g+1),d=Math.ceil(t/3),b=2*d,v=function(ve){return(i[ve]^i[ve+1]<<d^i[ve+2]<<b)&g},y=new Sa(25e3),S=new In(288),M=new In(32),E=0,x=0,T=s.i||0,A=0,O=s.w||0,P=0;T+2<a;++T){var B=v(T),C=T&32767,U=m[B];if(_[C]=U,m[B]=C,O<=T){var I=a-T;if((E>7e3||A>24576)&&(I>423||!l)){u=ru(i,c,0,y,S,M,x,A,P,T-P,u),A=E=x=0,P=T;for(var D=0;D<286;++D)S[D]=0;for(var D=0;D<30;++D)M[D]=0}var W=2,L=0,z=p,j=C-U&32767;if(I>2&&B==v(T-j))for(var K=Math.min(f,I)-1,ae=Math.min(32767,T),oe=Math.min(258,I);j<=ae&&--z&&C!=U;){if(i[T+W]==i[T+W-j]){for(var V=0;V<oe&&i[T+V]==i[T+V-j];++V);if(V>W){if(W=V,L=j,V>K)break;for(var ce=Math.min(j,V-2),k=0,D=0;D<ce;++D){var Y=T-j+D&32767,_e=_[Y],Pe=Y-_e&32767;Pe>k&&(k=Pe,U=Y)}}}C=U,U=_[C],j+=C-U&32767}if(L){y[A++]=268435456|No[W]<<18|nu[L];var ge=No[W]&31,ke=nu[L]&31;x+=ps[ge]+ms[ke],++S[257+ge],++M[ke],O=T+W,++E}else y[A++]=i[T],++S[i[T]]}}for(T=Math.max(T,O);T<a;++T)y[A++]=i[T],++S[i[T]];u=ru(i,c,l,y,S,M,x,A,P,T-P,u),l||(s.r=u&7|c[u/8|0]<<3,u-=7,s.h=m,s.p=_,s.i=T,s.w=O)}else{for(var T=s.w||0;T<a+l;T+=65535){var ft=T+65535;ft>=a&&(c[u/8|0]=l,ft=a),u=fu(c,u+1,i.subarray(T,ft))}s.i=a}return si(o,0,n+gs(u)+r)},Sd=(function(){for(var i=new Int32Array(256),e=0;e<256;++e){for(var t=e,n=9;--n;)t=(t&1&&-306674912)^t>>>1;i[e]=t}return i})(),xs=function(){var i=-1;return{p:function(e){for(var t=i,n=0;n<e.length;++n)t=Sd[t&255^e[n]]^t>>>8;i=t},d:function(){return~i}}},zo=function(){var i=1,e=0;return{p:function(t){for(var n=i,r=e,s=t.length|0,a=0;a!=s;){for(var o=Math.min(a+2655,s);a<o;++a)r+=n+=t[a];n=(n&65535)+15*(n>>16),r=(r&65535)+15*(r>>16)}i=n,e=r},d:function(){return i%=65521,e%=65521,(i&255)<<24|(i&65280)<<8|(e&255)<<8|e>>8}}},Ur=function(i,e,t,n,r){if(!r&&(r={l:1},e.dictionary)){var s=e.dictionary.subarray(-32768),a=new mt(s.length+i.length);a.set(s),a.set(i,s.length),i=a,r.w=s.length}return Md(i,e.level==null?6:e.level,e.mem==null?r.l?Math.ceil(Math.max(8,Math.min(13,Math.log(i.length)))*1.5):20:12+e.mem,t,n,r)},Ea=function(i,e){var t={};for(var n in i)t[n]=i[n];for(var n in e)t[n]=e[n];return t},ud=function(i,e,t){for(var n=i(),r=i.toString(),s=r.slice(r.indexOf("[")+1,r.lastIndexOf("]")).replace(/\s+/g,"").split(","),a=0;a<n.length;++a){var o=n[a],c=s[a];if(typeof o=="function"){e+=";"+c+"=";var l=o.toString();if(o.prototype)if(l.indexOf("[native code]")!=-1){var u=l.indexOf(" ",8)+1;e+=l.slice(u,l.indexOf("(",u))}else{e+=l;for(var h in o.prototype)e+=";"+c+".prototype."+h+"="+o.prototype[h].toString()}else e+=l}else t[c]=o}return e},Co=[],s0=function(i){var e=[];for(var t in i)i[t].buffer&&e.push((i[t]=new i[t].constructor(i[t])).buffer);return e},wd=function(i,e,t,n){if(!Co[t]){for(var r="",s={},a=i.length-1,o=0;o<a;++o)r=ud(i[o],r,s);Co[t]={c:ud(i[a],r,s),e:s}}var c=Ea({},Co[t].e);return i0(Co[t].c+";onmessage=function(e){for(var k in e.data)self[k]=e.data[k];onmessage="+e.toString()+"}",t,c,s0(c),n)},ys=function(){return[mt,In,Sa,ps,ms,va,hu,md,xd,_d,ba,vd,ri,Io,ii,Po,gs,si,nt,wa,Ms,_r,du]},_s=function(){return[mt,In,Sa,ps,ms,va,No,nu,gd,ji,yd,fs,ba,bd,gr,ri,Ri,us,Lo,Do,iu,hs,fu,ru,gs,si,Md,Ur,Ta,_r]},Ed=function(){return[pu,gu,At,xs,Sd]},Td=function(){return[mu,Cd]},Ad=function(){return[xu,At,zo]},Rd=function(){return[yu]},_r=function(i){return postMessage(i,[i.buffer])},du=function(i){return i&&{out:i.size&&new mt(i.size),dictionary:i.dictionary}},vs=function(i,e,t,n,r,s){var a=wd(t,n,r,function(o,c){a.terminate(),s(o,c)});return a.postMessage([i,e],e.consume?[i.buffer]:[]),function(){a.terminate()}},oi=function(i){return i.ondata=function(e,t){return postMessage([e,t],[e.buffer])},function(e){e.data.length?(i.push(e.data[0],e.data[1]),postMessage([e.data[0].length])):i.flush()}},bs=function(i,e,t,n,r,s,a){var o,c=wd(i,n,r,function(l,u){l?(c.terminate(),e.ondata.call(e,l)):Array.isArray(u)?u.length==1?(e.queuedSize-=u[0],e.ondrain&&e.ondrain(u[0])):(u[1]&&c.terminate(),e.ondata.call(e,l,u[0],u[1])):a(u)});c.postMessage(t),e.queuedSize=0,e.push=function(l,u){e.ondata||nt(5),o&&e.ondata(nt(4,0,1),null,!!u),e.queuedSize+=l.length,c.postMessage([l,o=u],[l.buffer])},e.terminate=function(){c.terminate()},s&&(e.flush=function(){c.postMessage([])})},Cn=function(i,e){return i[e]|i[e+1]<<8},$t=function(i,e){return(i[e]|i[e+1]<<8|i[e+2]<<16|i[e+3]<<24)>>>0},tu=function(i,e){return $t(i,e)+$t(i,e+4)*4294967296},At=function(i,e,t){for(;t;++e)i[e]=t,t>>>=8},pu=function(i,e){var t=e.filename;if(i[0]=31,i[1]=139,i[2]=8,i[8]=e.level<2?4:e.level==9?2:0,i[9]=3,e.mtime!=0&&At(i,4,Math.floor(new Date(e.mtime||Date.now())/1e3)),t){i[3]=8;for(var n=0;n<=t.length;++n)i[n+10]=t.charCodeAt(n)}},mu=function(i){(i[0]!=31||i[1]!=139||i[2]!=8)&&nt(6,"invalid gzip data");var e=i[3],t=10;e&4&&(t+=(i[10]|i[11]<<8)+2);for(var n=(e>>3&1)+(e>>4&1);n>0;n-=!i[t++]);return t+(e&2)},Cd=function(i){var e=i.length;return(i[e-4]|i[e-3]<<8|i[e-2]<<16|i[e-1]<<24)>>>0},gu=function(i){return 10+(i.filename?i.filename.length+1:0)},xu=function(i,e){var t=e.level,n=t==0?0:t<6?1:t==9?3:2;if(i[0]=120,i[1]=n<<6|(e.dictionary&&32),i[1]|=31-(i[0]<<8|i[1])%31,e.dictionary){var r=zo();r.p(e.dictionary),At(i,2,r.d())}},yu=function(i,e){return((i[0]&15)!=8||i[0]>>4>7||(i[0]<<8|i[1])%31)&&nt(6,"invalid zlib data"),(i[1]>>5&1)==+!e&&nt(6,"invalid zlib data: "+(i[1]&32?"need":"unexpected")+" dictionary"),(i[1]>>3&4)+2};ai=(function(){function i(e,t){if(typeof e=="function"&&(t=e,e={}),this.ondata=t,this.o=e||{},this.s={l:0,i:32768,w:32768,z:32768},this.b=new mt(98304),this.o.dictionary){var n=this.o.dictionary.subarray(-32768);this.b.set(n,32768-n.length),this.s.i=32768-n.length}}return i.prototype.p=function(e,t){this.ondata(Ur(e,this.o,0,0,this.s),t)},i.prototype.push=function(e,t){this.ondata||nt(5),this.s.l&&nt(4);var n=e.length+this.s.z;if(n>this.b.length){if(n>2*this.b.length-32768){var r=new mt(n&-32768);r.set(this.b.subarray(0,this.s.z)),this.b=r}var s=this.b.length-this.s.z;this.b.set(e.subarray(0,s),this.s.z),this.s.z=this.b.length,this.p(this.b,!1),this.b.set(this.b.subarray(-32768)),this.b.set(e.subarray(s),32768),this.s.z=e.length-s+32768,this.s.i=32766,this.s.w=32768}else this.b.set(e,this.s.z),this.s.z+=e.length;this.s.l=t&1,(this.s.z>this.s.w+8191||t)&&(this.p(this.b,t||!1),this.s.w=this.s.i,this.s.i-=2)},i.prototype.flush=function(){this.ondata||nt(5),this.s.l&&nt(4),this.p(this.b,!1),this.s.w=this.s.i,this.s.i-=2},i})(),Id=(function(){function i(e,t){bs([_s,function(){return[oi,ai]}],this,Fr.call(this,e,t),function(n){var r=new ai(n.data);onmessage=oi(r)},6,1)}return i})();Bn=(function(){function i(e,t){typeof e=="function"&&(t=e,e={}),this.ondata=t;var n=e&&e.dictionary&&e.dictionary.subarray(-32768);this.s={i:0,b:n?n.length:0},this.o=new mt(32768),this.p=new mt(0),n&&this.o.set(n)}return i.prototype.e=function(e){if(this.ondata||nt(5),this.d&&nt(4),!this.p.length)this.p=e;else if(e.length){var t=new mt(this.p.length+e.length);t.set(this.p),t.set(e,this.p.length),this.p=t}},i.prototype.c=function(e){this.s.i=+(this.d=e||!1);var t=this.s.b,n=wa(this.p,this.s,this.o);this.ondata(si(n,t,this.s.b),this.d),this.o=si(n,this.s.b-32768),this.s.b=this.o.length,this.p=si(this.p,this.s.p/8|0),this.s.p&=7},i.prototype.push=function(e,t){this.e(e),this.c(t)},i})(),_u=(function(){function i(e,t){bs([ys,function(){return[oi,Bn]}],this,Fr.call(this,e,t),function(n){var r=new Bn(n.data);onmessage=oi(r)},7,0)}return i})();su=(function(){function i(e,t){this.c=xs(),this.l=0,this.v=1,ai.call(this,e,t)}return i.prototype.push=function(e,t){this.c.p(e),this.l+=e.length,ai.prototype.push.call(this,e,t)},i.prototype.p=function(e,t){var n=Ur(e,this.o,this.v&&gu(this.o),t&&8,this.s);this.v&&(pu(n,this.o),this.v=0),t&&(At(n,n.length-8,this.c.d()),At(n,n.length-4,this.l)),this.ondata(n,t)},i.prototype.flush=function(){ai.prototype.flush.call(this)},i})(),a0=(function(){function i(e,t){bs([_s,Ed,function(){return[oi,ai,su]}],this,Fr.call(this,e,t),function(n){var r=new su(n.data);onmessage=oi(r)},8,1)}return i})();Uo=(function(){function i(e,t){this.v=1,this.r=0,Bn.call(this,e,t)}return i.prototype.push=function(e,t){if(Bn.prototype.e.call(this,e),this.r+=e.length,this.v){var n=this.p.subarray(this.v-1),r=n.length>3?mu(n):4;if(r>n.length){if(!t)return}else this.v>1&&this.onmember&&this.onmember(this.r-n.length);this.p=n.subarray(r),this.v=0}Bn.prototype.c.call(this,t),this.s.f&&!this.s.l&&!t&&(this.v=gs(this.s.p)+9,this.s={i:0},this.o=new mt(0),this.push(new mt(0),t))},i})(),Ld=(function(){function i(e,t){var n=this;bs([ys,Td,function(){return[oi,Bn,Uo]}],this,Fr.call(this,e,t),function(r){var s=new Uo(r.data);s.onmember=function(a){return postMessage(a)},onmessage=oi(s)},9,0,function(r){return n.onmember&&n.onmember(r)})}return i})();ou=(function(){function i(e,t){this.c=zo(),this.v=1,ai.call(this,e,t)}return i.prototype.push=function(e,t){this.c.p(e),ai.prototype.push.call(this,e,t)},i.prototype.p=function(e,t){var n=Ur(e,this.o,this.v&&(this.o.dictionary?6:2),t&&4,this.s);this.v&&(xu(n,this.o),this.v=0),t&&At(n,n.length-4,this.c.d()),this.ondata(n,t)},i.prototype.flush=function(){ai.prototype.flush.call(this)},i})(),l0=(function(){function i(e,t){bs([_s,Ad,function(){return[oi,ai,ou]}],this,Fr.call(this,e,t),function(n){var r=new ou(n.data);onmessage=oi(r)},10,1)}return i})();Oo=(function(){function i(e,t){Bn.call(this,e,t),this.v=e&&e.dictionary?2:1}return i.prototype.push=function(e,t){if(Bn.prototype.e.call(this,e),this.v){if(this.p.length<6&&!t)return;this.p=this.p.subarray(yu(this.p,this.v-1)),this.v=0}t&&(this.p.length<4&&nt(6,"invalid zlib data"),this.p=this.p.subarray(0,-4)),Bn.prototype.c.call(this,t)},i})(),Dd=(function(){function i(e,t){bs([ys,Rd,function(){return[oi,Bn,Oo]}],this,Fr.call(this,e,t),function(n){var r=new Oo(n.data);onmessage=oi(r)},11,0)}return i})();cu=(function(){function i(e,t){this.o=Fr.call(this,e,t)||{},this.G=Uo,this.I=Bn,this.Z=Oo}return i.prototype.i=function(){var e=this;this.s.ondata=function(t,n){e.ondata(t,n)}},i.prototype.push=function(e,t){if(this.ondata||nt(5),this.s)this.s.push(e,t);else{if(this.p&&this.p.length){var n=new mt(this.p.length+e.length);n.set(this.p),n.set(e,this.p.length)}else this.p=e;this.p.length>2&&(this.s=this.p[0]==31&&this.p[1]==139&&this.p[2]==8?new this.G(this.o):(this.p[0]&15)!=8||this.p[0]>>4>7||(this.p[0]<<8|this.p[1])%31?new this.I(this.o):new this.Z(this.o),this.i(),this.s.push(this.p,t),this.p=null)}},i})(),u0=(function(){function i(e,t){cu.call(this,e,t),this.queuedSize=0,this.G=Ld,this.I=_u,this.Z=Dd}return i.prototype.i=function(){var e=this;this.s.ondata=function(t,n,r){e.ondata(t,n,r)},this.s.ondrain=function(t){e.queuedSize-=t,e.ondrain&&e.ondrain(t)}},i.prototype.push=function(e,t){this.queuedSize+=e.length,cu.prototype.push.call(this,e,t)},i})();bu=function(i,e,t,n){for(var r in i){var s=i[r],a=e+r,o=n;Array.isArray(s)&&(o=Ea(n,s[1]),s=s[0]),s instanceof mt?t[a]=[s,o]:(t[a+="/"]=[new mt(0),o],bu(s,a,t,n))}},hd=typeof TextEncoder<"u"&&new TextEncoder,uu=typeof TextDecoder<"u"&&new TextDecoder,Fd=0;try{uu.decode(gr,{stream:!0}),Fd=1}catch{}Od=function(i){for(var e="",t=0;;){var n=i[t++],r=(n>127)+(n>223)+(n>239);if(t+r>i.length)return{s:e,r:si(i,t-1)};r?r==3?(n=((n&15)<<18|(i[t++]&63)<<12|(i[t++]&63)<<6|i[t++]&63)-65536,e+=String.fromCharCode(55296|n>>10,56320|n&1023)):r&1?e+=String.fromCharCode((n&31)<<6|i[t++]&63):e+=String.fromCharCode((n&15)<<12|(i[t++]&63)<<6|i[t++]&63):e+=String.fromCharCode(n)}},d0=(function(){function i(e){this.ondata=e,Fd?this.t=new TextDecoder:this.p=gr}return i.prototype.push=function(e,t){if(this.ondata||nt(5),t=!!t,this.t){this.ondata(this.t.decode(e,{stream:!0}),t),t&&(this.t.decode().length&&nt(8),this.t=null);return}this.p||nt(4);var n=new mt(this.p.length+e.length);n.set(this.p),n.set(e,this.p.length);var r=Od(n),s=r.s,a=r.r;t?(a.length&&nt(8),this.p=null):this.p=a,this.ondata(s,t)},i})(),p0=(function(){function i(e){this.ondata=e}return i.prototype.push=function(e,t){this.ondata||nt(5),this.d&&nt(4),this.ondata(yr(e),this.d=t||!1)},i})();Bd=function(i){return i==1?3:i<6?2:i==9?1:0},kd=function(i,e){return e+30+Cn(i,e+26)+Cn(i,e+28)},zd=function(i,e,t){var n=Cn(i,e+28),r=Mu(i.subarray(e+46,e+46+n),!(Cn(i,e+8)&2048)),s=e+46+n,a=$t(i,e+20),o=t&&a==4294967295?Hd(i,s):[a,$t(i,e+24),$t(i,e+42)],c=o[0],l=o[1],u=o[2];return[Cn(i,e+10),c,l,r,s+Cn(i,e+30)+Cn(i,e+32),u]},Hd=function(i,e){for(;Cn(i,e)!=1;e+=4+Cn(i,e+2));return[tu(i,e+12),tu(i,e+4),tu(i,e+20)]},xr=function(i){var e=0;if(i)for(var t in i){var n=i[t].length;n>65535&&nt(9),e+=n+4}return e},ds=function(i,e,t,n,r,s,a,o){var c=n.length,l=t.extra,u=o&&o.length,h=xr(l);At(i,e,a!=null?33639248:67324752),e+=4,a!=null&&(i[e++]=20,i[e++]=t.os),i[e]=20,e+=2,i[e++]=t.flag<<1|(s<0&&8),i[e++]=r&&8,i[e++]=t.compression&255,i[e++]=t.compression>>8;var f=new Date(t.mtime==null?Date.now():t.mtime),p=f.getFullYear()-1980;if((p<0||p>119)&&nt(10),At(i,e,p<<25|f.getMonth()+1<<21|f.getDate()<<16|f.getHours()<<11|f.getMinutes()<<5|f.getSeconds()>>1),e+=4,s!=-1&&(At(i,e,t.crc),At(i,e+4,s<0?-s-2:s),At(i,e+8,t.size)),At(i,e+12,c),At(i,e+14,h),e+=16,a!=null&&(At(i,e,u),At(i,e+6,t.attrs),At(i,e+10,a),e+=14),i.set(n,e),e+=c,h)for(var g in l){var _=l[g],m=_.length;At(i,e,+g),At(i,e+2,m),i.set(_,e+4),e+=4+m}return u&&(i.set(o,e),e+=u),e},Su=function(i,e,t,n,r){At(i,e,101010256),At(i,e+8,t),At(i,e+10,t),At(i,e+12,n),At(i,e+16,r)},Ma=(function(){function i(e){this.filename=e,this.c=xs(),this.size=0,this.compression=0}return i.prototype.process=function(e,t){this.ondata(null,e,t)},i.prototype.push=function(e,t){this.ondata||nt(5),this.c.p(e),this.size+=e.length,t&&(this.crc=this.c.d()),this.process(e,t||!1)},i})(),m0=(function(){function i(e,t){var n=this;t||(t={}),Ma.call(this,e),this.d=new ai(t,function(r,s){n.ondata(null,r,s)}),this.compression=8,this.flag=Bd(t.level)}return i.prototype.process=function(e,t){try{this.d.push(e,t)}catch(n){this.ondata(n,null,t)}},i.prototype.push=function(e,t){Ma.prototype.push.call(this,e,t)},i})(),g0=(function(){function i(e,t){var n=this;t||(t={}),Ma.call(this,e),this.d=new Id(t,function(r,s,a){n.ondata(r,s,a)}),this.compression=8,this.flag=Bd(t.level),this.terminate=this.d.terminate}return i.prototype.process=function(e,t){this.d.push(e,t)},i.prototype.push=function(e,t){Ma.prototype.push.call(this,e,t)},i})(),x0=(function(){function i(e){this.ondata=e,this.u=[],this.d=1}return i.prototype.add=function(e){var t=this;if(this.ondata||nt(5),this.d&2)this.ondata(nt(4+(this.d&1)*8,0,1),null,!1);else{var n=yr(e.filename),r=n.length,s=e.comment,a=s&&yr(s),o=r!=e.filename.length||a&&s.length!=a.length,c=r+xr(e.extra)+30;r>65535&&this.ondata(nt(11,0,1),null,!1);var l=new mt(c);ds(l,0,e,n,o,-1);var u=[l],h=function(){for(var m=0,d=u;m<d.length;m++){var b=d[m];t.ondata(null,b,!1)}u=[]},f=this.d;this.d=0;var p=this.u.length,g=Ea(e,{f:n,u:o,o:a,t:function(){e.terminate&&e.terminate()},r:function(){if(h(),f){var m=t.u[p+1];m?m.r():t.d=1}f=1}}),_=0;e.ondata=function(m,d,b){if(m)t.ondata(m,d,b),t.terminate();else if(_+=d.length,u.push(d),b){var v=new mt(16);At(v,0,134695760),At(v,4,e.crc),At(v,8,_),At(v,12,e.size),u.push(v),g.c=_,g.b=c+_+16,g.crc=e.crc,g.size=e.size,f&&g.r(),f=1}else f&&h()},this.u.push(g)}},i.prototype.end=function(){var e=this;if(this.d&2){this.ondata(nt(4+(this.d&1)*8,0,1),null,!0);return}this.d?this.e():this.u.push({r:function(){e.d&1&&(e.u.splice(-1,1),e.e())},t:function(){}}),this.d=3},i.prototype.e=function(){for(var e=0,t=0,n=0,r=0,s=this.u;r<s.length;r++){var a=s[r];n+=46+a.f.length+xr(a.extra)+(a.o?a.o.length:0)}for(var o=new mt(n+22),c=0,l=this.u;c<l.length;c++){var a=l[c];ds(o,e,a,a.f,a.u,-a.c-2,t,a.o),e+=46+a.f.length+xr(a.extra)+(a.o?a.o.length:0),t+=a.b}Su(o,e,this.u.length,n,t),this.ondata(null,o,!0),this.d=2},i.prototype.terminate=function(){for(var e=0,t=this.u;e<t.length;e++){var n=t[e];n.t()}this.d=2},i})();Vd=(function(){function i(){}return i.prototype.push=function(e,t){this.ondata(null,e,t)},i.compression=0,i})(),v0=(function(){function i(){var e=this;this.i=new Bn(function(t,n){e.ondata(null,t,n)})}return i.prototype.push=function(e,t){try{this.i.push(e,t)}catch(n){this.ondata(n,null,t)}},i.compression=8,i})(),b0=(function(){function i(e,t){var n=this;t<32e4?this.i=new Bn(function(r,s){n.ondata(null,r,s)}):(this.i=new _u(function(r,s,a){n.ondata(r,s,a)}),this.terminate=this.i.terminate)}return i.prototype.push=function(e,t){this.i.terminate&&(e=si(e,0)),this.i.push(e,t)},i.compression=8,i})(),M0=(function(){function i(e){this.onfile=e,this.k=[],this.o={0:Vd},this.p=gr}return i.prototype.push=function(e,t){var n=this;if(this.onfile||nt(5),this.p||nt(4),this.c>0){var r=Math.min(this.c,e.length),s=e.subarray(0,r);if(this.c-=r,this.d?this.d.push(s,!this.c):this.k[0].push(s),e=e.subarray(r),e.length)return this.push(e,t)}else{var a=0,o=0,c=void 0,l=void 0;this.p.length?e.length?(l=new mt(this.p.length+e.length),l.set(this.p),l.set(e,this.p.length)):l=this.p:l=e;for(var u=l.length,h=this.c,f=h&&this.d,p=function(){var d,b=$t(l,o);if(b==67324752){a=1,c=o,g.d=null,g.c=0;var v=Cn(l,o+6),y=Cn(l,o+8),S=v&2048,M=v&8,E=Cn(l,o+26),x=Cn(l,o+28);if(u>o+30+E+x){var T=[];g.k.unshift(T),a=2;var A=$t(l,o+18),O=$t(l,o+22),P=Mu(l.subarray(o+30,o+=30+E),!S);A==4294967295?(d=M?[-2]:Hd(l,o),A=d[0],O=d[1]):M&&(A=-1),o+=x,g.c=A;var B,C={name:P,compression:y,start:function(){if(C.ondata||nt(5),!A)C.ondata(null,gr,!0);else{var U=n.o[y];U||C.ondata(nt(14,"unknown compression type "+y,1),null,!1),B=A<0?new U(P):new U(P,A,O),B.ondata=function(L,z,j){C.ondata(L,z,j)};for(var I=0,D=T;I<D.length;I++){var W=D[I];B.push(W,!1)}n.k[0]==T&&n.c?n.d=B:B.push(gr,!0)}},terminate:function(){B&&B.terminate&&B.terminate()}};A>=0&&(C.size=A,C.originalSize=O),g.onfile(C)}return"break"}else if(h){if(b==134695760)return c=o+=12+(h==-2&&8),a=3,g.c=0,"break";if(b==33639248)return c=o-=4,a=3,g.c=0,"break"}},g=this;o<u-4;++o){var _=p();if(_==="break")break}if(this.p=gr,h<0){var m=a?l.subarray(0,c-12-(h==-2&&8)-($t(l,c-16)==134695760&&4)):l.subarray(0,o);f?f.push(m,!!a):this.k[+(a==2)].push(m)}if(a&2)return this.push(l.subarray(o),t);this.p=l.subarray(o)}t&&(this.c&&nt(13),this.p=null)},i.prototype.register=function(e){this.o[e.compression]=e},i})(),ko=typeof queueMicrotask=="function"?queueMicrotask:typeof setTimeout=="function"?setTimeout:function(i){i()}});function Ao(i,e){return(i.offset||0)+Math.max(0,e-i.start)/1e3*(i.rate||1)}function Qf(i,e,t){!i||i.kind!=="standing-dance"||(i.offset=Ao(i,t),i.start=t,i.rate=e)}function ed(i){let e="enya-dance-playback-v1",t={tempo:1,amplitude:1},n=null,r={};function s(l,u,h,f){return Number.isFinite(l)?Math.max(u,Math.min(h,l)):f}function a(l){let u={tempo:s(l.tempo,.5,1.5,t.tempo),amplitude:s(l.amplitude,.5,1.2,t.amplitude)};i?.(u),t=u;try{localStorage.setItem(e,JSON.stringify(t))}catch{}for(let h of Object.keys(r))r[h].input.value=t[h],r[h].output.textContent=t[h].toFixed(2)+"\xD7"}try{let l=JSON.parse(localStorage.getItem(e)||"{}");t={tempo:s(l.tempo,.5,1.5,1),amplitude:s(l.amplitude,.5,1.2,1)}}catch{}function o(){n&&(n.hidden=!0)}function c(){if(n){n.hidden=!n.hidden;return}n=document.createElement("section"),n.style.cssText="position:fixed;top:13%;left:6%;right:6%;z-index:9;background:#24212bf5;color:white;padding:20px;border:1px solid #666;border-radius:20px;font:16px -apple-system,sans-serif";let l=document.createElement("h3");l.textContent="\u821E\u8E48\u5E45\u5EA6\u4E0E\u8282\u594F",n.append(l);let u=document.createElement("p");u.textContent="1\xD7 \u4F7F\u7528\u9ED8\u8BA4\u5E45\u5EA6\u548C\u52A8\u4F5C\u6E90\u539F\u901F\u3002\u901F\u5EA6\u53D8\u5316\u4FDD\u6301\u5F53\u524D\u52A8\u4F5C\u8FDB\u5EA6\u3002",n.append(u);for(let[h,f,p,g]of[["amplitude","\u52A8\u4F5C\u5E45\u5EA6",.5,1.2],["tempo","\u64AD\u653E\u901F\u5EA6",.5,1.5]]){let _=document.createElement("label"),m=document.createElement("span"),d=document.createElement("output"),b=document.createElement("input");m.textContent=f+" ",d.textContent=t[h].toFixed(2)+"\xD7",b.type="range",b.min=p,b.max=g,b.step=.05,b.value=t[h],b.style.cssText="display:block;width:100%;margin:14px 0",b.setAttribute("aria-label",f),b.oninput=()=>a({...t,[h]:Number(b.value)}),_.append(m,d,b),n.append(_),r[h]={input:b,output:d}}for(let[h,f]of[["\u6062\u590D\u539F\u901F\u4E0E\u539F\u5E45\u5EA6",()=>a({tempo:1,amplitude:1})],["\u5B8C\u6210",o]]){let p=document.createElement("button");p.textContent=h,p.onclick=f,n.append(p)}document.body.append(n)}return{get:()=>({...t}),set:a,toggle:c,close:o}}var Jg={performance:"quality",balanced:"adaptive",powersave:"battery"};function ls(i){return Jg[i]||(["adaptive","quality","battery"].includes(i)?i:"adaptive")}function _a(i,e=2){let t=Number(i),n=Number.isFinite(t)&&t>0?t:1,r=Number(e),s=Number.isFinite(r)&&r>0?Math.min(r,2):2;return Math.min(n,s)}function td({now:i=()=>performance.now()}={}){let e="adaptive",t="nominal",n=!1,r=1,s=0,a=0,o=0,c=0,l=0,u=0,h=0,f=0,p=0,g=()=>e==="quality"?t==="critical"?30:60:e==="battery"?t==="critical"?20:30:t==="critical"?20:n||t==="serious"?30:60;function _(v,y,S){let M=_a(S,2),E=e==="quality"?4e6:e==="battery"?14e5:3e6,x=e==="quality"?t==="critical"?2e6:E:t==="critical"?1e6:t==="serious"?16e5:E,T=e==="quality"?1:r,A=Math.sqrt(x/Math.max(1,v*y));return Math.min(2,Math.max(.5,Math.min(M,A)*T))}function m(v={}){return v.mode&&(e=ls(v.mode),e==="quality"&&(r=1)),v.thermal&&["nominal","fair","serious","critical"].includes(v.thermal)&&(t=v.thermal),typeof v.lowPower=="boolean"&&(n=v.lowPower),s=0,a=0,o=0,h=0,f=0,b()}function d(v=i()){let y=1e3/g();return s&&v-s<y-.75?!1:(s&&v-s<1e3&&(c+=v-s,l++),s=v,o++,a||(a=v),v-a>=2e3&&(u=o*1e3/(v-a),e==="adaptive"&&(h=u<g()*.78?h+1:0,f=u>g()*.94?f+1:0,h>=2&&r>.65?(r=Math.max(.65,r-.1),h=0,p++):f>=4&&r<1&&(r=Math.min(1,r+.05),f=0,p++)),a=v,o=0),!0)}function b(){return{mode:e,thermal:t,lowPower:n,targetFPS:g(),fps:Math.round(u*10)/10,meanFrameMs:l?Math.round(c/l*10)/10:0,scale:r,changes:p}}return{begin:d,configure:m,ratio:_,snapshot:b,resetClock(){s=0,a=0,o=0}}}function nd(i,e){let t=document.createElement("section");t.id="lightingEditor",t.hidden=!0,t.style.cssText="position:fixed;left:5%;right:5%;bottom:21%;padding:18px;border-radius:20px;background:#211e29f5;color:white;z-index:10";let n=document.createElement("h3");n.textContent="\u91C7\u5149\u4E0E\u6750\u8D28",t.append(n);let r=new Map,s={exposure:1.05,warmth:.5,reflection:1,shadows:!0,shadowSize:1024,key:1.9,fill:1,rim:.9},a,o;function c(){let d=i.lightingState();for(let[b,v]of r)v.value=d[b];a&&(a.checked=d.shadows),o&&(o.value=d.shadowSize)}function l(d){i.setLighting(d),localStorage.setItem(e,JSON.stringify(i.lightingState())),c()}try{i.setLighting(JSON.parse(localStorage.getItem(e))||s)}catch{i.setLighting(s)}for(let[d,b,v,y]of[["exposure","\u753B\u9762\u4EAE\u5EA6",.65,1.45],["warmth","\u51B7\u6696\u91C7\u5149",0,1],["reflection","\u6750\u8D28\u9AD8\u5149",0,1.5],["key","\u4E3B\u5149\u5F3A\u5EA6",0,3],["fill","\u8865\u5149\u5F3A\u5EA6",0,3],["rim","\u8F6E\u5ED3\u5149",0,3]]){let S=document.createElement("label");S.textContent=b;let M=document.createElement("input");M.id="lighting_"+d,M.type="range",M.min=v,M.max=y,M.step=".01",M.style.width="100%",M.oninput=()=>l({[d]:Number(M.value)}),r.set(d,M),S.append(M),t.append(S)}for(let[d,b]of[["\u6062\u590D\u67D4\u5149",()=>l(s)],["\u5B8C\u6210",()=>{t.hidden=!0}]]){let v=document.createElement("button");v.textContent=d,v.onclick=b,t.append(v)}let u=document.createElement("label");u.textContent="\u67D4\u548C\u6295\u5F71",a=document.createElement("input"),a.type="checkbox",a.id="lighting_shadows",a.checked=i.lightingState().shadows,a.onchange=()=>l({shadows:a.checked}),u.append(a),t.append(u);let h=document.createElement("label");h.textContent="\u8D34\u56FE\u6E05\u6670\u5EA6\uFF08\u91CD\u65B0\u6253\u5F00\u540E\u751F\u6548\uFF09";let f=document.createElement("select");f.id="lighting_resolution",f.add(new Option("\u6700\u9AD84K \xB7 \u81EA\u52A8\u663E\u5B58\u9884\u7B97","4096")),f.add(new Option("2K \xB7 \u8282\u7701\u663E\u5B58","2048")),f.value=localStorage.getItem("snowTextureLimit")==="2048"?"2048":"4096",f.onchange=()=>localStorage.setItem("snowTextureLimit",f.value),h.append(f),t.append(h),o=document.createElement("select"),o.id="lighting_shadowSize";for(let d of[512,1024,2048])o.add(new Option(d+" \xB7 \u9634\u5F71",String(d)));o.value=i.lightingState().shadowSize,o.onchange=()=>l({shadowSize:Number(o.value)}),t.append(o);let p=document.createElement("select");p.id="renderBudget";for(let[d,b]of[["quality","\u6027\u80FD\u6A21\u5F0F \xB7 60\u5E27\u6EE1\u753B\u8D28 / 1G\u663E\u5B58"],["adaptive","\u666E\u901A\u6A21\u5F0F \xB7 \u667A\u80FD\u5E73\u8861 / 512M\u663E\u5B58"],["battery","\u7701\u7535\u6A21\u5F0F \xB7 30\u5E27\u4F4E\u8017 / 192M\u663E\u5B58"]])p.add(new Option(b,d));p.value=i.performanceState().mode,p.onchange=()=>{localStorage.setItem("snowRenderMode",p.value),i.setRenderBudget({mode:p.value})},t.append(p);let g=document.createElement("pre");g.style.cssText="white-space:pre-wrap;font-size:12px",g.id="renderMetrics",t.append(g);let _=()=>{let d=i.performanceState(),b=i.textureBudgetState?.(),v=d.mode==="quality"?"\u6027\u80FD\u6A21\u5F0F":d.mode==="battery"?"\u7701\u7535\u6A21\u5F0F":"\u666E\u901A\u6A21\u5F0F";g.textContent=`GPU \u6E32\u67D3 \xB7 ${v} \xB7 ${d.fps}\u5E27\uFF08\u76EE\u6807${d.targetFPS}\uFF09
\u7F13\u51B2 ${d.drawingBuffer.join("\xD7")} \xB7 \u6BD4\u4F8B ${d.pixelRatio.toFixed(2)}
\u8D34\u56FE\u9884\u7B97 ${b?`${b.estimatedMiB}/${b.budgetMiB} MiB`:"\u2014"} \xB7 \u9634\u5F71 ${i.lightingState().shadowMapSize}px
\u7ED8\u5236 ${d.drawCalls} \xB7 \u4E09\u89D2\u5F62 ${d.triangles}
\u70ED\u72B6\u6001 ${d.thermal} \xB7 ${d.lowPower?"\u4F4E\u7535\u91CF\u6A21\u5F0F":"\u6B63\u5E38\u4F9B\u7535\u7B56\u7565"}`},m=setInterval(()=>{t.hidden||_()},1e3);return t.style.maxHeight="58vh",t.style.overflowY="auto",document.body.append(t),c(),{toggle(){t.hidden=!t.hidden,_()},close(){t.hidden=!0},dispose(){clearInterval(m),t.remove()}}}function id(i,e=""){let t=String(i||"");return!(!/^[a-z0-9_./-]+$/i.test(t)||t.startsWith("/")||t.includes("\\")||t.split("/").some(n=>!n||n==="."||n==="..")||e&&!t.startsWith(e))}var Qg=new Uint32Array([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),Ai=(i,e)=>i>>>e|i<<32-e;function e0(i){if(!(i instanceof Uint8Array)||i.length>32*1024*1024)throw new Error("SHA-256 input limit");let e=new Uint32Array([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]),t=new Uint32Array(64),n=64*Math.ceil((i.length+9)/64),r=new Uint8Array(64),s=new DataView(r.buffer);for(let a=0;a<n;a+=64){r.fill(0),r.set(i.subarray(a,a+64)),i.length>=a&&i.length<a+64&&(r[i.length-a]=128),a+64===n&&(s.setUint32(56,Math.floor(i.length/536870912)),s.setUint32(60,i.length*8>>>0));for(let m=0;m<16;m++)t[m]=s.getUint32(m*4);for(let m=16;m<64;m++){let d=t[m-15],b=t[m-2];t[m]=(Ai(d,7)^Ai(d,18)^d>>>3)+t[m-16]+(Ai(b,17)^Ai(b,19)^b>>>10)+t[m-7]}let[o,c,l,u,h,f,p,g]=e;for(let m=0;m<64;m++){let d=g+(Ai(h,6)^Ai(h,11)^Ai(h,25))+(h&f^~h&p)+Qg[m]+t[m]>>>0,b=(Ai(o,2)^Ai(o,13)^Ai(o,22))+(o&c^o&l^c&l)>>>0;g=p,p=f,f=h,h=u+d>>>0,u=l,l=c,c=o,o=d+b>>>0}let _=[o,c,l,u,h,f,p,g];for(let m=0;m<8;m++)e[m]+=_[m]}return Array.from(e,a=>a.toString(16).padStart(8,"0")).join("")}async function $c(i){return globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",i)),e=>e.toString(16).padStart(2,"0")).join(""):e0(i)}var cs={entries:1024,file:128*1024*1024,total:128*1024*1024,archive:64*1024*1024,pixels:64e6},rd=new TextDecoder("utf-8",{fatal:!0});function sd(i,e=/^(manifest\.json|LICENSE\.txt|layers\/[a-z0-9_.-]+\.png)$/i,t=cs.archive,n=cs.total){if(![cs.total,192*1024*1024,384*1024*1024,1536*1024*1024].includes(n))throw new Error("\u8D44\u6E90\u5305\u89E3\u538B\u4E0A\u9650\u975E\u6CD5");if(![cs.archive,128*1024*1024,256*1024*1024,1024*1024*1024].includes(t)||!(i instanceof Uint8Array)||i.length<22||i.length>t)throw new Error("\u8D44\u6E90\u5305\u5927\u5C0F\u975E\u6CD5");let r=new DataView(i.buffer,i.byteOffset,i.byteLength),s=-1;for(let p=i.length-22;p>=Math.max(0,i.length-65557);p--)if(r.getUint32(p,!0)===101010256&&p+22+r.getUint16(p+20,!0)===i.length){s=p;break}if(s<0||r.getUint16(s+4,!0)||r.getUint16(s+6,!0))throw new Error("\u4E0D\u652F\u6301\u5206\u5377\u6216\u65E0\u6548 ZIP");let a=r.getUint16(s+10,!0),o=r.getUint32(s+16,!0),c=r.getUint32(s+12,!0);if(!a||a>cs.entries||o+c!==s||r.getUint16(s+8,!0)!==a)throw new Error("ZIP \u76EE\u5F55\u6216\u6570\u91CF\u975E\u6CD5");let l=new Set,u=new Map,h=o,f=0;for(let p=0;p<a;p++){if(h+46>s||r.getUint32(h,!0)!==33639248)throw new Error("ZIP \u76EE\u5F55\u635F\u574F");let g=r.getUint16(h+8,!0),_=r.getUint16(h+10,!0),m=r.getUint16(h+28,!0),d=r.getUint16(h+30,!0),b=r.getUint16(h+32,!0),v=r.getUint32(h+24,!0);if(h+46+m+d+b>s)throw new Error("ZIP \u76EE\u5F55\u8D8A\u754C");let y=rd.decode(i.subarray(h+46,h+46+m));if(!id(y)||l.has(y)||!e.test(y))throw new Error("\u975E\u6CD5\u6216\u91CD\u590D\u8D44\u6E90\u8DEF\u5F84");l.add(y),f+=v;let S=r.getUint32(h+38,!0)>>>16;if(g&1||![0,8].includes(_)||(S&61440)===40960||v>cs.file||f>n)throw new Error("\u52A0\u5BC6\u3001\u94FE\u63A5\u3001\u538B\u7F29\u65B9\u5F0F\u6216\u89E3\u538B\u5927\u5C0F\u4E0D\u652F\u6301");if(y==="manifest.json"&&v>1024*1024)throw new Error("manifest \u8FC7\u5927");let M=r.getUint32(h+42,!0);if(M+30>o||r.getUint32(M,!0)!==67324752)throw new Error("ZIP \u672C\u5730\u6761\u76EE\u975E\u6CD5");let E=r.getUint16(M+26,!0),x=r.getUint16(M+28,!0),T=r.getUint32(h+20,!0);if(M+30+E+x+T>o||rd.decode(i.subarray(M+30,M+30+E))!==y)throw new Error("ZIP \u672C\u5730\u76EE\u5F55\u4E0D\u4E00\u81F4");u.set(y,{offset:M+30+E+x,compressed:T,original:v,method:_}),h+=46+m+d+b}if(h!==s||!l.has("manifest.json"))throw new Error("\u7F3A\u5C11 manifest");return{names:l,total:f,entries:u}}var Jc=/^[a-zA-Z0-9_-]{1,96}$/,t0=/^[a-f0-9]{64}$/,n0=new Set(["geometry","animation","texture","audio","config"]);function Ro(i){if(i?.schema!=="snowbreak-skin/1"||!Jc.test(i.characterId)||!Jc.test(i.skinId))throw new Error("Invalid skin identity");if(!Array.isArray(i.resources)||!i.resources.length||i.resources.length>256)throw new Error("Invalid resource count");let e=new Set,t=i.resources.map(n=>{if(!Jc.test(n.role)||e.has(n.role)||!t0.test(n.assetId)||!n0.has(n.kind))throw new Error("Invalid resource identity");return e.add(n.role),{role:n.role,assetId:n.assetId,kind:n.kind}});if(!t.some(n=>n.role==="body"&&n.kind==="geometry"))throw new Error("Missing body geometry");return{schema:i.schema,characterId:i.characterId,skinId:i.skinId,resources:t}}function Qc({loadAsset:i,disposeAsset:e,onDisposeError:t=()=>{}}){if(typeof i!="function"||typeof e!="function")throw new Error("Asset adapter required");let n=0,r=null,s=null,a=!1;async function o(u){let h=await Promise.allSettled(u.map(({asset:f,descriptor:p})=>Promise.resolve().then(()=>e(f,p))));for(let f of h)if(f.status==="rejected")try{t(f.reason)}catch{}}async function c(u){if(a)throw new Error("Runtime disposed");let h=Ro(u),f=++n;s?.abort();let p=new AbortController;s=p;let g=await Promise.allSettled(h.resources.map(b=>Promise.resolve().then(()=>i(b,{signal:p.signal})))),_=g.flatMap((b,v)=>b.status==="fulfilled"?[{asset:b.value,descriptor:h.resources[v]}]:[]),m=g.find(b=>b.status==="rejected");if(f!==n||a||m){if(await o(_),f===n&&(s=null),f!==n||a)return{accepted:!1,reason:"superseded"};throw m.reason}let d=r;return r={manifest:h,resources:_},s=null,d&&await o(d.resources),f!==n||a?{accepted:!1,reason:"superseded"}:{accepted:!0,characterId:h.characterId,skinId:h.skinId}}async function l(){n++,s?.abort(),s=null;let u=r;r=null,u&&await o(u.resources)}return{load:c,clear:l,getAsset:u=>r?.resources.find(h=>h.descriptor.role===u)?.asset,async dispose(){a=!0,await l()},get current(){return r?{characterId:r.manifest.characterId,skinId:r.manifest.skinId,resources:r.resources.map(u=>({...u.descriptor})),originalInteractionVerified:!1}:null}}}function ad(i){let e=new DataView(i.buffer,i.byteOffset,i.byteLength),t,n,r;if(i.length>=33&&e.getUint32(0)===2303741511&&e.getUint32(4)===218765834&&e.getUint32(8)===13&&e.getUint32(12)===1229472850)t=e.getUint32(16),n=e.getUint32(20),r="image/png";else if(i.length>=26&&e.getUint32(0)===1380533830&&e.getUint32(8)===1464156752&&e.getUint32(4,!0)+8===i.length){let s,a,o=12;for(;o<i.length;){if(o+8>i.length)throw new Error("Truncated WebP chunk");let c=e.getUint32(o),l=e.getUint32(o+4,!0),u=o+8;if(u+l>i.length)throw new Error("WebP chunk outside asset");if(c===1095649613||c===1095650630)throw new Error("Animated textures are not supported");if(c===1448097880){if(l!==10||i[u]&2)throw new Error("Invalid WebP canvas");let h=f=>i[f]|i[f+1]<<8|i[f+2]<<16;a=[h(u+4)+1,h(u+7)+1]}if(c===1448097868){if(s||l<5||i[u]!==47)throw new Error("Invalid lossless WebP");let h=e.getUint32(u+1,!0);if(h>>>29)throw new Error("Unknown WebP version");s=[(h&16383)+1,(h>>>14&16383)+1]}o=u+l+(l&1)}if(o!==i.length||!s||a&&a.some((c,l)=>c!==s[l]))throw new Error("Lossless WebP size mismatch");[t,n]=s,r="image/webp"}else throw new Error("Texture must be PNG or lossless WebP");if(!t||!n||t>4096||n>4096)throw new Error("Texture dimensions exceed limit");return{width:t,height:n,mime:r}}function od(i){if(!Number.isInteger(i?.frames)||i.frames<2||i.frames>1800||!Number.isFinite(i.fps)||i.fps<=0||i.fps>120||!Array.isArray(i.tracks)||!i.tracks.length||i.tracks.length>512)throw new Error("Invalid animation bounds");if(i.encoding===void 0)return i;if(i.encoding!=="snowbreak-f32-tracks/1")throw new Error("Unknown animation encoding");let e=0,t=new Set,n=i.tracks.map(r=>{if(typeof r.bone!="string"||!r.bone.length||r.bone.length>128||t.has(r.bone))throw new Error("Invalid compact animation bone");t.add(r.bone);let s;if(r.constant!==void 0){if(r.values!==void 0||!Array.isArray(r.constant)||r.constant.length!==10||!r.constant.every(Number.isFinite))throw new Error("Invalid constant transform");let a=Float32Array.from(r.constant);e+=40,s=Array(i.frames).fill(a)}else{let a=i.frames*40;if(typeof r.values!="string"||r.values.length!==4*Math.ceil(a/3))throw new Error("Invalid packed transform size");let o=Uint8Array.from(atob(r.values),l=>l.charCodeAt(0));if(o.length!==a)throw new Error("Truncated animation track");let c=new Float32Array(o.buffer);if(!c.every(Number.isFinite))throw new Error("Non-finite packed transform");e+=a,s=Array.from({length:i.frames},(l,u)=>c.subarray(u*10,u*10+10))}if(e>32*1024*1024)throw new Error("Decoded animation exceeds limit");return{bone:r.bone,parent:r.parent,keys:s}});return{...i,tracks:n}}var ld={geometry:64,animation:64,texture:32,audio:16,config:8};function eu(i){if(typeof i!="function")throw new Error("Local asset reader required");return{async loadAsset(e,{signal:t}={}){let n=()=>{if(t?.aborted)throw new DOMException("Asset load aborted","AbortError")};if(n(),!/^[a-f0-9]{64}$/.test(e.assetId)||!Object.hasOwn(ld,e.kind))throw new Error("Invalid asset descriptor");let r=await i(e.assetId,{signal:t});n();let s=r instanceof Uint8Array?r:r instanceof ArrayBuffer?new Uint8Array(r):null;if(!s||!s.length||s.length>ld[e.kind]*1024*1024)throw new Error("Asset size/type limit");if(await $c(s)!==e.assetId)throw new Error("Asset integrity mismatch");n();let a=null;if(e.kind==="geometry"){let o=new DataView(s.buffer,s.byteOffset,s.byteLength);if(s.length<20||o.getUint32(0,!0)!==1179937895||o.getUint32(4,!0)!==2||o.getUint32(8,!0)!==s.length)throw new Error("Invalid GLB");let c=o.getUint32(12,!0);if(o.getUint32(16,!0)!==1313821514||c>s.length-20)throw new Error("Invalid GLB JSON");let l=JSON.parse(new TextDecoder().decode(s.subarray(20,20+c)));if((l.buffers||[]).some(u=>u.uri)||(l.images||[]).some(u=>u.uri))throw new Error("External GLB resource rejected")}else if(e.kind==="audio"){let o=new TextDecoder("ascii");if(s.length<12||o.decode(s.subarray(0,4))!=="RIFF"||o.decode(s.subarray(8,12))!=="WAVE")throw new Error("Invalid local WAV")}else e.kind==="texture"?a=ad(s):(e.kind==="animation"||e.kind==="config")&&(a=JSON.parse(new TextDecoder().decode(s)),e.kind==="animation"&&(a=od(a)));return{kind:e.kind,bytes:s,data:a}},disposeAsset(e){e.bytes=null,e.data=null}}}function Xd(i,e){let t=null;if(i.schema==="snowbreak-collection/1"||i.schema==="snowbreak-chibi-collection/1"){let s=i.schema==="snowbreak-chibi-collection/1";if(!/^[A-Za-z0-9_-]{1,64}$/.test(i.characterId)||!Array.isArray(i.variants)||(s?i.variants.length<1||i.variants.length>16:![1,2,4].includes(i.variants.length)))throw new Error("Invalid character collection");let a=new Set;if(t=i.variants.map(o=>{let c=s?/^[a-z0-9_]{1,32}$/.test(o.outfit):["normal","nude","underwear","lv2"].includes(o.outfit);if(!(s?o.mode==="standing":["standing","interaction"].includes(o.mode))||!c||o.id!==o.mode+"_"+o.outfit||a.has(o.id))throw new Error("Invalid collection variant");return a.add(o.id),{...o,manifest:Ro(o.manifest)}}),!a.has(i.defaultVariant)||t.some(o=>o.manifest.characterId!==i.characterId))throw new Error("Invalid collection default")}let n=t?t.map(s=>s.manifest):[Ro(i)],r=new Set(["manifest.json",...n.flatMap(s=>s.resources.map(a=>"assets/"+a.assetId))]);if(r.size!==e.size||[...r].some(s=>!e.has(s)))throw new Error("\u7F3A\u5931\u6216\u591A\u4F59\u8D44\u4EA7");return{variants:t,manifests:n}}async function wu(i,e="companion-snowbreak://local"){let t=await fetch(e+"/pkg-index/"+encodeURIComponent(i));if(!t.ok){let u=new Error("\u6D41\u5F0F\u89D2\u8272\u5305\u7D22\u5F15\u8BFB\u53D6\u5931\u8D25");throw u.status=t.status,u}let n=await t.json();if(!Array.isArray(n.names)||!n.manifest||typeof n.total!="number"||n.total>1536*1024*1024)throw new Error("\u89D2\u8272\u5305\u7D22\u5F15\u683C\u5F0F\u6216\u5927\u5C0F\u975E\u6CD5");let r=n.manifest,{variants:s,manifests:a}=Xd(r,new Set(n.names));async function o(u){let h=await fetch(e+"/pkg-entry/"+encodeURIComponent(i)+"/"+u);if(!h.ok)throw new Error("\u8D44\u6E90\u8BFB\u53D6\u5931\u8D25\uFF1A"+u.slice(0,12));return new Uint8Array(await h.arrayBuffer())}async function c(u){let h=s?.find(g=>g.id===u);if(s&&!h)throw new Error("Variant unavailable");let f=h?.manifest||a[0],p=Qc(eu(o));return await p.load(f),{runtime:p,manifest:f,selection:h?{id:h.id,mode:h.mode,outfit:h.outfit,...h.label?{label:h.label}:{}}:null,variants:s?.map(({id:g,mode:_,outfit:m,label:d})=>({id:g,mode:_,outfit:m,...d?{label:d}:{}}))||[],selectVariant:c}}let l;try{l=localStorage.getItem(r.characterId.toLowerCase()+"-collection-selection")}catch{}return c(s?.some(u=>u.id===l)?l:r.defaultVariant)}async function Eu(i){let e=sd(i,/^(manifest\.json|assets\/[a-f0-9]{64})$/,1073741824,1610612736),{inflateSync:t}=await Promise.resolve().then(()=>(Wd(),Gd));function n(l){let u=e.entries.get(l);if(!u)throw new Error("\u7F3A\u5C11\u8D44\u6E90\uFF1A"+l);let h=i.subarray(u.offset,u.offset+u.compressed),f=u.method===0?h.slice():t(h);if(f.length!==u.original)throw new Error("\u8D44\u6E90\u5305\u957F\u5EA6\u4E0D\u4E00\u81F4");return f}let r=JSON.parse(new TextDecoder("utf-8",{fatal:!0}).decode(n("manifest.json"))),{variants:s,manifests:a}=Xd(r,e.names);async function o(l){let u=s?.find(p=>p.id===l);if(s&&!u)throw new Error("Variant unavailable");let h=u?.manifest||a[0],f=Qc(eu(async p=>n("assets/"+p)));return await f.load(h),{runtime:f,manifest:h,selection:u?{id:u.id,mode:u.mode,outfit:u.outfit,...u.label?{label:u.label}:{}}:null,variants:s?.map(({id:p,mode:g,outfit:_,label:m})=>({id:p,mode:g,outfit:_,...m?{label:m}:{}}))||[],selectVariant:o}}let c;try{c=localStorage.getItem(r.characterId.toLowerCase()+"-collection-selection")}catch{}return o(s?.some(l=>l.id===c)?c:r.defaultVariant)}function qd(i,e,t=4096,n=null){let r=n==="quality"||n==="performance",s=n==="battery"||n==="powersave",a=s||t===2048?2048:4096,c=(r?1024:s?192:n==="adaptive"||n==="balanced"?512:e.current.characterId==="Fenny"?256:320)*(a===2048&&!s?.5:1)*1024**2,l=new Map,u=r?4096:s?512:1024,h=r?2048:s?512:1024;for(let _ of i?.materials||[])if(_.renderState?.opacity!==0)for(let[m,d]of[["diffuseAssetId",!1],["normalAssetId",!0],["ormAssetId",!0],["hairHighlightAssetId",!0],["faceShadowAssetId",!0]]){let b=_[m];if(!b)continue;let v=(d?"normal:":"")+b,y=e.getAsset("texture_"+b)?.data;if(!y||![y.width,y.height].every(T=>Number.isInteger(T)&&T>0&&T<=4096))throw new Error("Missing texture dimensions");let S=/^(ma_|house_)/i.test(_.name),M=d?10:S?r?150:5:/head|face|eye/i.test(_.name)?1e3:/body00/i.test(_.name)?500:/body01/i.test(_.name)?400:/hair/i.test(_.name)?120:60,E=Math.min(a,d?u:S?h:4096),x=l.get(v);if(x){x.priority=Math.max(x.priority,M),x.cap=Math.max(x.cap,E);continue}l.set(v,{key:v,id:b,normal:d,width:y.width,height:y.height,cap:E,priority:M})}function f(_){let m=Math.min(1,_.cap/Math.max(_.width,_.height));return[Math.max(1,Math.round(_.width*m)),Math.max(1,Math.round(_.height*m))]}let p=_=>{let[m,d]=f(_);return m*d*4*4/3},g=()=>[...l.values()].reduce((_,m)=>_+p(m),0);for(;g()>c;){let _=[...l.values()].filter(m=>m.cap>512&&Math.max(m.width,m.height)>512).map(m=>({e:m,saving:p(m)-p({...m,cap:m.cap/2})})).filter(m=>m.saving>0).sort((m,d)=>m.e.priority/m.saving-d.e.priority/d.saving);if(!_.length)throw new Error("Texture memory budget exceeded");_[0].e.cap/=2}return{limitFor:(_,m=!1)=>l.get((m?"normal:":"")+_)?.cap||1024,snapshot:()=>({requestedLimit:a,budgetMiB:c/1024**2,estimatedMiB:Math.round(g()/1024**2*10)/10,textures:[...l.values()].map(_=>({id:_.id,normal:_.normal,source:[_.width,_.height],size:f(_)}))})}}var Yd=["map","alphaMap","aoMap","bumpMap","displacementMap","emissiveMap","envMap","lightMap","metalnessMap","normalMap","roughnessMap","specularMap","specularIntensityMap","specularColorMap","clearcoatMap","clearcoatNormalMap","clearcoatRoughnessMap","sheenColorMap","sheenRoughnessMap","transmissionMap","thicknessMap","iridescenceMap","iridescenceThicknessMap","anisotropyMap","matcap","gradientMap"];function E0(i){if(!i||typeof i!="object")return;let e=i.image;if(e&&typeof e=="object"){if("onload"in e&&(e.onload=null),"onerror"in e&&(e.onerror=null),typeof e.close=="function")try{e.close()}catch{}else if(e.tagName==="CANVAS")e.width=0,e.height=0;else if(typeof e.src=="string"){if(e.src.startsWith("blob:")&&typeof URL<"u"&&typeof URL.revokeObjectURL=="function")try{URL.revokeObjectURL(e.src)}catch{}e.src=""}}i.image=null}function T0(i,e){if(!i||typeof i!="object")return;for(let n of Yd){let r=i[n];r?.isTexture&&e.add(r)}let t=[i.uniforms,i.userData?.iosUniforms,i.userData?.shaderUniforms];for(let n of t)if(!(!n||typeof n!="object"))for(let r of Object.values(n)){let s=r?.value;if(s?.isTexture)e.add(s);else if(Array.isArray(s))for(let a of s)a?.isTexture&&e.add(a)}i.userData?.previewMap?.isTexture&&e.add(i.userData.previewMap)}function A0(i,e){if(!i||typeof i!="object")return;for(let n of Yd){let r=i[n];r?.isTexture&&!e.has(r)&&(i[n]=null)}let t=[i.uniforms,i.userData?.iosUniforms,i.userData?.shaderUniforms];for(let n of t)if(!(!n||typeof n!="object")){for(let r of Object.values(n))if(r?.value?.isTexture&&!e.has(r.value))r.value=null;else if(Array.isArray(r?.value))for(let s=0;s<r.value.length;s++)r.value[s]?.isTexture&&!e.has(r.value[s])&&(r.value[s]=null)}i.userData?.previewMap?.isTexture&&!e.has(i.userData.previewMap)&&(i.userData.previewMap=null)}function R0(i=[],{extraGeometries:e=[],extraMaterials:t=[],extraTextures:n=[],extraSkeletons:r=[],extraRenderTargets:s=[],preserveTextures:a=null,preserveMaterials:o=null,preserveGeometries:c=null}={}){let l=a instanceof Set?a:new Set(a||[]),u=o instanceof Set?o:new Set(o||[]),h=c instanceof Set?c:new Set(c||[]),f=new Set,p=new Set,g=new Set,_=new Set,m=new Set;for(let x of r||[])x&&f.add(x);for(let x of e||[])x&&p.add(x);for(let x of t||[])x&&g.add(x);for(let x of n||[])x&&_.add(x);for(let x of s||[])x&&m.add(x);let d=Array.isArray(i)?i:[i];for(let x of d){if(!x||typeof x!="object")continue;x.background?.isTexture&&_.add(x.background),x.environment?.isTexture&&_.add(x.environment);let T=A=>{if(!(!A||typeof A!="object")){if(A.isSkinnedMesh&&A.skeleton&&f.add(A.skeleton),A.geometry&&p.add(A.geometry),A.material){let O=Array.isArray(A.material)?A.material:[A.material];for(let P of O)P&&g.add(P)}A.shadow?.map&&m.add(A.shadow.map),A.isMesh&&Array.isArray(A.morphTargetInfluences)&&(A.morphTargetInfluences=null)}};typeof x.traverse=="function"?x.traverse(T):T(x)}for(let x of g)T0(x,_);let b=0,v=0;for(let x of f)x.boneTexture&&!l.has(x.boneTexture)&&(x.boneTexture.dispose?.(),x.boneTexture=null,b++),typeof x.dispose=="function"&&x.dispose(),x.boneTexture&&!l.has(x.boneTexture)&&(x.boneTexture=null),v++;let y=0;for(let x of m)x.dispose?.(),y++;let S=0;for(let x of _)l.has(x)||(x.dispose?.(),E0(x),S++);let M=0;for(let x of g)u.has(x)||(A0(x,l),x.dispose?.(),M++);let E=0;for(let x of p)h.has(x)||(x.dispose?.(),E++);return{skeletons:v,boneTextures:b,renderTargets:y,textures:S,materials:M,geometries:E}}function Zd({renderer:i,roots:e=[],subsystems:t=[],collections:n=[],arrays:r=[],detachNodes:s=[],extraGeometries:a=[],extraMaterials:o=[],extraTextures:c=[],extraSkeletons:l=[],extraRenderTargets:u=[]}={}){i?.setAnimationLoop?.(null);for(let f of t)f?.dispose?.();let h=R0(e,{extraGeometries:a,extraMaterials:o,extraTextures:c,extraSkeletons:l,extraRenderTargets:u});for(let f of n)f?.clear?.();for(let f of r)Array.isArray(f)&&(f.length=0);for(let f of s)f?.removeFromParent?.();return i?.renderLists?.dispose?.(),i?.dispose?.(),h}function Or(i,e=0){return typeof i=="number"&&Number.isFinite(i)?i:e}function Ki(i,e=0){return Math.max(0,Math.round(Or(i,e)))}function jd({initialPaused:i=!1,isDisposed:e=()=>!1,isDocumentHidden:t=()=>!!(typeof document<"u"&&document.hidden),onStart:n=()=>{},onStop:r=()=>{},onPauseTransition:s=()=>{}}={}){let a=!!i,o=!1,c=!1,l=()=>!!(e()||a||o||t());function u(){if(!!l()){let _=c;return c=!1,r(),_&&s(),!1}return c||(c=!0,n()),!0}function h(g){let _=!!g,m=l();a=_;let d=l();return!m&&d&&s(),u()}function f(g){let _=!!g,m=l();o=_;let d=l();return!m&&d&&s(),u()}function p(){return l()?(c=!1,r(),!1):(c=!1,r(),c=!0,n(),!0)}return{sync:u,setPaused:h,setPageHidden:f,forceRestart:p,isHostPaused:()=>a,isEffectivePaused:l,isRunning:()=>c}}function Kd(){let i=0;return{rebase(e){i=Ki(e,0)},consumeDelta(e){let t=Ki(e,0),n=Math.max(0,t-i);return i=t,n}}}function $d({renderer:i,canvas:e,budgetSnap:t={},postFxSnap:n=null,frames:r=void 0,totalFrames:s=0,probe:a=null,isPaused:o=!1,fallbackPixelRatio:c=1,backend:l=null,gpuTimingAvailable:u=null}={}){let h=!!o,f=i?.getContext?.(),p=Ki(f?.drawingBufferWidth??e?.width,0),g=Ki(f?.drawingBufferHeight??e?.height,0),_=Ki(i?.info?.memory?.textures,0),m=Ki(i?.info?.memory?.geometries,0),d=Ki(i?.info?.render?.calls,0),b=Ki(i?.info?.render?.triangles,0),v=typeof i?.getPixelRatio=="function"?i.getPixelRatio():c,y=Math.round(Or(v,c)*1e3)/1e3,S=Ki(r!==void 0?r:s,0),M=a?a.consumeDelta(S):0,E={...t,fps:h?0:Or(t.fps,0),frames:S,frameDelta:M,paused:h,drawingBuffer:[p,g],drawingBufferWidth:p,drawingBufferHeight:g,pixelRatio:y,drawCalls:d,triangles:b,textures:_,geometries:m,gpuResources:{textures:_,geometries:m}};return n!==null&&(E.postFx=n),l!==null&&(E.backend=l),u!==null&&(E.gpuTimingAvailable=!!u),E}function Jd(i,{doc:e=typeof document<"u"?document:null,win:t=typeof window<"u"?window:null,includeFocus:n=!0}={}){let r=()=>{i.sync()},s=()=>{i.setPageHidden(!0)},a=()=>{i.setPageHidden(!1)};return e?.addEventListener?.("visibilitychange",r),n&&t?.addEventListener?.("focus",r),t?.addEventListener?.("pagehide",s),t?.addEventListener?.("pageshow",a),()=>{e?.removeEventListener?.("visibilitychange",r),n&&t?.removeEventListener?.("focus",r),t?.removeEventListener?.("pagehide",s),t?.removeEventListener?.("pageshow",a)}}function Tu(i,e,{lighting:t,postFx:n,disablePostFx:r=!1}={}){let s=e?i.configure(e):i.snapshot();return t?.setBudget?.(s),n?.setBudget?.(s),n?.setEnabled?.(!r&&s.mode!=="battery"),s}function Qd({width:i,height:e,paused:t=!1,hasViewport:n=!1,minSize:r=32}={}){let s=Or(i,0),a=Or(e,0);return!!(s<r||a<r||t&&n)}function ep({wasPaused:i=!1,isEffectivePaused:e=!1,viewportDirty:t=!1,viewport:n=null,width:r=0,height:s=0,onFit:a=()=>{},onRender:o=()=>{}}={}){if(!i||e)return!1;let c=Or(r,0),l=Or(s,0);return(t||!n||n.w!==c||n.h!==l)&&a(),o(),!0}var zp=0,uh=1,Hp=2;var io=1,Hl=2,ia=3,Hn=0,Un=1,_n=2,ki=0,ra=1,hh=2,fh=3,dh=4,Vp=5;var Kr=100,Gp=101,Wp=102,Xp=103,qp=104,Yp=200,Zp=201,jp=202,Kp=203,ph=204,mh=205,$p=206,Jp=207,Qp=208,em=209,tm=210,nm=211,im=212,rm=213,sm=214,ml=0,gl=1,xl=2,Bs=3,yl=4,_l=5,vl=6,bl=7,gh=0,am=1,om=2,Yn=0,xh=1,yh=2,_h=3,ro=4,vh=5,bh=6,Mh=7,$u="attached",lm="detached",Sh=300,Rr=301,$r=302,Vl=303,Gl=304,so=306,qn=1e3,ci=1001,ks=1002,Qt=1003,Wl=1004;var Jr=1005;var Ht=1006,sa=1007;var bi=1008;var En=1009,wh=1010,Eh=1011,aa=1012,Xl=1013,Mi=1014,Zn=1015,jn=1016,ql=1017,Yl=1018,oa=1020,Th=35902,Ah=35899,Rh=1021,Ch=1022,Tn=1023,Li=1026,Cr=1027,Zl=1028,jl=1029,Ir=1030,Kl=1031;var $l=1033,ao=33776,oo=33777,lo=33778,co=33779,Jl=35840,Ql=35841,ec=35842,tc=35843,nc=36196,ic=37492,rc=37496,sc=37488,ac=37489,uo=37490,oc=37491,lc=37808,cc=37809,uc=37810,hc=37811,fc=37812,dc=37813,pc=37814,mc=37815,gc=37816,xc=37817,yc=37818,_c=37819,vc=37820,bc=37821,Mc=36492,Sc=36494,wc=36495,Ec=36283,Tc=36284,ho=36285,Ac=36286;var Gr=2300,Wr=2301,fl=2302,Ju=2303,Qu=2400,eh=2401,th=2402,cm=2500;var Ih=0,fo=1,la=2,um=3200;var Rc=0,hm=1,Kn="",Xt="srgb",Nn="srgb-linear",Oa="linear",Pt="srgb";var dl=7680;var fm=519,dm=512,pm=513,mm=514,Cc=515,gm=516,xm=517,Ic=518,ym=519,Ph=35044,Lh=35048;var Nh="300 es",yi=2e3,zs=2001;function C0(i){for(let e=i.length-1;e>=0;--e)if(i[e]>=65535)return!0;return!1}function I0(i){return ArrayBuffer.isView(i)&&!(i instanceof DataView)}function Hs(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function _m(){let i=Hs("canvas");return i.style.display="block",i}var tp={},Vs=null;function Ba(...i){let e="THREE."+i.shift();Vs?Vs("log",e,...i):console.log(e,...i)}function vm(i){let e=i[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=i[1];t&&t.isStackTrace?i[0]+=" "+t.getLocation():i[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return i}function it(...i){i=vm(i);let e="THREE."+i.shift();if(Vs)Vs("warn",e,...i);else{let t=i[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...i)}}function ht(...i){i=vm(i);let e="THREE."+i.shift();if(Vs)Vs("error",e,...i);else{let t=i[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...i)}}function Vr(...i){let e=i.join(" ");e in tp||(tp[e]=!0,it(...i))}function bm(i,e,t){return new Promise(function(n,r){function s(){switch(i.clientWaitSync(e,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:r();break;case i.TIMEOUT_EXPIRED:setTimeout(s,t);break;default:n()}}setTimeout(s,t)})}var Mm={[ml]:gl,[xl]:vl,[yl]:bl,[Bs]:_l,[gl]:ml,[vl]:xl,[bl]:yl,[_l]:Bs},Ni=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n===void 0?!1:n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let r=n[e];if(r!==void 0){let s=r.indexOf(t);s!==-1&&r.splice(s,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let r=n.slice(0);for(let s=0,a=r.length;s<a;s++)r[s].call(this,e);e.target=null}}},Mn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],np=1234567,Ua=Math.PI/180,Xr=180/Math.PI;function _i(){let i=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(Mn[i&255]+Mn[i>>8&255]+Mn[i>>16&255]+Mn[i>>24&255]+"-"+Mn[e&255]+Mn[e>>8&255]+"-"+Mn[e>>16&15|64]+Mn[e>>24&255]+"-"+Mn[t&63|128]+Mn[t>>8&255]+"-"+Mn[t>>16&255]+Mn[t>>24&255]+Mn[n&255]+Mn[n>>8&255]+Mn[n>>16&255]+Mn[n>>24&255]).toLowerCase()}function Mt(i,e,t){return Math.max(e,Math.min(t,i))}function Dh(i,e){return(i%e+e)%e}function P0(i,e,t,n,r){return n+(i-e)*(r-n)/(t-e)}function L0(i,e,t){return i!==e?(t-i)/(e-i):0}function Fa(i,e,t){return(1-t)*i+t*e}function N0(i,e,t,n){return Fa(i,e,1-Math.exp(-t*n))}function D0(i,e=1){return e-Math.abs(Dh(i,e*2)-e)}function U0(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*(3-2*i))}function F0(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*i*(i*(i*6-15)+10))}function O0(i,e){return i+Math.floor(Math.random()*(e-i+1))}function B0(i,e){return i+Math.random()*(e-i)}function k0(i){return i*(.5-Math.random())}function z0(i){i!==void 0&&(np=i);let e=np+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function H0(i){return i*Ua}function V0(i){return i*Xr}function G0(i){return i>0&&Number.isInteger(i)&&2**Math.round(Math.log2(i))===i}function W0(i){return Math.pow(2,Math.ceil(Math.log(i)/Math.LN2))}function X0(i){return Math.pow(2,Math.floor(Math.log(i)/Math.LN2))}function q0(i,e,t,n,r){let s=Math.cos,a=Math.sin,o=s(t/2),c=a(t/2),l=s((e+n)/2),u=a((e+n)/2),h=s((e-n)/2),f=a((e-n)/2),p=s((n-e)/2),g=a((n-e)/2);switch(r){case"XYX":i.set(o*u,c*h,c*f,o*l);break;case"YZY":i.set(c*f,o*u,c*h,o*l);break;case"ZXZ":i.set(c*h,c*f,o*u,o*l);break;case"XZX":i.set(o*u,c*g,c*p,o*l);break;case"YXY":i.set(c*p,o*u,c*g,o*l);break;case"ZYZ":i.set(c*g,c*p,o*u,o*l);break;default:it("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+r)}}function xi(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return i/4294967295;case Uint16Array:return i/65535;case Uint8Array:case Uint8ClampedArray:return i/255;case Int32Array:return Math.max(i/2147483647,-1);case Int16Array:return Math.max(i/32767,-1);case Int8Array:return Math.max(i/127,-1);default:throw new Error("THREE.MathUtils: Invalid component type.")}}function Dt(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return Math.round(i*4294967295);case Uint16Array:return Math.round(i*65535);case Uint8Array:case Uint8ClampedArray:return Math.round(i*255);case Int32Array:return Math.round(i*2147483647);case Int16Array:return Math.round(i*32767);case Int8Array:return Math.round(i*127);default:throw new Error("THREE.MathUtils: Invalid component type.")}}var be={DEG2RAD:Ua,RAD2DEG:Xr,generateUUID:_i,clamp:Mt,euclideanModulo:Dh,mapLinear:P0,inverseLerp:L0,lerp:Fa,damp:N0,pingpong:D0,smoothstep:U0,smootherstep:F0,randInt:O0,randFloat:B0,randFloatSpread:k0,seededRandom:z0,degToRad:H0,radToDeg:V0,isPowerOfTwo:G0,ceilPowerOfTwo:W0,floorPowerOfTwo:X0,setQuaternionFromProperEuler:q0,normalize:Dt,denormalize:xi},kh=class kh{constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6],this.y=r[1]*t+r[4]*n+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Mt(this.x,e.x,t.x),this.y=Mt(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=Mt(this.x,e,t),this.y=Mt(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Mt(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(Mt(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),r=Math.sin(t),s=this.x-e.x,a=this.y-e.y;return this.x=s*n-a*r+e.x,this.y=s*r+a*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}};kh.prototype.isVector2=!0;var ct=kh,Ye=class{constructor(e=0,t=0,n=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=r}static slerpFlat(e,t,n,r,s,a,o){let c=n[r+0],l=n[r+1],u=n[r+2],h=n[r+3],f=s[a+0],p=s[a+1],g=s[a+2],_=s[a+3];if(h!==_||c!==f||l!==p||u!==g){let m=c*f+l*p+u*g+h*_;m<0&&(f=-f,p=-p,g=-g,_=-_,m=-m);let d=1-o;if(m<.9995){let b=Math.acos(m),v=Math.sin(b);d=Math.sin(d*b)/v,o=Math.sin(o*b)/v,c=c*d+f*o,l=l*d+p*o,u=u*d+g*o,h=h*d+_*o}else{c=c*d+f*o,l=l*d+p*o,u=u*d+g*o,h=h*d+_*o;let b=1/Math.sqrt(c*c+l*l+u*u+h*h);c*=b,l*=b,u*=b,h*=b}}e[t]=c,e[t+1]=l,e[t+2]=u,e[t+3]=h}static multiplyQuaternionsFlat(e,t,n,r,s,a){let o=n[r],c=n[r+1],l=n[r+2],u=n[r+3],h=s[a],f=s[a+1],p=s[a+2],g=s[a+3];return e[t]=o*g+u*h+c*p-l*f,e[t+1]=c*g+u*f+l*h-o*p,e[t+2]=l*g+u*p+o*f-c*h,e[t+3]=u*g-o*h-c*f-l*p,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,r){return this._x=e,this._y=t,this._z=n,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,r=e._y,s=e._z,a=e._order,o=Math.cos,c=Math.sin,l=o(n/2),u=o(r/2),h=o(s/2),f=c(n/2),p=c(r/2),g=c(s/2);switch(a){case"XYZ":this._x=f*u*h+l*p*g,this._y=l*p*h-f*u*g,this._z=l*u*g+f*p*h,this._w=l*u*h-f*p*g;break;case"YXZ":this._x=f*u*h+l*p*g,this._y=l*p*h-f*u*g,this._z=l*u*g-f*p*h,this._w=l*u*h+f*p*g;break;case"ZXY":this._x=f*u*h-l*p*g,this._y=l*p*h+f*u*g,this._z=l*u*g+f*p*h,this._w=l*u*h-f*p*g;break;case"ZYX":this._x=f*u*h-l*p*g,this._y=l*p*h+f*u*g,this._z=l*u*g-f*p*h,this._w=l*u*h+f*p*g;break;case"YZX":this._x=f*u*h+l*p*g,this._y=l*p*h+f*u*g,this._z=l*u*g-f*p*h,this._w=l*u*h-f*p*g;break;case"XZY":this._x=f*u*h-l*p*g,this._y=l*p*h-f*u*g,this._z=l*u*g+f*p*h,this._w=l*u*h+f*p*g;break;default:it("Quaternion: .setFromEuler() encountered an unknown order: "+a)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,r=Math.sin(n);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],r=t[4],s=t[8],a=t[1],o=t[5],c=t[9],l=t[2],u=t[6],h=t[10],f=n+o+h;if(f>0){let p=.5/Math.sqrt(f+1);this._w=.25/p,this._x=(u-c)*p,this._y=(s-l)*p,this._z=(a-r)*p}else if(n>o&&n>h){let p=2*Math.sqrt(1+n-o-h);this._w=(u-c)/p,this._x=.25*p,this._y=(r+a)/p,this._z=(s+l)/p}else if(o>h){let p=2*Math.sqrt(1+o-n-h);this._w=(s-l)/p,this._x=(r+a)/p,this._y=.25*p,this._z=(c+u)/p}else{let p=2*Math.sqrt(1+h-n-o);this._w=(a-r)/p,this._x=(s+l)/p,this._y=(c+u)/p,this._z=.25*p}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Mt(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let r=Math.min(1,t/n);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,r=e._y,s=e._z,a=e._w,o=t._x,c=t._y,l=t._z,u=t._w;return this._x=n*u+a*o+r*l-s*c,this._y=r*u+a*c+s*o-n*l,this._z=s*u+a*l+n*c-r*o,this._w=a*u-n*o-r*c-s*l,this._onChangeCallback(),this}slerp(e,t){let n=e._x,r=e._y,s=e._z,a=e._w,o=this.dot(e);o<0&&(n=-n,r=-r,s=-s,a=-a,o=-o);let c=1-t;if(o<.9995){let l=Math.acos(o),u=Math.sin(l);c=Math.sin(c*l)/u,t=Math.sin(t*l)/u,this._x=this._x*c+n*t,this._y=this._y*c+r*t,this._z=this._z*c+s*t,this._w=this._w*c+a*t,this._onChangeCallback()}else this._x=this._x*c+n*t,this._y=this._y*c+r*t,this._z=this._z*c+s*t,this._w=this._w*c+a*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),r=Math.sqrt(1-n),s=Math.sqrt(n);return this.set(r*Math.sin(e),r*Math.cos(e),s*Math.sin(t),s*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},zh=class zh{constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(ip.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(ip.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[3]*n+s[6]*r,this.y=s[1]*t+s[4]*n+s[7]*r,this.z=s[2]*t+s[5]*n+s[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,s=e.elements,a=1/(s[3]*t+s[7]*n+s[11]*r+s[15]);return this.x=(s[0]*t+s[4]*n+s[8]*r+s[12])*a,this.y=(s[1]*t+s[5]*n+s[9]*r+s[13])*a,this.z=(s[2]*t+s[6]*n+s[10]*r+s[14])*a,this}applyQuaternion(e){let t=this.x,n=this.y,r=this.z,s=e.x,a=e.y,o=e.z,c=e.w,l=2*(a*r-o*n),u=2*(o*t-s*r),h=2*(s*n-a*t);return this.x=t+c*l+a*h-o*u,this.y=n+c*u+o*l-s*h,this.z=r+c*h+s*u-a*l,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[4]*n+s[8]*r,this.y=s[1]*t+s[5]*n+s[9]*r,this.z=s[2]*t+s[6]*n+s[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Mt(this.x,e.x,t.x),this.y=Mt(this.y,e.y,t.y),this.z=Mt(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=Mt(this.x,e,t),this.y=Mt(this.y,e,t),this.z=Mt(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Mt(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,r=e.y,s=e.z,a=t.x,o=t.y,c=t.z;return this.x=r*c-s*o,this.y=s*a-n*c,this.z=n*o-r*a,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return Au.copy(this).projectOnVector(e),this.sub(Au)}reflect(e){return this.sub(Au.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(Mt(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,r=this.z-e.z;return t*t+n*n+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let r=Math.sin(t)*e;return this.x=r*Math.sin(n),this.y=Math.cos(t)*e,this.z=r*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}};zh.prototype.isVector3=!0;var F=zh,Au=new F,ip=new Ye,Hh=class Hh{constructor(e,t,n,r,s,a,o,c,l){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,r,s,a,o,c,l)}set(e,t,n,r,s,a,o,c,l){let u=this.elements;return u[0]=e,u[1]=r,u[2]=o,u[3]=t,u[4]=s,u[5]=c,u[6]=n,u[7]=a,u[8]=l,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,s=this.elements,a=n[0],o=n[3],c=n[6],l=n[1],u=n[4],h=n[7],f=n[2],p=n[5],g=n[8],_=r[0],m=r[3],d=r[6],b=r[1],v=r[4],y=r[7],S=r[2],M=r[5],E=r[8];return s[0]=a*_+o*b+c*S,s[3]=a*m+o*v+c*M,s[6]=a*d+o*y+c*E,s[1]=l*_+u*b+h*S,s[4]=l*m+u*v+h*M,s[7]=l*d+u*y+h*E,s[2]=f*_+p*b+g*S,s[5]=f*m+p*v+g*M,s[8]=f*d+p*y+g*E,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],a=e[4],o=e[5],c=e[6],l=e[7],u=e[8];return t*a*u-t*o*l-n*s*u+n*o*c+r*s*l-r*a*c}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],a=e[4],o=e[5],c=e[6],l=e[7],u=e[8],h=u*a-o*l,f=o*c-u*s,p=l*s-a*c,g=t*h+n*f+r*p;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let _=1/g;return e[0]=h*_,e[1]=(r*l-u*n)*_,e[2]=(o*n-r*a)*_,e[3]=f*_,e[4]=(u*t-r*c)*_,e[5]=(r*s-o*t)*_,e[6]=p*_,e[7]=(n*c-l*t)*_,e[8]=(a*t-n*s)*_,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,r,s,a,o){let c=Math.cos(s),l=Math.sin(s);return this.set(n*c,n*l,-n*(c*a+l*o)+a+e,-r*l,r*c,-r*(-l*a+c*o)+o+t,0,0,1),this}scale(e,t){return Vr("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(Ru.makeScale(e,t)),this}rotate(e){return Vr("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(Ru.makeRotation(-e)),this}translate(e,t){return Vr("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(Ru.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let r=0;r<9;r++)if(t[r]!==n[r])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}};Hh.prototype.isMatrix3=!0;var dt=Hh,Ru=new dt,rp=new dt().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),sp=new dt().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Y0(){let i={enabled:!0,workingColorSpace:Nn,spaces:{},convert:function(r,s,a){return this.enabled===!1||s===a||!s||!a||(this.spaces[s].transfer===Pt&&(r.r=ir(r.r),r.g=ir(r.g),r.b=ir(r.b)),this.spaces[s].primaries!==this.spaces[a].primaries&&(r.applyMatrix3(this.spaces[s].toXYZ),r.applyMatrix3(this.spaces[a].fromXYZ)),this.spaces[a].transfer===Pt&&(r.r=Os(r.r),r.g=Os(r.g),r.b=Os(r.b))),r},workingToColorSpace:function(r,s){return this.convert(r,this.workingColorSpace,s)},colorSpaceToWorking:function(r,s){return this.convert(r,s,this.workingColorSpace)},getPrimaries:function(r){return this.spaces[r].primaries},getTransfer:function(r){return r===Kn?Oa:this.spaces[r].transfer},getToneMappingMode:function(r){return this.spaces[r].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(r,s=this.workingColorSpace){return r.fromArray(this.spaces[s].luminanceCoefficients)},define:function(r){Object.assign(this.spaces,r)},_getMatrix:function(r,s,a){return r.copy(this.spaces[s].toXYZ).multiply(this.spaces[a].fromXYZ)},_getDrawingBufferColorSpace:function(r){return this.spaces[r].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(r=this.workingColorSpace){return this.spaces[r].workingColorSpaceConfig.unpackColorSpace},fromWorkingColorSpace:function(r,s){return Vr("ColorManagement: .fromWorkingColorSpace() has been renamed to .workingToColorSpace()."),i.workingToColorSpace(r,s)},toWorkingColorSpace:function(r,s){return Vr("ColorManagement: .toWorkingColorSpace() has been renamed to .colorSpaceToWorking()."),i.colorSpaceToWorking(r,s)}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[Nn]:{primaries:e,whitePoint:n,transfer:Oa,toXYZ:rp,fromXYZ:sp,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Xt},outputColorSpaceConfig:{drawingBufferColorSpace:Xt}},[Xt]:{primaries:e,whitePoint:n,transfer:Pt,toXYZ:rp,fromXYZ:sp,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Xt}}}),i}var vt=Y0();function ir(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function Os(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}var Ss,Ml=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{Ss===void 0&&(Ss=Hs("canvas")),Ss.width=e.width,Ss.height=e.height;let r=Ss.getContext("2d");e instanceof ImageData?r.putImageData(e,0,0):r.drawImage(e,0,0,e.width,e.height),n=Ss}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Hs("canvas");t.width=e.width,t.height=e.height;let n=t.getContext("2d");n.drawImage(e,0,0,e.width,e.height);let r=n.getImageData(0,0,e.width,e.height),s=r.data;for(let a=0;a<s.length;a++)s[a]=ir(s[a]/255)*255;return n.putImageData(r,0,0),t}else if(e.data){let t=e.data.slice(0);for(let n=0;n<t.length;n++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[n]=Math.floor(ir(t[n]/255)*255):t[n]=ir(t[n]);return{data:t,width:e.width,height:e.height}}else return it("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},Z0=0,Gs=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:Z0++}),this.uuid=_i(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width,t.height,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:""},r=this.data;if(r!==null){let s;if(Array.isArray(r)){s=[];for(let a=0,o=r.length;a<o;a++)r[a].isDataTexture?s.push(Cu(r[a].image)):s.push(Cu(r[a]))}else s=Cu(r);n.url=s}return t||(e.images[this.uuid]=n),n}};function Cu(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?Ml.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(it("Texture: Unable to serialize Texture."),{})}var j0=0,Iu=new F,hn=class i extends Ni{constructor(e=i.DEFAULT_IMAGE,t=i.DEFAULT_MAPPING,n=ci,r=ci,s=Ht,a=bi,o=Tn,c=En,l=i.DEFAULT_ANISOTROPY,u=Kn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:j0++}),this.uuid=_i(),this.name="",this.source=new Gs(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=n,this.wrapT=r,this.magFilter=s,this.minFilter=a,this.anisotropy=l,this.format=o,this.internalFormat=null,this.type=c,this.offset=new ct(0,0),this.repeat=new ct(1,1),this.center=new ct(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new dt,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.normalized=!1}get width(){return this.source.getSize(Iu).x}get height(){return this.source.getSize(Iu).y}get depth(){return this.source.getSize(Iu).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){it(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let r=this[t];if(r===void 0){it(`Texture.setValues(): property '${t}' does not exist.`);continue}r&&n&&r.isVector2&&n.isVector2||r&&n&&r.isVector3&&n.isVector3||r&&n&&r.isMatrix3&&n.isMatrix3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Sh)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case qn:e.x=e.x-Math.floor(e.x);break;case ci:e.x=e.x<0?0:1;break;case ks:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case qn:e.y=e.y-Math.floor(e.y);break;case ci:e.y=e.y<0?0:1;break;case ks:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};hn.DEFAULT_IMAGE=null;hn.DEFAULT_MAPPING=Sh;hn.DEFAULT_ANISOTROPY=1;var Vh=class Vh{constructor(e=0,t=0,n=0,r=1){this.x=e,this.y=t,this.z=n,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,r){return this.x=e,this.y=t,this.z=n,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,s=this.w,a=e.elements;return this.x=a[0]*t+a[4]*n+a[8]*r+a[12]*s,this.y=a[1]*t+a[5]*n+a[9]*r+a[13]*s,this.z=a[2]*t+a[6]*n+a[10]*r+a[14]*s,this.w=a[3]*t+a[7]*n+a[11]*r+a[15]*s,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,n,r,s,c=e.elements,l=c[0],u=c[4],h=c[8],f=c[1],p=c[5],g=c[9],_=c[2],m=c[6],d=c[10];if(Math.abs(u-f)<.01&&Math.abs(h-_)<.01&&Math.abs(g-m)<.01){if(Math.abs(u+f)<.1&&Math.abs(h+_)<.1&&Math.abs(g+m)<.1&&Math.abs(l+p+d-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let v=(l+1)/2,y=(p+1)/2,S=(d+1)/2,M=(u+f)/4,E=(h+_)/4,x=(g+m)/4;return v>y&&v>S?v<.01?(n=0,r=.707106781,s=.707106781):(n=Math.sqrt(v),r=M/n,s=E/n):y>S?y<.01?(n=.707106781,r=0,s=.707106781):(r=Math.sqrt(y),n=M/r,s=x/r):S<.01?(n=.707106781,r=.707106781,s=0):(s=Math.sqrt(S),n=E/s,r=x/s),this.set(n,r,s,t),this}let b=Math.sqrt((m-g)*(m-g)+(h-_)*(h-_)+(f-u)*(f-u));return Math.abs(b)<.001&&(b=1),this.x=(m-g)/b,this.y=(h-_)/b,this.z=(f-u)/b,this.w=Math.acos((l+p+d-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Mt(this.x,e.x,t.x),this.y=Mt(this.y,e.y,t.y),this.z=Mt(this.z,e.z,t.z),this.w=Mt(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=Mt(this.x,e,t),this.y=Mt(this.y,e,t),this.z=Mt(this.z,e,t),this.w=Mt(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Mt(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}};Vh.prototype.isVector4=!0;var Ut=Vh,Sl=class extends Ni{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Ht,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new Ut(0,0,e,t),this.scissorTest=!1,this.viewport=new Ut(0,0,e,t),this.textures=[];let r={width:e,height:t,depth:n.depth},s=new hn(r),a=n.count;for(let o=0;o<a;o++)this.textures[o]=s.clone(),this.textures[o].isRenderTargetTexture=!0,this.textures[o].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:Ht,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,s=this.textures.length;r<s;r++)this.textures[r].image.width=e,this.textures[r].image.height=t,this.textures[r].image.depth=n,this.textures[r].isData3DTexture!==!0&&(this.textures[r].isArrayTexture=this.textures[r].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let r=Object.assign({},e.textures[t].image);this.textures[t].source=new Gs(r)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},fn=class extends Sl{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},ka=class extends hn{constructor(e=null,t=1,n=1,r=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=Qt,this.minFilter=Qt,this.wrapR=ci,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var wl=class extends hn{constructor(e=null,t=1,n=1,r=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=Qt,this.minFilter=Qt,this.wrapR=ci,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var zl=class zl{constructor(e,t,n,r,s,a,o,c,l,u,h,f,p,g,_,m){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,r,s,a,o,c,l,u,h,f,p,g,_,m)}set(e,t,n,r,s,a,o,c,l,u,h,f,p,g,_,m){let d=this.elements;return d[0]=e,d[4]=t,d[8]=n,d[12]=r,d[1]=s,d[5]=a,d[9]=o,d[13]=c,d[2]=l,d[6]=u,d[10]=h,d[14]=f,d[3]=p,d[7]=g,d[11]=_,d[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new zl().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,r=1/ws.setFromMatrixColumn(e,0).length(),s=1/ws.setFromMatrixColumn(e,1).length(),a=1/ws.setFromMatrixColumn(e,2).length();return t[0]=n[0]*r,t[1]=n[1]*r,t[2]=n[2]*r,t[3]=0,t[4]=n[4]*s,t[5]=n[5]*s,t[6]=n[6]*s,t[7]=0,t[8]=n[8]*a,t[9]=n[9]*a,t[10]=n[10]*a,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,r=e.y,s=e.z,a=Math.cos(n),o=Math.sin(n),c=Math.cos(r),l=Math.sin(r),u=Math.cos(s),h=Math.sin(s);if(e.order==="XYZ"){let f=a*u,p=a*h,g=o*u,_=o*h;t[0]=c*u,t[4]=-c*h,t[8]=l,t[1]=p+g*l,t[5]=f-_*l,t[9]=-o*c,t[2]=_-f*l,t[6]=g+p*l,t[10]=a*c}else if(e.order==="YXZ"){let f=c*u,p=c*h,g=l*u,_=l*h;t[0]=f+_*o,t[4]=g*o-p,t[8]=a*l,t[1]=a*h,t[5]=a*u,t[9]=-o,t[2]=p*o-g,t[6]=_+f*o,t[10]=a*c}else if(e.order==="ZXY"){let f=c*u,p=c*h,g=l*u,_=l*h;t[0]=f-_*o,t[4]=-a*h,t[8]=g+p*o,t[1]=p+g*o,t[5]=a*u,t[9]=_-f*o,t[2]=-a*l,t[6]=o,t[10]=a*c}else if(e.order==="ZYX"){let f=a*u,p=a*h,g=o*u,_=o*h;t[0]=c*u,t[4]=g*l-p,t[8]=f*l+_,t[1]=c*h,t[5]=_*l+f,t[9]=p*l-g,t[2]=-l,t[6]=o*c,t[10]=a*c}else if(e.order==="YZX"){let f=a*c,p=a*l,g=o*c,_=o*l;t[0]=c*u,t[4]=_-f*h,t[8]=g*h+p,t[1]=h,t[5]=a*u,t[9]=-o*u,t[2]=-l*u,t[6]=p*h+g,t[10]=f-_*h}else if(e.order==="XZY"){let f=a*c,p=a*l,g=o*c,_=o*l;t[0]=c*u,t[4]=-h,t[8]=l*u,t[1]=f*h+_,t[5]=a*u,t[9]=p*h-g,t[2]=g*h-p,t[6]=o*u,t[10]=_*h+f}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(K0,e,$0)}lookAt(e,t,n){let r=this.elements;return Gn.subVectors(e,t),Gn.lengthSq()===0&&(Gn.z=1),Gn.normalize(),vr.crossVectors(n,Gn),vr.lengthSq()===0&&(Math.abs(n.z)===1?Gn.x+=1e-4:Gn.z+=1e-4,Gn.normalize(),vr.crossVectors(n,Gn)),vr.normalize(),Ho.crossVectors(Gn,vr),r[0]=vr.x,r[4]=Ho.x,r[8]=Gn.x,r[1]=vr.y,r[5]=Ho.y,r[9]=Gn.y,r[2]=vr.z,r[6]=Ho.z,r[10]=Gn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,s=this.elements,a=n[0],o=n[4],c=n[8],l=n[12],u=n[1],h=n[5],f=n[9],p=n[13],g=n[2],_=n[6],m=n[10],d=n[14],b=n[3],v=n[7],y=n[11],S=n[15],M=r[0],E=r[4],x=r[8],T=r[12],A=r[1],O=r[5],P=r[9],B=r[13],C=r[2],U=r[6],I=r[10],D=r[14],W=r[3],L=r[7],z=r[11],j=r[15];return s[0]=a*M+o*A+c*C+l*W,s[4]=a*E+o*O+c*U+l*L,s[8]=a*x+o*P+c*I+l*z,s[12]=a*T+o*B+c*D+l*j,s[1]=u*M+h*A+f*C+p*W,s[5]=u*E+h*O+f*U+p*L,s[9]=u*x+h*P+f*I+p*z,s[13]=u*T+h*B+f*D+p*j,s[2]=g*M+_*A+m*C+d*W,s[6]=g*E+_*O+m*U+d*L,s[10]=g*x+_*P+m*I+d*z,s[14]=g*T+_*B+m*D+d*j,s[3]=b*M+v*A+y*C+S*W,s[7]=b*E+v*O+y*U+S*L,s[11]=b*x+v*P+y*I+S*z,s[15]=b*T+v*B+y*D+S*j,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],r=e[8],s=e[12],a=e[1],o=e[5],c=e[9],l=e[13],u=e[2],h=e[6],f=e[10],p=e[14],g=e[3],_=e[7],m=e[11],d=e[15],b=c*p-l*f,v=o*p-l*h,y=o*f-c*h,S=a*p-l*u,M=a*f-c*u,E=a*h-o*u;return t*(_*b-m*v+d*y)-n*(g*b-m*S+d*M)+r*(g*v-_*S+d*E)-s*(g*y-_*M+m*E)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],r=e[8],s=e[1],a=e[5],o=e[9],c=e[2],l=e[6],u=e[10];return t*(a*u-o*l)-n*(s*u-o*c)+r*(s*l-a*c)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],a=e[4],o=e[5],c=e[6],l=e[7],u=e[8],h=e[9],f=e[10],p=e[11],g=e[12],_=e[13],m=e[14],d=e[15],b=t*o-n*a,v=t*c-r*a,y=t*l-s*a,S=n*c-r*o,M=n*l-s*o,E=r*l-s*c,x=u*_-h*g,T=u*m-f*g,A=u*d-p*g,O=h*m-f*_,P=h*d-p*_,B=f*d-p*m,C=b*B-v*P+y*O+S*A-M*T+E*x;if(C===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let U=1/C;return e[0]=(o*B-c*P+l*O)*U,e[1]=(r*P-n*B-s*O)*U,e[2]=(_*E-m*M+d*S)*U,e[3]=(f*M-h*E-p*S)*U,e[4]=(c*A-a*B-l*T)*U,e[5]=(t*B-r*A+s*T)*U,e[6]=(m*y-g*E-d*v)*U,e[7]=(u*E-f*y+p*v)*U,e[8]=(a*P-o*A+l*x)*U,e[9]=(n*A-t*P-s*x)*U,e[10]=(g*M-_*y+d*b)*U,e[11]=(h*y-u*M-p*b)*U,e[12]=(o*T-a*O-c*x)*U,e[13]=(t*O-n*T+r*x)*U,e[14]=(_*v-g*S-m*b)*U,e[15]=(u*S-h*v+f*b)*U,this}scale(e){let t=this.elements,n=e.x,r=e.y,s=e.z;return t[0]*=n,t[4]*=r,t[8]*=s,t[1]*=n,t[5]*=r,t[9]*=s,t[2]*=n,t[6]*=r,t[10]*=s,t[3]*=n,t[7]*=r,t[11]*=s,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,r))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),r=Math.sin(t),s=1-n,a=e.x,o=e.y,c=e.z,l=s*a,u=s*o;return this.set(l*a+n,l*o-r*c,l*c+r*o,0,l*o+r*c,u*o+n,u*c-r*a,0,l*c-r*o,u*c+r*a,s*c*c+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,r,s,a){return this.set(1,n,s,0,e,1,a,0,t,r,1,0,0,0,0,1),this}compose(e,t,n){let r=this.elements,s=t._x,a=t._y,o=t._z,c=t._w,l=s+s,u=a+a,h=o+o,f=s*l,p=s*u,g=s*h,_=a*u,m=a*h,d=o*h,b=c*l,v=c*u,y=c*h,S=n.x,M=n.y,E=n.z;return r[0]=(1-(_+d))*S,r[1]=(p+y)*S,r[2]=(g-v)*S,r[3]=0,r[4]=(p-y)*M,r[5]=(1-(f+d))*M,r[6]=(m+b)*M,r[7]=0,r[8]=(g+v)*E,r[9]=(m-b)*E,r[10]=(1-(f+_))*E,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,n){let r=this.elements;e.x=r[12],e.y=r[13],e.z=r[14];let s=this.determinantAffine();if(s===0)return n.set(1,1,1),t.identity(),this;let a=ws.set(r[0],r[1],r[2]).length(),o=ws.set(r[4],r[5],r[6]).length(),c=ws.set(r[8],r[9],r[10]).length();s<0&&(a=-a),pi.copy(this);let l=1/a,u=1/o,h=1/c;return pi.elements[0]*=l,pi.elements[1]*=l,pi.elements[2]*=l,pi.elements[4]*=u,pi.elements[5]*=u,pi.elements[6]*=u,pi.elements[8]*=h,pi.elements[9]*=h,pi.elements[10]*=h,t.setFromRotationMatrix(pi),n.x=a,n.y=o,n.z=c,this}makePerspective(e,t,n,r,s,a,o=yi,c=!1){let l=this.elements,u=2*s/(t-e),h=2*s/(n-r),f=(t+e)/(t-e),p=(n+r)/(n-r),g,_;if(c)g=s/(a-s),_=a*s/(a-s);else if(o===yi)g=-(a+s)/(a-s),_=-2*a*s/(a-s);else if(o===zs)g=-a/(a-s),_=-a*s/(a-s);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+o);return l[0]=u,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=h,l[9]=p,l[13]=0,l[2]=0,l[6]=0,l[10]=g,l[14]=_,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,n,r,s,a,o=yi,c=!1){let l=this.elements,u=2/(t-e),h=2/(n-r),f=-(t+e)/(t-e),p=-(n+r)/(n-r),g,_;if(c)g=1/(a-s),_=a/(a-s);else if(o===yi)g=-2/(a-s),_=-(a+s)/(a-s);else if(o===zs)g=-1/(a-s),_=-s/(a-s);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+o);return l[0]=u,l[4]=0,l[8]=0,l[12]=f,l[1]=0,l[5]=h,l[9]=0,l[13]=p,l[2]=0,l[6]=0,l[10]=g,l[14]=_,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let r=0;r<16;r++)if(t[r]!==n[r])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}};zl.prototype.isMatrix4=!0;var Ke=zl,ws=new F,pi=new Ke,K0=new F(0,0,0),$0=new F(1,1,1),vr=new F,Ho=new F,Gn=new F,ap=new Ke,op=new Ye,rr=class i{constructor(e=0,t=0,n=0,r=i.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=n,this._order=r}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,r=this._order){return this._x=e,this._y=t,this._z=n,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let r=e.elements,s=r[0],a=r[4],o=r[8],c=r[1],l=r[5],u=r[9],h=r[2],f=r[6],p=r[10];switch(t){case"XYZ":this._y=Math.asin(Mt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-u,p),this._z=Math.atan2(-a,s)):(this._x=Math.atan2(f,l),this._z=0);break;case"YXZ":this._x=Math.asin(-Mt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(o,p),this._z=Math.atan2(c,l)):(this._y=Math.atan2(-h,s),this._z=0);break;case"ZXY":this._x=Math.asin(Mt(f,-1,1)),Math.abs(f)<.9999999?(this._y=Math.atan2(-h,p),this._z=Math.atan2(-a,l)):(this._y=0,this._z=Math.atan2(c,s));break;case"ZYX":this._y=Math.asin(-Mt(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(f,p),this._z=Math.atan2(c,s)):(this._x=0,this._z=Math.atan2(-a,l));break;case"YZX":this._z=Math.asin(Mt(c,-1,1)),Math.abs(c)<.9999999?(this._x=Math.atan2(-u,l),this._y=Math.atan2(-h,s)):(this._x=0,this._y=Math.atan2(o,p));break;case"XZY":this._z=Math.asin(-Mt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(f,l),this._y=Math.atan2(o,s)):(this._x=Math.atan2(-u,p),this._y=0);break;default:it("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return ap.makeRotationFromQuaternion(e),this.setFromRotationMatrix(ap,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return op.setFromEuler(this),this.setFromQuaternion(op,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};rr.DEFAULT_ORDER="XYZ";var Ws=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},J0=0,lp=new F,Es=new Ye,$i=new Ke,Vo=new F,Aa=new F,Q0=new F,ex=new Ye,cp=new F(1,0,0),up=new F(0,1,0),hp=new F(0,0,1),fp={type:"added"},tx={type:"removed"},Ts={type:"childadded",child:null},Pu={type:"childremoved",child:null},Gt=class i extends Ni{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:J0++}),this.uuid=_i(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=i.DEFAULT_UP.clone();let e=new F,t=new rr,n=new Ye,r=new F(1,1,1);function s(){n.setFromEuler(t,!1)}function a(){t.setFromQuaternion(n,void 0,!1)}t._onChange(s),n._onChange(a),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:r},modelViewMatrix:{value:new Ke},normalMatrix:{value:new dt}}),this.matrix=new Ke,this.matrixWorld=new Ke,this.matrixAutoUpdate=i.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=i.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Ws,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Es.setFromAxisAngle(e,t),this.quaternion.multiply(Es),this}rotateOnWorldAxis(e,t){return Es.setFromAxisAngle(e,t),this.quaternion.premultiply(Es),this}rotateX(e){return this.rotateOnAxis(cp,e)}rotateY(e){return this.rotateOnAxis(up,e)}rotateZ(e){return this.rotateOnAxis(hp,e)}translateOnAxis(e,t){return lp.copy(e).applyQuaternion(this.quaternion),this.position.add(lp.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(cp,e)}translateY(e){return this.translateOnAxis(up,e)}translateZ(e){return this.translateOnAxis(hp,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4($i.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?Vo.copy(e):Vo.set(e,t,n);let r=this.parent;this.updateWorldMatrix(!0,!1),Aa.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?$i.lookAt(Aa,Vo,this.up):$i.lookAt(Vo,Aa,this.up),this.quaternion.setFromRotationMatrix($i),r&&($i.extractRotation(r.matrixWorld),Es.setFromRotationMatrix($i),this.quaternion.premultiply(Es.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(ht("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(fp),Ts.child=e,this.dispatchEvent(Ts),Ts.child=null):ht("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(tx),Pu.child=e,this.dispatchEvent(Pu),Pu.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),$i.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),$i.multiply(e.parent.matrixWorld)),e.applyMatrix4($i),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(fp),Ts.child=e,this.dispatchEvent(Ts),Ts.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,r=this.children.length;n<r;n++){let a=this.children[n].getObjectByProperty(e,t);if(a!==void 0)return a}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let r=this.children;for(let s=0,a=r.length;s<a;s++)r[s].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Aa,e,Q0),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Aa,ex,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){}traverse(e){e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,r=e.z,s=this.matrix.elements;s[12]+=t-s[0]*t-s[4]*n-s[8]*r,s[13]+=n-s[1]*t-s[5]*n-s[9]*r,s[14]+=r-s[2]*t-s[6]*n-s[10]*r}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let s=this.children;for(let a=0,o=s.length;a<o;a++)s[a].updateWorldMatrix(!1,!0,n)}}toJSON(e){let t=e===void 0||typeof e=="string",n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let r={};r.uuid=this.uuid,r.type=this.type,r.name=this.name,r.castShadow=this.castShadow,r.receiveShadow=this.receiveShadow,r.visible=this.visible,r.frustumCulled=this.frustumCulled,r.renderOrder=this.renderOrder,r.static=this.static,r.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.pivot!==null&&(r.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(r.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(r.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(r.type="InstancedMesh",r.count=this.count,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(r.type="BatchedMesh",r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.geometryInfo=this._geometryInfo.map(o=>({...o,boundingBox:o.boundingBox?o.boundingBox.toJSON():void 0,boundingSphere:o.boundingSphere?o.boundingSphere.toJSON():void 0})),r.instanceInfo=this._instanceInfo.map(o=>({...o})),r.availableInstanceIds=this._availableInstanceIds.slice(),r.availableGeometryIds=this._availableGeometryIds.slice(),r.nextIndexStart=this._nextIndexStart,r.nextVertexStart=this._nextVertexStart,r.geometryCount=this._geometryCount,r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.matricesTexture=this._matricesTexture.toJSON(e),r.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(r.boundingBox=this.boundingBox.toJSON()));function s(o,c){return o[c.uuid]===void 0&&(o[c.uuid]=c.toJSON(e)),c.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=s(e.geometries,this.geometry);let o=this.geometry.parameters;if(o!==void 0&&o.shapes!==void 0){let c=o.shapes;if(Array.isArray(c))for(let l=0,u=c.length;l<u;l++){let h=c[l];s(e.shapes,h)}else s(e.shapes,c)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(s(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let o=[];for(let c=0,l=this.material.length;c<l;c++)o.push(s(e.materials,this.material[c]));r.material=o}else r.material=s(e.materials,this.material);if(this.children.length>0){r.children=[];for(let o=0;o<this.children.length;o++)r.children.push(this.children[o].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let o=0;o<this.animations.length;o++){let c=this.animations[o];r.animations.push(s(e.animations,c))}}if(t){let o=a(e.geometries),c=a(e.materials),l=a(e.textures),u=a(e.images),h=a(e.shapes),f=a(e.skeletons),p=a(e.animations),g=a(e.nodes);o.length>0&&(n.geometries=o),c.length>0&&(n.materials=c),l.length>0&&(n.textures=l),u.length>0&&(n.images=u),h.length>0&&(n.shapes=h),f.length>0&&(n.skeletons=f),p.length>0&&(n.animations=p),g.length>0&&(n.nodes=g)}return n.object=r,n;function a(o){let c=[];for(let l in o){let u=o[l];delete u.metadata,c.push(u)}return c}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let n=0;n<e.children.length;n++){let r=e.children[n];this.add(r.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};Gt.DEFAULT_UP=new F(0,1,0);Gt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Gt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Jt=class extends Gt{constructor(){super(),this.isGroup=!0,this.type="Group"}},nx={type:"move"},Xs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Jt,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Jt,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new F,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new F),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Jt,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new F,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new F,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let r=null,s=null,a=null,o=this._targetRay,c=this._grip,l=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(l&&e.hand){a=!0;for(let _ of e.hand.values()){let m=t.getJointPose(_,n),d=this._getHandJoint(l,_);m!==null&&(d.matrix.fromArray(m.transform.matrix),d.matrix.decompose(d.position,d.rotation,d.scale),d.matrixWorldNeedsUpdate=!0,d.jointRadius=m.radius),d.visible=m!==null}let u=l.joints["index-finger-tip"],h=l.joints["thumb-tip"],f=u.position.distanceTo(h.position),p=.02,g=.005;l.inputState.pinching&&f>p+g?(l.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!l.inputState.pinching&&f<=p-g&&(l.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else c!==null&&e.gripSpace&&(s=t.getPose(e.gripSpace,n),s!==null&&(c.matrix.fromArray(s.transform.matrix),c.matrix.decompose(c.position,c.rotation,c.scale),c.matrixWorldNeedsUpdate=!0,s.linearVelocity?(c.hasLinearVelocity=!0,c.linearVelocity.copy(s.linearVelocity)):c.hasLinearVelocity=!1,s.angularVelocity?(c.hasAngularVelocity=!0,c.angularVelocity.copy(s.angularVelocity)):c.hasAngularVelocity=!1,c.eventsEnabled&&c.dispatchEvent({type:"gripUpdated",data:e,target:this})));o!==null&&(r=t.getPose(e.targetRaySpace,n),r===null&&s!==null&&(r=s),r!==null&&(o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.rotation,o.scale),o.matrixWorldNeedsUpdate=!0,r.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(r.linearVelocity)):o.hasLinearVelocity=!1,r.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(r.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(nx)))}return o!==null&&(o.visible=r!==null),c!==null&&(c.visible=s!==null),l!==null&&(l.visible=a!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new Jt;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},Sm={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},br={h:0,s:0,l:0},Go={h:0,s:0,l:0};function Lu(i,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?i+(e-i)*6*t:t<1/2?e:t<2/3?i+(e-i)*6*(2/3-t):i}var tt=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let r=e;r&&r.isColor?this.copy(r):typeof r=="number"?this.setHex(r):typeof r=="string"&&this.setStyle(r)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Xt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,vt.colorSpaceToWorking(this,t),this}setRGB(e,t,n,r=vt.workingColorSpace){return this.r=e,this.g=t,this.b=n,vt.colorSpaceToWorking(this,r),this}setHSL(e,t,n,r=vt.workingColorSpace){if(e=Dh(e,1),t=Mt(t,0,1),n=Mt(n,0,1),t===0)this.r=this.g=this.b=n;else{let s=n<=.5?n*(1+t):n+t-n*t,a=2*n-s;this.r=Lu(a,s,e+1/3),this.g=Lu(a,s,e),this.b=Lu(a,s,e-1/3)}return vt.colorSpaceToWorking(this,r),this}setStyle(e,t=Xt){function n(s){s!==void 0&&parseFloat(s)<1&&it("Color: Alpha component of "+e+" will be ignored.")}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let s,a=r[1],o=r[2];switch(a){case"rgb":case"rgba":if(s=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(s[4]),this.setRGB(Math.min(255,parseInt(s[1],10))/255,Math.min(255,parseInt(s[2],10))/255,Math.min(255,parseInt(s[3],10))/255,t);if(s=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(s[4]),this.setRGB(Math.min(100,parseInt(s[1],10))/100,Math.min(100,parseInt(s[2],10))/100,Math.min(100,parseInt(s[3],10))/100,t);break;case"hsl":case"hsla":if(s=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(o))return n(s[4]),this.setHSL(parseFloat(s[1])/360,parseFloat(s[2])/100,parseFloat(s[3])/100,t);break;default:it("Color: Unknown color model "+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){let s=r[1],a=s.length;if(a===3)return this.setRGB(parseInt(s.charAt(0),16)/15,parseInt(s.charAt(1),16)/15,parseInt(s.charAt(2),16)/15,t);if(a===6)return this.setHex(parseInt(s,16),t);it("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Xt){let n=Sm[e.toLowerCase()];return n!==void 0?this.setHex(n,t):it("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=ir(e.r),this.g=ir(e.g),this.b=ir(e.b),this}copyLinearToSRGB(e){return this.r=Os(e.r),this.g=Os(e.g),this.b=Os(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Xt){return vt.workingToColorSpace(Sn.copy(this),e),Math.round(Mt(Sn.r*255,0,255))*65536+Math.round(Mt(Sn.g*255,0,255))*256+Math.round(Mt(Sn.b*255,0,255))}getHexString(e=Xt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=vt.workingColorSpace){vt.workingToColorSpace(Sn.copy(this),t);let n=Sn.r,r=Sn.g,s=Sn.b,a=Math.max(n,r,s),o=Math.min(n,r,s),c,l,u=(o+a)/2;if(o===a)c=0,l=0;else{let h=a-o;switch(l=u<=.5?h/(a+o):h/(2-a-o),a){case n:c=(r-s)/h+(r<s?6:0);break;case r:c=(s-n)/h+2;break;case s:c=(n-r)/h+4;break}c/=6}return e.h=c,e.s=l,e.l=u,e}getRGB(e,t=vt.workingColorSpace){return vt.workingToColorSpace(Sn.copy(this),t),e.r=Sn.r,e.g=Sn.g,e.b=Sn.b,e}getStyle(e=Xt){vt.workingToColorSpace(Sn.copy(this),e);let t=Sn.r,n=Sn.g,r=Sn.b;return e!==Xt?`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${r.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(r*255)})`}offsetHSL(e,t,n){return this.getHSL(br),this.setHSL(br.h+e,br.s+t,br.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(br),e.getHSL(Go);let n=Fa(br.h,Go.h,t),r=Fa(br.s,Go.s,t),s=Fa(br.l,Go.l,t);return this.setHSL(n,r,s),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,r=this.b,s=e.elements;return this.r=s[0]*t+s[3]*n+s[6]*r,this.g=s[1]*t+s[4]*n+s[7]*r,this.b=s[2]*t+s[5]*n+s[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Sn=new tt;tt.NAMES=Sm;var sr=class extends Gt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new rr,this.environmentIntensity=1,this.environmentRotation=new rr,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},mi=new F,Ji=new F,Nu=new F,Qi=new F,As=new F,Rs=new F,dp=new F,Du=new F,Uu=new F,Fu=new F,Ou=new Ut,Bu=new Ut,ku=new Ut,Ii=class i{constructor(e=new F,t=new F,n=new F){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,r){r.subVectors(n,t),mi.subVectors(e,t),r.cross(mi);let s=r.lengthSq();return s>0?r.multiplyScalar(1/Math.sqrt(s)):r.set(0,0,0)}static getBarycoord(e,t,n,r,s){mi.subVectors(r,t),Ji.subVectors(n,t),Nu.subVectors(e,t);let a=mi.dot(mi),o=mi.dot(Ji),c=mi.dot(Nu),l=Ji.dot(Ji),u=Ji.dot(Nu),h=a*l-o*o;if(h===0)return s.set(0,0,0),null;let f=1/h,p=(l*c-o*u)*f,g=(a*u-o*c)*f;return s.set(1-p-g,g,p)}static containsPoint(e,t,n,r){return this.getBarycoord(e,t,n,r,Qi)===null?!1:Qi.x>=0&&Qi.y>=0&&Qi.x+Qi.y<=1}static getInterpolation(e,t,n,r,s,a,o,c){return this.getBarycoord(e,t,n,r,Qi)===null?(c.x=0,c.y=0,"z"in c&&(c.z=0),"w"in c&&(c.w=0),null):(c.setScalar(0),c.addScaledVector(s,Qi.x),c.addScaledVector(a,Qi.y),c.addScaledVector(o,Qi.z),c)}static getInterpolatedAttribute(e,t,n,r,s,a){return Ou.setScalar(0),Bu.setScalar(0),ku.setScalar(0),Ou.fromBufferAttribute(e,t),Bu.fromBufferAttribute(e,n),ku.fromBufferAttribute(e,r),a.setScalar(0),a.addScaledVector(Ou,s.x),a.addScaledVector(Bu,s.y),a.addScaledVector(ku,s.z),a}static isFrontFacing(e,t,n,r){return mi.subVectors(n,t),Ji.subVectors(e,t),mi.cross(Ji).dot(r)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,r){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,n,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return mi.subVectors(this.c,this.b),Ji.subVectors(this.a,this.b),mi.cross(Ji).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return i.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return i.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,n,r,s){return i.getInterpolation(e,this.a,this.b,this.c,t,n,r,s)}containsPoint(e){return i.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return i.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,r=this.b,s=this.c,a,o;As.subVectors(r,n),Rs.subVectors(s,n),Du.subVectors(e,n);let c=As.dot(Du),l=Rs.dot(Du);if(c<=0&&l<=0)return t.copy(n);Uu.subVectors(e,r);let u=As.dot(Uu),h=Rs.dot(Uu);if(u>=0&&h<=u)return t.copy(r);let f=c*h-u*l;if(f<=0&&c>=0&&u<=0)return a=c/(c-u),t.copy(n).addScaledVector(As,a);Fu.subVectors(e,s);let p=As.dot(Fu),g=Rs.dot(Fu);if(g>=0&&p<=g)return t.copy(s);let _=p*l-c*g;if(_<=0&&l>=0&&g<=0)return o=l/(l-g),t.copy(n).addScaledVector(Rs,o);let m=u*g-p*h;if(m<=0&&h-u>=0&&p-g>=0)return dp.subVectors(s,r),o=(h-u)/(h-u+(p-g)),t.copy(r).addScaledVector(dp,o);let d=1/(m+_+f);return a=_*d,o=f*d,t.copy(n).addScaledVector(As,a).addScaledVector(Rs,o)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},en=class{constructor(e=new F(1/0,1/0,1/0),t=new F(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(gi.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(gi.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=gi.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let s=n.getAttribute("position");if(t===!0&&s!==void 0&&e.isInstancedMesh!==!0)for(let a=0,o=s.count;a<o;a++)e.isMesh===!0?e.getVertexPosition(a,gi):gi.fromBufferAttribute(s,a),gi.applyMatrix4(e.matrixWorld),this.expandByPoint(gi);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Wo.copy(e.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),Wo.copy(n.boundingBox)),Wo.applyMatrix4(e.matrixWorld),this.union(Wo)}let r=e.children;for(let s=0,a=r.length;s<a;s++)this.expandByObject(r[s],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,gi),gi.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Ra),Xo.subVectors(this.max,Ra),Cs.subVectors(e.a,Ra),Is.subVectors(e.b,Ra),Ps.subVectors(e.c,Ra),Mr.subVectors(Is,Cs),Sr.subVectors(Ps,Is),Br.subVectors(Cs,Ps);let t=[0,-Mr.z,Mr.y,0,-Sr.z,Sr.y,0,-Br.z,Br.y,Mr.z,0,-Mr.x,Sr.z,0,-Sr.x,Br.z,0,-Br.x,-Mr.y,Mr.x,0,-Sr.y,Sr.x,0,-Br.y,Br.x,0];return!zu(t,Cs,Is,Ps,Xo)||(t=[1,0,0,0,1,0,0,0,1],!zu(t,Cs,Is,Ps,Xo))?!1:(qo.crossVectors(Mr,Sr),t=[qo.x,qo.y,qo.z],zu(t,Cs,Is,Ps,Xo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,gi).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(gi).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(er[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),er[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),er[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),er[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),er[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),er[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),er[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),er[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(er),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},er=[new F,new F,new F,new F,new F,new F,new F,new F],gi=new F,Wo=new en,Cs=new F,Is=new F,Ps=new F,Mr=new F,Sr=new F,Br=new F,Ra=new F,Xo=new F,qo=new F,kr=new F;function zu(i,e,t,n,r){for(let s=0,a=i.length-3;s<=a;s+=3){kr.fromArray(i,s);let o=r.x*Math.abs(kr.x)+r.y*Math.abs(kr.y)+r.z*Math.abs(kr.z),c=e.dot(kr),l=t.dot(kr),u=n.dot(kr);if(Math.max(-Math.max(c,l,u),Math.min(c,l,u))>o)return!1}return!0}var sn=new F,Yo=new ct,ix=0,Zt=class extends Ni{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:ix++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=n,this.usage=Ph,this.updateRanges=[],this.gpuType=Zn,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let r=0,s=this.itemSize;r<s;r++)this.array[e+r]=t.array[n+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)Yo.fromBufferAttribute(this,t),Yo.applyMatrix3(e),this.setXY(t,Yo.x,Yo.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)sn.fromBufferAttribute(this,t),sn.applyMatrix3(e),this.setXYZ(t,sn.x,sn.y,sn.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)sn.fromBufferAttribute(this,t),sn.applyMatrix4(e),this.setXYZ(t,sn.x,sn.y,sn.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)sn.fromBufferAttribute(this,t),sn.applyNormalMatrix(e),this.setXYZ(t,sn.x,sn.y,sn.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)sn.fromBufferAttribute(this,t),sn.transformDirection(e),this.setXYZ(t,sn.x,sn.y,sn.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=xi(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=Dt(n,this.array)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=xi(t,this.array)),t}setX(e,t){return this.normalized&&(t=Dt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=xi(t,this.array)),t}setY(e,t){return this.normalized&&(t=Dt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=xi(t,this.array)),t}setZ(e,t){return this.normalized&&(t=Dt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=xi(t,this.array)),t}setW(e,t){return this.normalized&&(t=Dt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=Dt(t,this.array),n=Dt(n,this.array)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,r){return e*=this.itemSize,this.normalized&&(t=Dt(t,this.array),n=Dt(n,this.array),r=Dt(r,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this}setXYZW(e,t,n,r,s){return e*=this.itemSize,this.normalized&&(t=Dt(t,this.array),n=Dt(n,this.array),r=Dt(r,this.array),s=Dt(s,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this.array[e+3]=s,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}};var za=class extends Zt{constructor(e,t,n){super(new Uint16Array(e),t,n)}};var Ha=class extends Zt{constructor(e,t,n){super(new Uint32Array(e),t,n)}};var Ln=class extends Zt{constructor(e,t,n){super(new Float32Array(e),t,n)}},rx=new en,Ca=new F,Hu=new F,kn=class{constructor(e=new F,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t!==void 0?n.copy(t):rx.setFromPoints(e).getCenter(n);let r=0;for(let s=0,a=e.length;s<a;s++)r=Math.max(r,n.distanceToSquared(e[s]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Ca.subVectors(e,this.center);let t=Ca.lengthSq();if(t>this.radius*this.radius){let n=Math.sqrt(t),r=(n-this.radius)*.5;this.center.addScaledVector(Ca,r/n),this.radius+=r}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Hu.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Ca.copy(e.center).add(Hu)),this.expandByPoint(Ca.copy(e.center).sub(Hu))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},sx=0,li=new Ke,Vu=new Gt,Ls=new F,Wn=new en,Ia=new en,un=new F,dn=class i extends Ni{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:sx++}),this.uuid=_i(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(C0(e)?Ha:za)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let s=new dt().getNormalMatrix(e);n.applyNormalMatrix(s),n.needsUpdate=!0}let r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return li.makeRotationFromQuaternion(e),this.applyMatrix4(li),this}rotateX(e){return li.makeRotationX(e),this.applyMatrix4(li),this}rotateY(e){return li.makeRotationY(e),this.applyMatrix4(li),this}rotateZ(e){return li.makeRotationZ(e),this.applyMatrix4(li),this}translate(e,t,n){return li.makeTranslation(e,t,n),this.applyMatrix4(li),this}scale(e,t,n){return li.makeScale(e,t,n),this.applyMatrix4(li),this}lookAt(e){return Vu.lookAt(e),Vu.updateMatrix(),this.applyMatrix4(Vu.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Ls).negate(),this.translate(Ls.x,Ls.y,Ls.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let n=[];for(let r=0,s=e.length;r<s;r++){let a=e[r];n.push(a.x,a.y,a.z||0)}this.setAttribute("position",new Ln(n,3))}else{let n=Math.min(e.length,t.count);for(let r=0;r<n;r++){let s=e[r];t.setXYZ(r,s.x,s.y,s.z||0)}e.length>t.count&&it("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new en);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){ht("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new F(-1/0,-1/0,-1/0),new F(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let n=0,r=t.length;n<r;n++){let s=t[n];Wn.setFromBufferAttribute(s),this.morphTargetsRelative?(un.addVectors(this.boundingBox.min,Wn.min),this.boundingBox.expandByPoint(un),un.addVectors(this.boundingBox.max,Wn.max),this.boundingBox.expandByPoint(un)):(this.boundingBox.expandByPoint(Wn.min),this.boundingBox.expandByPoint(Wn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&ht('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new kn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){ht("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new F,1/0);return}if(e){let n=this.boundingSphere.center;if(Wn.setFromBufferAttribute(e),t)for(let s=0,a=t.length;s<a;s++){let o=t[s];Ia.setFromBufferAttribute(o),this.morphTargetsRelative?(un.addVectors(Wn.min,Ia.min),Wn.expandByPoint(un),un.addVectors(Wn.max,Ia.max),Wn.expandByPoint(un)):(Wn.expandByPoint(Ia.min),Wn.expandByPoint(Ia.max))}Wn.getCenter(n);let r=0;for(let s=0,a=e.count;s<a;s++)un.fromBufferAttribute(e,s),r=Math.max(r,n.distanceToSquared(un));if(t)for(let s=0,a=t.length;s<a;s++){let o=t[s],c=this.morphTargetsRelative;for(let l=0,u=o.count;l<u;l++)un.fromBufferAttribute(o,l),c&&(Ls.fromBufferAttribute(e,l),un.add(Ls)),r=Math.max(r,n.distanceToSquared(un))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&ht('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){ht("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let n=t.position,r=t.normal,s=t.uv,a=this.getAttribute("tangent");(a===void 0||a.count!==n.count)&&(a=new Zt(new Float32Array(4*n.count),4),this.setAttribute("tangent",a));let o=[],c=[];for(let x=0;x<n.count;x++)o[x]=new F,c[x]=new F;let l=new F,u=new F,h=new F,f=new ct,p=new ct,g=new ct,_=new F,m=new F;function d(x,T,A){l.fromBufferAttribute(n,x),u.fromBufferAttribute(n,T),h.fromBufferAttribute(n,A),f.fromBufferAttribute(s,x),p.fromBufferAttribute(s,T),g.fromBufferAttribute(s,A),u.sub(l),h.sub(l),p.sub(f),g.sub(f);let O=1/(p.x*g.y-g.x*p.y);isFinite(O)&&(_.copy(u).multiplyScalar(g.y).addScaledVector(h,-p.y).multiplyScalar(O),m.copy(h).multiplyScalar(p.x).addScaledVector(u,-g.x).multiplyScalar(O),o[x].add(_),o[T].add(_),o[A].add(_),c[x].add(m),c[T].add(m),c[A].add(m))}let b=this.groups;b.length===0&&(b=[{start:0,count:e.count}]);for(let x=0,T=b.length;x<T;++x){let A=b[x],O=A.start,P=A.count;for(let B=O,C=O+P;B<C;B+=3)d(e.getX(B+0),e.getX(B+1),e.getX(B+2))}let v=new F,y=new F,S=new F,M=new F;function E(x){S.fromBufferAttribute(r,x),M.copy(S);let T=o[x];v.copy(T),v.sub(S.multiplyScalar(S.dot(T))).normalize(),y.crossVectors(M,T);let O=y.dot(c[x])<0?-1:1;a.setXYZW(x,v.x,v.y,v.z,O)}for(let x=0,T=b.length;x<T;++x){let A=b[x],O=A.start,P=A.count;for(let B=O,C=O+P;B<C;B+=3)E(e.getX(B+0)),E(e.getX(B+1)),E(e.getX(B+2))}this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==t.count)n=new Zt(new Float32Array(t.count*3),3),this.setAttribute("normal",n);else for(let f=0,p=n.count;f<p;f++)n.setXYZ(f,0,0,0);let r=new F,s=new F,a=new F,o=new F,c=new F,l=new F,u=new F,h=new F;if(e)for(let f=0,p=e.count;f<p;f+=3){let g=e.getX(f+0),_=e.getX(f+1),m=e.getX(f+2);r.fromBufferAttribute(t,g),s.fromBufferAttribute(t,_),a.fromBufferAttribute(t,m),u.subVectors(a,s),h.subVectors(r,s),u.cross(h),o.fromBufferAttribute(n,g),c.fromBufferAttribute(n,_),l.fromBufferAttribute(n,m),o.add(u),c.add(u),l.add(u),n.setXYZ(g,o.x,o.y,o.z),n.setXYZ(_,c.x,c.y,c.z),n.setXYZ(m,l.x,l.y,l.z)}else for(let f=0,p=t.count;f<p;f+=3)r.fromBufferAttribute(t,f+0),s.fromBufferAttribute(t,f+1),a.fromBufferAttribute(t,f+2),u.subVectors(a,s),h.subVectors(r,s),u.cross(h),n.setXYZ(f+0,u.x,u.y,u.z),n.setXYZ(f+1,u.x,u.y,u.z),n.setXYZ(f+2,u.x,u.y,u.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)un.fromBufferAttribute(e,t),un.normalize(),e.setXYZ(t,un.x,un.y,un.z)}toNonIndexed(){function e(o,c){let l=o.array,u=o.itemSize,h=o.normalized,f=new l.constructor(c.length*u),p=0,g=0;for(let _=0,m=c.length;_<m;_++){o.isInterleavedBufferAttribute?p=c[_]*o.data.stride+o.offset:p=c[_]*u;for(let d=0;d<u;d++)f[g++]=l[p++]}return new Zt(f,u,h)}if(this.index===null)return it("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new i,n=this.index.array,r=this.attributes;for(let o in r){let c=r[o],l=e(c,n);t.setAttribute(o,l)}let s=this.morphAttributes;for(let o in s){let c=[],l=s[o];for(let u=0,h=l.length;u<h;u++){let f=l[u],p=e(f,n);c.push(p)}t.morphAttributes[o]=c}t.morphTargetsRelative=this.morphTargetsRelative;let a=this.groups;for(let o=0,c=a.length;o<c;o++){let l=a[o];t.addGroup(l.start,l.count,l.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let c=this.parameters;for(let l in c)c[l]!==void 0&&(e[l]=c[l]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let c in n){let l=n[c];e.data.attributes[c]=l.toJSON(e.data)}let r={},s=!1;for(let c in this.morphAttributes){let l=this.morphAttributes[c],u=[];for(let h=0,f=l.length;h<f;h++){let p=l[h];u.push(p.toJSON(e.data))}u.length>0&&(r[c]=u,s=!0)}s&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);let a=this.groups;a.length>0&&(e.data.groups=JSON.parse(JSON.stringify(a)));let o=this.boundingSphere;return o!==null&&(e.data.boundingSphere=o.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let r=e.attributes;for(let l in r){let u=r[l];this.setAttribute(l,u.clone(t))}let s=e.morphAttributes;for(let l in s){let u=[],h=s[l];for(let f=0,p=h.length;f<p;f++)u.push(h[f].clone(t));this.morphAttributes[l]=u}this.morphTargetsRelative=e.morphTargetsRelative;let a=e.groups;for(let l=0,u=a.length;l<u;l++){let h=a[l];this.addGroup(h.start,h.count,h.materialIndex)}let o=e.boundingBox;o!==null&&(this.boundingBox=o.clone());let c=e.boundingSphere;return c!==null&&(this.boundingSphere=c.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}},qs=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Ph,this.updateRanges=[],this.version=0,this.uuid=_i()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,n){e*=this.stride,n*=t.stride;for(let r=0,s=this.stride;r<s;r++)this.array[e+r]=t.array[n+r];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=_i()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),n=new this.constructor(t,this.stride);return n.setUsage(this.usage),n}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=_i()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer)));let t={uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride};return t.usage=this.usage,t}},Pn=new F,Ys=class i{constructor(e,t,n,r=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=n,this.normalized=r}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,n=this.data.count;t<n;t++)Pn.fromBufferAttribute(this,t),Pn.applyMatrix4(e),this.setXYZ(t,Pn.x,Pn.y,Pn.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)Pn.fromBufferAttribute(this,t),Pn.applyNormalMatrix(e),this.setXYZ(t,Pn.x,Pn.y,Pn.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)Pn.fromBufferAttribute(this,t),Pn.transformDirection(e),this.setXYZ(t,Pn.x,Pn.y,Pn.z);return this}getComponent(e,t){let n=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(n=xi(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=Dt(n,this.array)),this.data.array[e*this.data.stride+this.offset+t]=n,this}setX(e,t){return this.normalized&&(t=Dt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=Dt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=Dt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=Dt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=xi(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=xi(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=xi(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=xi(t,this.array)),t}setXY(e,t,n){return e=e*this.data.stride+this.offset,this.normalized&&(t=Dt(t,this.array),n=Dt(n,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this}setXYZ(e,t,n,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=Dt(t,this.array),n=Dt(n,this.array),r=Dt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this}setXYZW(e,t,n,r,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=Dt(t,this.array),n=Dt(n,this.array),r=Dt(r,this.array),s=Dt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this.data.array[e+3]=s,this}clone(e){if(e===void 0){Ba("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let r=n*this.data.stride+this.offset;for(let s=0;s<this.itemSize;s++)t.push(this.data.array[r+s])}return new Zt(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new i(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){Ba("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let r=n*this.data.stride+this.offset;for(let s=0;s<this.itemSize;s++)t.push(this.data.array[r+s])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Gu=new F,ax=new F,ox=new dt,Xn=class{constructor(e=new F(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,r){return this.normal.set(e,t,n),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let r=Gu.subVectors(n,t).cross(ax.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let r=e.delta(Gu),s=this.normal.dot(r);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let a=-(e.start.dot(this.normal)+this.constant)/s;return n===!0&&(a<0||a>1)?null:t.copy(e.start).addScaledVector(r,a)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||ox.getNormalMatrix(e),r=this.coplanarPoint(Gu).applyMatrix4(e),s=this.normal.applyMatrix3(n).normalize();return this.constant=-r.dot(s),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},lx=0,Dn=class extends Ni{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:lx++}),this.uuid=_i(),this.name="",this.type="Material",this.blending=ra,this.side=Hn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=ph,this.blendDst=mh,this.blendEquation=Kr,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new tt(0,0,0),this.blendAlpha=0,this.depthFunc=Bs,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=fm,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=dl,this.stencilZFail=dl,this.stencilZPass=dl,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){it(`Material: parameter '${t}' has value of undefined.`);continue}let r=this[t];if(r===void 0){it(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}r&&r.isColor?r.set(n):r&&r.isVector2&&n&&n.isVector2||r&&r.isEuler&&n&&n.isEuler||r&&r.isVector3&&n&&n.isVector3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(n.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(s=>s.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function r(s){let a=[];for(let o in s){let c=s[o];delete c.metadata,a.push(c)}return a}if(t){let s=r(e.textures),a=r(e.images);s.length>0&&(n.textures=s),a.length>0&&(n.images=a)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new tt().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessRange=e.iridescenceThicknessRange),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(n=>new Xn().fromJSON(n))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let n=e.normalScale;Array.isArray(n)===!1&&(n=[n,n]),this.normalScale=new ct().fromArray(n)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new ct().fromArray(e.clearcoatNormalScale)),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let r=t.length;n=new Array(r);for(let s=0;s!==r;++s)n[s]=t[s].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var tr=new F,Wu=new F,Zo=new F,jo=new F,Tr=class{constructor(e=new F,t=new F(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,tr)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=tr.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(tr.copy(this.origin).addScaledVector(this.direction,t),tr.distanceToSquared(e))}distanceSqToSegment(e,t,n,r){Wu.copy(e).add(t).multiplyScalar(.5),Zo.copy(t).sub(e).normalize(),jo.copy(this.origin).sub(Wu);let s=e.distanceTo(t)*.5,a=-this.direction.dot(Zo),o=jo.dot(this.direction),c=-jo.dot(Zo),l=jo.lengthSq(),u=Math.abs(1-a*a),h,f,p,g;if(u>0)if(h=a*c-o,f=a*o-c,g=s*u,h>=0)if(f>=-g)if(f<=g){let _=1/u;h*=_,f*=_,p=h*(h+a*f+2*o)+f*(a*h+f+2*c)+l}else f=s,h=Math.max(0,-(a*f+o)),p=-h*h+f*(f+2*c)+l;else f=-s,h=Math.max(0,-(a*f+o)),p=-h*h+f*(f+2*c)+l;else f<=-g?(h=Math.max(0,-(-a*s+o)),f=h>0?-s:Math.min(Math.max(-s,-c),s),p=-h*h+f*(f+2*c)+l):f<=g?(h=0,f=Math.min(Math.max(-s,-c),s),p=f*(f+2*c)+l):(h=Math.max(0,-(a*s+o)),f=h>0?s:Math.min(Math.max(-s,-c),s),p=-h*h+f*(f+2*c)+l);else f=a>0?-s:s,h=Math.max(0,-(a*f+o)),p=-h*h+f*(f+2*c)+l;return n&&n.copy(this.origin).addScaledVector(this.direction,h),r&&r.copy(Wu).addScaledVector(Zo,f),p}intersectSphere(e,t){if(e.radius<0)return null;tr.subVectors(e.center,this.origin);let n=tr.dot(this.direction),r=tr.dot(tr)-n*n,s=e.radius*e.radius;if(r>s)return null;let a=Math.sqrt(s-r),o=n-a,c=n+a;return c<0?null:o<0?this.at(c,t):this.at(o,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,r,s,a,o,c,l=1/this.direction.x,u=1/this.direction.y,h=1/this.direction.z,f=this.origin;return l>=0?(n=(e.min.x-f.x)*l,r=(e.max.x-f.x)*l):(n=(e.max.x-f.x)*l,r=(e.min.x-f.x)*l),u>=0?(s=(e.min.y-f.y)*u,a=(e.max.y-f.y)*u):(s=(e.max.y-f.y)*u,a=(e.min.y-f.y)*u),n>a||s>r||((s>n||isNaN(n))&&(n=s),(a<r||isNaN(r))&&(r=a),h>=0?(o=(e.min.z-f.z)*h,c=(e.max.z-f.z)*h):(o=(e.max.z-f.z)*h,c=(e.min.z-f.z)*h),n>c||o>r)||((o>n||n!==n)&&(n=o),(c<r||r!==r)&&(r=c),r<0)?null:this.at(n>=0?n:r,t)}intersectsBox(e){return this.intersectBox(e,tr)!==null}intersectTriangle(e,t,n,r,s){let a=this.origin,o=this.direction,c=o.x,l=o.y,u=o.z,h=e.x-a.x,f=e.y-a.y,p=e.z-a.z,g=t.x-a.x,_=t.y-a.y,m=t.z-a.z,d=n.x-a.x,b=n.y-a.y,v=n.z-a.z,y=Math.abs(c),S=Math.abs(l),M=Math.abs(u),E,x,T,A,O,P,B,C,U,I,D,W;if(y>=S&&y>=M?(T=c,P=h,U=g,W=d,c>=0?(E=l,x=u,A=f,O=p,B=_,C=m,I=b,D=v):(E=u,x=l,A=p,O=f,B=m,C=_,I=v,D=b)):S>=M?(T=l,P=f,U=_,W=b,l>=0?(E=u,x=c,A=p,O=h,B=m,C=g,I=v,D=d):(E=c,x=u,A=h,O=p,B=g,C=m,I=d,D=v)):(T=u,P=p,U=m,W=v,u>=0?(E=c,x=l,A=h,O=f,B=g,C=_,I=d,D=b):(E=l,x=c,A=f,O=h,B=_,C=g,I=b,D=d)),T===0)return null;let L=E/T,z=x/T,j=1/T,K=A-L*P,ae=O-z*P,oe=B-L*U,V=C-z*U,ce=I-L*W,k=D-z*W,Y=ce*V-k*oe,_e=K*k-ae*ce,Pe=oe*ae-V*K;if(r){if(Y<0||_e<0||Pe<0)return null}else if((Y<0||_e<0||Pe<0)&&(Y>0||_e>0||Pe>0))return null;let ge=Y+_e+Pe;if(ge===0)return null;let ke=j*(Y*P+_e*U+Pe*W);return(ge>0?ke<0:ke>0)?null:this.at(ke/ge,s)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},pn=class extends Dn{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new tt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new rr,this.combine=gh,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},pp=new Ke,zr=new Tr,Ko=new kn,mp=new F,$o=new F,Jo=new F,Qo=new F,Xu=new F,el=new F,gp=new F,tl=new F,Vt=class extends Gt{constructor(e=new dn,t=new pn){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,a=r.length;s<a;s++){let o=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=s}}}}getVertexPosition(e,t){let n=this.geometry,r=n.attributes.position,s=n.morphAttributes.position,a=n.morphTargetsRelative;t.fromBufferAttribute(r,e);let o=this.morphTargetInfluences;if(s&&o){el.set(0,0,0);for(let c=0,l=s.length;c<l;c++){let u=o[c],h=s[c];u!==0&&(Xu.fromBufferAttribute(h,e),a?el.addScaledVector(Xu,u):el.addScaledVector(Xu.sub(t),u))}t.add(el)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.material,s=this.matrixWorld;r!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Ko.copy(n.boundingSphere),Ko.applyMatrix4(s),zr.copy(e.ray).recast(e.near),!(Ko.containsPoint(zr.origin)===!1&&(zr.intersectSphere(Ko,mp)===null||zr.origin.distanceToSquared(mp)>(e.far-e.near)**2))&&(pp.copy(s).invert(),zr.copy(e.ray).applyMatrix4(pp),!(n.boundingBox!==null&&zr.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(e,t,zr)))}_computeIntersections(e,t,n){let r,s=this.geometry,a=this.material,o=s.index,c=s.attributes.position,l=s.attributes.uv,u=s.attributes.uv1,h=s.attributes.normal,f=s.groups,p=s.drawRange;if(o!==null)if(Array.isArray(a))for(let g=0,_=f.length;g<_;g++){let m=f[g],d=a[m.materialIndex],b=Math.max(m.start,p.start),v=Math.min(o.count,Math.min(m.start+m.count,p.start+p.count));for(let y=b,S=v;y<S;y+=3){let M=o.getX(y),E=o.getX(y+1),x=o.getX(y+2);r=nl(this,d,e,n,l,u,h,M,E,x),r&&(r.faceIndex=Math.floor(y/3),r.face.materialIndex=m.materialIndex,t.push(r))}}else{let g=Math.max(0,p.start),_=Math.min(o.count,p.start+p.count);for(let m=g,d=_;m<d;m+=3){let b=o.getX(m),v=o.getX(m+1),y=o.getX(m+2);r=nl(this,a,e,n,l,u,h,b,v,y),r&&(r.faceIndex=Math.floor(m/3),t.push(r))}}else if(c!==void 0)if(Array.isArray(a))for(let g=0,_=f.length;g<_;g++){let m=f[g],d=a[m.materialIndex],b=Math.max(m.start,p.start),v=Math.min(c.count,Math.min(m.start+m.count,p.start+p.count));for(let y=b,S=v;y<S;y+=3){let M=y,E=y+1,x=y+2;r=nl(this,d,e,n,l,u,h,M,E,x),r&&(r.faceIndex=Math.floor(y/3),r.face.materialIndex=m.materialIndex,t.push(r))}}else{let g=Math.max(0,p.start),_=Math.min(c.count,p.start+p.count);for(let m=g,d=_;m<d;m+=3){let b=m,v=m+1,y=m+2;r=nl(this,a,e,n,l,u,h,b,v,y),r&&(r.faceIndex=Math.floor(m/3),t.push(r))}}}};function cx(i,e,t,n,r,s,a,o){let c;if(e.side===Un?c=n.intersectTriangle(a,s,r,!0,o):c=n.intersectTriangle(r,s,a,e.side===Hn,o),c===null)return null;tl.copy(o),tl.applyMatrix4(i.matrixWorld);let l=t.ray.origin.distanceTo(tl);return l<t.near||l>t.far?null:{distance:l,point:tl.clone(),object:i}}function nl(i,e,t,n,r,s,a,o,c,l){i.getVertexPosition(o,$o),i.getVertexPosition(c,Jo),i.getVertexPosition(l,Qo);let u=cx(i,e,t,n,$o,Jo,Qo,gp);if(u){let h=new F;Ii.getBarycoord(gp,$o,Jo,Qo,h),r&&(u.uv=Ii.getInterpolatedAttribute(r,o,c,l,h,new ct)),s&&(u.uv1=Ii.getInterpolatedAttribute(s,o,c,l,h,new ct)),a&&(u.normal=Ii.getInterpolatedAttribute(a,o,c,l,h,new F),u.normal.dot(n.direction)>0&&u.normal.multiplyScalar(-1));let f={a:o,b:c,c:l,normal:new F,materialIndex:0};Ii.getNormal($o,Jo,Qo,f.normal),u.face=f,u.barycoord=h}return u}var Pa=new Ut,xp=new Ut,yp=new Ut,ux=new Ut,_p=new Ke,il=new F,qu=new kn,vp=new Ke,Yu=new Tr,Va=class extends Vt{constructor(e,t){super(e,t),this.isSkinnedMesh=!0,this.type="SkinnedMesh",this.bindMode=$u,this.bindMatrix=new Ke,this.bindMatrixInverse=new Ke,this.boundingBox=null,this.boundingSphere=null}computeBoundingBox(){let e=this.geometry;this.boundingBox===null&&(this.boundingBox=new en),this.boundingBox.makeEmpty();let t=e.getAttribute("position");for(let n=0;n<t.count;n++)this.getVertexPosition(n,il),this.boundingBox.expandByPoint(il)}computeBoundingSphere(){let e=this.geometry;this.boundingSphere===null&&(this.boundingSphere=new kn),this.boundingSphere.makeEmpty();let t=e.getAttribute("position");for(let n=0;n<t.count;n++)this.getVertexPosition(n,il),this.boundingSphere.expandByPoint(il)}copy(e,t){return super.copy(e,t),this.bindMode=e.bindMode,this.bindMatrix.copy(e.bindMatrix),this.bindMatrixInverse.copy(e.bindMatrixInverse),this.skeleton=e.skeleton,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}raycast(e,t){let n=this.material,r=this.matrixWorld;n!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),qu.copy(this.boundingSphere),qu.applyMatrix4(r),e.ray.intersectsSphere(qu)!==!1&&(vp.copy(r).invert(),Yu.copy(e.ray).applyMatrix4(vp),!(this.boundingBox!==null&&Yu.intersectsBox(this.boundingBox)===!1)&&this._computeIntersections(e,t,Yu)))}getVertexPosition(e,t){return super.getVertexPosition(e,t),this.applyBoneTransform(e,t),t}bind(e,t){this.skeleton=e,t===void 0&&(this.updateMatrixWorld(!0),this.skeleton.calculateInverses(),t=this.matrixWorld),this.bindMatrix.copy(t),this.bindMatrixInverse.copy(t).invert()}pose(){this.skeleton.pose()}normalizeSkinWeights(){let e=new Ut,t=this.geometry.attributes.skinWeight;for(let n=0,r=t.count;n<r;n++){e.fromBufferAttribute(t,n);let s=1/e.manhattanLength();s!==1/0?e.multiplyScalar(s):e.set(1,0,0,0),t.setXYZW(n,e.x,e.y,e.z,e.w)}}updateMatrixWorld(e){super.updateMatrixWorld(e),this.bindMode===$u?this.bindMatrixInverse.copy(this.matrixWorld).invert():this.bindMode===lm?this.bindMatrixInverse.copy(this.bindMatrix).invert():it("SkinnedMesh: Unrecognized bindMode: "+this.bindMode)}applyBoneTransform(e,t){let n=this.skeleton,r=this.geometry;xp.fromBufferAttribute(r.attributes.skinIndex,e),yp.fromBufferAttribute(r.attributes.skinWeight,e),t.isVector4?(Pa.copy(t),t.set(0,0,0,0)):(Pa.set(...t,1),t.set(0,0,0)),Pa.applyMatrix4(this.bindMatrix);for(let s=0;s<4;s++){let a=yp.getComponent(s);if(a!==0){let o=xp.getComponent(s);_p.multiplyMatrices(n.bones[o].matrixWorld,n.boneInverses[o]),t.addScaledVector(ux.copy(Pa).applyMatrix4(_p),a)}}return t.isVector4&&(t.w=Pa.w),t.applyMatrix4(this.bindMatrixInverse)}},Zs=class extends Gt{constructor(){super(),this.isBone=!0,this.type="Bone"}},js=class extends hn{constructor(e=null,t=1,n=1,r,s,a,o,c,l=Qt,u=Qt,h,f){super(null,a,o,c,l,u,r,s,h,f),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}},bp=new Ke,hx=new Ke,Ga=class i{constructor(e=[],t=[]){this.uuid=_i(),this.bones=e.slice(0),this.boneInverses=t,this.boneMatrices=null,this.boneTexture=null,this.init()}init(){let e=this.bones,t=this.boneInverses;if(this.boneMatrices=new Float32Array(e.length*16),t.length===0)this.calculateInverses();else if(e.length!==t.length){it("Skeleton: Number of inverse bone matrices does not match amount of bones."),this.boneInverses=[];for(let n=0,r=this.bones.length;n<r;n++)this.boneInverses.push(new Ke)}}calculateInverses(){this.boneInverses.length=0;for(let e=0,t=this.bones.length;e<t;e++){let n=new Ke;this.bones[e]&&n.copy(this.bones[e].matrixWorld).invert(),this.boneInverses.push(n)}}pose(){for(let e=0,t=this.bones.length;e<t;e++){let n=this.bones[e];n&&n.matrixWorld.copy(this.boneInverses[e]).invert()}for(let e=0,t=this.bones.length;e<t;e++){let n=this.bones[e];n&&(n.parent&&n.parent.isBone?(n.matrix.copy(n.parent.matrixWorld).invert(),n.matrix.multiply(n.matrixWorld)):n.matrix.copy(n.matrixWorld),n.matrix.decompose(n.position,n.quaternion,n.scale))}}update(){let e=this.bones,t=this.boneInverses,n=this.boneMatrices,r=this.boneTexture;for(let s=0,a=e.length;s<a;s++){let o=e[s]?e[s].matrixWorld:hx;bp.multiplyMatrices(o,t[s]),bp.toArray(n,s*16)}r!==null&&(r.needsUpdate=!0)}clone(){return new i(this.bones,this.boneInverses)}computeBoneTexture(){let e=Math.sqrt(this.bones.length*4);e=Math.ceil(e/4)*4,e=Math.max(e,4);let t=new Float32Array(e*e*4);t.set(this.boneMatrices);let n=new js(t,e,e,Tn,Zn);return n.needsUpdate=!0,this.boneMatrices=t,this.boneTexture=n,this}getBoneByName(e){for(let t=0,n=this.bones.length;t<n;t++){let r=this.bones[t];if(r.name===e)return r}}dispose(){this.boneTexture!==null&&(this.boneTexture.dispose(),this.boneTexture=null)}fromJSON(e,t){this.uuid=e.uuid;for(let n=0,r=e.bones.length;n<r;n++){let s=e.bones[n],a=t[s];a===void 0&&(it("Skeleton: No bone found with UUID:",s),a=new Zs),this.bones.push(a),this.boneInverses.push(new Ke().fromArray(e.boneInverses[n]))}return this.init(),this}toJSON(){let e={metadata:{version:4.7,type:"Skeleton",generator:"Skeleton.toJSON"},bones:[],boneInverses:[]};e.uuid=this.uuid;let t=this.bones,n=this.boneInverses;for(let r=0,s=t.length;r<s;r++){let a=t[r];e.bones.push(a.uuid);let o=n[r];e.boneInverses.push(o.toArray())}return e}},ar=class extends Zt{constructor(e,t,n,r=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=r}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},Ns=new Ke,Mp=new Ke,rl=[],Sp=new en,fx=new Ke,La=new Vt,Na=new kn,Wa=class extends Vt{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new ar(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let r=0;r<n;r++)this.setMatrixAt(r,fx)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new en),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Ns),Sp.copy(e.boundingBox).applyMatrix4(Ns),this.boundingBox.union(Sp)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new kn),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Ns),Na.copy(e.boundingSphere).applyMatrix4(Ns),this.boundingSphere.union(Na)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),e.morphTexture!==null&&(this.morphTexture=e.morphTexture.clone()),e.instanceColor!==null&&(this.instanceColor=e.instanceColor.clone()),this.count=e.count,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}getColorAt(e,t){return this.instanceColor===null?t.setRGB(1,1,1):t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){return t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let n=t.morphTargetInfluences,r=this.morphTexture.source.data.data,s=n.length+1,a=e*s+1;for(let o=0;o<n.length;o++)n[o]=r[a+o]}raycast(e,t){let n=this.matrixWorld,r=this.count;if(La.geometry=this.geometry,La.material=this.material,La.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Na.copy(this.boundingSphere),Na.applyMatrix4(n),e.ray.intersectsSphere(Na)!==!1))for(let s=0;s<r;s++){this.getMatrixAt(s,Ns),Mp.multiplyMatrices(n,Ns),La.matrixWorld=Mp,La.raycast(e,rl);for(let a=0,o=rl.length;a<o;a++){let c=rl[a];c.instanceId=s,c.object=this,t.push(c)}rl.length=0}}setColorAt(e,t){return this.instanceColor===null&&(this.instanceColor=new ar(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3),this}setMatrixAt(e,t){return t.toArray(this.instanceMatrix.array,e*16),this}setMorphAt(e,t){let n=t.morphTargetInfluences,r=n.length+1;this.morphTexture===null&&(this.morphTexture=new js(new Float32Array(r*this.count),r,this.count,Zl,Zn));let s=this.morphTexture.source.data.data,a=0;for(let l=0;l<n.length;l++)a+=n[l];let o=this.geometry.morphTargetsRelative?1:1-a,c=r*e;return s[c]=o,s.set(n,c+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}},Hr=new kn,dx=new ct(.5,.5),sl=new F,Ks=class{constructor(e=new Xn,t=new Xn,n=new Xn,r=new Xn,s=new Xn,a=new Xn){this.planes=[e,t,n,r,s,a]}set(e,t,n,r,s,a){let o=this.planes;return o[0].copy(e),o[1].copy(t),o[2].copy(n),o[3].copy(r),o[4].copy(s),o[5].copy(a),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=yi,n=!1){let r=this.planes,s=e.elements,a=s[0],o=s[1],c=s[2],l=s[3],u=s[4],h=s[5],f=s[6],p=s[7],g=s[8],_=s[9],m=s[10],d=s[11],b=s[12],v=s[13],y=s[14],S=s[15];if(r[0].setComponents(l-a,p-u,d-g,S-b).normalize(),r[1].setComponents(l+a,p+u,d+g,S+b).normalize(),r[2].setComponents(l+o,p+h,d+_,S+v).normalize(),r[3].setComponents(l-o,p-h,d-_,S-v).normalize(),n)r[4].setComponents(c,f,m,y).normalize(),r[5].setComponents(l-c,p-f,d-m,S-y).normalize();else if(r[4].setComponents(l-c,p-f,d-m,S-y).normalize(),t===yi)r[5].setComponents(l+c,p+f,d+m,S+y).normalize();else if(t===zs)r[5].setComponents(c,f,m,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Hr.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Hr.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Hr)}intersectsSprite(e){Hr.center.set(0,0,0);let t=dx.distanceTo(e.center);return Hr.radius=.7071067811865476+t,Hr.applyMatrix4(e.matrixWorld),this.intersectsSphere(Hr)}intersectsSphere(e){let t=this.planes,n=e.center,r=-e.radius;for(let s=0;s<6;s++)if(t[s].distanceToPoint(n)<r)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let r=t[n];if(sl.x=r.normal.x>0?e.max.x:e.min.x,sl.y=r.normal.y>0?e.max.y:e.min.y,sl.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(sl)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};var $s=class extends Dn{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new tt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},El=new F,Tl=new F,wp=new Ke,Da=new Tr,al=new kn,Zu=new F,Ep=new F,qr=class extends Gt{constructor(e=new dn,t=new $s){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[0];for(let r=1,s=t.count;r<s;r++)El.fromBufferAttribute(t,r-1),Tl.fromBufferAttribute(t,r),n[r]=n[r-1],n[r]+=El.distanceTo(Tl);e.setAttribute("lineDistance",new Ln(n,1))}else it("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,s=e.params.Line.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),al.copy(n.boundingSphere),al.applyMatrix4(r),al.radius+=s,e.ray.intersectsSphere(al)===!1)return;wp.copy(r).invert(),Da.copy(e.ray).applyMatrix4(wp);let o=s/((this.scale.x+this.scale.y+this.scale.z)/3),c=o*o,l=this.isLineSegments?2:1,u=n.index,f=n.attributes.position;if(u!==null){let p=Math.max(0,a.start),g=Math.min(u.count,a.start+a.count);for(let _=p,m=g-1;_<m;_+=l){let d=u.getX(_),b=u.getX(_+1),v=ol(this,e,Da,c,d,b,_);v&&t.push(v)}if(this.isLineLoop){let _=u.getX(g-1),m=u.getX(p),d=ol(this,e,Da,c,_,m,g-1);d&&t.push(d)}}else{let p=Math.max(0,a.start),g=Math.min(f.count,a.start+a.count);for(let _=p,m=g-1;_<m;_+=l){let d=ol(this,e,Da,c,_,_+1,_);d&&t.push(d)}if(this.isLineLoop){let _=ol(this,e,Da,c,g-1,p,g-1);_&&t.push(_)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,a=r.length;s<a;s++){let o=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=s}}}}};function ol(i,e,t,n,r,s,a){let o=i.geometry.attributes.position;if(El.fromBufferAttribute(o,r),Tl.fromBufferAttribute(o,s),t.distanceSqToSegment(El,Tl,Zu,Ep)>n)return;Zu.applyMatrix4(i.matrixWorld);let l=e.ray.origin.distanceTo(Zu);if(!(l<e.near||l>e.far))return{distance:l,point:Ep.clone().applyMatrix4(i.matrixWorld),index:a,face:null,faceIndex:null,barycoord:null,object:i}}var Tp=new F,Ap=new F,Xa=class extends qr{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[];for(let r=0,s=t.count;r<s;r+=2)Tp.fromBufferAttribute(t,r),Ap.fromBufferAttribute(t,r+1),n[r]=r===0?0:n[r-1],n[r+1]=n[r]+Tp.distanceTo(Ap);e.setAttribute("lineDistance",new Ln(n,1))}else it("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}},qa=class extends qr{constructor(e,t){super(e,t),this.isLineLoop=!0,this.type="LineLoop"}},Js=class extends Dn{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new tt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Rp=new Ke,nh=new Tr,ll=new kn,cl=new F,Ya=class extends Gt{constructor(e=new dn,t=new Js){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,s=e.params.Points.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),ll.copy(n.boundingSphere),ll.applyMatrix4(r),ll.radius+=s,e.ray.intersectsSphere(ll)===!1)return;Rp.copy(r).invert(),nh.copy(e.ray).applyMatrix4(Rp);let o=s/((this.scale.x+this.scale.y+this.scale.z)/3),c=o*o,l=n.index,h=n.attributes.position;if(l!==null){let f=Math.max(0,a.start),p=Math.min(l.count,a.start+a.count);for(let g=f,_=p;g<_;g++){let m=l.getX(g);cl.fromBufferAttribute(h,m),Cp(cl,m,c,r,e,t,this)}}else{let f=Math.max(0,a.start),p=Math.min(h.count,a.start+a.count);for(let g=f,_=p;g<_;g++)cl.fromBufferAttribute(h,g),Cp(cl,g,c,r,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,a=r.length;s<a;s++){let o=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=s}}}}};function Cp(i,e,t,n,r,s,a){let o=nh.distanceSqToPoint(i);if(o<t){let c=new F;nh.closestPointToPoint(i,c),c.applyMatrix4(n);let l=r.ray.origin.distanceTo(c);if(l<r.near||l>r.far)return;s.push({distance:l,distanceToRay:Math.sqrt(o),point:c,index:e,face:null,faceIndex:null,barycoord:null,object:a})}}var Za=class extends hn{constructor(e=[],t=Rr,n,r,s,a,o,c,l,u){super(e,t,n,r,s,a,o,c,l,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}};var Ar=class extends hn{constructor(e,t,n=Mi,r,s,a,o=Qt,c=Qt,l,u=Li,h=1){if(u!==Li&&u!==Cr)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let f={width:e,height:t,depth:h};super(f,r,s,a,o,c,u,n,l),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new Gs(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},Al=class extends Ar{constructor(e,t=Mi,n=Rr,r,s,a=Qt,o=Qt,c,l=Li){let u={width:e,height:e,depth:1},h=[u,u,u,u,u,u];super(e,e,t,n,r,s,a,o,c,l),this.image=h,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},ja=class extends hn{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},Qs=class i extends dn{constructor(e=1,t=1,n=1,r=1,s=1,a=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:n,widthSegments:r,heightSegments:s,depthSegments:a};let o=this;r=Math.floor(r),s=Math.floor(s),a=Math.floor(a);let c=[],l=[],u=[],h=[],f=0,p=0;g("z","y","x",-1,-1,n,t,e,a,s,0),g("z","y","x",1,-1,n,t,-e,a,s,1),g("x","z","y",1,1,e,n,t,r,a,2),g("x","z","y",1,-1,e,n,-t,r,a,3),g("x","y","z",1,-1,e,t,n,r,s,4),g("x","y","z",-1,-1,e,t,-n,r,s,5),this.setIndex(c),this.setAttribute("position",new Ln(l,3)),this.setAttribute("normal",new Ln(u,3)),this.setAttribute("uv",new Ln(h,2));function g(_,m,d,b,v,y,S,M,E,x,T){let A=y/E,O=S/x,P=y/2,B=S/2,C=M/2,U=E+1,I=x+1,D=0,W=0,L=new F;for(let z=0;z<I;z++){let j=z*O-B;for(let K=0;K<U;K++){let ae=K*A-P;L[_]=ae*b,L[m]=j*v,L[d]=C,l.push(L.x,L.y,L.z),L[_]=0,L[m]=0,L[d]=M>0?1:-1,u.push(L.x,L.y,L.z),h.push(K/E),h.push(1-z/x),D+=1}}for(let z=0;z<x;z++)for(let j=0;j<E;j++){let K=f+j+U*z,ae=f+j+U*(z+1),oe=f+(j+1)+U*(z+1),V=f+(j+1)+U*z;c.push(K,ae,V),c.push(ae,oe,V),W+=6}o.addGroup(p,W,T),p+=W,f+=D}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var vi=class i extends dn{constructor(e=1,t=1,n=1,r=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:n,heightSegments:r};let s=e/2,a=t/2,o=Math.floor(n),c=Math.floor(r),l=o+1,u=c+1,h=e/o,f=t/c,p=[],g=[],_=[],m=[];for(let d=0;d<u;d++){let b=d*f-a;for(let v=0;v<l;v++){let y=v*h-s;g.push(y,-b,0),_.push(0,0,1),m.push(v/o),m.push(1-d/c)}}for(let d=0;d<c;d++)for(let b=0;b<o;b++){let v=b+l*d,y=b+l*(d+1),S=b+1+l*(d+1),M=b+1+l*d;p.push(v,y,M),p.push(y,S,M)}this.setIndex(p),this.setAttribute("position",new Ln(g,3)),this.setAttribute("normal",new Ln(_,3)),this.setAttribute("uv",new Ln(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.widthSegments,e.heightSegments)}};var Ka=class extends Dn{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new tt(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}};function Qr(i){let e={};for(let t in i){e[t]={};for(let n in i[t]){let r=i[t][n];if(Ip(r))r.isRenderTargetTexture?(it("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][n]=null):e[t][n]=r.clone();else if(Array.isArray(r))if(Ip(r[0])){let s=[];for(let a=0,o=r.length;a<o;a++)s[a]=r[a].clone();e[t][n]=s}else e[t][n]=r.slice();else e[t][n]=r}}return e}function An(i){let e={};for(let t=0;t<i.length;t++){let n=Qr(i[t]);for(let r in n)e[r]=n[r]}return e}function Ip(i){return i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)}function px(i){let e=[];for(let t=0;t<i.length;t++)e.push(i[t].clone());return e}function Uh(i){let e=i.getRenderTarget();return e===null?i.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:vt.workingColorSpace}var wm={clone:Qr,merge:An},mx=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,gx=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,yn=class extends Dn{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=mx,this.fragmentShader=gx,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Qr(e.uniforms),this.uniformsGroups=px(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let r in this.uniforms){let a=this.uniforms[r].value;a&&a.isTexture?t.uniforms[r]={type:"t",value:a.toJSON(e).uuid}:a&&a.isColor?t.uniforms[r]={type:"c",value:a.getHex()}:a&&a.isVector2?t.uniforms[r]={type:"v2",value:a.toArray()}:a&&a.isVector3?t.uniforms[r]={type:"v3",value:a.toArray()}:a&&a.isVector4?t.uniforms[r]={type:"v4",value:a.toArray()}:a&&a.isMatrix3?t.uniforms[r]={type:"m3",value:a.toArray()}:a&&a.isMatrix4?t.uniforms[r]={type:"m4",value:a.toArray()}:t.uniforms[r]={value:a}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let r in this.extensions)this.extensions[r]===!0&&(n[r]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let r=e.uniforms[n];switch(this.uniforms[n]={},r.type){case"t":this.uniforms[n].value=t[r.value]||null;break;case"c":this.uniforms[n].value=new tt().setHex(r.value);break;case"v2":this.uniforms[n].value=new ct().fromArray(r.value);break;case"v3":this.uniforms[n].value=new F().fromArray(r.value);break;case"v4":this.uniforms[n].value=new Ut().fromArray(r.value);break;case"m3":this.uniforms[n].value=new dt().fromArray(r.value);break;case"m4":this.uniforms[n].value=new Ke().fromArray(r.value);break;default:this.uniforms[n].value=r.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let n in e.extensions)this.extensions[n]=e.extensions[n];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},Rl=class extends yn{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Yr=class extends Dn{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new tt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new tt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Rc,this.normalScale=new ct(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new rr,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},wn=class extends Yr{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new ct(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Mt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new tt(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new tt(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new tt(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._dispersion=0,this._iridescence=0,this._retroreflectivity=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get dispersion(){return this._dispersion}set dispersion(e){this._dispersion>0!=e>0&&this.version++,this._dispersion=e}get retroreflectivity(){return this._retroreflectivity}set retroreflectivity(e){this._retroreflectivity>0!=e>0&&this.version++,this._retroreflectivity=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.dispersion=e.dispersion,this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.retroreflectivity=e.retroreflectivity,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};var Cl=class extends Dn{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=um,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Il=class extends Dn{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function Er(i,e){return!i||i.constructor===e?i:typeof e.BYTES_PER_ELEMENT=="number"?new e(i):Array.prototype.slice.call(i)}function pl(i){return i!==void 0&&i.inTangents!==void 0&&i.outTangents!==void 0}function xx(i){function e(r,s){return i[r]-i[s]}let t=i.length,n=new Array(t);for(let r=0;r!==t;++r)n[r]=r;return n.sort(e),n}function Pp(i,e,t){let n=i.length,r=new i.constructor(n);for(let s=0,a=0;a!==n;++s){let o=t[s]*e;for(let c=0;c!==e;++c)r[a++]=i[o+c]}return r}function yx(i,e,t,n){let r=1,s=i[0];for(;s!==void 0&&s[n]===void 0;)s=i[r++];if(s===void 0)return;let a=s[n];if(a!==void 0)if(Array.isArray(a))do a=s[n],a!==void 0&&(e.push(s.time),t.push(...a)),s=i[r++];while(s!==void 0);else if(a.toArray!==void 0)do a=s[n],a!==void 0&&(e.push(s.time),a.toArray(t,t.length)),s=i[r++];while(s!==void 0);else do a=s[n],a!==void 0&&(e.push(s.time),t.push(a)),s=i[r++];while(s!==void 0)}var Di=class{constructor(e,t,n,r){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=r!==void 0?r:new t.constructor(n),this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,r=t[n],s=t[n-1];n:{e:{let a;t:{i:if(!(e<r)){for(let o=n+2;;){if(r===void 0){if(e<s)break i;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===o)break;if(s=r,r=t[++n],e<r)break e}a=t.length;break t}if(!(e>=s)){let o=t[1];e<o&&(n=2,s=o);for(let c=n-2;;){if(s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===c)break;if(r=s,s=t[--n-1],e>=s)break e}a=n,n=0;break t}break n}for(;n<a;){let o=n+a>>>1;e<t[o]?a=o:n=o+1}if(r=t[n],s=t[n-1],s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,s,r)}return this.interpolate_(n,s,e,r)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,s=e*r;for(let a=0;a!==r;++a)t[a]=n[s+a];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Pl=class extends Di{constructor(e,t,n,r){super(e,t,n,r),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Qu,endingEnd:Qu}}intervalChanged_(e,t,n){let r=this.parameterPositions,s=e-2,a=e+1,o=r[s],c=r[a];if(o===void 0)switch(this.getSettings_().endingStart){case eh:s=e,o=2*t-n;break;case th:s=r.length-2,o=t+r[s]-r[s+1];break;default:s=e,o=n}if(c===void 0)switch(this.getSettings_().endingEnd){case eh:a=e,c=2*n-t;break;case th:a=1,c=n+r[1]-r[0];break;default:a=e-1,c=t}let l=(n-t)*.5,u=this.valueSize;this._weightPrev=l/(t-o),this._weightNext=l/(c-n),this._offsetPrev=s*u,this._offsetNext=a*u}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=e*o,l=c-o,u=this._offsetPrev,h=this._offsetNext,f=this._weightPrev,p=this._weightNext,g=(n-t)/(r-t),_=g*g,m=_*g,d=-f*m+2*f*_-f*g,b=(1+f)*m+(-1.5-2*f)*_+(-.5+f)*g+1,v=(-1-p)*m+(1.5+p)*_+.5*g,y=p*m-p*_;for(let S=0;S!==o;++S)s[S]=d*a[u+S]+b*a[l+S]+v*a[c+S]+y*a[h+S];return s}},Ll=class extends Di{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=e*o,l=c-o,u=(n-t)/(r-t),h=1-u;for(let f=0;f!==o;++f)s[f]=a[l+f]*h+a[c+f]*u;return s}},Nl=class extends Di{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e){return this.copySampleValue_(e-1)}},Dl=class extends Di{interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=e*o,l=c-o,u=this.inTangents,h=this.outTangents;if(!u||!h){let g=(n-t)/(r-t),_=1-g;for(let m=0;m!==o;++m)s[m]=a[l+m]*_+a[c+m]*g;return s}let f=o*2,p=e-1;for(let g=0;g!==o;++g){let _=a[l+g],m=a[c+g],d=p*f+g*2,b=h[d],v=h[d+1],y=e*f+g*2,S=u[y],M=u[y+1],E=vx(n,t,b,S,r);s[g]=Em(E,_,v,M,m)}return s}};function Em(i,e,t,n,r){let s=1-i;return s*s*s*e+3*s*s*i*t+3*s*i*i*n+i*i*i*r}function _x(i,e,t,n,r){let s=1-i;return 3*s*s*(t-e)+6*s*i*(n-t)+3*i*i*(r-n)}function vx(i,e,t,n,r){let s=(i-e)/(r-e);for(let a=0;a<8;a++){let o=Em(s,e,t,n,r)-i;if(Math.abs(o)<1e-10)break;let c=_x(s,e,t,n,r);if(Math.abs(c)<1e-10)break;s=Math.max(0,Math.min(1,s-o/c))}return s}var zn=class{constructor(e,t,n,r){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Er(t,this.TimeBufferType),this.values=Er(n,this.ValueBufferType),this.setInterpolation(r||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:Er(e.times,Array),values:Er(e.values,Array)};let r=e.getInterpolation();r!==e.DefaultInterpolation&&(n.interpolation=r),pl(e.settings)&&(n.settings={inTangents:Er(e.settings.inTangents,Array),outTangents:Er(e.settings.outTangents,Array)})}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new Nl(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Ll(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Pl(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Dl(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case Gr:t=this.InterpolantFactoryMethodDiscrete;break;case Wr:t=this.InterpolantFactoryMethodLinear;break;case fl:t=this.InterpolantFactoryMethodSmooth;break;case Ju:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(n);return it("KeyframeTrack:",n),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Gr;case this.InterpolantFactoryMethodLinear:return Wr;case this.InterpolantFactoryMethodSmooth:return fl;case this.InterpolantFactoryMethodBezier:return Ju}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]*=e;pl(this.settings)&&(Lp(this.settings.inTangents,e),Lp(this.settings.outTangents,e))}return this}trim(e,t){let n=this.times,r=n.length,s=0,a=r-1;for(;s!==r&&n[s]<e;)++s;for(;a!==-1&&n[a]>t;)--a;if(++a,s!==0||a!==r){s>=a&&(a=Math.max(a,1),s=a-1);let o=this.getValueSize();this.times=n.slice(s,a),this.values=this.values.slice(s*o,a*o)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(ht("KeyframeTrack: Invalid value size in track.",this),e=!1);let n=this.times,r=this.values,s=n.length;s===0&&(ht("KeyframeTrack: Track is empty.",this),e=!1);let a=null;for(let o=0;o!==s;o++){let c=n[o];if(typeof c=="number"&&isNaN(c)){ht("KeyframeTrack: Time is not a valid number.",this,o,c),e=!1;break}if(a!==null&&a>c){ht("KeyframeTrack: Out of order keys.",this,o,c,a),e=!1;break}a=c}if(r!==void 0&&I0(r))for(let o=0,c=r.length;o!==c;++o){let l=r[o];if(isNaN(l)){ht("KeyframeTrack: Value is not a valid number.",this,o,l),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),r=this.getInterpolation()===fl,s=e.length-1,a=1;for(let o=1;o<s;++o){let c=!1,l=e[o],u=e[o+1];if(l!==u&&(o!==1||l!==e[0]))if(r)c=!0;else{let h=o*n,f=h-n,p=h+n;for(let g=0;g!==n;++g){let _=t[h+g];if(_!==t[f+g]||_!==t[p+g]){c=!0;break}}}if(c){if(o!==a){e[a]=e[o];let h=o*n,f=a*n;for(let p=0;p!==n;++p)t[f+p]=t[h+p]}++a}}if(s>0){e[a]=e[s];for(let o=s*n,c=a*n,l=0;l!==n;++l)t[c+l]=t[o+l];++a}return a!==e.length?(this.times=e.slice(0,a),this.values=t.slice(0,a*n)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=this.constructor,r=new n(this.name,e,t);return r.createInterpolant=this.createInterpolant,pl(this.settings)&&(r.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),r}};function Lp(i,e){for(let t=0,n=i.length;t!==n;t+=2)i[t]*=e}zn.prototype.ValueTypeName="";zn.prototype.TimeBufferType=Float32Array;zn.prototype.ValueBufferType=Float32Array;zn.prototype.DefaultInterpolation=Wr;var or=class extends zn{constructor(e,t,n){super(e,t,n)}};or.prototype.ValueTypeName="bool";or.prototype.ValueBufferType=Array;or.prototype.DefaultInterpolation=Gr;or.prototype.InterpolantFactoryMethodLinear=void 0;or.prototype.InterpolantFactoryMethodSmooth=void 0;var $a=class extends zn{constructor(e,t,n,r){super(e,t,n,r)}};$a.prototype.ValueTypeName="color";var lr=class extends zn{constructor(e,t,n,r){super(e,t,n,r)}};lr.prototype.ValueTypeName="number";var Ul=class extends Di{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=(n-t)/(r-t),l=e*o;for(let u=l+o;l!==u;l+=4)Ye.slerpFlat(s,0,a,l-o,a,l,c);return s}},Ui=class extends zn{constructor(e,t,n,r){super(e,t,n,r)}InterpolantFactoryMethodLinear(e){return new Ul(this.times,this.values,this.getValueSize(),e)}};Ui.prototype.ValueTypeName="quaternion";Ui.prototype.InterpolantFactoryMethodSmooth=void 0;var cr=class extends zn{constructor(e,t,n){super(e,t,n)}};cr.prototype.ValueTypeName="string";cr.prototype.ValueBufferType=Array;cr.prototype.DefaultInterpolation=Gr;cr.prototype.InterpolantFactoryMethodLinear=void 0;cr.prototype.InterpolantFactoryMethodSmooth=void 0;var ur=class extends zn{constructor(e,t,n,r){super(e,t,n,r)}};ur.prototype.ValueTypeName="vector";var ea=class{constructor(e="",t=-1,n=[],r=cm){this.name=e,this.tracks=n,this.duration=t,this.blendMode=r,this.uuid=_i(),this.userData={},this.duration<0&&this.resetDuration()}static parse(e){let t=[],n=e.tracks,r=1/(e.fps||1);for(let a=0,o=n.length;a!==o;++a)t.push(Mx(n[a]).scale(r));let s=new this(e.name,e.duration,t,e.blendMode);return s.uuid=e.uuid,s.userData=JSON.parse(e.userData||"{}"),s}static toJSON(e){let t=[],n=e.tracks,r={name:e.name,duration:e.duration,tracks:t,uuid:e.uuid,blendMode:e.blendMode,userData:JSON.stringify(e.userData)};for(let s=0,a=n.length;s!==a;++s)t.push(zn.toJSON(n[s]));return r}static CreateFromMorphTargetSequence(e,t,n,r){let s=t.length,a=[];for(let o=0;o<s;o++){let c=[],l=[];c.push((o+s-1)%s,o,(o+1)%s),l.push(0,1,0);let u=xx(c);c=Pp(c,1,u),l=Pp(l,1,u),!r&&c[0]===0&&(c.push(s),l.push(l[0])),a.push(new lr(".morphTargetInfluences["+t[o].name+"]",c,l).scale(1/n))}return new this(e,-1,a)}static findByName(e,t){let n=e;if(!Array.isArray(e)){let r=e;n=r.geometry&&r.geometry.animations||r.animations}for(let r=0;r<n.length;r++)if(n[r].name===t)return n[r];return null}static CreateClipsFromMorphTargetSequences(e,t,n){let r={},s=/^([\w-]*?)([\d]+)$/;for(let o=0,c=e.length;o<c;o++){let l=e[o],u=l.name.match(s);if(u&&u.length>1){let h=u[1],f=r[h];f||(r[h]=f=[]),f.push(l)}}let a=[];for(let o in r)a.push(this.CreateFromMorphTargetSequence(o,r[o],t,n));return a}resetDuration(){let e=this.tracks,t=0;for(let n=0,r=e.length;n!==r;++n){let s=this.tracks[n];t=Math.max(t,s.times[s.times.length-1])}return this.duration=t,this}trim(){for(let e=0;e<this.tracks.length;e++)this.tracks[e].trim(0,this.duration);return this}validate(){let e=!0;for(let t=0;t<this.tracks.length;t++)e=e&&this.tracks[t].validate();return e}optimize(){for(let e=0;e<this.tracks.length;e++)this.tracks[e].optimize();return this}clone(){let e=[];for(let n=0;n<this.tracks.length;n++)e.push(this.tracks[n].clone());let t=new this.constructor(this.name,this.duration,e,this.blendMode);return t.userData=JSON.parse(JSON.stringify(this.userData)),t}toJSON(){return this.constructor.toJSON(this)}};function bx(i){switch(i.toLowerCase()){case"scalar":case"double":case"float":case"number":case"integer":return lr;case"vector":case"vector2":case"vector3":case"vector4":return ur;case"color":return $a;case"quaternion":return Ui;case"bool":case"boolean":return or;case"string":return cr}throw new Error("THREE.KeyframeTrack: Unsupported typeName: "+i)}function Mx(i){if(i.type===void 0)throw new Error("THREE.KeyframeTrack: track type undefined, can not parse");let e=bx(i.type);if(i.times===void 0){let n=[],r=[];yx(i.keys,n,r,"value"),i.times=n,i.values=r}let t;return e.parse!==void 0?t=e.parse(i):t=new e(i.name,i.times,i.values,i.interpolation),pl(i.settings)&&(t.settings={inTangents:Er(i.settings.inTangents,Float32Array),outTangents:Er(i.settings.outTangents,Float32Array)}),t}var Pi={enabled:!1,files:{},add:function(i,e){this.enabled!==!1&&(Np(i)||(this.files[i]=e))},get:function(i){if(this.enabled!==!1&&!Np(i))return this.files[i]},remove:function(i){delete this.files[i]},clear:function(){this.files={}}};function Np(i){try{let e=i.slice(i.indexOf(":")+1);return new URL(e).protocol==="blob:"}catch{return!1}}var Fl=class{constructor(e,t,n){let r=this,s=!1,a=0,o=0,c,l=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=n,this._abortController=null,this.itemStart=function(u){o++,s===!1&&r.onStart!==void 0&&r.onStart(u,a,o),s=!0},this.itemEnd=function(u){a++,r.onProgress!==void 0&&r.onProgress(u,a,o),a===o&&(s=!1,r.onLoad!==void 0&&r.onLoad())},this.itemError=function(u){r.onError!==void 0&&r.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),c?c(u):u},this.setURLModifier=function(u){return c=u,this},this.addHandler=function(u,h){return l.push(u,h),this},this.removeHandler=function(u){let h=l.indexOf(u);return h!==-1&&l.splice(h,2),this},this.getHandler=function(u){for(let h=0,f=l.length;h<f;h+=2){let p=l[h],g=l[h+1];if(p.global&&(p.lastIndex=0),p.test(u))return g}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},Tm=new Fl,Fi=class{constructor(e){this.manager=e!==void 0?e:Tm,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let n=this;return new Promise(function(r,s){n.load(e,r,t,s)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}abort(){return this}};Fi.DEFAULT_MATERIAL_NAME="__DEFAULT";var nr={},ih=class extends Error{constructor(e,t){super(e),this.response=t}},ta=class extends Fi{constructor(e){super(e),this.mimeType="",this.responseType="",this._abortController=new AbortController}load(e,t,n,r){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=Pi.get(`file:${e}`);if(s!==void 0){this.manager.itemStart(e),setTimeout(()=>{t&&t(s),this.manager.itemEnd(e)},0);return}if(nr[e]!==void 0){nr[e].push({onLoad:t,onProgress:n,onError:r});return}nr[e]=[],nr[e].push({onLoad:t,onProgress:n,onError:r});let a=new Request(e,{headers:new Headers(this.requestHeader),credentials:this.withCredentials?"include":"same-origin",signal:typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal}),o=this.mimeType,c=this.responseType;fetch(a).then(l=>{if(l.status===200||l.status===0){if(l.status===0&&it("FileLoader: HTTP Status 0 received."),typeof ReadableStream>"u"||l.body===void 0||l.body.getReader===void 0)return l;let u=nr[e],h=l.body.getReader(),f=l.headers.get("X-File-Size")||l.headers.get("Content-Length"),p=f?parseInt(f):0,g=p!==0,_=0,m=new ReadableStream({start(d){b();function b(){h.read().then(({done:v,value:y})=>{if(v)d.close();else{_+=y.byteLength;let S=new ProgressEvent("progress",{lengthComputable:g,loaded:_,total:p});for(let M=0,E=u.length;M<E;M++){let x=u[M];x.onProgress&&x.onProgress(S)}d.enqueue(y),b()}},v=>{d.error(v)})}}});return new Response(m)}else throw new ih(`fetch for "${l.url}" responded with ${l.status}: ${l.statusText}`,l)}).then(l=>{switch(c){case"arraybuffer":return l.arrayBuffer();case"blob":return l.blob();case"document":return l.text().then(u=>new DOMParser().parseFromString(u,o));case"json":return l.json();default:if(o==="")return l.text();{let h=/charset="?([^;"\s]*)"?/i.exec(o),f=h&&h[1]?h[1].toLowerCase():void 0,p=new TextDecoder(f);return l.arrayBuffer().then(g=>p.decode(g))}}}).then(l=>{Pi.add(`file:${e}`,l);let u=nr[e];delete nr[e];for(let h=0,f=u.length;h<f;h++){let p=u[h];p.onLoad&&p.onLoad(l)}}).catch(l=>{let u=nr[e];if(u===void 0)throw this.manager.itemError(e),l;delete nr[e];for(let h=0,f=u.length;h<f;h++){let p=u[h];p.onError&&p.onError(l)}this.manager.itemError(e)}).finally(()=>{this.manager.itemEnd(e)}),this.manager.itemStart(e)}setResponseType(e){return this.responseType=e,this}setMimeType(e){return this.mimeType=e,this}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var Ds=new WeakMap,Ol=class extends Fi{constructor(e){super(e)}load(e,t,n,r){this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=this,a=Pi.get(`image:${e}`);if(a!==void 0){if(a.complete===!0)s.manager.itemStart(e),setTimeout(function(){t&&t(a),s.manager.itemEnd(e)},0);else{let h=Ds.get(a);h===void 0&&(h=[],Ds.set(a,h)),h.push({onLoad:t,onError:r})}return a}let o=Hs("img");function c(){u(),t&&t(this);let h=Ds.get(this)||[];for(let f=0;f<h.length;f++){let p=h[f];p.onLoad&&p.onLoad(this)}Ds.delete(this),s.manager.itemEnd(e)}function l(h){u(),r&&r(h),Pi.remove(`image:${e}`);let f=Ds.get(this)||[];for(let p=0;p<f.length;p++){let g=f[p];g.onError&&g.onError(h)}Ds.delete(this),s.manager.itemError(e),s.manager.itemEnd(e)}function u(){o.removeEventListener("load",c,!1),o.removeEventListener("error",l,!1)}return o.addEventListener("load",c,!1),o.addEventListener("error",l,!1),e.slice(0,5)!=="data:"&&this.crossOrigin!==void 0&&(o.crossOrigin=this.crossOrigin),Pi.add(`image:${e}`,o),s.manager.itemStart(e),o.src=e,o}};var Oi=class extends Fi{constructor(e){super(e)}load(e,t,n,r){let s=new hn,a=new Ol(this.manager);return a.setCrossOrigin(this.crossOrigin),a.setPath(this.path),a.load(e,function(o){s.image=o,s.needsUpdate=!0,t!==void 0&&t(s)},n,r),s}},Zr=class extends Gt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new tt(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},Ja=class extends Zr{constructor(e,t,n){super(e,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Gt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new tt(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},ju=new Ke,Dp=new F,Up=new F,na=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new ct(512,512),this.mapType=En,this.map=null,this.mapPass=null,this.matrix=new Ke,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Ks,this._frameExtents=new ct(1,1),this._viewportCount=1,this._viewports=[new Ut(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;Dp.setFromMatrixPosition(e.matrixWorld),t.position.copy(Dp),Up.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Up),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,n,r){ju.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),n.setFromProjectionMatrix(ju,e.coordinateSystem,e.reversedDepth);let s=this._frameExtents,a=r?r.z/s.x:1,o=r?r.w/s.y:1,c=r?r.x/s.x:0,l=r?r.y/s.y:0;e.coordinateSystem===zs||e.reversedDepth?t.set(.5*a,0,0,.5*a+c,0,.5*o,0,.5*o+l,0,0,1,0,0,0,0,1):t.set(.5*a,0,0,.5*a+c,0,.5*o,0,.5*o+l,0,0,.5,.5,0,0,0,1),t.multiply(ju)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},ul=new F,hl=new Ye,Ci=new F,Qa=class extends Gt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Ke,this.projectionMatrix=new Ke,this.projectionMatrixInverse=new Ke,this.coordinateSystem=yi,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(ul,hl,Ci),Ci.x===1&&Ci.y===1&&Ci.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ul,hl,Ci.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){super.updateWorldMatrix(e,t,n),this.matrixWorld.decompose(ul,hl,Ci),Ci.x===1&&Ci.y===1&&Ci.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ul,hl,Ci.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},wr=new F,Fp=new ct,Op=new ct,an=class extends Qa{constructor(e=50,t=1,n=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=n,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Xr*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Ua*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Xr*2*Math.atan(Math.tan(Ua*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){wr.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(wr.x,wr.y).multiplyScalar(-e/wr.z),wr.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(wr.x,wr.y).multiplyScalar(-e/wr.z)}getViewSize(e,t){return this.getViewBounds(e,Fp,Op),t.subVectors(Op,Fp)}setViewOffset(e,t,n,r,s,a){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=s,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Ua*.5*this.fov)/this.zoom,n=2*t,r=this.aspect*n,s=-.5*r,a=this.view;if(this.view!==null&&this.view.enabled){let c=a.fullWidth,l=a.fullHeight;s+=a.offsetX*r/c,t-=a.offsetY*n/l,r*=a.width/c,n*=a.height/l}let o=this.filmOffset;o!==0&&(s+=e*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(s,s+r,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},rh=class extends na{constructor(){super(new an(50,1,.5,500)),this.isSpotLightShadow=!0,this.focus=1,this.aspect=1}updateMatrices(e){let t=this.camera,n=Xr*2*e.angle*this.focus,r=this.mapSize.width/this.mapSize.height*this.aspect,s=e.distance||t.far;(n!==t.fov||r!==t.aspect||s!==t.far)&&(t.fov=n,t.aspect=r,t.far=s,t.updateProjectionMatrix()),super.updateMatrices(e)}copy(e){return super.copy(e),this.focus=e.focus,this.aspect=e.aspect,this}toJSON(){let e=super.toJSON();return e.focus=this.focus,e.aspect=this.aspect,e}},eo=class extends Zr{constructor(e,t,n=0,r=Math.PI/3,s=0,a=2){super(e,t),this.isSpotLight=!0,this.type="SpotLight",this.position.copy(Gt.DEFAULT_UP),this.updateMatrix(),this.target=new Gt,this.distance=n,this.angle=r,this.penumbra=s,this.decay=a,this.map=null,this.shadow=new rh}get power(){return this.intensity*Math.PI}set power(e){this.intensity=e/Math.PI}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.angle=e.angle,this.penumbra=e.penumbra,this.decay=e.decay,this.target=e.target.clone(),this.map=e.map,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.angle=this.angle,t.object.decay=this.decay,t.object.penumbra=this.penumbra,t.object.target=this.target.uuid,this.map&&this.map.isTexture&&(t.object.map=this.map.toJSON(e).uuid),t.object.shadow=this.shadow.toJSON(),t}},sh=class extends na{constructor(){super(new an(90,1,.5,500)),this.isPointLightShadow=!0}},to=class extends Zr{constructor(e,t,n=0,r=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=n,this.decay=r,this.shadow=new sh}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.decay=this.decay,t.object.shadow=this.shadow.toJSON(),t}},Bi=class extends Qa{constructor(e=-1,t=1,n=1,r=-1,s=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=r,this.near=s,this.far=a,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,r,s,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=s,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,r=(this.top+this.bottom)/2,s=n-e,a=n+e,o=r+t,c=r-t;if(this.view!==null&&this.view.enabled){let l=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;s+=l*this.view.offsetX,a=s+l*this.view.width,o-=u*this.view.offsetY,c=o-u*this.view.height}this.projectionMatrix.makeOrthographic(s,a,o,c,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},ah=class extends na{constructor(){super(new Bi(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},hr=class extends Zr{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Gt.DEFAULT_UP),this.updateMatrix(),this.target=new Gt,this.shadow=new ah}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}};var fr=class{static extractUrlBase(e){let t=e.lastIndexOf("/");return t===-1?"./":e.slice(0,t+1)}static resolveURL(e,t){return typeof e!="string"||e===""?"":(/^https?:\/\//i.test(t)&&/^\//.test(e)&&(t=t.replace(/(^https?:\/\/[^\/]+).*/i,"$1")),/^(https?:)?\/\//i.test(e)||/^data:.*,.*$/i.test(e)||/^blob:.*$/i.test(e)?e:t+e)}};var Ku=new WeakMap,no=class extends Fi{constructor(e){super(e),this.isImageBitmapLoader=!0,typeof createImageBitmap>"u"&&it("ImageBitmapLoader: createImageBitmap() not supported."),typeof fetch>"u"&&it("ImageBitmapLoader: fetch() not supported."),this.options={premultiplyAlpha:"none"},this._abortController=new AbortController}setOptions(e){return this.options=e,this}load(e,t,n,r){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=this,a=Pi.get(`image-bitmap:${e}`);if(a!==void 0){if(s.manager.itemStart(e),a.then){a.then(l=>{Ku.has(a)===!0?(r&&r(Ku.get(a)),s.manager.itemError(e),s.manager.itemEnd(e)):(t&&t(l),s.manager.itemEnd(e))});return}setTimeout(function(){t&&t(a),s.manager.itemEnd(e)},0);return}let o={};o.credentials=this.crossOrigin==="anonymous"?"same-origin":"include",o.headers=this.requestHeader,o.signal=typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal;let c=fetch(e,o).then(function(l){return l.blob()}).then(function(l){return createImageBitmap(l,Object.assign({},s.options,{colorSpaceConversion:"none"}))}).then(function(l){return Pi.add(`image-bitmap:${e}`,l),t&&t(l),s.manager.itemEnd(e),l}).catch(function(l){r&&r(l),Ku.set(c,l),Pi.remove(`image-bitmap:${e}`),s.manager.itemError(e),s.manager.itemEnd(e)});Pi.add(`image-bitmap:${e}`,c),s.manager.itemStart(e)}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var Us=-90,Fs=1,Bl=class extends Gt{constructor(e,t,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let r=new an(Us,Fs,e,t);r.layers=this.layers,this.add(r);let s=new an(Us,Fs,e,t);s.layers=this.layers,this.add(s);let a=new an(Us,Fs,e,t);a.layers=this.layers,this.add(a);let o=new an(Us,Fs,e,t);o.layers=this.layers,this.add(o);let c=new an(Us,Fs,e,t);c.layers=this.layers,this.add(c);let l=new an(Us,Fs,e,t);l.layers=this.layers,this.add(l)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,r,s,a,o,c]=t;for(let l of t)this.remove(l);if(e===yi)n.up.set(0,1,0),n.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),s.up.set(0,0,-1),s.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),c.up.set(0,1,0),c.lookAt(0,0,-1);else if(e===zs)n.up.set(0,-1,0),n.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),s.up.set(0,0,1),s.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),c.up.set(0,-1,0),c.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let l of t)this.add(l),l.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[s,a,o,c,l,u]=this.children,h=e.getRenderTarget(),f=e.getActiveCubeFace(),p=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let _=n.texture.generateMipmaps;n.texture.generateMipmaps=!1;let m=!1;e.isWebGLRenderer===!0?m=e.state.buffers.depth.getReversed():m=e.reversedDepthBuffer,e.setRenderTarget(n,0,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,s),e.setRenderTarget(n,1,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,2,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,3,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),e.setRenderTarget(n,4,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),n.texture.generateMipmaps=_,e.setRenderTarget(n,5,r),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,u),e.setRenderTarget(h,f,p),e.xr.enabled=g,n.texture.needsPMREMUpdate=!0}},kl=class extends an{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e}};var Fh="\\[\\]\\.:\\/",Sx=new RegExp("["+Fh+"]","g"),Oh="[^"+Fh+"]",wx="[^"+Fh.replace("\\.","")+"]",Ex=/((?:WC+[\/:])*)/.source.replace("WC",Oh),Tx=/(WCOD+)?/.source.replace("WCOD",wx),Ax=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Oh),Rx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Oh),Cx=new RegExp("^"+Ex+Tx+Ax+Rx+"$"),Ix=["material","materials","bones","map"],oh=class{constructor(e,t,n){let r=n||kt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,r)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,r=this._bindings[n];r!==void 0&&r.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let r=this._targetGroup.nCachedObjects_,s=n.length;r!==s;++r)n[r].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},kt=class i{constructor(e,t,n){this.path=t,this.parsedPath=n||i.parseTrackName(t),this.node=i.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,n){return e&&e.isAnimationObjectGroup?new i.Composite(e,t,n):new i(e,t,n)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Sx,"")}static parseTrackName(e){let t=Cx.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},r=n.nodeName&&n.nodeName.lastIndexOf(".");if(r!==void 0&&r!==-1){let s=n.nodeName.substring(r+1);Ix.indexOf(s)!==-1&&(n.nodeName=n.nodeName.substring(0,r),n.objectName=s)}if(n.propertyName===null||n.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return n}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(s){for(let a=0;a<s.length;a++){let o=s[a];if(o.name===t||o.uuid===t)return o;let c=n(o.children);if(c)return c}return null},r=n(e.children);if(r)return r}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)e[t++]=n[r]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)n[r]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)n[r]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,s=n.length;r!==s;++r)n[r]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,n=t.objectName,r=t.propertyName,s=t.propertyIndex;if(e||(e=i.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){it("PropertyBinding: No target node found for track: "+this.path+".");return}if(n){let l=t.objectIndex;switch(n){case"materials":if(!e.material){ht("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){ht("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){ht("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===l){l=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){ht("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){ht("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[n]===void 0){ht("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[n]}if(l!==void 0){if(e[l]===void 0){ht("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[l]}}let a=e[r];if(a===void 0){let l=t.nodeName;ht("PropertyBinding: Trying to update property for track: "+l+"."+r+" but it wasn't found.",e);return}let o=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?o=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(o=this.Versioning.MatrixWorldNeedsUpdate);let c=this.BindingType.Direct;if(s!==void 0){if(r==="morphTargetInfluences"){if(!e.geometry){ht("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){ht("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[s]!==void 0&&(s=e.morphTargetDictionary[s])}c=this.BindingType.ArrayElement,this.resolvedProperty=a,this.propertyIndex=s}else a.fromArray!==void 0&&a.toArray!==void 0?(c=this.BindingType.HasFromToArray,this.resolvedProperty=a):Array.isArray(a)?(c=this.BindingType.EntireArray,this.resolvedProperty=a):this.propertyName=r;this.getValue=this.GetterByBindingType[c],this.setValue=this.SetterByBindingTypeAndVersioning[c][o]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};kt.Composite=oh;kt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};kt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};kt.prototype.GetterByBindingType=[kt.prototype._getValue_direct,kt.prototype._getValue_array,kt.prototype._getValue_arrayElement,kt.prototype._getValue_toArray];kt.prototype.SetterByBindingTypeAndVersioning=[[kt.prototype._setValue_direct,kt.prototype._setValue_direct_setNeedsUpdate,kt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[kt.prototype._setValue_array,kt.prototype._setValue_array_setNeedsUpdate,kt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[kt.prototype._setValue_arrayElement,kt.prototype._setValue_arrayElement_setNeedsUpdate,kt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[kt.prototype._setValue_fromArray,kt.prototype._setValue_fromArray_setNeedsUpdate,kt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var FS=new Float32Array(1);var Bp=new Ke,jr=class{constructor(e,t,n=0,r=1/0){this.ray=new Tr(e,t),this.near=n,this.far=r,this.camera=null,this.layers=new Ws,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,t.projectionMatrix.elements[14]).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):ht("Raycaster: Unsupported camera type: "+t.type)}setFromXRController(e){return Bp.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Bp),this}intersectObject(e,t=!0,n=[]){return lh(e,this,n,t),n.sort(kp),n}intersectObjects(e,t=!0,n=[]){for(let r=0,s=e.length;r<s;r++)lh(e[r],this,n,t);return n.sort(kp),n}};function kp(i,e){return i.distance-e.distance}function lh(i,e,t,n){let r=!0;if(i.layers.test(e.layers)&&i.raycast(e,t)===!1&&(r=!1),r===!0&&n===!0){let s=i.children;for(let a=0,o=s.length;a<o;a++)lh(s[a],e,t,!0)}}var Gh=class Gh{constructor(e,t,n,r){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,r)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,r){let s=this.elements;return s[0]=e,s[2]=t,s[1]=n,s[3]=r,this}};Gh.prototype.isMatrix2=!0;var ch=Gh;function Bh(i,e,t,n){let r=Px(n);switch(t){case Rh:return i*e;case Zl:return i*e/r.components*r.byteLength;case jl:return i*e/r.components*r.byteLength;case Ir:return i*e*2/r.components*r.byteLength;case Kl:return i*e*2/r.components*r.byteLength;case Ch:return i*e*3/r.components*r.byteLength;case Tn:return i*e*4/r.components*r.byteLength;case $l:return i*e*4/r.components*r.byteLength;case ao:case oo:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case lo:case co:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case Ql:case tc:return Math.max(i,16)*Math.max(e,8)/4;case Jl:case ec:return Math.max(i,8)*Math.max(e,8)/2;case nc:case ic:case sc:case ac:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case rc:case uo:case oc:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case lc:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case cc:return Math.floor((i+4)/5)*Math.floor((e+3)/4)*16;case uc:return Math.floor((i+4)/5)*Math.floor((e+4)/5)*16;case hc:return Math.floor((i+5)/6)*Math.floor((e+4)/5)*16;case fc:return Math.floor((i+5)/6)*Math.floor((e+5)/6)*16;case dc:return Math.floor((i+7)/8)*Math.floor((e+4)/5)*16;case pc:return Math.floor((i+7)/8)*Math.floor((e+5)/6)*16;case mc:return Math.floor((i+7)/8)*Math.floor((e+7)/8)*16;case gc:return Math.floor((i+9)/10)*Math.floor((e+4)/5)*16;case xc:return Math.floor((i+9)/10)*Math.floor((e+5)/6)*16;case yc:return Math.floor((i+9)/10)*Math.floor((e+7)/8)*16;case _c:return Math.floor((i+9)/10)*Math.floor((e+9)/10)*16;case vc:return Math.floor((i+11)/12)*Math.floor((e+9)/10)*16;case bc:return Math.floor((i+11)/12)*Math.floor((e+11)/12)*16;case Mc:case Sc:case wc:return Math.ceil(i/4)*Math.ceil(e/4)*16;case Ec:case Tc:return Math.ceil(i/4)*Math.ceil(e/4)*8;case ho:case Ac:return Math.ceil(i/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function Px(i){switch(i){case En:case wh:return{byteLength:1,components:1};case aa:case Eh:case jn:return{byteLength:2,components:1};case ql:case Yl:return{byteLength:2,components:4};case Mi:case Xl:case Zn:return{byteLength:4,components:1};case Th:case Ah:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"186"}}));typeof window<"u"&&(window.__THREE__?it("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="186");function Zm(){let i=null,e=!1,t=null,n=null;function r(s,a){n=i.requestAnimationFrame(r),t(s,a)}return{start:function(){e!==!0&&t!==null&&i!==null&&(n=i.requestAnimationFrame(r),e=!0)},stop:function(){i!==null&&i.cancelAnimationFrame(n),e=!1},setAnimationLoop:function(s){t=s},setContext:function(s){i=s}}}function Ux(i){let e=new WeakMap;function t(o,c){let l=o.array,u=o.usage,h=l.byteLength,f=i.createBuffer();i.bindBuffer(c,f),i.bufferData(c,l,u),o.onUploadCallback();let p;if(l instanceof Float32Array)p=i.FLOAT;else if(typeof Float16Array<"u"&&l instanceof Float16Array)p=i.HALF_FLOAT;else if(l instanceof Uint16Array)o.isFloat16BufferAttribute?p=i.HALF_FLOAT:p=i.UNSIGNED_SHORT;else if(l instanceof Int16Array)p=i.SHORT;else if(l instanceof Uint32Array)p=i.UNSIGNED_INT;else if(l instanceof Int32Array)p=i.INT;else if(l instanceof Int8Array)p=i.BYTE;else if(l instanceof Uint8Array)p=i.UNSIGNED_BYTE;else if(l instanceof Uint8ClampedArray)p=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+l);return{buffer:f,type:p,bytesPerElement:l.BYTES_PER_ELEMENT,version:o.version,size:h}}function n(o,c,l){let u=c.array,h=c.updateRanges;if(i.bindBuffer(l,o),h.length===0)i.bufferSubData(l,0,u);else{h.sort((p,g)=>p.start-g.start);let f=0;for(let p=1;p<h.length;p++){let g=h[f],_=h[p];_.start<=g.start+g.count+1?g.count=Math.max(g.count,_.start+_.count-g.start):(++f,h[f]=_)}h.length=f+1;for(let p=0,g=h.length;p<g;p++){let _=h[p];i.bufferSubData(l,_.start*u.BYTES_PER_ELEMENT,u,_.start,_.count)}c.clearUpdateRanges()}c.onUploadCallback()}function r(o){return o.isInterleavedBufferAttribute&&(o=o.data),e.get(o)}function s(o){o.isInterleavedBufferAttribute&&(o=o.data);let c=e.get(o);c&&(i.deleteBuffer(c.buffer),e.delete(o))}function a(o,c){if(o.isInterleavedBufferAttribute&&(o=o.data),o.isGLBufferAttribute){let u=e.get(o);(!u||u.version<o.version)&&e.set(o,{buffer:o.buffer,type:o.type,bytesPerElement:o.elementSize,version:o.version});return}let l=e.get(o);if(l===void 0)e.set(o,t(o,c));else if(l.version<o.version){if(l.size!==o.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(l.buffer,o,c),l.version=o.version}}return{get:r,remove:s,update:a}}var Fx=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Ox=`#ifdef USE_ALPHAHASH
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
#endif`,Bx=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,kx=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,zx=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Hx=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Vx=`#ifdef USE_AOMAP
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
#endif`,Gx=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Wx=`#ifdef USE_BATCHING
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
#endif`,Xx=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,qx=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Yx=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Zx=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,jx=`#ifdef USE_IRIDESCENCE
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
#endif`,Kx=`#ifdef USE_BUMPMAP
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
#endif`,$x=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,Jx=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Qx=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,ey=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,ty=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,ny=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,iy=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,ry=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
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
#endif`,sy=`#define PI 3.141592653589793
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
} // validated`,ay=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,oy=`vec3 transformedNormal = objectNormal;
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
#endif`,ly=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,cy=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,uy=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,hy=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,fy="gl_FragColor = linearToOutputTexel( gl_FragColor );",dy=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,py=`#ifdef USE_ENVMAP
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
#endif`,my=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
#endif`,gy=`#ifdef USE_ENVMAP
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
#endif`,xy=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,yy=`#ifdef USE_ENVMAP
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
#endif`,_y=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,vy=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,by=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,My=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Sy=`#ifdef USE_GRADIENTMAP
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
}`,wy=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Ey=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Ty=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Ay=`uniform bool receiveShadow;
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
#include <lightprobes_pars_fragment>`,Ry=`#ifdef USE_ENVMAP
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
#endif`,Cy=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Iy=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Py=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Ly=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Ny=`PhysicalMaterial material;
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
#endif`,Dy=`uniform sampler2D dfgLUT;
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
}`,Uy=`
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
#endif`,Fy=`#if defined( RE_IndirectDiffuse )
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
#endif`,Oy=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,By=`#ifdef USE_LIGHT_PROBES_GRID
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
#endif`,ky=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,zy=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Hy=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Vy=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Gy=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Wy=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Xy=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,qy=`#if defined( USE_POINTS_UV )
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
#endif`,Yy=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Zy=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,jy=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,Ky=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,$y=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Jy=`#ifdef USE_MORPHTARGETS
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
#endif`,Qy=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,e_=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,t_=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,n_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,i_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,r_=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,s_=`#ifdef USE_NORMALMAP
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
#endif`,a_=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,o_=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,l_=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,c_=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,u_=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,h_=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,f_=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,d_=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,p_=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,m_=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,g_=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,x_=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,y_=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,__=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,v_=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,b_=`float getShadowMask() {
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
}`,M_=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,S_=`#ifdef USE_SKINNING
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
#endif`,w_=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,E_=`#ifdef USE_SKINNING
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
#endif`,T_=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,A_=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,R_=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,C_=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,I_=`#ifdef USE_TRANSMISSION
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
#endif`,P_=`#ifdef USE_TRANSMISSION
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
#endif`,L_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,N_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,D_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,U_=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,F_=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,O_=`uniform sampler2D t2D;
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
}`,B_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,k_=`#ifdef ENVMAP_TYPE_CUBE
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
}`,z_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,H_=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,V_=`#include <common>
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
}`,G_=`#if DEPTH_PACKING == 3200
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
}`,W_=`#define DISTANCE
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
}`,X_=`#define DISTANCE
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
}`,q_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Y_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Z_=`uniform float scale;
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
}`,j_=`uniform vec3 diffuse;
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
}`,K_=`#include <common>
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
}`,$_=`uniform vec3 diffuse;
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
}`,J_=`#define LAMBERT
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
}`,Q_=`#define LAMBERT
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
}`,ev=`#define MATCAP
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
}`,tv=`#define MATCAP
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
}`,nv=`#define NORMAL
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
}`,iv=`#define NORMAL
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
}`,rv=`#define PHONG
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
}`,sv=`#define PHONG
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
}`,av=`#define STANDARD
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
}`,ov=`#define STANDARD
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
}`,lv=`#define TOON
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
}`,cv=`#define TOON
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
}`,uv=`uniform float size;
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
}`,hv=`uniform vec3 diffuse;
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
}`,fv=`#include <common>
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
}`,dv=`uniform vec3 color;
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
}`,pv=`uniform float rotation;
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
}`,mv=`uniform vec3 diffuse;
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
}`,xt={alphahash_fragment:Fx,alphahash_pars_fragment:Ox,alphamap_fragment:Bx,alphamap_pars_fragment:kx,alphatest_fragment:zx,alphatest_pars_fragment:Hx,aomap_fragment:Vx,aomap_pars_fragment:Gx,batching_pars_vertex:Wx,batching_vertex:Xx,begin_vertex:qx,beginnormal_vertex:Yx,bsdfs:Zx,iridescence_fragment:jx,bumpmap_pars_fragment:Kx,clipping_planes_fragment:$x,clipping_planes_pars_fragment:Jx,clipping_planes_pars_vertex:Qx,clipping_planes_vertex:ey,color_fragment:ty,color_pars_fragment:ny,color_pars_vertex:iy,color_vertex:ry,common:sy,cube_uv_reflection_fragment:ay,defaultnormal_vertex:oy,displacementmap_pars_vertex:ly,displacementmap_vertex:cy,emissivemap_fragment:uy,emissivemap_pars_fragment:hy,colorspace_fragment:fy,colorspace_pars_fragment:dy,envmap_fragment:py,envmap_common_pars_fragment:my,envmap_pars_fragment:gy,envmap_pars_vertex:xy,envmap_physical_pars_fragment:Ry,envmap_vertex:yy,fog_vertex:_y,fog_pars_vertex:vy,fog_fragment:by,fog_pars_fragment:My,gradientmap_pars_fragment:Sy,lightmap_pars_fragment:wy,lights_lambert_fragment:Ey,lights_lambert_pars_fragment:Ty,lights_pars_begin:Ay,lights_toon_fragment:Cy,lights_toon_pars_fragment:Iy,lights_phong_fragment:Py,lights_phong_pars_fragment:Ly,lights_physical_fragment:Ny,lights_physical_pars_fragment:Dy,lights_fragment_begin:Uy,lights_fragment_maps:Fy,lights_fragment_end:Oy,lightprobes_pars_fragment:By,logdepthbuf_fragment:ky,logdepthbuf_pars_fragment:zy,logdepthbuf_pars_vertex:Hy,logdepthbuf_vertex:Vy,map_fragment:Gy,map_pars_fragment:Wy,map_particle_fragment:Xy,map_particle_pars_fragment:qy,metalnessmap_fragment:Yy,metalnessmap_pars_fragment:Zy,morphinstance_vertex:jy,morphcolor_vertex:Ky,morphnormal_vertex:$y,morphtarget_pars_vertex:Jy,morphtarget_vertex:Qy,normal_fragment_begin:e_,normal_fragment_maps:t_,normal_pars_fragment:n_,normal_pars_vertex:i_,normal_vertex:r_,normalmap_pars_fragment:s_,clearcoat_normal_fragment_begin:a_,clearcoat_normal_fragment_maps:o_,clearcoat_pars_fragment:l_,iridescence_pars_fragment:c_,opaque_fragment:u_,packing:h_,premultiplied_alpha_fragment:f_,project_vertex:d_,dithering_fragment:p_,dithering_pars_fragment:m_,roughnessmap_fragment:g_,roughnessmap_pars_fragment:x_,shadowmap_pars_fragment:y_,shadowmap_pars_vertex:__,shadowmap_vertex:v_,shadowmask_pars_fragment:b_,skinbase_vertex:M_,skinning_pars_vertex:S_,skinning_vertex:w_,skinnormal_vertex:E_,specularmap_fragment:T_,specularmap_pars_fragment:A_,tonemapping_fragment:R_,tonemapping_pars_fragment:C_,transmission_fragment:I_,transmission_pars_fragment:P_,uv_pars_fragment:L_,uv_pars_vertex:N_,uv_vertex:D_,worldpos_vertex:U_,background_vert:F_,background_frag:O_,backgroundCube_vert:B_,backgroundCube_frag:k_,cube_vert:z_,cube_frag:H_,depth_vert:V_,depth_frag:G_,distance_vert:W_,distance_frag:X_,equirect_vert:q_,equirect_frag:Y_,linedashed_vert:Z_,linedashed_frag:j_,meshbasic_vert:K_,meshbasic_frag:$_,meshlambert_vert:J_,meshlambert_frag:Q_,meshmatcap_vert:ev,meshmatcap_frag:tv,meshnormal_vert:nv,meshnormal_frag:iv,meshphong_vert:rv,meshphong_frag:sv,meshphysical_vert:av,meshphysical_frag:ov,meshtoon_vert:lv,meshtoon_frag:cv,points_vert:uv,points_frag:hv,shadow_vert:fv,shadow_frag:dv,sprite_vert:pv,sprite_frag:mv},Oe={common:{diffuse:{value:new tt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new dt},alphaMap:{value:null},alphaMapTransform:{value:new dt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new dt}},envmap:{envMap:{value:null},envMapRotation:{value:new dt},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new dt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new dt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new dt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new dt},normalScale:{value:new ct(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new dt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new dt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new dt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new dt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new tt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:null},probesMin:{value:new F},probesMax:{value:new F},probesResolution:{value:new F}},points:{diffuse:{value:new tt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new dt},alphaTest:{value:0},uvTransform:{value:new dt}},sprite:{diffuse:{value:new tt(16777215)},opacity:{value:1},center:{value:new ct(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new dt},alphaMap:{value:null},alphaMapTransform:{value:new dt},alphaTest:{value:0}}},Hi={basic:{uniforms:An([Oe.common,Oe.specularmap,Oe.envmap,Oe.aomap,Oe.lightmap,Oe.fog]),vertexShader:xt.meshbasic_vert,fragmentShader:xt.meshbasic_frag},lambert:{uniforms:An([Oe.common,Oe.specularmap,Oe.envmap,Oe.aomap,Oe.lightmap,Oe.emissivemap,Oe.bumpmap,Oe.normalmap,Oe.displacementmap,Oe.fog,Oe.lights,{emissive:{value:new tt(0)},envMapIntensity:{value:1}}]),vertexShader:xt.meshlambert_vert,fragmentShader:xt.meshlambert_frag},phong:{uniforms:An([Oe.common,Oe.specularmap,Oe.envmap,Oe.aomap,Oe.lightmap,Oe.emissivemap,Oe.bumpmap,Oe.normalmap,Oe.displacementmap,Oe.fog,Oe.lights,{emissive:{value:new tt(0)},specular:{value:new tt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:xt.meshphong_vert,fragmentShader:xt.meshphong_frag},standard:{uniforms:An([Oe.common,Oe.envmap,Oe.aomap,Oe.lightmap,Oe.emissivemap,Oe.bumpmap,Oe.normalmap,Oe.displacementmap,Oe.roughnessmap,Oe.metalnessmap,Oe.fog,Oe.lights,{emissive:{value:new tt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:xt.meshphysical_vert,fragmentShader:xt.meshphysical_frag},toon:{uniforms:An([Oe.common,Oe.aomap,Oe.lightmap,Oe.emissivemap,Oe.bumpmap,Oe.normalmap,Oe.displacementmap,Oe.gradientmap,Oe.fog,Oe.lights,{emissive:{value:new tt(0)}}]),vertexShader:xt.meshtoon_vert,fragmentShader:xt.meshtoon_frag},matcap:{uniforms:An([Oe.common,Oe.bumpmap,Oe.normalmap,Oe.displacementmap,Oe.fog,{matcap:{value:null}}]),vertexShader:xt.meshmatcap_vert,fragmentShader:xt.meshmatcap_frag},points:{uniforms:An([Oe.points,Oe.fog]),vertexShader:xt.points_vert,fragmentShader:xt.points_frag},dashed:{uniforms:An([Oe.common,Oe.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:xt.linedashed_vert,fragmentShader:xt.linedashed_frag},depth:{uniforms:An([Oe.common,Oe.displacementmap]),vertexShader:xt.depth_vert,fragmentShader:xt.depth_frag},normal:{uniforms:An([Oe.common,Oe.bumpmap,Oe.normalmap,Oe.displacementmap,{opacity:{value:1}}]),vertexShader:xt.meshnormal_vert,fragmentShader:xt.meshnormal_frag},sprite:{uniforms:An([Oe.sprite,Oe.fog]),vertexShader:xt.sprite_vert,fragmentShader:xt.sprite_frag},background:{uniforms:{uvTransform:{value:new dt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:xt.background_vert,fragmentShader:xt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new dt}},vertexShader:xt.backgroundCube_vert,fragmentShader:xt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:xt.cube_vert,fragmentShader:xt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:xt.equirect_vert,fragmentShader:xt.equirect_frag},distance:{uniforms:An([Oe.common,Oe.displacementmap,{referencePosition:{value:new F},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:xt.distance_vert,fragmentShader:xt.distance_frag},shadow:{uniforms:An([Oe.lights,Oe.fog,{color:{value:new tt(0)},opacity:{value:1}}]),vertexShader:xt.shadow_vert,fragmentShader:xt.shadow_frag}};Hi.physical={uniforms:An([Hi.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new dt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new dt},clearcoatNormalScale:{value:new ct(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new dt},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new dt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new dt},sheen:{value:0},sheenColor:{value:new tt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new dt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new dt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new dt},transmissionSamplerSize:{value:new ct},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new dt},attenuationDistance:{value:0},attenuationColor:{value:new tt(0)},specularColor:{value:new tt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new dt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new dt},anisotropyVector:{value:new ct},anisotropyMap:{value:null},anisotropyMapTransform:{value:new dt}}]),vertexShader:xt.meshphysical_vert,fragmentShader:xt.meshphysical_frag};var Pc={r:0,b:0,g:0},gv=new Ke,jm=new dt;jm.set(-1,0,0,0,1,0,0,0,1);function xv(i,e,t,n,r,s){let a=new tt(0),o=r===!0?0:1,c,l,u=null,h=0,f=null;function p(b){let v=b.isScene===!0?b.background:null;if(v&&v.isTexture){let y=b.backgroundBlurriness>0;v=e.get(v,y)}return v}function g(b){let v=!1,y=p(b);y===null?m(a,o):y&&y.isColor&&(m(y,1),v=!0);let S=i.xr.getEnvironmentBlendMode();S==="additive"?t.buffers.color.setClear(0,0,0,1,s):S==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,s),(i.autoClear||v)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function _(b,v){let y=p(v);y&&(y.isCubeTexture||y.mapping===so)?(l===void 0&&(l=new Vt(new Qs(1,1,1),new yn({name:"BackgroundCubeMaterial",uniforms:Qr(Hi.backgroundCube.uniforms),vertexShader:Hi.backgroundCube.vertexShader,fragmentShader:Hi.backgroundCube.fragmentShader,side:Un,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),l.geometry.deleteAttribute("uv"),l.onBeforeRender=function(S,M,E){this.matrixWorld.copyPosition(E.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),n.update(l)),l.material.uniforms.envMap.value=y,l.material.uniforms.backgroundBlurriness.value=v.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(gv.makeRotationFromEuler(v.backgroundRotation)).transpose(),y.isCubeTexture&&y.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(jm),l.material.toneMapped=vt.getTransfer(y.colorSpace)!==Pt,(u!==y||h!==y.version||f!==i.toneMapping)&&(l.material.needsUpdate=!0,u=y,h=y.version,f=i.toneMapping),l.layers.enableAll(),b.unshift(l,l.geometry,l.material,0,0,null)):y&&y.isTexture&&(c===void 0&&(c=new Vt(new vi(2,2),new yn({name:"BackgroundMaterial",uniforms:Qr(Hi.background.uniforms),vertexShader:Hi.background.vertexShader,fragmentShader:Hi.background.fragmentShader,side:Hn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),n.update(c)),c.material.uniforms.t2D.value=y,c.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,c.material.toneMapped=vt.getTransfer(y.colorSpace)!==Pt,y.matrixAutoUpdate===!0&&y.updateMatrix(),c.material.uniforms.uvTransform.value.copy(y.matrix),(u!==y||h!==y.version||f!==i.toneMapping)&&(c.material.needsUpdate=!0,u=y,h=y.version,f=i.toneMapping),c.layers.enableAll(),b.unshift(c,c.geometry,c.material,0,0,null))}function m(b,v){b.getRGB(Pc,Uh(i)),t.buffers.color.setClear(Pc.r,Pc.g,Pc.b,v,s)}function d(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0)}return{getClearColor:function(){return a},setClearColor:function(b,v=1){a.set(b),o=v,m(a,o)},getClearAlpha:function(){return o},setClearAlpha:function(b){o=b,m(a,o)},render:g,addToRenderList:_,dispose:d}}function yv(i,e){let t=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},r=f(null),s=r,a=!1;function o(O,P,B,C,U){let I=!1,D=h(O,C,B,P);s!==D&&(s=D,l(s.object)),I=p(O,C,B,U),I&&g(O,C,B,U),U!==null&&e.update(U,i.ELEMENT_ARRAY_BUFFER),(I||a)&&(a=!1,y(O,P,B,C),U!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,e.get(U).buffer))}function c(){return i.createVertexArray()}function l(O){return i.bindVertexArray(O)}function u(O){return i.deleteVertexArray(O)}function h(O,P,B,C){let U=C.wireframe===!0,I=n[P.id];I===void 0&&(I={},n[P.id]=I);let D=O.isInstancedMesh===!0?O.id:0,W=I[D];W===void 0&&(W={},I[D]=W);let L=W[B.id];L===void 0&&(L={},W[B.id]=L);let z=L[U];return z===void 0&&(z=f(c()),L[U]=z),z}function f(O){let P=[],B=[],C=[];for(let U=0;U<t;U++)P[U]=0,B[U]=0,C[U]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:P,enabledAttributes:B,attributeDivisors:C,object:O,attributes:{},index:null}}function p(O,P,B,C){let U=s.attributes,I=P.attributes,D=0,W=B.getAttributes();for(let L in W)if(W[L].location>=0){let j=U[L],K=I[L];if(K===void 0&&(L==="instanceMatrix"&&O.instanceMatrix&&(K=O.instanceMatrix),L==="instanceColor"&&O.instanceColor&&(K=O.instanceColor)),j===void 0||j.attribute!==K||K&&j.data!==K.data)return!0;D++}return s.attributesNum!==D||s.index!==C}function g(O,P,B,C){let U={},I=P.attributes,D=0,W=B.getAttributes();for(let L in W)if(W[L].location>=0){let j=I[L];j===void 0&&(L==="instanceMatrix"&&O.instanceMatrix&&(j=O.instanceMatrix),L==="instanceColor"&&O.instanceColor&&(j=O.instanceColor));let K={};K.attribute=j,j&&j.data&&(K.data=j.data),U[L]=K,D++}s.attributes=U,s.attributesNum=D,s.index=C}function _(){let O=s.newAttributes;for(let P=0,B=O.length;P<B;P++)O[P]=0}function m(O){d(O,0)}function d(O,P){let B=s.newAttributes,C=s.enabledAttributes,U=s.attributeDivisors;B[O]=1,C[O]===0&&(i.enableVertexAttribArray(O),C[O]=1),U[O]!==P&&(i.vertexAttribDivisor(O,P),U[O]=P)}function b(){let O=s.newAttributes,P=s.enabledAttributes;for(let B=0,C=P.length;B<C;B++)P[B]!==O[B]&&(i.disableVertexAttribArray(B),P[B]=0)}function v(O,P,B,C,U,I,D){D===!0?i.vertexAttribIPointer(O,P,B,U,I):i.vertexAttribPointer(O,P,B,C,U,I)}function y(O,P,B,C){_();let U=C.attributes,I=B.getAttributes(),D=P.defaultAttributeValues;for(let W in I){let L=I[W];if(L.location>=0){let z=U[W];if(z===void 0&&(W==="instanceMatrix"&&O.instanceMatrix&&(z=O.instanceMatrix),W==="instanceColor"&&O.instanceColor&&(z=O.instanceColor)),z!==void 0){let j=z.normalized,K=z.itemSize,ae=e.get(z);if(ae===void 0)continue;let oe=ae.buffer,V=ae.type,ce=ae.bytesPerElement,k=V===i.INT||V===i.UNSIGNED_INT||z.gpuType===Xl;if(z.isInterleavedBufferAttribute){let Y=z.data,_e=Y.stride,Pe=z.offset;if(Y.isInstancedInterleavedBuffer){for(let ge=0;ge<L.locationSize;ge++)d(L.location+ge,Y.meshPerAttribute);O.isInstancedMesh!==!0&&C._maxInstanceCount===void 0&&(C._maxInstanceCount=Y.meshPerAttribute*Y.count)}else for(let ge=0;ge<L.locationSize;ge++)m(L.location+ge);i.bindBuffer(i.ARRAY_BUFFER,oe);for(let ge=0;ge<L.locationSize;ge++)v(L.location+ge,K/L.locationSize,V,j,_e*ce,(Pe+K/L.locationSize*ge)*ce,k)}else{if(z.isInstancedBufferAttribute){for(let Y=0;Y<L.locationSize;Y++)d(L.location+Y,z.meshPerAttribute);O.isInstancedMesh!==!0&&C._maxInstanceCount===void 0&&(C._maxInstanceCount=z.meshPerAttribute*z.count)}else for(let Y=0;Y<L.locationSize;Y++)m(L.location+Y);i.bindBuffer(i.ARRAY_BUFFER,oe);for(let Y=0;Y<L.locationSize;Y++)v(L.location+Y,K/L.locationSize,V,j,K*ce,K/L.locationSize*Y*ce,k)}}else if(D!==void 0){let j=D[W];if(j!==void 0)switch(j.length){case 2:i.vertexAttrib2fv(L.location,j);break;case 3:i.vertexAttrib3fv(L.location,j);break;case 4:i.vertexAttrib4fv(L.location,j);break;default:i.vertexAttrib1fv(L.location,j)}}}}b()}function S(){T();for(let O in n){let P=n[O];for(let B in P){let C=P[B];for(let U in C){let I=C[U];for(let D in I)u(I[D].object),delete I[D];delete C[U]}}delete n[O]}}function M(O){if(n[O.id]===void 0)return;let P=n[O.id];for(let B in P){let C=P[B];for(let U in C){let I=C[U];for(let D in I)u(I[D].object),delete I[D];delete C[U]}}delete n[O.id]}function E(O){for(let P in n){let B=n[P];for(let C in B){let U=B[C];if(U[O.id]===void 0)continue;let I=U[O.id];for(let D in I)u(I[D].object),delete I[D];delete U[O.id]}}}function x(O){for(let P in n){let B=n[P],C=O.isInstancedMesh===!0?O.id:0,U=B[C];if(U!==void 0){for(let I in U){let D=U[I];for(let W in D)u(D[W].object),delete D[W];delete U[I]}delete B[C],Object.keys(B).length===0&&delete n[P]}}}function T(){A(),a=!0,s!==r&&(s=r,l(s.object))}function A(){r.geometry=null,r.program=null,r.wireframe=!1}return{setup:o,reset:T,resetDefaultState:A,dispose:S,releaseStatesOfGeometry:M,releaseStatesOfObject:x,releaseStatesOfProgram:E,initAttributes:_,enableAttribute:m,disableUnusedAttributes:b}}function _v(i,e,t){let n;function r(c){n=c}function s(c,l){i.drawArrays(n,c,l),t.update(l,n,1)}function a(c,l,u){u!==0&&(i.drawArraysInstanced(n,c,l,u),t.update(l,n,u))}function o(c,l,u){if(u===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,c,0,l,0,u);let f=0;for(let p=0;p<u;p++)f+=l[p];t.update(f,n,1)}this.setMode=r,this.render=s,this.renderInstances=a,this.renderMultiDraw=o}function vv(i,e,t,n){let r;function s(){if(r!==void 0)return r;if(e.has("EXT_texture_filter_anisotropic")===!0){let E=e.get("EXT_texture_filter_anisotropic");r=i.getParameter(E.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else r=0;return r}function a(E){return!(E!==Tn&&n.convert(E)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function o(E){let x=E===jn&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(E!==En&&E!==Zn&&!x&&n.convert(E)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE))}function c(E){if(E==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";E="mediump"}return E==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let l=t.precision!==void 0?t.precision:"highp",u=c(l);u!==l&&(it("WebGLRenderer:",l,"not supported, using",u,"instead."),l=u);let h=t.logarithmicDepthBuffer===!0,f=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control");t.reversedDepthBuffer===!0&&f===!1&&it("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.");let p=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),g=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),_=i.getParameter(i.MAX_TEXTURE_SIZE),m=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),d=i.getParameter(i.MAX_VERTEX_ATTRIBS),b=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),v=i.getParameter(i.MAX_VARYING_VECTORS),y=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),S=i.getParameter(i.MAX_SAMPLES),M=i.getParameter(i.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:s,getMaxPrecision:c,textureFormatReadable:a,textureTypeReadable:o,precision:l,logarithmicDepthBuffer:h,reversedDepthBuffer:f,maxTextures:p,maxVertexTextures:g,maxTextureSize:_,maxCubemapSize:m,maxAttributes:d,maxVertexUniforms:b,maxVaryings:v,maxFragmentUniforms:y,maxSamples:S,samples:M}}function bv(i){let e=this,t=null,n=0,r=!1,s=!1,a=new Xn,o=new dt,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(h,f){let p=h.length!==0||f||n!==0||r;return r=f,n=h.length,p},this.beginShadows=function(){s=!0,u(null)},this.endShadows=function(){s=!1},this.setGlobalState=function(h,f){t=u(h,f,0)},this.setState=function(h,f,p){let g=h.clippingPlanes,_=h.clipIntersection,m=h.clipShadows,d=i.get(h);if(!r||g===null||g.length===0||s&&!m)s?u(null):l();else{let b=s?0:n,v=b*4,y=d.clippingState||null;c.value=y,y=u(g,f,v,p);for(let S=0;S!==v;++S)y[S]=t[S];d.clippingState=y,this.numIntersection=_?this.numPlanes:0,this.numPlanes+=b}};function l(){c.value!==t&&(c.value=t,c.needsUpdate=n>0),e.numPlanes=n,e.numIntersection=0}function u(h,f,p,g){let _=h!==null?h.length:0,m=null;if(_!==0){if(m=c.value,g!==!0||m===null){let d=p+_*4,b=f.matrixWorldInverse;o.getNormalMatrix(b),(m===null||m.length<d)&&(m=new Float32Array(d));for(let v=0,y=p;v!==_;++v,y+=4)a.copy(h[v]).applyMatrix4(b,o),a.normal.toArray(m,y),m[y+3]=a.constant}c.value=m,c.needsUpdate=!0}return e.numPlanes=_,e.numIntersection=0,m}}var ua=4,Mv=6,Sv=20,wv=256,po=new Bi,Am=new tt,Wh=null,Xh=0,qh=0,Yh=!1,Ev=new F,es=new F,fa=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._sizeLods=[],this._lodMeshes=[],this._backgroundBox=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null}fromScene(e,t=0,n=.1,r=100,s={}){let{size:a=256,position:o=Ev}=s;Wh=this._renderer.getRenderTarget(),Xh=this._renderer.getActiveCubeFace(),qh=this._renderer.getActiveMipmapLevel(),Yh=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(a);let c=this._allocateTargets();return c.depthBuffer=!0,this._sceneToCubeUV(e,n,r,c,o),t>0&&this._blur(c,0,0,t),this._applyPMREM(c),this._cleanup(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Im(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Cm(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._backgroundBox!==null&&(this._backgroundBox.geometry.dispose(),this._backgroundBox.material.dispose())}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodMeshes.length;e++)this._lodMeshes[e].geometry.dispose()}_cleanup(e){this._renderer.setRenderTarget(Wh,Xh,qh),this._renderer.xr.enabled=Yh,e.scissorTest=!1,ca(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===Rr||e.mapping===$r?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Wh=this._renderer.getRenderTarget(),Xh=this._renderer.getActiveCubeFace(),qh=this._renderer.getActiveMipmapLevel(),Yh=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let n=t||this._allocateTargets();return this._textureToCubeUV(e,n),this._applyPMREM(n),this._cleanup(n),n}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,n={magFilter:Ht,minFilter:Ht,generateMipmaps:!1,type:jn,format:Tn,colorSpace:Nn,depthBuffer:!1},r=Rm(e,t,n);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Rm(e,t,n);let{_lodMax:s}=this;({lodMeshes:this._lodMeshes,sizeLods:this._sizeLods}=Tv(s)),this._blurMaterial=Rv(s,e,t),this._ggxMaterial=Av(s,e,t)}return r}_compileMaterial(e){let t=new Vt(new dn,e);this._renderer.compile(t,po)}_sceneToCubeUV(e,t,n,r,s){let c=new an(90,1,t,n),l=[1,-1,1,1,1,1],u=[1,1,1,-1,-1,-1],h=this._renderer,f=h.autoClear,p=h.toneMapping;h.getClearColor(Am),h.toneMapping=Yn,h.autoClear=!1,h.state.buffers.depth.getReversed()&&(h.setRenderTarget(r),h.clearDepth(),h.setRenderTarget(null)),this._backgroundBox===null&&(this._backgroundBox=new Vt(new Qs,new pn({name:"PMREM.Background",side:Un,depthWrite:!1,depthTest:!1})));let _=this._backgroundBox,m=_.material,d=!1,b=e.background;b?b.isColor&&(m.color.copy(b),e.background=null,d=!0):(m.color.copy(Am),d=!0);for(let v=0;v<6;v++){let y=v%3;y===0?(c.up.set(0,l[v],0),c.position.set(s.x,s.y,s.z),c.lookAt(s.x+u[v],s.y,s.z)):y===1?(c.up.set(0,0,l[v]),c.position.set(s.x,s.y,s.z),c.lookAt(s.x,s.y+u[v],s.z)):(c.up.set(0,l[v],0),c.position.set(s.x,s.y,s.z),c.lookAt(s.x,s.y,s.z+u[v]));let S=this._cubeSize;ca(r,y*S,v>2?S:0,S,S),h.setRenderTarget(r),d&&h.render(_,c),h.render(e,c)}h.toneMapping=p,h.autoClear=f,e.background=b}_textureToCubeUV(e,t){let n=this._renderer,r=e.mapping===Rr||e.mapping===$r;r?(this._cubemapMaterial===null&&(this._cubemapMaterial=Im()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Cm());let s=r?this._cubemapMaterial:this._equirectMaterial,a=this._lodMeshes[0];a.material=s;let o=s.uniforms;o.envMap.value=e;let c=this._cubeSize;ca(t,0,0,3*c,2*c),n.setRenderTarget(t),n.render(a,po)}_applyPMREM(e){let t=this._renderer,n=t.autoClear;t.autoClear=!1;let r=this._lodMeshes.length;for(let s=1;s<r;s++)this._applyGGXFilter(e,s-1,s);t.autoClear=n}_applyGGXFilter(e,t,n){let r=this._renderer,s=this._pingPongRenderTarget,a=this._ggxMaterial,o=this._lodMeshes[n];o.material=a;let c=a.uniforms,l=n/(this._lodMeshes.length-1),u=t/(this._lodMeshes.length-1),h=Math.sqrt(l*l-u*u),f=l*1.25,p=h*f,{_lodMax:g}=this,_=this._sizeLods[n],m=3*_*(n>g-ua?n-g+ua:0),d=4*(this._cubeSize-_);c.envMap.value=e.texture,c.roughness.value=p,c.mipInt.value=g-t,ca(s,m,d,3*_,2*_),r.setRenderTarget(s),r.render(o,po),c.envMap.value=s.texture,c.roughness.value=0,c.mipInt.value=g-n,ca(e,m,d,3*_,2*_),r.setRenderTarget(e),r.render(o,po)}_blur(e,t,n,r){let s=this._pingPongRenderTarget,a=Math.min(r,Math.PI)/Math.SQRT2;this._blurPass(e,s,t,n,a),this._blurPass(s,e,n,n,a)}_blurPass(e,t,n,r,s){let a=this._renderer,o=this._blurMaterial,c=this._lodMeshes[r];c.material=o;let l=o.uniforms;l.envMap.value=e.texture,l.sigma.value=s,l.mipInt.value=this._lodMax-n;let u=this._sizeLods[r],h=3*u*(r>this._lodMax-ua?r-this._lodMax+ua:0),f=4*(this._cubeSize-u);ca(t,h,f,3*u,2*u),a.setRenderTarget(t),a.render(c,po)}};function Tv(i){let e=[],t=[],n=i,r=i-ua+1+Mv;for(let s=0;s<r;s++){let a=Math.pow(2,n);e.push(a);let o=1/(a-2),c=-o,l=1+o,u=[c,c,l,c,l,l,c,c,l,l,c,l],h=6,f=6,p=3,g=new Float32Array(p*f*h),_=new Float32Array(p*f*h);for(let d=0;d<h;d++){let b=d%3*2/3-1,v=d>2?0:-1,y=[b,v,0,b+2/3,v,0,b+2/3,v+1,0,b,v,0,b+2/3,v+1,0,b,v+1,0];g.set(y,p*f*d);for(let S=0;S<f;S++){let M=u[S*2]*2-1,E=u[S*2+1]*2-1;d===0?es.set(1,E,M):d===1?es.set(-M,1,-E):d===2?es.set(-M,E,1):d===3?es.set(-1,E,-M):d===4?es.set(-M,-1,E):es.set(M,E,-1),es.toArray(_,(d*f+S)*p)}}let m=new dn;m.setAttribute("position",new Zt(g,p)),m.setAttribute("outputDirection",new Zt(_,p)),t.push(new Vt(m,null)),n>ua&&n--}return{lodMeshes:t,sizeLods:e}}function Rm(i,e,t){let n=new fn(i,e,t);return n.texture.mapping=so,n.texture.name="PMREM.cubeUv",n.scissorTest=!0,n}function ca(i,e,t,n,r){i.viewport.set(e,t,n,r),i.scissor.set(e,t,n,r)}function Av(i,e,t){return new yn({name:"PMREMGGXConvolution",defines:{GGX_SAMPLES:wv,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},roughness:{value:0},mipInt:{value:0}},vertexShader:Uc(),fragmentShader:`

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
		`,blending:ki,depthTest:!1,depthWrite:!1})}function Rv(i,e,t){return new yn({name:"SphericalGaussianBlur",defines:{SAMPLES:Sv,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},sigma:{value:0},mipInt:{value:0}},vertexShader:Uc(),fragmentShader:`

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
		`,blending:ki,depthTest:!1,depthWrite:!1})}function Cm(){return new yn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Uc(),fragmentShader:`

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
		`,blending:ki,depthTest:!1,depthWrite:!1})}function Im(){return new yn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Uc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:ki,depthTest:!1,depthWrite:!1})}function Uc(){return`

		precision mediump float;
		precision mediump int;

		attribute vec3 outputDirection;

		varying vec3 vOutputDirection;

		void main() {

			vOutputDirection = outputDirection;
			gl_Position = vec4( position, 1.0 );

		}
	`}var Nc=class extends fn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new Za(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},r=new Qs(5,5,5),s=new yn({name:"CubemapFromEquirect",uniforms:Qr(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:Un,blending:ki});s.uniforms.tEquirect.value=t;let a=new Vt(r,s),o=t.minFilter;return t.minFilter===bi&&(t.minFilter=Ht),new Bl(1,10,this).update(e,a),t.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let s=e.getRenderTarget();for(let a=0;a<6;a++)e.setRenderTarget(this,a),e.clear(t,n,r);e.setRenderTarget(s)}};function Cv(i){let e=new WeakMap,t=new WeakMap,n=null;function r(f,p=!1){return f==null?null:p?a(f):s(f)}function s(f){if(f&&f.isTexture){let p=f.mapping;if(p===Vl||p===Gl)if(e.has(f)){let g=e.get(f).texture;return o(g,f.mapping)}else{let g=f.image;if(g&&g.height>0){let _=new Nc(g.height);return _.fromEquirectangularTexture(i,f),e.set(f,_),f.addEventListener("dispose",l),o(_.texture,f.mapping)}else return null}}return f}function a(f){if(f&&f.isTexture){let p=f.mapping,g=p===Vl||p===Gl,_=p===Rr||p===$r;if(g||_){let m=t.get(f),d=m!==void 0?m.texture.pmremVersion:0;if(f.isRenderTargetTexture&&f.pmremVersion!==d)return n===null&&(n=new fa(i)),m=g?n.fromEquirectangular(f,m):n.fromCubemap(f,m),m.texture.pmremVersion=f.pmremVersion,t.set(f,m),m.texture;if(m!==void 0)return m.texture;{let b=f.image;return g&&b&&b.height>0||_&&b&&c(b)?(n===null&&(n=new fa(i)),m=g?n.fromEquirectangular(f):n.fromCubemap(f),m.texture.pmremVersion=f.pmremVersion,t.set(f,m),f.addEventListener("dispose",u),m.texture):null}}}return f}function o(f,p){return p===Vl?f.mapping=Rr:p===Gl&&(f.mapping=$r),f}function c(f){let p=0,g=6;for(let _=0;_<g;_++)f[_]!==void 0&&p++;return p===g}function l(f){let p=f.target;p.removeEventListener("dispose",l);let g=e.get(p);g!==void 0&&(e.delete(p),g.dispose())}function u(f){let p=f.target;p.removeEventListener("dispose",u);let g=t.get(p);g!==void 0&&(t.delete(p),g.dispose())}function h(){e=new WeakMap,t=new WeakMap,n!==null&&(n.dispose(),n=null)}return{get:r,dispose:h}}function Iv(i){let e={};function t(n){if(e[n]!==void 0)return e[n];let r=i.getExtension(n);return e[n]=r,r}return{has:function(n){return t(n)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(n){let r=t(n);return r===null&&Vr("WebGLRenderer: "+n+" extension not supported."),r}}}function Pv(i,e,t,n){let r={},s=new WeakMap;function a(h){let f=h.target;f.index!==null&&e.remove(f.index);for(let g in f.attributes)e.remove(f.attributes[g]);f.removeEventListener("dispose",a),delete r[f.id];let p=s.get(f);p&&(e.remove(p),s.delete(f)),n.releaseStatesOfGeometry(f),f.isInstancedBufferGeometry===!0&&delete f._maxInstanceCount,t.memory.geometries--}function o(h,f){return r[f.id]===!0||(f.addEventListener("dispose",a),r[f.id]=!0,t.memory.geometries++),f}function c(h){let f=h.attributes;for(let p in f)e.update(f[p],i.ARRAY_BUFFER)}function l(h){let f=[],p=h.index,g=h.attributes.position,_=0;if(g===void 0)return;if(p!==null){let b=p.array;_=p.version;for(let v=0,y=b.length;v<y;v+=3){let S=b[v+0],M=b[v+1],E=b[v+2];f.push(S,M,M,E,E,S)}}else{let b=g.array;_=g.version;for(let v=0,y=b.length/3-1;v<y;v+=3){let S=v+0,M=v+1,E=v+2;f.push(S,M,M,E,E,S)}}let m=new(g.count>=65535?Ha:za)(f,1);m.version=_;let d=s.get(h);d&&e.remove(d),s.set(h,m)}function u(h){let f=s.get(h);if(f){let p=h.index;p!==null&&f.version<p.version&&l(h)}else l(h);return s.get(h)}return{get:o,update:c,getWireframeAttribute:u}}function Lv(i,e,t){let n;function r(h){n=h}let s,a;function o(h){s=h.type,a=h.bytesPerElement}function c(h,f){i.drawElements(n,f,s,h*a),t.update(f,n,1)}function l(h,f,p){p!==0&&(i.drawElementsInstanced(n,f,s,h*a,p),t.update(f,n,p))}function u(h,f,p){if(p===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,f,0,s,h,0,p);let _=0;for(let m=0;m<p;m++)_+=f[m];t.update(_,n,1)}this.setMode=r,this.setIndex=o,this.render=c,this.renderInstances=l,this.renderMultiDraw=u}function Nv(i){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function n(s,a,o){switch(t.calls++,a){case i.TRIANGLES:t.triangles+=o*(s/3);break;case i.LINES:t.lines+=o*(s/2);break;case i.LINE_STRIP:t.lines+=o*(s-1);break;case i.LINE_LOOP:t.lines+=o*s;break;case i.POINTS:t.points+=o*s;break;default:ht("WebGLInfo: Unknown draw mode:",a);break}}function r(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:r,update:n}}function Dv(i,e,t){let n=new WeakMap,r=new Ut;function s(a,o,c){let l=a.morphTargetInfluences,u=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,h=u!==void 0?u.length:0,f=n.get(o);if(f===void 0||f.count!==h){let T=function(){E.dispose(),n.delete(o),o.removeEventListener("dispose",T)};f!==void 0&&f.texture.dispose();let p=o.morphAttributes.position!==void 0,g=o.morphAttributes.normal!==void 0,_=o.morphAttributes.color!==void 0,m=o.morphAttributes.position||[],d=o.morphAttributes.normal||[],b=o.morphAttributes.color||[],v=0;p===!0&&(v=1),g===!0&&(v=2),_===!0&&(v=3);let y=o.attributes.position.count*v,S=1;y>e.maxTextureSize&&(S=Math.ceil(y/e.maxTextureSize),y=e.maxTextureSize);let M=new Float32Array(y*S*4*h),E=new ka(M,y,S,h);E.type=Zn,E.needsUpdate=!0;let x=v*4;for(let A=0;A<h;A++){let O=m[A],P=d[A],B=b[A],C=y*S*4*A;for(let U=0;U<O.count;U++){let I=U*x;p===!0&&(r.fromBufferAttribute(O,U),M[C+I+0]=r.x,M[C+I+1]=r.y,M[C+I+2]=r.z,M[C+I+3]=0),g===!0&&(r.fromBufferAttribute(P,U),M[C+I+4]=r.x,M[C+I+5]=r.y,M[C+I+6]=r.z,M[C+I+7]=0),_===!0&&(r.fromBufferAttribute(B,U),M[C+I+8]=r.x,M[C+I+9]=r.y,M[C+I+10]=r.z,M[C+I+11]=B.itemSize===4?r.w:1)}}f={count:h,texture:E,size:new ct(y,S)},n.set(o,f),o.addEventListener("dispose",T)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)c.getUniforms().setValue(i,"morphTexture",a.morphTexture,t);else{let p=0;for(let _=0;_<l.length;_++)p+=l[_];let g=o.morphTargetsRelative?1:1-p;c.getUniforms().setValue(i,"morphTargetBaseInfluence",g),c.getUniforms().setValue(i,"morphTargetInfluences",l)}c.getUniforms().setValue(i,"morphTargetsTexture",f.texture,t),c.getUniforms().setValue(i,"morphTargetsTextureSize",f.size)}return{update:s}}function Uv(i,e,t,n,r){let s=new WeakMap;function a(l){let u=r.render.frame,h=l.geometry,f=e.get(l,h);if(s.get(f)!==u&&(e.update(f),s.set(f,u)),l.isInstancedMesh&&(l.hasEventListener("dispose",c)===!1&&l.addEventListener("dispose",c),s.get(l)!==u&&(t.update(l.instanceMatrix,i.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,i.ARRAY_BUFFER),s.set(l,u))),l.isSkinnedMesh){let p=l.skeleton;s.get(p)!==u&&(p.update(),s.set(p,u))}return f}function o(){s=new WeakMap}function c(l){let u=l.target;u.removeEventListener("dispose",c),n.releaseStatesOfObject(u),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:a,dispose:o}}var Fv={[xh]:"LINEAR_TONE_MAPPING",[yh]:"REINHARD_TONE_MAPPING",[_h]:"CINEON_TONE_MAPPING",[ro]:"ACES_FILMIC_TONE_MAPPING",[bh]:"AGX_TONE_MAPPING",[Mh]:"NEUTRAL_TONE_MAPPING",[vh]:"CUSTOM_TONE_MAPPING"};function Ov(i,e,t,n,r,s){let a=new fn(e,t,{type:i,depthBuffer:r,stencilBuffer:s,samples:n?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),o=null,c=null,l=new dn;l.setAttribute("position",new Ln([-1,3,0,-1,-1,0,3,-1,0],3)),l.setAttribute("uv",new Ln([0,2,0,0,2,0],2));let u=new Rl({uniforms:{tDiffuse:{value:null}},vertexShader:`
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
			}`,depthTest:!1,depthWrite:!1}),h=new Vt(l,u),f=new Bi(-1,1,1,-1,0,1),p=null,g=null,_=!1,m,d=null,b=[],v=!1;this.setSize=function(y,S){a.setSize(y,S),o!==null&&o.setSize(y,S),c!==null&&c.setSize(y,S);for(let M=0;M<b.length;M++){let E=b[M];E.setSize&&E.setSize(y,S)}},this.setEffects=function(y){b=y,v=b.length>0&&b[0].isRenderPass===!0;let S=a.width,M=a.height;b.length>0&&o===null&&(o=new fn(S,M,{type:jn,depthBuffer:!1,stencilBuffer:!1}),c=new fn(S,M,{type:jn,depthBuffer:!1,stencilBuffer:!1}));for(let E=0;E<b.length;E++){let x=b[E];x.setSize&&x.setSize(S,M)}},this.begin=function(y,S){if(_||y.toneMapping===Yn&&b.length===0)return!1;if(d=S,S!==null){let M=S.width,E=S.height;(a.width!==M||a.height!==E)&&this.setSize(M,E)}return v===!1&&y.setRenderTarget(a),m=y.toneMapping,y.toneMapping=Yn,!0},this.hasRenderPass=function(){return v},this.end=function(y,S){y.toneMapping=m,_=!0;let M=a,E=o;for(let x=0;x<b.length;x++){let T=b[x];T.enabled!==!1&&(T.render(y,E,M,S),T.needsSwap!==!1&&(M=E,E=E===o?c:o))}if(p!==y.outputColorSpace||g!==y.toneMapping){p=y.outputColorSpace,g=y.toneMapping,u.defines={},vt.getTransfer(p)===Pt&&(u.defines.SRGB_TRANSFER="");let x=Fv[g];x&&(u.defines[x]=""),u.needsUpdate=!0}u.uniforms.tDiffuse.value=M.texture,y.setRenderTarget(d),y.render(h,f),d=null,_=!1},this.isCompositing=function(){return _},this.dispose=function(){a.dispose(),o!==null&&o.dispose(),c!==null&&c.dispose(),l.dispose(),u.dispose()}}var Km=new hn,Kh=new Ar(1,1),$m=new ka,Jm=new wl,Qm=new Za,Pm=[],Lm=[],Nm=new Float32Array(16),Dm=new Float32Array(9),Um=new Float32Array(4);function da(i,e,t){let n=i[0];if(n<=0||n>0)return i;let r=e*t,s=Pm[r];if(s===void 0&&(s=new Float32Array(r),Pm[r]=s),e!==0){n.toArray(s,0);for(let a=1,o=0;a!==e;++a)o+=t,i[a].toArray(s,o)}return s}function on(i,e){if(i.length!==e.length)return!1;for(let t=0,n=i.length;t<n;t++)if(i[t]!==e[t])return!1;return!0}function ln(i,e){for(let t=0,n=e.length;t<n;t++)i[t]=e[t]}function Fc(i,e){let t=Lm[e];t===void 0&&(t=new Int32Array(e),Lm[e]=t);for(let n=0;n!==e;++n)t[n]=i.allocateTextureUnit();return t}function Bv(i,e){let t=this.cache;t[0]!==e&&(i.uniform1f(this.addr,e),t[0]=e)}function kv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(on(t,e))return;i.uniform2fv(this.addr,e),ln(t,e)}}function zv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(i.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(on(t,e))return;i.uniform3fv(this.addr,e),ln(t,e)}}function Hv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(on(t,e))return;i.uniform4fv(this.addr,e),ln(t,e)}}function Vv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(on(t,e))return;i.uniformMatrix2fv(this.addr,!1,e),ln(t,e)}else{if(on(t,n))return;Um.set(n),i.uniformMatrix2fv(this.addr,!1,Um),ln(t,n)}}function Gv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(on(t,e))return;i.uniformMatrix3fv(this.addr,!1,e),ln(t,e)}else{if(on(t,n))return;Dm.set(n),i.uniformMatrix3fv(this.addr,!1,Dm),ln(t,n)}}function Wv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(on(t,e))return;i.uniformMatrix4fv(this.addr,!1,e),ln(t,e)}else{if(on(t,n))return;Nm.set(n),i.uniformMatrix4fv(this.addr,!1,Nm),ln(t,n)}}function Xv(i,e){let t=this.cache;t[0]!==e&&(i.uniform1i(this.addr,e),t[0]=e)}function qv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(on(t,e))return;i.uniform2iv(this.addr,e),ln(t,e)}}function Yv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(on(t,e))return;i.uniform3iv(this.addr,e),ln(t,e)}}function Zv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(on(t,e))return;i.uniform4iv(this.addr,e),ln(t,e)}}function jv(i,e){let t=this.cache;t[0]!==e&&(i.uniform1ui(this.addr,e),t[0]=e)}function Kv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(on(t,e))return;i.uniform2uiv(this.addr,e),ln(t,e)}}function $v(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(on(t,e))return;i.uniform3uiv(this.addr,e),ln(t,e)}}function Jv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(on(t,e))return;i.uniform4uiv(this.addr,e),ln(t,e)}}function Qv(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r);let s;this.type===i.SAMPLER_2D_SHADOW?(Kh.compareFunction=t.isReversedDepthBuffer()?Ic:Cc,s=Kh):s=Km,t.setTexture2D(e||s,r)}function eb(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTexture3D(e||Jm,r)}function tb(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTextureCube(e||Qm,r)}function nb(i,e,t){let n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTexture2DArray(e||$m,r)}function ib(i){switch(i){case 5126:return Bv;case 35664:return kv;case 35665:return zv;case 35666:return Hv;case 35674:return Vv;case 35675:return Gv;case 35676:return Wv;case 5124:case 35670:return Xv;case 35667:case 35671:return qv;case 35668:case 35672:return Yv;case 35669:case 35673:return Zv;case 5125:return jv;case 36294:return Kv;case 36295:return $v;case 36296:return Jv;case 35678:case 36198:case 36298:case 36306:case 35682:return Qv;case 35679:case 36299:case 36307:return eb;case 35680:case 36300:case 36308:case 36293:return tb;case 36289:case 36303:case 36311:case 36292:return nb}}function rb(i,e){i.uniform1fv(this.addr,e)}function sb(i,e){let t=da(e,this.size,2);i.uniform2fv(this.addr,t)}function ab(i,e){let t=da(e,this.size,3);i.uniform3fv(this.addr,t)}function ob(i,e){let t=da(e,this.size,4);i.uniform4fv(this.addr,t)}function lb(i,e){let t=da(e,this.size,4);i.uniformMatrix2fv(this.addr,!1,t)}function cb(i,e){let t=da(e,this.size,9);i.uniformMatrix3fv(this.addr,!1,t)}function ub(i,e){let t=da(e,this.size,16);i.uniformMatrix4fv(this.addr,!1,t)}function hb(i,e){i.uniform1iv(this.addr,e)}function fb(i,e){i.uniform2iv(this.addr,e)}function db(i,e){i.uniform3iv(this.addr,e)}function pb(i,e){i.uniform4iv(this.addr,e)}function mb(i,e){i.uniform1uiv(this.addr,e)}function gb(i,e){i.uniform2uiv(this.addr,e)}function xb(i,e){i.uniform3uiv(this.addr,e)}function yb(i,e){i.uniform4uiv(this.addr,e)}function _b(i,e,t){let n=this.cache,r=e.length,s=Fc(t,r);on(n,s)||(i.uniform1iv(this.addr,s),ln(n,s));let a;this.type===i.SAMPLER_2D_SHADOW?a=Kh:a=Km;for(let o=0;o!==r;++o)t.setTexture2D(e[o]||a,s[o])}function vb(i,e,t){let n=this.cache,r=e.length,s=Fc(t,r);on(n,s)||(i.uniform1iv(this.addr,s),ln(n,s));for(let a=0;a!==r;++a)t.setTexture3D(e[a]||Jm,s[a])}function bb(i,e,t){let n=this.cache,r=e.length,s=Fc(t,r);on(n,s)||(i.uniform1iv(this.addr,s),ln(n,s));for(let a=0;a!==r;++a)t.setTextureCube(e[a]||Qm,s[a])}function Mb(i,e,t){let n=this.cache,r=e.length,s=Fc(t,r);on(n,s)||(i.uniform1iv(this.addr,s),ln(n,s));for(let a=0;a!==r;++a)t.setTexture2DArray(e[a]||$m,s[a])}function Sb(i){switch(i){case 5126:return rb;case 35664:return sb;case 35665:return ab;case 35666:return ob;case 35674:return lb;case 35675:return cb;case 35676:return ub;case 5124:case 35670:return hb;case 35667:case 35671:return fb;case 35668:case 35672:return db;case 35669:case 35673:return pb;case 5125:return mb;case 36294:return gb;case 36295:return xb;case 36296:return yb;case 35678:case 36198:case 36298:case 36306:case 35682:return _b;case 35679:case 36299:case 36307:return vb;case 35680:case 36300:case 36308:case 36293:return bb;case 36289:case 36303:case 36311:case 36292:return Mb}}var $h=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=ib(t.type)}},Jh=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Sb(t.type)}},Qh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let s=0,a=r.length;s!==a;++s){let o=r[s];o.setValue(e,t[o.id],n)}}},Zh=/(\w+)(\])?(\[|\.)?/g;function Fm(i,e){i.seq.push(e),i.map[e.id]=e}function wb(i,e,t){let n=i.name,r=n.length;for(Zh.lastIndex=0;;){let s=Zh.exec(n),a=Zh.lastIndex,o=s[1],c=s[2]==="]",l=s[3];if(c&&(o=o|0),l===void 0||l==="["&&a+2===r){Fm(t,l===void 0?new $h(o,i,e):new Jh(o,i,e));break}else{let h=t.map[o];h===void 0&&(h=new Qh(o),Fm(t,h)),t=h}}}var ha=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let a=0;a<n;++a){let o=e.getActiveUniform(t,a),c=e.getUniformLocation(t,o.name);wb(o,c,this)}let r=[],s=[];for(let a of this.seq)a.type===e.SAMPLER_2D_SHADOW||a.type===e.SAMPLER_CUBE_SHADOW||a.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(a):s.push(a);r.length>0&&(this.seq=r.concat(s))}setValue(e,t,n,r){let s=this.map[t];s!==void 0&&s.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let s=0,a=t.length;s!==a;++s){let o=t[s],c=n[o.id];c.needsUpdate!==!1&&o.setValue(e,c.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,s=e.length;r!==s;++r){let a=e[r];a.id in t&&n.push(a)}return n}};function Om(i,e,t){let n=i.createShader(e);return i.shaderSource(n,t),i.compileShader(n),n}var Eb=37297,Tb=0;function Ab(i,e){let t=i.split(`
`),n=[],r=Math.max(e-6,0),s=Math.min(e+6,t.length);for(let a=r;a<s;a++){let o=a+1;n.push(`${o===e?">":" "} ${o}: ${t[a]}`)}return n.join(`
`)}var Bm=new dt;function Rb(i){vt._getMatrix(Bm,vt.workingColorSpace,i);let e=`mat3( ${Bm.elements.map(t=>t.toFixed(4))} )`;switch(vt.getTransfer(i)){case Oa:return[e,"LinearTransferOETF"];case Pt:return[e,"sRGBTransferOETF"];default:return it("WebGLProgram: Unsupported color space: ",i),[e,"LinearTransferOETF"]}}function km(i,e,t){let n=i.getShaderParameter(e,i.COMPILE_STATUS),s=(i.getShaderInfoLog(e)||"").trim();if(n&&s==="")return"";let a=/ERROR: 0:(\d+)/.exec(s);if(a){let o=parseInt(a[1]);return t.toUpperCase()+`

`+s+`

`+Ab(i.getShaderSource(e),o)}else return s}function Cb(i,e){let t=Rb(e);return[`vec4 ${i}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}var Ib={[xh]:"Linear",[yh]:"Reinhard",[_h]:"Cineon",[ro]:"ACESFilmic",[bh]:"AgX",[Mh]:"Neutral",[vh]:"Custom"};function Pb(i,e){let t=Ib[e];return t===void 0?(it("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+i+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+i+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Lc=new F;function Lb(){vt.getLuminanceCoefficients(Lc);let i=Lc.x.toFixed(4),e=Lc.y.toFixed(4),t=Lc.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function Nb(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(go).join(`
`)}function Db(i){let e=[];for(let t in i){let n=i[t];n!==!1&&e.push("#define "+t+" "+n)}return e.join(`
`)}function Ub(i,e){let t={},n=i.getProgramParameter(e,i.ACTIVE_ATTRIBUTES);for(let r=0;r<n;r++){let s=i.getActiveAttrib(e,r),a=s.name,o=1;s.type===i.FLOAT_MAT2&&(o=2),s.type===i.FLOAT_MAT3&&(o=3),s.type===i.FLOAT_MAT4&&(o=4),t[a]={type:s.type,location:i.getAttribLocation(e,a),locationSize:o}}return t}function go(i){return i!==""}function zm(i,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return i.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Hm(i,e){return i.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Fb=/^[ \t]*#include +<([\w\d./]+)>/gm;function ef(i){return i.replace(Fb,Bb)}var Ob=new Map;function Bb(i,e){let t=xt[e];if(t===void 0){let n=Ob.get(e);if(n!==void 0)t=xt[n],it('WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,n);else throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">")}return ef(t)}var kb=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Vm(i){return i.replace(kb,zb)}function zb(i,e,t,n){let r="";for(let s=parseInt(e);s<parseInt(t);s++)r+=n.replace(/\[\s*i\s*\]/g,"[ "+s+" ]").replace(/UNROLLED_LOOP_INDEX/g,s);return r}function Gm(i){let e=`precision ${i.precision} float;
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
#define LOW_PRECISION`),e}var Hb={[io]:"SHADOWMAP_TYPE_PCF",[ia]:"SHADOWMAP_TYPE_VSM"};function Vb(i){return Hb[i.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var Gb={[Rr]:"ENVMAP_TYPE_CUBE",[$r]:"ENVMAP_TYPE_CUBE",[so]:"ENVMAP_TYPE_CUBE_UV"};function Wb(i){return i.envMap===!1?"ENVMAP_TYPE_CUBE":Gb[i.envMapMode]||"ENVMAP_TYPE_CUBE"}var Xb={[$r]:"ENVMAP_MODE_REFRACTION"};function qb(i){return i.envMap===!1?"ENVMAP_MODE_REFLECTION":Xb[i.envMapMode]||"ENVMAP_MODE_REFLECTION"}var Yb={[gh]:"ENVMAP_BLENDING_MULTIPLY",[am]:"ENVMAP_BLENDING_MIX",[om]:"ENVMAP_BLENDING_ADD"};function Zb(i){return i.envMap===!1?"ENVMAP_BLENDING_NONE":Yb[i.combine]||"ENVMAP_BLENDING_NONE"}function jb(i){let e=i.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,n=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),112)),texelHeight:n,maxMip:t}}function Kb(i,e,t,n){let r=i.getContext(),s=t.defines,a=t.vertexShader,o=t.fragmentShader,c=Vb(t),l=Wb(t),u=qb(t),h=Zb(t),f=jb(t),p=Nb(t),g=Db(s),_=r.createProgram(),m,d,b=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g].filter(go).join(`
`),m.length>0&&(m+=`
`),d=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g].filter(go).join(`
`),d.length>0&&(d+=`
`)):(m=[Gm(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(go).join(`
`),d=[Gm(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+l:"",t.envMap?"#define "+u:"",t.envMap?"#define "+h:"",f?"#define CUBEUV_TEXEL_WIDTH "+f.texelWidth:"",f?"#define CUBEUV_TEXEL_HEIGHT "+f.texelHeight:"",f?"#define CUBEUV_MAX_MIP "+f.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.numLightProbeGrids>0?"#define USE_LIGHT_PROBES_GRID":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Yn?"#define TONE_MAPPING":"",t.toneMapping!==Yn?xt.tonemapping_pars_fragment:"",t.toneMapping!==Yn?Pb("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",xt.colorspace_pars_fragment,Cb("linearToOutputTexel",t.outputColorSpace),Lb(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(go).join(`
`)),a=ef(a),a=zm(a,t),a=Hm(a,t),o=ef(o),o=zm(o,t),o=Hm(o,t),a=Vm(a),o=Vm(o),t.isRawShaderMaterial!==!0&&(b=`#version 300 es
`,m=[p,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,d=["#define varying in",t.glslVersion===Nh?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Nh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+d);let v=b+m+a,y=b+d+o,S=Om(r,r.VERTEX_SHADER,v),M=Om(r,r.FRAGMENT_SHADER,y);r.attachShader(_,S),r.attachShader(_,M),t.index0AttributeName!==void 0?r.bindAttribLocation(_,0,t.index0AttributeName):t.hasPositionAttribute===!0&&r.bindAttribLocation(_,0,"position"),r.linkProgram(_);function E(O){if(i.debug.checkShaderErrors){let P=r.getProgramInfoLog(_)||"",B=r.getShaderInfoLog(S)||"",C=r.getShaderInfoLog(M)||"",U=P.trim(),I=B.trim(),D=C.trim(),W=!0,L=!0;if(r.getProgramParameter(_,r.LINK_STATUS)===!1)if(W=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(r,_,S,M);else{let z=km(r,S,"vertex"),j=km(r,M,"fragment");ht("WebGLProgram: Shader Error "+r.getError()+" - VALIDATE_STATUS "+r.getProgramParameter(_,r.VALIDATE_STATUS)+`

Material Name: `+O.name+`
Material Type: `+O.type+`

Program Info Log: `+U+`
`+z+`
`+j)}else U!==""?it("WebGLProgram: Program Info Log:",U):(I===""||D==="")&&(L=!1);L&&(O.diagnostics={runnable:W,programLog:U,vertexShader:{log:I,prefix:m},fragmentShader:{log:D,prefix:d}})}r.deleteShader(S),r.deleteShader(M),x=new ha(r,_),T=Ub(r,_)}let x;this.getUniforms=function(){return x===void 0&&E(this),x};let T;this.getAttributes=function(){return T===void 0&&E(this),T};let A=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return A===!1&&(A=r.getProgramParameter(_,Eb)),A},this.destroy=function(){n.releaseStatesOfProgram(this),r.deleteProgram(_),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=Tb++,this.cacheKey=e,this.usedTimes=1,this.program=_,this.vertexShader=S,this.fragmentShader=M,this}var $b=0,tf=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let n of t)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new nf(e),t.set(e,n)),n}},nf=class{constructor(e){this.id=$b++,this.code=e,this.usedTimes=0}};function Jb(i){return i===Ir||i===uo||i===ho}function Qb(i,e,t,n,r,s){let a=new Ws,o=new tf,c=new Set,l=[],u=new Map,h=n.logarithmicDepthBuffer,f=n.precision,p={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function g(x){return c.add(x),x===0?"uv":`uv${x}`}function _(x,T,A,O,P,B){let C=O.fog,U=P.geometry,I=x.isMeshStandardMaterial||x.isMeshLambertMaterial||x.isMeshPhongMaterial?O.environment:null,D=x.isMeshStandardMaterial||x.isMeshLambertMaterial&&!x.envMap||x.isMeshPhongMaterial&&!x.envMap,W=e.get(x.envMap||I,D),L=W&&W.mapping===so?W.image.height:null,z=p[x.type];x.precision!==null&&(f=n.getMaxPrecision(x.precision),f!==x.precision&&it("WebGLProgram.getParameters:",x.precision,"not supported, using",f,"instead."));let j=U.morphAttributes.position||U.morphAttributes.normal||U.morphAttributes.color,K=j!==void 0?j.length:0,ae=0;U.morphAttributes.position!==void 0&&(ae=1),U.morphAttributes.normal!==void 0&&(ae=2),U.morphAttributes.color!==void 0&&(ae=3);let oe,V,ce,k;if(z){let yt=Hi[z];oe=yt.vertexShader,V=yt.fragmentShader}else{oe=x.vertexShader,V=x.fragmentShader;let yt=o.getVertexShaderStage(x),ze=o.getFragmentShaderStage(x);o.update(x,yt,ze),ce=yt.id,k=ze.id}let Y=i.getRenderTarget(),_e=i.state.buffers.depth.getReversed(),Pe=P.isInstancedMesh===!0,ge=P.isBatchedMesh===!0,ke=!!x.map,ft=!!x.matcap,ve=!!W,Te=!!x.aoMap,Ze=!!x.lightMap,Re=!!x.bumpMap&&x.wireframe===!1,J=!!x.normalMap,ne=!!x.displacementMap,se=!!x.emissiveMap,fe=!!x.metalnessMap,ye=!!x.roughnessMap,H=x.anisotropy>0,et=x.clearcoat>0,Be=x.dispersion>0,N=x.retroreflectivity>0,w=x.iridescence>0,G=x.sheen>0,$=x.transmission>0,re=H&&!!x.anisotropyMap,ue=et&&!!x.clearcoatMap,pe=et&&!!x.clearcoatNormalMap,ie=et&&!!x.clearcoatRoughnessMap,ee=w&&!!x.iridescenceMap,me=w&&!!x.iridescenceThicknessMap,Se=G&&!!x.sheenColorMap,Ee=G&&!!x.sheenRoughnessMap,Ae=!!x.specularMap,Xe=!!x.specularColorMap,je=!!x.specularIntensityMap,st=$&&!!x.transmissionMap,q=$&&!!x.thicknessMap,Ce=!!x.gradientMap,he=!!x.alphaMap,Ie=x.alphaTest>0,Le=!!x.alphaHash,xe=!!x.extensions,Qe=Yn;x.toneMapped&&(Y===null||Y.isXRRenderTarget===!0)&&(Qe=i.toneMapping);let $e={shaderID:z,shaderType:x.type,shaderName:x.name,vertexShader:oe,fragmentShader:V,defines:x.defines,customVertexShaderID:ce,customFragmentShaderID:k,isRawShaderMaterial:x.isRawShaderMaterial===!0,glslVersion:x.glslVersion,precision:f,batching:ge,batchingColor:ge&&P._colorsTexture!==null,instancing:Pe,instancingColor:Pe&&P.instanceColor!==null,instancingMorph:Pe&&P.morphTexture!==null,outputColorSpace:Y===null?i.outputColorSpace:Y.isXRRenderTarget===!0?Y.texture.colorSpace:vt.workingColorSpace,alphaToCoverage:!!x.alphaToCoverage,map:ke,matcap:ft,envMap:ve,envMapMode:ve&&W.mapping,envMapCubeUVHeight:L,aoMap:Te,lightMap:Ze,bumpMap:Re,normalMap:J,displacementMap:ne,emissiveMap:se,normalMapObjectSpace:J&&x.normalMapType===hm,normalMapTangentSpace:J&&x.normalMapType===Rc,packedNormalMap:J&&x.normalMapType===Rc&&Jb(x.normalMap.format),metalnessMap:fe,roughnessMap:ye,anisotropy:H,anisotropyMap:re,clearcoat:et,clearcoatMap:ue,clearcoatNormalMap:pe,clearcoatRoughnessMap:ie,dispersion:Be,retroreflection:N,iridescence:w,iridescenceMap:ee,iridescenceThicknessMap:me,sheen:G,sheenColorMap:Se,sheenRoughnessMap:Ee,specularMap:Ae,specularColorMap:Xe,specularIntensityMap:je,transmission:$,transmissionMap:st,thicknessMap:q,gradientMap:Ce,opaque:x.transparent===!1&&x.blending===ra&&x.alphaToCoverage===!1,alphaMap:he,alphaTest:Ie,alphaHash:Le,combine:x.combine,mapUv:ke&&g(x.map.channel),aoMapUv:Te&&g(x.aoMap.channel),lightMapUv:Ze&&g(x.lightMap.channel),bumpMapUv:Re&&g(x.bumpMap.channel),normalMapUv:J&&g(x.normalMap.channel),displacementMapUv:ne&&g(x.displacementMap.channel),emissiveMapUv:se&&g(x.emissiveMap.channel),metalnessMapUv:fe&&g(x.metalnessMap.channel),roughnessMapUv:ye&&g(x.roughnessMap.channel),anisotropyMapUv:re&&g(x.anisotropyMap.channel),clearcoatMapUv:ue&&g(x.clearcoatMap.channel),clearcoatNormalMapUv:pe&&g(x.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:ie&&g(x.clearcoatRoughnessMap.channel),iridescenceMapUv:ee&&g(x.iridescenceMap.channel),iridescenceThicknessMapUv:me&&g(x.iridescenceThicknessMap.channel),sheenColorMapUv:Se&&g(x.sheenColorMap.channel),sheenRoughnessMapUv:Ee&&g(x.sheenRoughnessMap.channel),specularMapUv:Ae&&g(x.specularMap.channel),specularColorMapUv:Xe&&g(x.specularColorMap.channel),specularIntensityMapUv:je&&g(x.specularIntensityMap.channel),transmissionMapUv:st&&g(x.transmissionMap.channel),thicknessMapUv:q&&g(x.thicknessMap.channel),alphaMapUv:he&&g(x.alphaMap.channel),vertexTangents:!!U.attributes.tangent&&(J||H),vertexNormals:!!U.attributes.normal,vertexColors:x.vertexColors,vertexAlphas:x.vertexColors===!0&&!!U.attributes.color&&U.attributes.color.itemSize===4,pointsUvs:P.isPoints===!0&&!!U.attributes.uv&&(ke||he),fog:!!C,useFog:x.fog===!0,fogExp2:!!C&&C.isFogExp2,flatShading:x.wireframe===!1&&(x.flatShading===!0||U.attributes.normal===void 0&&J===!1&&(x.isMeshLambertMaterial||x.isMeshPhongMaterial||x.isMeshStandardMaterial||x.isMeshPhysicalMaterial)),sizeAttenuation:x.sizeAttenuation===!0,logarithmicDepthBuffer:h,reversedDepthBuffer:_e,skinning:P.isSkinnedMesh===!0,hasPositionAttribute:U.attributes.position!==void 0,morphTargets:U.morphAttributes.position!==void 0,morphNormals:U.morphAttributes.normal!==void 0,morphColors:U.morphAttributes.color!==void 0,morphTargetsCount:K,morphTextureStride:ae,numSunLights:T.sun.length,numDirLights:T.directional.length,numPointLights:T.point.length,numSpotLights:T.spot.length,numSpotLightMaps:T.spotLightMap.length,numRectAreaLights:T.rectArea.length,numHemiLights:T.hemi.length,numSunLightShadows:T.sunShadowMap.length,numDirLightShadows:T.directionalShadowMap.length,numPointLightShadows:T.pointShadowMap.length,numSpotLightShadows:T.spotShadowMap.length,numSpotLightShadowsWithMaps:T.numSpotLightShadowsWithMaps,numLightProbes:T.numLightProbes,numLightProbeGrids:B.length,numClippingPlanes:s.numPlanes,numClipIntersection:s.numIntersection,dithering:x.dithering,shadowMapEnabled:i.shadowMap.enabled&&A.length>0,shadowMapType:i.shadowMap.type,toneMapping:Qe,decodeVideoTexture:ke&&x.map.isVideoTexture===!0&&vt.getTransfer(x.map.colorSpace)===Pt,decodeVideoTextureEmissive:se&&x.emissiveMap.isVideoTexture===!0&&vt.getTransfer(x.emissiveMap.colorSpace)===Pt,premultipliedAlpha:x.premultipliedAlpha,doubleSided:x.side===_n,flipSided:x.side===Un,useDepthPacking:x.depthPacking>=0,depthPacking:x.depthPacking||0,index0AttributeName:x.index0AttributeName,extensionClipCullDistance:xe&&x.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(xe&&x.extensions.multiDraw===!0||ge)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:x.customProgramCacheKey()};return $e.vertexUv1s=c.has(1),$e.vertexUv2s=c.has(2),$e.vertexUv3s=c.has(3),c.clear(),$e}function m(x){let T=[];if(x.shaderID?T.push(x.shaderID):(T.push(x.customVertexShaderID),T.push(x.customFragmentShaderID)),x.defines!==void 0)for(let A in x.defines)T.push(A),T.push(x.defines[A]);return x.isRawShaderMaterial===!1&&(d(T,x),b(T,x),T.push(i.outputColorSpace)),T.push(x.customProgramCacheKey),T.join()}function d(x,T){x.push(T.precision),x.push(T.outputColorSpace),x.push(T.envMapMode),x.push(T.envMapCubeUVHeight),x.push(T.mapUv),x.push(T.alphaMapUv),x.push(T.lightMapUv),x.push(T.aoMapUv),x.push(T.bumpMapUv),x.push(T.normalMapUv),x.push(T.displacementMapUv),x.push(T.emissiveMapUv),x.push(T.metalnessMapUv),x.push(T.roughnessMapUv),x.push(T.anisotropyMapUv),x.push(T.clearcoatMapUv),x.push(T.clearcoatNormalMapUv),x.push(T.clearcoatRoughnessMapUv),x.push(T.iridescenceMapUv),x.push(T.iridescenceThicknessMapUv),x.push(T.sheenColorMapUv),x.push(T.sheenRoughnessMapUv),x.push(T.specularMapUv),x.push(T.specularColorMapUv),x.push(T.specularIntensityMapUv),x.push(T.transmissionMapUv),x.push(T.thicknessMapUv),x.push(T.combine),x.push(T.fogExp2),x.push(T.sizeAttenuation),x.push(T.morphTargetsCount),x.push(T.morphAttributeCount),x.push(T.numSunLights),x.push(T.numDirLights),x.push(T.numPointLights),x.push(T.numSpotLights),x.push(T.numSpotLightMaps),x.push(T.numHemiLights),x.push(T.numRectAreaLights),x.push(T.numSunLightShadows),x.push(T.numDirLightShadows),x.push(T.numPointLightShadows),x.push(T.numSpotLightShadows),x.push(T.numSpotLightShadowsWithMaps),x.push(T.numLightProbes),x.push(T.shadowMapType),x.push(T.toneMapping),x.push(T.numClippingPlanes),x.push(T.numClipIntersection),x.push(T.depthPacking)}function b(x,T){a.disableAll(),T.instancing&&a.enable(0),T.instancingColor&&a.enable(1),T.instancingMorph&&a.enable(2),T.matcap&&a.enable(3),T.envMap&&a.enable(4),T.normalMapObjectSpace&&a.enable(5),T.normalMapTangentSpace&&a.enable(6),T.clearcoat&&a.enable(7),T.iridescence&&a.enable(8),T.alphaTest&&a.enable(9),T.vertexColors&&a.enable(10),T.vertexAlphas&&a.enable(11),T.vertexUv1s&&a.enable(12),T.vertexUv2s&&a.enable(13),T.vertexUv3s&&a.enable(14),T.vertexTangents&&a.enable(15),T.anisotropy&&a.enable(16),T.alphaHash&&a.enable(17),T.batching&&a.enable(18),T.dispersion&&a.enable(19),T.retroreflection&&a.enable(24),T.batchingColor&&a.enable(20),T.gradientMap&&a.enable(21),T.packedNormalMap&&a.enable(22),T.vertexNormals&&a.enable(23),x.push(a.mask),a.disableAll(),T.fog&&a.enable(0),T.useFog&&a.enable(1),T.flatShading&&a.enable(2),T.logarithmicDepthBuffer&&a.enable(3),T.reversedDepthBuffer&&a.enable(4),T.skinning&&a.enable(5),T.morphTargets&&a.enable(6),T.morphNormals&&a.enable(7),T.morphColors&&a.enable(8),T.premultipliedAlpha&&a.enable(9),T.shadowMapEnabled&&a.enable(10),T.doubleSided&&a.enable(11),T.flipSided&&a.enable(12),T.useDepthPacking&&a.enable(13),T.dithering&&a.enable(14),T.transmission&&a.enable(15),T.sheen&&a.enable(16),T.opaque&&a.enable(17),T.pointsUvs&&a.enable(18),T.decodeVideoTexture&&a.enable(19),T.decodeVideoTextureEmissive&&a.enable(20),T.alphaToCoverage&&a.enable(21),T.numLightProbeGrids>0&&a.enable(22),T.hasPositionAttribute&&a.enable(23),x.push(a.mask)}function v(x){let T=p[x.type],A;if(T){let O=Hi[T];A=wm.clone(O.uniforms)}else A=x.uniforms;return A}function y(x,T){let A=u.get(T);return A!==void 0?++A.usedTimes:(A=new Kb(i,T,x,r),l.push(A),u.set(T,A)),A}function S(x){if(--x.usedTimes===0){let T=l.indexOf(x);l[T]=l[l.length-1],l.pop(),u.delete(x.cacheKey),x.destroy()}}function M(x){o.remove(x)}function E(){o.dispose()}return{getParameters:_,getProgramCacheKey:m,getUniforms:v,acquireProgram:y,releaseProgram:S,releaseShaderCache:M,programs:l,dispose:E}}function eM(){let i=new WeakMap;function e(a){return i.has(a)}function t(a){let o=i.get(a);return o===void 0&&(o={},i.set(a,o)),o}function n(a){i.delete(a)}function r(a,o,c){i.get(a)[o]=c}function s(){i=new WeakMap}return{has:e,get:t,remove:n,update:r,dispose:s}}function tM(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.material.id!==e.material.id?i.material.id-e.material.id:i.materialVariant!==e.materialVariant?i.materialVariant-e.materialVariant:i.z!==e.z?i.z-e.z:i.id-e.id}function Wm(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.z!==e.z?e.z-i.z:i.id-e.id}function Xm(){let i=[],e=0,t=[],n=[],r=[];function s(){e=0,t.length=0,n.length=0,r.length=0}function a(f){let p=0;return f.isInstancedMesh&&(p+=2),f.isSkinnedMesh&&(p+=1),p}function o(f,p,g,_,m,d){let b=i[e];return b===void 0?(b={id:f.id,object:f,geometry:p,material:g,materialVariant:a(f),groupOrder:_,renderOrder:f.renderOrder,z:m,group:d},i[e]=b):(b.id=f.id,b.object=f,b.geometry=p,b.material=g,b.materialVariant=a(f),b.groupOrder=_,b.renderOrder=f.renderOrder,b.z=m,b.group=d),e++,b}function c(f,p,g,_,m,d,b){b.reversedDepth===!0&&(m=-m);let v=o(f,p,g,_,m,d);g.transmission>0?n.push(v):g.transparent===!0?r.push(v):t.push(v)}function l(f,p,g,_,m,d){let b=o(f,p,g,_,m,d);g.transmission>0?n.unshift(b):g.transparent===!0?r.unshift(b):t.unshift(b)}function u(f,p){t.length>1&&t.sort(f||tM),n.length>1&&n.sort(p||Wm),r.length>1&&r.sort(p||Wm)}function h(){for(let f=e,p=i.length;f<p;f++){let g=i[f];if(g.id===null)break;g.id=null,g.object=null,g.geometry=null,g.material=null,g.group=null}}return{opaque:t,transmissive:n,transparent:r,init:s,push:c,unshift:l,finish:h,sort:u}}function nM(){let i=new WeakMap;function e(n,r){let s=i.get(n),a;return s===void 0?(a=new Xm,i.set(n,[a])):r>=s.length?(a=new Xm,s.push(a)):a=s[r],a}function t(){i=new WeakMap}return{get:e,dispose:t}}function iM(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new F,color:new tt};break;case"SpotLight":t={position:new F,direction:new F,color:new tt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new F,color:new tt,distance:0,decay:0};break;case"HemisphereLight":t={direction:new F,skyColor:new tt,groundColor:new tt};break;case"RectAreaLight":t={color:new tt,position:new F,halfWidth:new F,halfHeight:new F};break}return i[e.id]=t,t}}}function rM(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new ct};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new ct};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new ct,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[e.id]=t,t}}}var sM=0;function aM(i,e){return(e.castShadow?2:0)-(i.castShadow?2:0)+(e.map?1:0)-(i.map?1:0)}function oM(i){let e=new iM,t=rM(),n={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let l=0;l<9;l++)n.probe.push(new F);let r=new F,s=new Ke,a=new Ke;function o(l){let u=0,h=0,f=0;for(let P=0;P<9;P++)n.probe[P].set(0,0,0);let p=0,g=0,_=0,m=0,d=0,b=0,v=0,y=0,S=0,M=0,E=0,x=0,T=0,A=0;l.sort(aM);for(let P=0,B=l.length;P<B;P++){let C=l[P],U=C.color,I=C.intensity,D=C.distance,W=null;if(C.shadow&&C.shadow.map&&(C.shadow.map.texture.format===Ir?W=C.shadow.map.texture:W=C.shadow.map.depthTexture||C.shadow.map.texture),C.isAmbientLight)u+=U.r*I,h+=U.g*I,f+=U.b*I;else if(C.isLightProbe){for(let L=0;L<9;L++)n.probe[L].addScaledVector(C.sh.coefficients[L],I);A++}else if(C.isSunLight){let L=e.get(C);if(L.color.copy(C.color).multiplyScalar(C.intensity),C.castShadow){let z=C.shadow,j=t.get(C);j.shadowIntensity=z.intensity,j.shadowBias=z.bias,j.shadowNormalBias=z.normalBias,j.shadowRadius=z.radius,j.shadowMapSize.copy(z.mapSize).multiply(z.getFrameExtents()),n.sunShadow[g]=j,n.sunShadowMap[g]=W;let K=z.getViewportCount();for(let ae=0;ae<K;ae++)n.sunShadowMatrix[_+ae]=z.getMatrix(ae),n.sunShadowCascade[_+ae]=z._cascadeData[ae];_+=K,g++}n.sun[p]=L,p++}else if(C.isDirectionalLight){let L=e.get(C);if(L.color.copy(C.color).multiplyScalar(C.intensity),C.castShadow){let z=C.shadow,j=t.get(C);j.shadowIntensity=z.intensity,j.shadowBias=z.bias,j.shadowNormalBias=z.normalBias,j.shadowRadius=z.radius,j.shadowMapSize=z.mapSize,n.directionalShadow[m]=j,n.directionalShadowMap[m]=W,n.directionalShadowMatrix[m]=C.shadow.matrix,S++}n.directional[m]=L,m++}else if(C.isSpotLight){let L=e.get(C);L.position.setFromMatrixPosition(C.matrixWorld),L.color.copy(U).multiplyScalar(I),L.distance=D,L.coneCos=Math.cos(C.angle),L.penumbraCos=Math.cos(C.angle*(1-C.penumbra)),L.decay=C.decay,n.spot[b]=L;let z=C.shadow;if(C.map&&(n.spotLightMap[x]=C.map,x++,z.updateMatrices(C),C.castShadow&&T++),n.spotLightMatrix[b]=z.matrix,C.castShadow){let j=t.get(C);j.shadowIntensity=z.intensity,j.shadowBias=z.bias,j.shadowNormalBias=z.normalBias,j.shadowRadius=z.radius,j.shadowMapSize=z.mapSize,n.spotShadow[b]=j,n.spotShadowMap[b]=W,E++}b++}else if(C.isRectAreaLight){let L=e.get(C);L.color.copy(U).multiplyScalar(I),L.halfWidth.set(C.width*.5,0,0),L.halfHeight.set(0,C.height*.5,0),n.rectArea[v]=L,v++}else if(C.isPointLight){let L=e.get(C);if(L.color.copy(C.color).multiplyScalar(C.intensity),L.distance=C.distance,L.decay=C.decay,C.castShadow){let z=C.shadow,j=t.get(C);j.shadowIntensity=z.intensity,j.shadowBias=z.bias,j.shadowNormalBias=z.normalBias,j.shadowRadius=z.radius,j.shadowMapSize=z.mapSize,j.shadowCameraNear=z.camera.near,j.shadowCameraFar=z.camera.far,n.pointShadow[d]=j,n.pointShadowMap[d]=W,n.pointShadowMatrix[d]=C.shadow.matrix,M++}n.point[d]=L,d++}else if(C.isHemisphereLight){let L=e.get(C);L.skyColor.copy(C.color).multiplyScalar(I),L.groundColor.copy(C.groundColor).multiplyScalar(I),n.hemi[y]=L,y++}}v>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=Oe.LTC_FLOAT_1,n.rectAreaLTC2=Oe.LTC_FLOAT_2):(n.rectAreaLTC1=Oe.LTC_HALF_1,n.rectAreaLTC2=Oe.LTC_HALF_2)),n.ambient[0]=u,n.ambient[1]=h,n.ambient[2]=f;let O=n.hash;(O.sunLength!==p||O.directionalLength!==m||O.pointLength!==d||O.spotLength!==b||O.rectAreaLength!==v||O.hemiLength!==y||O.numSunShadows!==g||O.numDirectionalShadows!==S||O.numPointShadows!==M||O.numSpotShadows!==E||O.numSpotMaps!==x||O.numLightProbes!==A)&&(n.sun.length=p,n.directional.length=m,n.spot.length=b,n.rectArea.length=v,n.point.length=d,n.hemi.length=y,n.sunShadow.length=g,n.sunShadowMap.length=g,n.sunShadowMatrix.length=_,n.sunShadowCascade.length=_,n.directionalShadow.length=S,n.directionalShadowMap.length=S,n.directionalShadowMatrix.length=S,n.pointShadow.length=M,n.pointShadowMap.length=M,n.pointShadowMatrix.length=M,n.spotShadow.length=E,n.spotShadowMap.length=E,n.spotLightMatrix.length=E+x-T,n.spotLightMap.length=x,n.numSpotLightShadowsWithMaps=T,n.numLightProbes=A,O.sunLength=p,O.directionalLength=m,O.pointLength=d,O.spotLength=b,O.rectAreaLength=v,O.hemiLength=y,O.numSunShadows=g,O.numDirectionalShadows=S,O.numPointShadows=M,O.numSpotShadows=E,O.numSpotMaps=x,O.numLightProbes=A,n.version=sM++)}function c(l,u){let h=0,f=0,p=0,g=0,_=0,m=0,d=u.matrixWorldInverse;for(let b=0,v=l.length;b<v;b++){let y=l[b];if(y.isSunLight){let S=n.sun[h];S.direction.setFromMatrixPosition(y.matrixWorld),S.direction.transformDirection(d),h++}else if(y.isDirectionalLight){let S=n.directional[f];S.direction.setFromMatrixPosition(y.matrixWorld),r.setFromMatrixPosition(y.target.matrixWorld),S.direction.sub(r),S.direction.transformDirection(d),f++}else if(y.isSpotLight){let S=n.spot[g];S.position.setFromMatrixPosition(y.matrixWorld),S.position.applyMatrix4(d),S.direction.setFromMatrixPosition(y.matrixWorld),r.setFromMatrixPosition(y.target.matrixWorld),S.direction.sub(r),S.direction.transformDirection(d),g++}else if(y.isRectAreaLight){let S=n.rectArea[_];S.position.setFromMatrixPosition(y.matrixWorld),S.position.applyMatrix4(d),a.identity(),s.copy(y.matrixWorld),s.premultiply(d),a.extractRotation(s),S.halfWidth.set(y.width*.5,0,0),S.halfHeight.set(0,y.height*.5,0),S.halfWidth.applyMatrix4(a),S.halfHeight.applyMatrix4(a),_++}else if(y.isPointLight){let S=n.point[p];S.position.setFromMatrixPosition(y.matrixWorld),S.position.applyMatrix4(d),p++}else if(y.isHemisphereLight){let S=n.hemi[m];S.direction.setFromMatrixPosition(y.matrixWorld),S.direction.transformDirection(d),m++}}}return{setup:o,setupView:c,state:n}}function qm(i){let e=new oM(i),t=[],n=[],r=[];function s(f){h.camera=f,t.length=0,n.length=0,r.length=0}function a(f){t.push(f)}function o(f){n.push(f)}function c(f){r.push(f)}function l(){e.setup(t)}function u(f){e.setupView(t,f)}let h={lightsArray:t,shadowsArray:n,lightProbeGridArray:r,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:s,state:h,setupLights:l,setupLightsView:u,pushLight:a,pushShadow:o,pushLightProbeGrid:c}}function lM(i){let e=new WeakMap;function t(r,s=0){let a=e.get(r),o;return a===void 0?(o=new qm(i),e.set(r,[o])):s>=a.length?(o=new qm(i),a.push(o)):o=a[s],o}function n(){e=new WeakMap}return{get:t,dispose:n}}var cM=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,uM=`uniform sampler2D shadow_pass;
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
}`,hM=[new F(1,0,0),new F(-1,0,0),new F(0,1,0),new F(0,-1,0),new F(0,0,1),new F(0,0,-1)],fM=[new F(0,-1,0),new F(0,-1,0),new F(0,0,1),new F(0,0,-1),new F(0,-1,0),new F(0,-1,0)],Ym=new Ke,mo=new F,jh=new F;function dM(i,e,t){let n=new Ks,r=new ct,s=new ct,a=new Ut,o=new Cl,c=new Il,l={},u=t.maxTextureSize,h={[Hn]:Un,[Un]:Hn,[_n]:_n},f=new yn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new ct},radius:{value:4}},vertexShader:cM,fragmentShader:uM}),p=f.clone();p.defines.HORIZONTAL_PASS=1;let g=new dn;g.setAttribute("position",new Zt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let _=new Vt(g,f),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=io;let d=this.type;this.render=function(M,E,x){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||M.length===0)return;this.type===Hl&&(it("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=io);let T=i.getRenderTarget(),A=i.getActiveCubeFace(),O=i.getActiveMipmapLevel(),P=i.state;P.setBlending(ki),P.buffers.depth.getReversed()===!0?P.buffers.color.setClear(0,0,0,0):P.buffers.color.setClear(1,1,1,1),P.buffers.depth.setTest(!0),P.setScissorTest(!1);let B=d!==this.type;B&&E.traverse(function(C){C.material&&(Array.isArray(C.material)?C.material.forEach(U=>U.needsUpdate=!0):C.material.needsUpdate=!0)});for(let C=0,U=M.length;C<U;C++){let I=M[C],D=I.shadow;if(D===void 0){it("WebGLShadowMap:",I,"has no shadow.");continue}if(D.autoUpdate===!1&&D.needsUpdate===!1)continue;r.copy(D.mapSize);let W=D.getFrameExtents();r.multiply(W),s.copy(D.mapSize),(r.x>u||r.y>u)&&(r.x>u&&(s.x=Math.floor(u/W.x),r.x=s.x*W.x,D.mapSize.x=s.x),r.y>u&&(s.y=Math.floor(u/W.y),r.y=s.y*W.y,D.mapSize.y=s.y));let L=i.state.buffers.depth.getReversed();if(D.camera._reversedDepth=L,D.map===null||B===!0){if(D.map!==null&&(D.map.depthTexture!==null&&(D.map.depthTexture.dispose(),D.map.depthTexture=null),D.map.dispose()),this.type===ia){if(I.isPointLight){it("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}D.map=new fn(r.x,r.y,{format:Ir,type:jn,minFilter:Ht,magFilter:Ht,generateMipmaps:!1}),D.map.texture.name=I.name+".shadowMap",D.map.depthTexture=new Ar(r.x,r.y,Zn),D.map.depthTexture.name=I.name+".shadowMapDepth",D.map.depthTexture.format=Li,D.map.depthTexture.compareFunction=null,D.map.depthTexture.minFilter=Qt,D.map.depthTexture.magFilter=Qt}else I.isPointLight?(D.map=new Nc(r.x),D.map.depthTexture=new Al(r.x,Mi)):(D.map=new fn(r.x,r.y),D.map.depthTexture=new Ar(r.x,r.y,Mi)),D.map.depthTexture.name=I.name+".shadowMap",D.map.depthTexture.format=Li,this.type===io?(D.map.depthTexture.compareFunction=L?Ic:Cc,D.map.depthTexture.minFilter=Ht,D.map.depthTexture.magFilter=Ht):(D.map.depthTexture.compareFunction=null,D.map.depthTexture.minFilter=Qt,D.map.depthTexture.magFilter=Qt);D.camera.updateProjectionMatrix()}D.map.isWebGLCubeRenderTarget!==!0&&(D.map.width!==r.x||D.map.height!==r.y)&&D.map.setSize(r.x,r.y);let z=D.map.isWebGLCubeRenderTarget?6:D.getViewportCount();I.isPointLight!==!0&&D.updateMatrices(I,x);for(let j=0;j<z;j++){let K=D.getCamera(j);if(I.isPointLight){let ae=D.camera,oe=D.matrix,V=I.distance||ae.far;V!==ae.far&&(ae.far=V,ae.updateProjectionMatrix()),mo.setFromMatrixPosition(I.matrixWorld),ae.position.copy(mo),jh.copy(ae.position),jh.add(hM[j]),ae.up.copy(fM[j]),ae.lookAt(jh),ae.updateMatrixWorld(),oe.makeTranslation(-mo.x,-mo.y,-mo.z),Ym.multiplyMatrices(ae.projectionMatrix,ae.matrixWorldInverse),D._frustum.setFromProjectionMatrix(Ym,ae.coordinateSystem,ae.reversedDepth)}if(D.map.isWebGLCubeRenderTarget)i.setRenderTarget(D.map,j),i.clear();else{j===0&&(i.setRenderTarget(D.map),i.clear());let ae=D.getViewport(j);a.set(s.x*ae.x,s.y*ae.y,s.x*ae.z,s.y*ae.w),P.viewport(a)}n=D.getFrustum(j),y(E,x,K,I,this.type)}D.isPointLightShadow!==!0&&this.type===ia&&b(D,x),D.needsUpdate=!1}d=this.type,m.needsUpdate=!1,i.setRenderTarget(T,A,O)};function b(M,E){let x=e.update(_);f.defines.VSM_SAMPLES!==M.blurSamples&&(f.defines.VSM_SAMPLES=M.blurSamples,p.defines.VSM_SAMPLES=M.blurSamples,f.needsUpdate=!0,p.needsUpdate=!0),M.mapPass===null?M.mapPass=new fn(r.x,r.y,{format:Ir,type:jn}):(M.mapPass.width!==M.map.width||M.mapPass.height!==M.map.height)&&M.mapPass.setSize(M.map.width,M.map.height),f.uniforms.shadow_pass.value=M.map.depthTexture,f.uniforms.resolution.value.set(M.map.width,M.map.height),f.uniforms.radius.value=M.radius,i.setRenderTarget(M.mapPass),i.clear(),i.renderBufferDirect(E,null,x,f,_,null),p.uniforms.shadow_pass.value=M.mapPass.texture,p.uniforms.resolution.value.set(M.map.width,M.map.height),p.uniforms.radius.value=M.radius,i.setRenderTarget(M.map),i.clear(),i.renderBufferDirect(E,null,x,p,_,null)}function v(M,E,x,T){let A=null,O=x.isPointLight===!0?M.customDistanceMaterial:M.customDepthMaterial;if(O!==void 0)A=O;else if(A=x.isPointLight===!0?c:o,i.localClippingEnabled&&E.clipShadows===!0&&Array.isArray(E.clippingPlanes)&&E.clippingPlanes.length!==0||E.displacementMap&&E.displacementScale!==0||E.alphaMap&&E.alphaTest>0||E.map&&E.alphaTest>0||E.alphaToCoverage===!0){let P=A.uuid,B=E.uuid,C=l[P];C===void 0&&(C={},l[P]=C);let U=C[B];U===void 0&&(U=A.clone(),C[B]=U,E.addEventListener("dispose",S)),A=U}if(A.visible=E.visible,A.wireframe=E.wireframe,T===ia?A.side=E.shadowSide!==null?E.shadowSide:E.side:A.side=E.shadowSide!==null?E.shadowSide:h[E.side],A.alphaMap=E.alphaMap,A.alphaTest=E.alphaToCoverage===!0?.5:E.alphaTest,A.map=E.map,A.clipShadows=E.clipShadows,A.clippingPlanes=E.clippingPlanes,A.clipIntersection=E.clipIntersection,A.displacementMap=E.displacementMap,A.displacementScale=E.displacementScale,A.displacementBias=E.displacementBias,A.wireframeLinewidth=E.wireframeLinewidth,A.linewidth=E.linewidth,x.isPointLight===!0&&A.isMeshDistanceMaterial===!0){let P=i.properties.get(A);P.light=x}return A}function y(M,E,x,T,A){if(M.visible===!1)return;if(M.layers.test(E.layers)&&(M.isMesh||M.isLine||M.isPoints)&&(M.castShadow||M.receiveShadow&&A===ia)&&(!M.frustumCulled||M.intersectsFrustum(n))){M.modelViewMatrix.multiplyMatrices(x.matrixWorldInverse,M.matrixWorld);let B=e.update(M),C=M.material;if(Array.isArray(C)){let U=B.groups;for(let I=0,D=U.length;I<D;I++){let W=U[I],L=C[W.materialIndex];if(L&&L.visible){let z=v(M,L,T,A);M.onBeforeShadow(i,M,E,x,B,z,W),i.renderBufferDirect(x,null,B,z,M,W),M.onAfterShadow(i,M,E,x,B,z,W)}}}else if(C.visible){let U=v(M,C,T,A);M.onBeforeShadow(i,M,E,x,B,U,null),i.renderBufferDirect(x,null,B,U,M,null),M.onAfterShadow(i,M,E,x,B,U,null)}}let P=M.children;for(let B=0,C=P.length;B<C;B++)y(P[B],E,x,T,A)}function S(M){M.target.removeEventListener("dispose",S);for(let x in l){let T=l[x],A=M.target.uuid;A in T&&(T[A].dispose(),delete T[A])}}}function pM(i,e){function t(){let q=!1,Ce=new Ut,he=null,Ie=new Ut(0,0,0,0);return{setMask:function(Le){he!==Le&&!q&&(i.colorMask(Le,Le,Le,Le),he=Le)},setLocked:function(Le){q=Le},setClear:function(Le,xe,Qe,$e,yt){yt===!0&&(Le*=$e,xe*=$e,Qe*=$e),Ce.set(Le,xe,Qe,$e),Ie.equals(Ce)===!1&&(i.clearColor(Le,xe,Qe,$e),Ie.copy(Ce))},reset:function(){q=!1,he=null,Ie.set(-1,0,0,0)}}}function n(){let q=!1,Ce=!1,he=null,Ie=null,Le=null;return{setReversed:function(xe){if(Ce!==xe){let Qe=e.get("EXT_clip_control");xe?Qe.clipControlEXT(Qe.LOWER_LEFT_EXT,Qe.ZERO_TO_ONE_EXT):Qe.clipControlEXT(Qe.LOWER_LEFT_EXT,Qe.NEGATIVE_ONE_TO_ONE_EXT),Ce=xe;let $e=Le;Le=null,this.setClear($e)}},getReversed:function(){return Ce},setTest:function(xe){xe?Y(i.DEPTH_TEST):_e(i.DEPTH_TEST)},setMask:function(xe){he!==xe&&!q&&(i.depthMask(xe),he=xe)},setFunc:function(xe){if(Ce&&(xe=Mm[xe]),Ie!==xe){switch(xe){case ml:i.depthFunc(i.NEVER);break;case gl:i.depthFunc(i.ALWAYS);break;case xl:i.depthFunc(i.LESS);break;case Bs:i.depthFunc(i.LEQUAL);break;case yl:i.depthFunc(i.EQUAL);break;case _l:i.depthFunc(i.GEQUAL);break;case vl:i.depthFunc(i.GREATER);break;case bl:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}Ie=xe}},setLocked:function(xe){q=xe},setClear:function(xe){Le!==xe&&(Le=xe,Ce&&(xe=1-xe),i.clearDepth(xe))},reset:function(){q=!1,he=null,Ie=null,Le=null,Ce=!1}}}function r(){let q=!1,Ce=null,he=null,Ie=null,Le=null,xe=null,Qe=null,$e=null,yt=null;return{setTest:function(ze){q||(ze?Y(i.STENCIL_TEST):_e(i.STENCIL_TEST))},setMask:function(ze){Ce!==ze&&!q&&(i.stencilMask(ze),Ce=ze)},setFunc:function(ze,we,ut){(he!==ze||Ie!==we||Le!==ut)&&(i.stencilFunc(ze,we,ut),he=ze,Ie=we,Le=ut)},setOp:function(ze,we,ut){(xe!==ze||Qe!==we||$e!==ut)&&(i.stencilOp(ze,we,ut),xe=ze,Qe=we,$e=ut)},setLocked:function(ze){q=ze},setClear:function(ze){yt!==ze&&(i.clearStencil(ze),yt=ze)},reset:function(){q=!1,Ce=null,he=null,Ie=null,Le=null,xe=null,Qe=null,$e=null,yt=null}}}let s=new t,a=new n,o=new r,c=new WeakMap,l=new WeakMap,u={},h={},f={},p=new WeakMap,g=[],_=null,m=!1,d=null,b=null,v=null,y=null,S=null,M=null,E=null,x=new tt(0,0,0),T=0,A=!1,O=null,P=null,B=null,C=null,U=null,I=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS),D=!1,W=0,L=i.getParameter(i.VERSION);L.indexOf("WebGL")!==-1?(W=parseFloat(/^WebGL (\d)/.exec(L)[1]),D=W>=1):L.indexOf("OpenGL ES")!==-1&&(W=parseFloat(/^OpenGL ES (\d)/.exec(L)[1]),D=W>=2);let z=null,j={},K=i.getParameter(i.SCISSOR_BOX),ae=i.getParameter(i.VIEWPORT),oe=new Ut().fromArray(K),V=new Ut().fromArray(ae);function ce(q,Ce,he,Ie){let Le=new Uint8Array(4),xe=i.createTexture();i.bindTexture(q,xe),i.texParameteri(q,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(q,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let Qe=0;Qe<he;Qe++)q===i.TEXTURE_3D||q===i.TEXTURE_2D_ARRAY?i.texImage3D(Ce,0,i.RGBA,1,1,Ie,0,i.RGBA,i.UNSIGNED_BYTE,Le):i.texImage2D(Ce+Qe,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,Le);return xe}let k={};k[i.TEXTURE_2D]=ce(i.TEXTURE_2D,i.TEXTURE_2D,1),k[i.TEXTURE_CUBE_MAP]=ce(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),k[i.TEXTURE_2D_ARRAY]=ce(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),k[i.TEXTURE_3D]=ce(i.TEXTURE_3D,i.TEXTURE_3D,1,1),s.setClear(0,0,0,1),a.setClear(1),o.setClear(0),Y(i.DEPTH_TEST),a.setFunc(Bs),Re(!1),J(uh),Y(i.CULL_FACE),Te(ki);function Y(q){u[q]!==!0&&(i.enable(q),u[q]=!0)}function _e(q){u[q]!==!1&&(i.disable(q),u[q]=!1)}function Pe(q,Ce){return f[q]!==Ce?(i.bindFramebuffer(q,Ce),f[q]=Ce,q===i.DRAW_FRAMEBUFFER&&(f[i.FRAMEBUFFER]=Ce),q===i.FRAMEBUFFER&&(f[i.DRAW_FRAMEBUFFER]=Ce),!0):!1}function ge(q,Ce){let he=g,Ie=!1;if(q){he=p.get(Ce),he===void 0&&(he=[],p.set(Ce,he));let Le=q.textures;if(he.length!==Le.length||he[0]!==i.COLOR_ATTACHMENT0){for(let xe=0,Qe=Le.length;xe<Qe;xe++)he[xe]=i.COLOR_ATTACHMENT0+xe;he.length=Le.length,Ie=!0}}else he[0]!==i.BACK&&(he[0]=i.BACK,Ie=!0);Ie&&i.drawBuffers(he)}function ke(q){return _!==q?(i.useProgram(q),_=q,!0):!1}let ft={[Kr]:i.FUNC_ADD,[Gp]:i.FUNC_SUBTRACT,[Wp]:i.FUNC_REVERSE_SUBTRACT};ft[Xp]=i.MIN,ft[qp]=i.MAX;let ve={[Yp]:i.ZERO,[Zp]:i.ONE,[jp]:i.SRC_COLOR,[ph]:i.SRC_ALPHA,[tm]:i.SRC_ALPHA_SATURATE,[Qp]:i.DST_COLOR,[$p]:i.DST_ALPHA,[Kp]:i.ONE_MINUS_SRC_COLOR,[mh]:i.ONE_MINUS_SRC_ALPHA,[em]:i.ONE_MINUS_DST_COLOR,[Jp]:i.ONE_MINUS_DST_ALPHA,[nm]:i.CONSTANT_COLOR,[im]:i.ONE_MINUS_CONSTANT_COLOR,[rm]:i.CONSTANT_ALPHA,[sm]:i.ONE_MINUS_CONSTANT_ALPHA};function Te(q,Ce,he,Ie,Le,xe,Qe,$e,yt,ze){if(q===ki){m===!0&&(_e(i.BLEND),m=!1);return}if(m===!1&&(Y(i.BLEND),m=!0),q!==Vp){if(q!==d||ze!==A){if((b!==Kr||S!==Kr)&&(i.blendEquation(i.FUNC_ADD),b=Kr,S=Kr),ze)switch(q){case ra:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case hh:i.blendFunc(i.ONE,i.ONE);break;case fh:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case dh:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:ht("WebGLState: Invalid blending: ",q);break}else switch(q){case ra:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case hh:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case fh:ht("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case dh:ht("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:ht("WebGLState: Invalid blending: ",q);break}v=null,y=null,M=null,E=null,x.set(0,0,0),T=0,d=q,A=ze}return}Le=Le||Ce,xe=xe||he,Qe=Qe||Ie,(Ce!==b||Le!==S)&&(i.blendEquationSeparate(ft[Ce],ft[Le]),b=Ce,S=Le),(he!==v||Ie!==y||xe!==M||Qe!==E)&&(i.blendFuncSeparate(ve[he],ve[Ie],ve[xe],ve[Qe]),v=he,y=Ie,M=xe,E=Qe),($e.equals(x)===!1||yt!==T)&&(i.blendColor($e.r,$e.g,$e.b,yt),x.copy($e),T=yt),d=q,A=!1}function Ze(q,Ce){q.side===_n?_e(i.CULL_FACE):Y(i.CULL_FACE);let he=q.side===Un;Ce&&(he=!he),Re(he),q.blending===ra&&q.transparent===!1?Te(ki):Te(q.blending,q.blendEquation,q.blendSrc,q.blendDst,q.blendEquationAlpha,q.blendSrcAlpha,q.blendDstAlpha,q.blendColor,q.blendAlpha,q.premultipliedAlpha),a.setFunc(q.depthFunc),a.setTest(q.depthTest),a.setMask(q.depthWrite),s.setMask(q.colorWrite);let Ie=q.stencilWrite;o.setTest(Ie),Ie&&(o.setMask(q.stencilWriteMask),o.setFunc(q.stencilFunc,q.stencilRef,q.stencilFuncMask),o.setOp(q.stencilFail,q.stencilZFail,q.stencilZPass)),se(q.polygonOffset,q.polygonOffsetFactor,q.polygonOffsetUnits),q.alphaToCoverage===!0?Y(i.SAMPLE_ALPHA_TO_COVERAGE):_e(i.SAMPLE_ALPHA_TO_COVERAGE)}function Re(q){O!==q&&(q?i.frontFace(i.CW):i.frontFace(i.CCW),O=q)}function J(q){q!==zp?(Y(i.CULL_FACE),q!==P&&(q===uh?i.cullFace(i.BACK):q===Hp?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):_e(i.CULL_FACE),P=q}function ne(q){q!==B&&(D&&i.lineWidth(q),B=q)}function se(q,Ce,he){q?(Y(i.POLYGON_OFFSET_FILL),(C!==Ce||U!==he)&&(C=Ce,U=he,a.getReversed()&&(Ce=-Ce),i.polygonOffset(Ce,he))):_e(i.POLYGON_OFFSET_FILL)}function fe(q){q?Y(i.SCISSOR_TEST):_e(i.SCISSOR_TEST)}function ye(q){q===void 0&&(q=i.TEXTURE0+I-1),z!==q&&(i.activeTexture(q),z=q)}function H(q,Ce,he){he===void 0&&(z===null?he=i.TEXTURE0+I-1:he=z);let Ie=j[he];Ie===void 0&&(Ie={type:void 0,texture:void 0},j[he]=Ie),(Ie.type!==q||Ie.texture!==Ce)&&(z!==he&&(i.activeTexture(he),z=he),i.bindTexture(q,Ce||k[q]),Ie.type=q,Ie.texture=Ce)}function et(){let q=j[z];q!==void 0&&q.type!==void 0&&(i.bindTexture(q.type,null),q.type=void 0,q.texture=void 0)}function Be(){try{i.compressedTexImage2D(...arguments)}catch(q){ht("WebGLState:",q)}}function N(){try{i.compressedTexImage3D(...arguments)}catch(q){ht("WebGLState:",q)}}function w(){try{i.texSubImage2D(...arguments)}catch(q){ht("WebGLState:",q)}}function G(){try{i.texSubImage3D(...arguments)}catch(q){ht("WebGLState:",q)}}function $(){try{i.compressedTexSubImage2D(...arguments)}catch(q){ht("WebGLState:",q)}}function re(){try{i.compressedTexSubImage3D(...arguments)}catch(q){ht("WebGLState:",q)}}function ue(){try{i.texStorage2D(...arguments)}catch(q){ht("WebGLState:",q)}}function pe(){try{i.texStorage3D(...arguments)}catch(q){ht("WebGLState:",q)}}function ie(){try{i.texImage2D(...arguments)}catch(q){ht("WebGLState:",q)}}function ee(){try{i.texImage3D(...arguments)}catch(q){ht("WebGLState:",q)}}function me(q){return h[q]!==void 0?h[q]:i.getParameter(q)}function Se(q,Ce){h[q]!==Ce&&(i.pixelStorei(q,Ce),h[q]=Ce)}function Ee(q){oe.equals(q)===!1&&(i.scissor(q.x,q.y,q.z,q.w),oe.copy(q))}function Ae(q){V.equals(q)===!1&&(i.viewport(q.x,q.y,q.z,q.w),V.copy(q))}function Xe(q,Ce){let he=l.get(Ce);he===void 0&&(he=new WeakMap,l.set(Ce,he));let Ie=he.get(q);Ie===void 0&&(Ie=i.getUniformBlockIndex(Ce,q.name),he.set(q,Ie))}function je(q,Ce){let Ie=l.get(Ce).get(q);c.get(Ce)!==Ie&&(i.uniformBlockBinding(Ce,Ie,q.__bindingPointIndex),c.set(Ce,Ie))}function st(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),a.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),i.pixelStorei(i.PACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,!1),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,i.BROWSER_DEFAULT_WEBGL),i.pixelStorei(i.PACK_ROW_LENGTH,0),i.pixelStorei(i.PACK_SKIP_PIXELS,0),i.pixelStorei(i.PACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_ROW_LENGTH,0),i.pixelStorei(i.UNPACK_IMAGE_HEIGHT,0),i.pixelStorei(i.UNPACK_SKIP_PIXELS,0),i.pixelStorei(i.UNPACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_SKIP_IMAGES,0),u={},h={},z=null,j={},f={},p=new WeakMap,g=[],_=null,m=!1,d=null,b=null,v=null,y=null,S=null,M=null,E=null,x=new tt(0,0,0),T=0,A=!1,O=null,P=null,B=null,C=null,U=null,oe.set(0,0,i.canvas.width,i.canvas.height),V.set(0,0,i.canvas.width,i.canvas.height),s.reset(),a.reset(),o.reset()}return{buffers:{color:s,depth:a,stencil:o},enable:Y,disable:_e,bindFramebuffer:Pe,drawBuffers:ge,useProgram:ke,setBlending:Te,setMaterial:Ze,setFlipSided:Re,setCullFace:J,setLineWidth:ne,setPolygonOffset:se,setScissorTest:fe,activeTexture:ye,bindTexture:H,unbindTexture:et,compressedTexImage2D:Be,compressedTexImage3D:N,texImage2D:ie,texImage3D:ee,pixelStorei:Se,getParameter:me,updateUBOMapping:Xe,uniformBlockBinding:je,texStorage2D:ue,texStorage3D:pe,texSubImage2D:w,texSubImage3D:G,compressedTexSubImage2D:$,compressedTexSubImage3D:re,scissor:Ee,viewport:Ae,reset:st}}function mM(i,e,t,n,r,s,a){let o=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),l=new ct,u=new WeakMap,h=new Set,f,p=new WeakMap,g=!1;try{g=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function _(N,w){return g?new OffscreenCanvas(N,w):Hs("canvas")}function m(N,w,G){let $=1,re=Be(N);if((re.width>G||re.height>G)&&($=G/Math.max(re.width,re.height)),$<1)if(typeof HTMLImageElement<"u"&&N instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&N instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&N instanceof ImageBitmap||typeof VideoFrame<"u"&&N instanceof VideoFrame){let ue=Math.floor($*re.width),pe=Math.floor($*re.height);f===void 0&&(f=_(ue,pe));let ie=w?_(ue,pe):f;return ie.width=ue,ie.height=pe,ie.getContext("2d").drawImage(N,0,0,ue,pe),it("WebGLRenderer: Texture has been resized from ("+re.width+"x"+re.height+") to ("+ue+"x"+pe+")."),ie}else return"data"in N&&it("WebGLRenderer: Image in DataTexture is too big ("+re.width+"x"+re.height+")."),N;return N}function d(N){return N.generateMipmaps}function b(N){i.generateMipmap(N)}function v(N){return N.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:N.isWebGL3DRenderTarget?i.TEXTURE_3D:N.isWebGLArrayRenderTarget||N.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function y(N,w,G,$,re,ue=!1){if(N!==null){if(i[N]!==void 0)return i[N];it("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+N+"'")}let pe;$&&(pe=e.get("EXT_texture_norm16"),pe||it("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let ie=w;if(w===i.RED&&(G===i.FLOAT&&(ie=i.R32F),G===i.HALF_FLOAT&&(ie=i.R16F),G===i.UNSIGNED_BYTE&&(ie=i.R8),G===i.UNSIGNED_SHORT&&pe&&(ie=pe.R16_EXT),G===i.SHORT&&pe&&(ie=pe.R16_SNORM_EXT)),w===i.RED_INTEGER&&(G===i.UNSIGNED_BYTE&&(ie=i.R8UI),G===i.UNSIGNED_SHORT&&(ie=i.R16UI),G===i.UNSIGNED_INT&&(ie=i.R32UI),G===i.BYTE&&(ie=i.R8I),G===i.SHORT&&(ie=i.R16I),G===i.INT&&(ie=i.R32I)),w===i.RG&&(G===i.FLOAT&&(ie=i.RG32F),G===i.HALF_FLOAT&&(ie=i.RG16F),G===i.UNSIGNED_BYTE&&(ie=i.RG8),G===i.UNSIGNED_SHORT&&pe&&(ie=pe.RG16_EXT),G===i.SHORT&&pe&&(ie=pe.RG16_SNORM_EXT)),w===i.RG_INTEGER&&(G===i.UNSIGNED_BYTE&&(ie=i.RG8UI),G===i.UNSIGNED_SHORT&&(ie=i.RG16UI),G===i.UNSIGNED_INT&&(ie=i.RG32UI),G===i.BYTE&&(ie=i.RG8I),G===i.SHORT&&(ie=i.RG16I),G===i.INT&&(ie=i.RG32I)),w===i.RGB_INTEGER&&(G===i.UNSIGNED_BYTE&&(ie=i.RGB8UI),G===i.UNSIGNED_SHORT&&(ie=i.RGB16UI),G===i.UNSIGNED_INT&&(ie=i.RGB32UI),G===i.BYTE&&(ie=i.RGB8I),G===i.SHORT&&(ie=i.RGB16I),G===i.INT&&(ie=i.RGB32I)),w===i.RGBA_INTEGER&&(G===i.UNSIGNED_BYTE&&(ie=i.RGBA8UI),G===i.UNSIGNED_SHORT&&(ie=i.RGBA16UI),G===i.UNSIGNED_INT&&(ie=i.RGBA32UI),G===i.BYTE&&(ie=i.RGBA8I),G===i.SHORT&&(ie=i.RGBA16I),G===i.INT&&(ie=i.RGBA32I)),w===i.RGB&&(G===i.UNSIGNED_SHORT&&pe&&(ie=pe.RGB16_EXT),G===i.SHORT&&pe&&(ie=pe.RGB16_SNORM_EXT),G===i.UNSIGNED_INT_5_9_9_9_REV&&(ie=i.RGB9_E5),G===i.UNSIGNED_INT_10F_11F_11F_REV&&(ie=i.R11F_G11F_B10F)),w===i.RGBA){let ee=ue?Oa:vt.getTransfer(re);G===i.FLOAT&&(ie=i.RGBA32F),G===i.HALF_FLOAT&&(ie=i.RGBA16F),G===i.UNSIGNED_BYTE&&(ie=ee===Pt?i.SRGB8_ALPHA8:i.RGBA8),G===i.UNSIGNED_SHORT&&pe&&(ie=pe.RGBA16_EXT),G===i.SHORT&&pe&&(ie=pe.RGBA16_SNORM_EXT),G===i.UNSIGNED_SHORT_4_4_4_4&&(ie=i.RGBA4),G===i.UNSIGNED_SHORT_5_5_5_1&&(ie=i.RGB5_A1)}return(ie===i.R16F||ie===i.R32F||ie===i.RG16F||ie===i.RG32F||ie===i.RGBA16F||ie===i.RGBA32F)&&e.get("EXT_color_buffer_float"),ie}function S(N,w){let G;return N?w===null||w===Mi||w===oa?G=i.DEPTH24_STENCIL8:w===Zn?G=i.DEPTH32F_STENCIL8:w===aa&&(G=i.DEPTH24_STENCIL8,it("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):w===null||w===Mi||w===oa?G=i.DEPTH_COMPONENT24:w===Zn?G=i.DEPTH_COMPONENT32F:w===aa&&(G=i.DEPTH_COMPONENT16),G}function M(N,w){return d(N)===!0||N.isFramebufferTexture&&N.minFilter!==Qt&&N.minFilter!==Ht?Math.log2(Math.max(w.width,w.height))+1:N.mipmaps!==void 0&&N.mipmaps.length>0?N.mipmaps.length:N.isCompressedTexture&&Array.isArray(N.image)?w.mipmaps.length:1}function E(N){let w=N.target;w.removeEventListener("dispose",E),T(w),w.isVideoTexture&&u.delete(w),w.isHTMLTexture&&h.delete(w)}function x(N){let w=N.target;w.removeEventListener("dispose",x),O(w)}function T(N){let w=n.get(N);if(w.__webglInit===void 0)return;let G=N.source,$=p.get(G);if($){let re=$[w.__cacheKey];re.usedTimes--,re.usedTimes===0&&A(N),Object.keys($).length===0&&p.delete(G)}n.remove(N)}function A(N){let w=n.get(N);i.deleteTexture(w.__webglTexture);let G=N.source,$=p.get(G);delete $[w.__cacheKey],a.memory.textures--}function O(N){let w=n.get(N);if(N.depthTexture&&(N.depthTexture.dispose(),n.remove(N.depthTexture)),N.isWebGLCubeRenderTarget)for(let $=0;$<6;$++){if(Array.isArray(w.__webglFramebuffer[$]))for(let re=0;re<w.__webglFramebuffer[$].length;re++)i.deleteFramebuffer(w.__webglFramebuffer[$][re]);else i.deleteFramebuffer(w.__webglFramebuffer[$]);w.__webglDepthbuffer&&i.deleteRenderbuffer(w.__webglDepthbuffer[$])}else{if(Array.isArray(w.__webglFramebuffer))for(let $=0;$<w.__webglFramebuffer.length;$++)i.deleteFramebuffer(w.__webglFramebuffer[$]);else i.deleteFramebuffer(w.__webglFramebuffer);if(w.__webglDepthbuffer&&i.deleteRenderbuffer(w.__webglDepthbuffer),w.__webglMultisampledFramebuffer&&i.deleteFramebuffer(w.__webglMultisampledFramebuffer),w.__webglColorRenderbuffer)for(let $=0;$<w.__webglColorRenderbuffer.length;$++)w.__webglColorRenderbuffer[$]&&i.deleteRenderbuffer(w.__webglColorRenderbuffer[$]);w.__webglDepthRenderbuffer&&i.deleteRenderbuffer(w.__webglDepthRenderbuffer)}let G=N.textures;for(let $=0,re=G.length;$<re;$++){let ue=n.get(G[$]);ue.__webglTexture&&(i.deleteTexture(ue.__webglTexture),a.memory.textures--),n.remove(G[$])}n.remove(N)}let P=0;function B(){P=0}function C(){return P}function U(N){P=N}function I(){let N=P;return N>=r.maxTextures&&it("WebGLTextures: Trying to use "+(N+1)+" texture units while this GPU supports only "+r.maxTextures),P+=1,N}function D(N){let w=[];return w.push(N.wrapS),w.push(N.wrapT),w.push(N.wrapR||0),w.push(N.magFilter),w.push(N.minFilter),w.push(N.anisotropy),w.push(N.internalFormat),w.push(N.format),w.push(N.type),w.push(N.generateMipmaps),w.push(N.premultiplyAlpha),w.push(N.flipY),w.push(N.unpackAlignment),w.push(N.colorSpace),w.join()}function W(N,w){let G=n.get(N);if(N.isVideoTexture&&H(N),N.isRenderTargetTexture===!1&&N.isExternalTexture!==!0&&N.version>0&&G.__version!==N.version){let $=N.image;if($===null)it("WebGLRenderer: Texture marked for update but no image data found.");else if($.complete===!1)it("WebGLRenderer: Texture marked for update but image is incomplete");else{_e(G,N,w);return}}else N.isExternalTexture&&(G.__webglTexture=N.sourceTexture?N.sourceTexture:null);t.bindTexture(i.TEXTURE_2D,G.__webglTexture,i.TEXTURE0+w)}function L(N,w){let G=n.get(N);if(N.isRenderTargetTexture===!1&&N.version>0&&G.__version!==N.version){_e(G,N,w);return}else N.isExternalTexture&&(G.__webglTexture=N.sourceTexture?N.sourceTexture:null);t.bindTexture(i.TEXTURE_2D_ARRAY,G.__webglTexture,i.TEXTURE0+w)}function z(N,w){let G=n.get(N);if(N.isRenderTargetTexture===!1&&N.version>0&&G.__version!==N.version){_e(G,N,w);return}t.bindTexture(i.TEXTURE_3D,G.__webglTexture,i.TEXTURE0+w)}function j(N,w){let G=n.get(N);if(N.isCubeDepthTexture!==!0&&N.version>0&&G.__version!==N.version){Pe(G,N,w);return}t.bindTexture(i.TEXTURE_CUBE_MAP,G.__webglTexture,i.TEXTURE0+w)}let K={[qn]:i.REPEAT,[ci]:i.CLAMP_TO_EDGE,[ks]:i.MIRRORED_REPEAT},ae={[Qt]:i.NEAREST,[Wl]:i.NEAREST_MIPMAP_NEAREST,[Jr]:i.NEAREST_MIPMAP_LINEAR,[Ht]:i.LINEAR,[sa]:i.LINEAR_MIPMAP_NEAREST,[bi]:i.LINEAR_MIPMAP_LINEAR},oe={[dm]:i.NEVER,[ym]:i.ALWAYS,[pm]:i.LESS,[Cc]:i.LEQUAL,[mm]:i.EQUAL,[Ic]:i.GEQUAL,[gm]:i.GREATER,[xm]:i.NOTEQUAL};function V(N,w){if(w.type===Zn&&e.has("OES_texture_float_linear")===!1&&(w.magFilter===Ht||w.magFilter===sa||w.magFilter===Jr||w.magFilter===bi||w.minFilter===Ht||w.minFilter===sa||w.minFilter===Jr||w.minFilter===bi)&&it("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(N,i.TEXTURE_WRAP_S,K[w.wrapS]),i.texParameteri(N,i.TEXTURE_WRAP_T,K[w.wrapT]),(N===i.TEXTURE_3D||N===i.TEXTURE_2D_ARRAY)&&i.texParameteri(N,i.TEXTURE_WRAP_R,K[w.wrapR]),i.texParameteri(N,i.TEXTURE_MAG_FILTER,ae[w.magFilter]),i.texParameteri(N,i.TEXTURE_MIN_FILTER,ae[w.minFilter]),w.compareFunction&&(i.texParameteri(N,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(N,i.TEXTURE_COMPARE_FUNC,oe[w.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(w.magFilter===Qt||w.minFilter!==Jr&&w.minFilter!==bi||w.type===Zn&&e.has("OES_texture_float_linear")===!1)return;if(w.anisotropy>1||n.get(w).__currentAnisotropy){let G=e.get("EXT_texture_filter_anisotropic");i.texParameterf(N,G.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(w.anisotropy,r.getMaxAnisotropy())),n.get(w).__currentAnisotropy=w.anisotropy}}}function ce(N,w){let G=!1;N.__webglInit===void 0&&(N.__webglInit=!0,w.addEventListener("dispose",E));let $=w.source,re=p.get($);re===void 0&&(re={},p.set($,re));let ue=D(w);if(ue!==N.__cacheKey){re[ue]===void 0&&(re[ue]={texture:i.createTexture(),usedTimes:0},a.memory.textures++,G=!0),re[ue].usedTimes++;let pe=re[N.__cacheKey];pe!==void 0&&(re[N.__cacheKey].usedTimes--,pe.usedTimes===0&&A(w)),N.__cacheKey=ue,N.__webglTexture=re[ue].texture}return G}function k(N,w,G){return Math.floor(Math.floor(N/G)/w)}function Y(N,w,G,$){let ue=N.updateRanges;if(ue.length===0)t.texSubImage2D(i.TEXTURE_2D,0,0,0,w.width,w.height,G,$,w.data);else{ue.sort((Se,Ee)=>Se.start-Ee.start);let pe=0;for(let Se=1;Se<ue.length;Se++){let Ee=ue[pe],Ae=ue[Se],Xe=Ee.start+Ee.count,je=k(Ae.start,w.width,4),st=k(Ee.start,w.width,4);Ae.start<=Xe+1&&je===st&&k(Ae.start+Ae.count-1,w.width,4)===je?Ee.count=Math.max(Ee.count,Ae.start+Ae.count-Ee.start):(++pe,ue[pe]=Ae)}ue.length=pe+1;let ie=t.getParameter(i.UNPACK_ROW_LENGTH),ee=t.getParameter(i.UNPACK_SKIP_PIXELS),me=t.getParameter(i.UNPACK_SKIP_ROWS);t.pixelStorei(i.UNPACK_ROW_LENGTH,w.width);for(let Se=0,Ee=ue.length;Se<Ee;Se++){let Ae=ue[Se],Xe=Math.floor(Ae.start/4),je=Math.ceil(Ae.count/4),st=Xe%w.width,q=Math.floor(Xe/w.width),Ce=je,he=1;t.pixelStorei(i.UNPACK_SKIP_PIXELS,st),t.pixelStorei(i.UNPACK_SKIP_ROWS,q),t.texSubImage2D(i.TEXTURE_2D,0,st,q,Ce,he,G,$,w.data)}N.clearUpdateRanges(),t.pixelStorei(i.UNPACK_ROW_LENGTH,ie),t.pixelStorei(i.UNPACK_SKIP_PIXELS,ee),t.pixelStorei(i.UNPACK_SKIP_ROWS,me)}}function _e(N,w,G){let $=i.TEXTURE_2D;(w.isDataArrayTexture||w.isCompressedArrayTexture)&&($=i.TEXTURE_2D_ARRAY),w.isData3DTexture&&($=i.TEXTURE_3D);let re=ce(N,w),ue=w.source;t.bindTexture($,N.__webglTexture,i.TEXTURE0+G);let pe=n.get(ue);if(ue.version!==pe.__version||re===!0){if(t.activeTexture(i.TEXTURE0+G),(typeof ImageBitmap<"u"&&w.image instanceof ImageBitmap)===!1){let he=vt.getPrimaries(vt.workingColorSpace),Ie=w.colorSpace===Kn?null:vt.getPrimaries(w.colorSpace),Le=w.colorSpace===Kn||he===Ie?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,w.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Le)}t.pixelStorei(i.UNPACK_ALIGNMENT,w.unpackAlignment);let ee=m(w.image,!1,r.maxTextureSize);ee=et(w,ee);let me=s.convert(w.format,w.colorSpace),Se=s.convert(w.type),Ee=y(w.internalFormat,me,Se,w.normalized,w.colorSpace,w.isVideoTexture);V($,w);let Ae,Xe=w.mipmaps,je=w.isVideoTexture!==!0,st=pe.__version===void 0||re===!0,q=ue.dataReady,Ce=M(w,ee);if(w.isDepthTexture)Ee=S(w.format===Cr,w.type),st&&(je?t.texStorage2D(i.TEXTURE_2D,1,Ee,ee.width,ee.height):t.texImage2D(i.TEXTURE_2D,0,Ee,ee.width,ee.height,0,me,Se,null));else if(w.isDataTexture)if(Xe.length>0){je&&st&&t.texStorage2D(i.TEXTURE_2D,Ce,Ee,Xe[0].width,Xe[0].height);for(let he=0,Ie=Xe.length;he<Ie;he++)Ae=Xe[he],je?q&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,Ae.width,Ae.height,me,Se,Ae.data):t.texImage2D(i.TEXTURE_2D,he,Ee,Ae.width,Ae.height,0,me,Se,Ae.data);w.generateMipmaps=!1}else je?(st&&t.texStorage2D(i.TEXTURE_2D,Ce,Ee,ee.width,ee.height),q&&Y(w,ee,me,Se)):t.texImage2D(i.TEXTURE_2D,0,Ee,ee.width,ee.height,0,me,Se,ee.data);else if(w.isCompressedTexture)if(w.isCompressedArrayTexture){je&&st&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Ce,Ee,Xe[0].width,Xe[0].height,ee.depth);for(let he=0,Ie=Xe.length;he<Ie;he++)if(Ae=Xe[he],w.format!==Tn)if(me!==null)if(je){if(q)if(w.layerUpdates.size>0){let Le=Bh(Ae.width,Ae.height,w.format,w.type);for(let xe of w.layerUpdates){let Qe=Ae.data.subarray(xe*Le/Ae.data.BYTES_PER_ELEMENT,(xe+1)*Le/Ae.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,xe,Ae.width,Ae.height,1,me,Qe)}}else t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,0,Ae.width,Ae.height,ee.depth,me,Ae.data)}else t.compressedTexImage3D(i.TEXTURE_2D_ARRAY,he,Ee,Ae.width,Ae.height,ee.depth,0,Ae.data,0,0);else it("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else je?q&&t.texSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,0,Ae.width,Ae.height,ee.depth,me,Se,Ae.data):t.texImage3D(i.TEXTURE_2D_ARRAY,he,Ee,Ae.width,Ae.height,ee.depth,0,me,Se,Ae.data);w.layerUpdates.size>0&&w.clearLayerUpdates()}else{je&&st&&t.texStorage2D(i.TEXTURE_2D,Ce,Ee,Xe[0].width,Xe[0].height);for(let he=0,Ie=Xe.length;he<Ie;he++)Ae=Xe[he],w.format!==Tn?me!==null?je?q&&t.compressedTexSubImage2D(i.TEXTURE_2D,he,0,0,Ae.width,Ae.height,me,Ae.data):t.compressedTexImage2D(i.TEXTURE_2D,he,Ee,Ae.width,Ae.height,0,Ae.data):it("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):je?q&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,Ae.width,Ae.height,me,Se,Ae.data):t.texImage2D(i.TEXTURE_2D,he,Ee,Ae.width,Ae.height,0,me,Se,Ae.data)}else if(w.isDataArrayTexture)if(je){if(st&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Ce,Ee,ee.width,ee.height,ee.depth),q)if(w.layerUpdates.size>0){let he=Bh(ee.width,ee.height,w.format,w.type);for(let Ie of w.layerUpdates){let Le=ee.data.subarray(Ie*he/ee.data.BYTES_PER_ELEMENT,(Ie+1)*he/ee.data.BYTES_PER_ELEMENT);t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,Ie,ee.width,ee.height,1,me,Se,Le)}w.clearLayerUpdates()}else t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,ee.width,ee.height,ee.depth,me,Se,ee.data)}else t.texImage3D(i.TEXTURE_2D_ARRAY,0,Ee,ee.width,ee.height,ee.depth,0,me,Se,ee.data);else if(w.isData3DTexture)je?(st&&t.texStorage3D(i.TEXTURE_3D,Ce,Ee,ee.width,ee.height,ee.depth),q&&t.texSubImage3D(i.TEXTURE_3D,0,0,0,0,ee.width,ee.height,ee.depth,me,Se,ee.data)):t.texImage3D(i.TEXTURE_3D,0,Ee,ee.width,ee.height,ee.depth,0,me,Se,ee.data);else if(w.isFramebufferTexture){if(st)if(je)t.texStorage2D(i.TEXTURE_2D,Ce,Ee,ee.width,ee.height);else{let he=ee.width,Ie=ee.height;for(let Le=0;Le<Ce;Le++)t.texImage2D(i.TEXTURE_2D,Le,Ee,he,Ie,0,me,Se,null),he>>=1,Ie>>=1}}else if(w.isHTMLTexture){if("texElementImage2D"in i){let he=i.canvas;if(he.hasAttribute("layoutsubtree")||he.setAttribute("layoutsubtree","true"),ee.parentNode!==he){he.appendChild(ee),h.add(w),he.onpaint=Ie=>{let Le=Ie.changedElements;for(let xe of h)Le.includes(xe.image)&&(xe.needsUpdate=!0)},he.requestPaint();return}if(i.texElementImage2D.length===3)i.texElementImage2D(i.TEXTURE_2D,i.RGBA8,ee);else{let Le=i.RGBA,xe=i.RGBA,Qe=i.UNSIGNED_BYTE;i.texElementImage2D(i.TEXTURE_2D,0,Le,xe,Qe,ee)}i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}}else if(Xe.length>0){if(je&&st){let he=Be(Xe[0]);t.texStorage2D(i.TEXTURE_2D,Ce,Ee,he.width,he.height)}for(let he=0,Ie=Xe.length;he<Ie;he++)Ae=Xe[he],je?q&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,me,Se,Ae):t.texImage2D(i.TEXTURE_2D,he,Ee,me,Se,Ae);w.generateMipmaps=!1}else if(je){if(st){let he=Be(ee);t.texStorage2D(i.TEXTURE_2D,Ce,Ee,he.width,he.height)}q&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,me,Se,ee)}else t.texImage2D(i.TEXTURE_2D,0,Ee,me,Se,ee);d(w)&&b($),pe.__version=ue.version,w.onUpdate&&w.onUpdate(w)}N.__version=w.version}function Pe(N,w,G){if(w.image.length!==6)return;let $=ce(N,w),re=w.source;t.bindTexture(i.TEXTURE_CUBE_MAP,N.__webglTexture,i.TEXTURE0+G);let ue=n.get(re);if(re.version!==ue.__version||$===!0){t.activeTexture(i.TEXTURE0+G);let pe=vt.getPrimaries(vt.workingColorSpace),ie=w.colorSpace===Kn?null:vt.getPrimaries(w.colorSpace),ee=w.colorSpace===Kn||pe===ie?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,w.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),t.pixelStorei(i.UNPACK_ALIGNMENT,w.unpackAlignment),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,ee);let me=w.isCompressedTexture||w.image[0].isCompressedTexture,Se=w.image[0]&&w.image[0].isDataTexture,Ee=[];for(let xe=0;xe<6;xe++)!me&&!Se?Ee[xe]=m(w.image[xe],!0,r.maxCubemapSize):Ee[xe]=Se?w.image[xe].image:w.image[xe],Ee[xe]=et(w,Ee[xe]);let Ae=Ee[0],Xe=s.convert(w.format,w.colorSpace),je=s.convert(w.type),st=y(w.internalFormat,Xe,je,w.normalized,w.colorSpace),q=w.isVideoTexture!==!0,Ce=ue.__version===void 0||$===!0,he=re.dataReady,Ie=M(w,Ae);V(i.TEXTURE_CUBE_MAP,w);let Le;if(me){q&&Ce&&t.texStorage2D(i.TEXTURE_CUBE_MAP,Ie,st,Ae.width,Ae.height);for(let xe=0;xe<6;xe++){Le=Ee[xe].mipmaps;for(let Qe=0;Qe<Le.length;Qe++){let $e=Le[Qe];w.format!==Tn?Xe!==null?q?he&&t.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe,0,0,$e.width,$e.height,Xe,$e.data):t.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe,st,$e.width,$e.height,0,$e.data):it("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):q?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe,0,0,$e.width,$e.height,Xe,je,$e.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe,st,$e.width,$e.height,0,Xe,je,$e.data)}}}else{if(Le=w.mipmaps,q&&Ce){Le.length>0&&Ie++;let xe=Be(Ee[0]);t.texStorage2D(i.TEXTURE_CUBE_MAP,Ie,st,xe.width,xe.height)}for(let xe=0;xe<6;xe++)if(Se){q?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,Ee[xe].width,Ee[xe].height,Xe,je,Ee[xe].data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,st,Ee[xe].width,Ee[xe].height,0,Xe,je,Ee[xe].data);for(let Qe=0;Qe<Le.length;Qe++){let yt=Le[Qe].image[xe].image;q?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe+1,0,0,yt.width,yt.height,Xe,je,yt.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe+1,st,yt.width,yt.height,0,Xe,je,yt.data)}}else{q?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,Xe,je,Ee[xe]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,st,Xe,je,Ee[xe]);for(let Qe=0;Qe<Le.length;Qe++){let $e=Le[Qe];q?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe+1,0,0,Xe,je,$e.image[xe]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,Qe+1,st,Xe,je,$e.image[xe])}}}d(w)&&b(i.TEXTURE_CUBE_MAP),ue.__version=re.version,w.onUpdate&&w.onUpdate(w)}N.__version=w.version}function ge(N,w,G,$,re,ue){let pe=s.convert(G.format,G.colorSpace),ie=s.convert(G.type),ee=y(G.internalFormat,pe,ie,G.normalized,G.colorSpace),me=n.get(w),Se=n.get(G);if(Se.__renderTarget=w,!me.__hasExternalTextures){let Ee=Math.max(1,w.width>>ue),Ae=Math.max(1,w.height>>ue);re===i.TEXTURE_3D||re===i.TEXTURE_2D_ARRAY?t.texImage3D(re,ue,ee,Ee,Ae,w.depth,0,pe,ie,null):t.texImage2D(re,ue,ee,Ee,Ae,0,pe,ie,null)}t.bindFramebuffer(i.FRAMEBUFFER,N),ye(w)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,$,re,Se.__webglTexture,0,fe(w)):(re===i.TEXTURE_2D||re>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&re<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,$,re,Se.__webglTexture,ue),t.bindFramebuffer(i.FRAMEBUFFER,null)}function ke(N,w,G){if(i.bindRenderbuffer(i.RENDERBUFFER,N),w.depthBuffer){let $=w.depthTexture,re=$&&$.isDepthTexture?$.type:null,ue=S(w.stencilBuffer,re),pe=w.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;ye(w)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,fe(w),ue,w.width,w.height):G?i.renderbufferStorageMultisample(i.RENDERBUFFER,fe(w),ue,w.width,w.height):i.renderbufferStorage(i.RENDERBUFFER,ue,w.width,w.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,pe,i.RENDERBUFFER,N)}else{let $=w.textures;for(let re=0;re<$.length;re++){let ue=$[re],pe=s.convert(ue.format,ue.colorSpace),ie=s.convert(ue.type),ee=y(ue.internalFormat,pe,ie,ue.normalized,ue.colorSpace);ye(w)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,fe(w),ee,w.width,w.height):G?i.renderbufferStorageMultisample(i.RENDERBUFFER,fe(w),ee,w.width,w.height):i.renderbufferStorage(i.RENDERBUFFER,ee,w.width,w.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function ft(N,w,G){let $=w.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(i.FRAMEBUFFER,N),!(w.depthTexture&&w.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let re=n.get(w.depthTexture);if(re.__renderTarget=w,(!re.__webglTexture||w.depthTexture.image.width!==w.width||w.depthTexture.image.height!==w.height)&&(w.depthTexture.image.width=w.width,w.depthTexture.image.height=w.height,w.depthTexture.needsUpdate=!0),$){if(re.__webglInit===void 0&&(re.__webglInit=!0,w.depthTexture.addEventListener("dispose",E)),re.__webglTexture===void 0){re.__webglTexture=i.createTexture(),t.bindTexture(i.TEXTURE_CUBE_MAP,re.__webglTexture),V(i.TEXTURE_CUBE_MAP,w.depthTexture);let me=s.convert(w.depthTexture.format),Se=s.convert(w.depthTexture.type),Ee;w.depthTexture.format===Li?Ee=i.DEPTH_COMPONENT24:w.depthTexture.format===Cr&&(Ee=i.DEPTH24_STENCIL8);for(let Ae=0;Ae<6;Ae++)i.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,0,Ee,w.width,w.height,0,me,Se,null)}}else W(w.depthTexture,0);let ue=re.__webglTexture,pe=fe(w),ie=$?i.TEXTURE_CUBE_MAP_POSITIVE_X+G:i.TEXTURE_2D,ee=w.depthTexture.format===Cr?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;if(w.depthTexture.format===Li)ye(w)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ee,ie,ue,0,pe):i.framebufferTexture2D(i.FRAMEBUFFER,ee,ie,ue,0);else if(w.depthTexture.format===Cr)ye(w)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ee,ie,ue,0,pe):i.framebufferTexture2D(i.FRAMEBUFFER,ee,ie,ue,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function ve(N){let w=n.get(N),G=N.isWebGLCubeRenderTarget===!0;if(w.__boundDepthTexture!==N.depthTexture){let $=N.depthTexture;if(w.__depthDisposeCallback&&w.__depthDisposeCallback(),$){let re=()=>{delete w.__boundDepthTexture,delete w.__depthDisposeCallback,$.removeEventListener("dispose",re)};$.addEventListener("dispose",re),w.__depthDisposeCallback=re}w.__boundDepthTexture=$}if(N.depthTexture&&!w.__autoAllocateDepthBuffer)if(G)for(let $=0;$<6;$++)ft(w.__webglFramebuffer[$],N,$);else{let $=N.texture.mipmaps;$&&$.length>0?ft(w.__webglFramebuffer[0],N,0):ft(w.__webglFramebuffer,N,0)}else if(G){w.__webglDepthbuffer=[];for(let $=0;$<6;$++)if(t.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer[$]),w.__webglDepthbuffer[$]===void 0)w.__webglDepthbuffer[$]=i.createRenderbuffer(),ke(w.__webglDepthbuffer[$],N,!1);else{let re=N.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,ue=w.__webglDepthbuffer[$];i.bindRenderbuffer(i.RENDERBUFFER,ue),i.framebufferRenderbuffer(i.FRAMEBUFFER,re,i.RENDERBUFFER,ue)}}else{let $=N.texture.mipmaps;if($&&$.length>0?t.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer[0]):t.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer),w.__webglDepthbuffer===void 0)w.__webglDepthbuffer=i.createRenderbuffer(),ke(w.__webglDepthbuffer,N,!1);else{let re=N.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,ue=w.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,ue),i.framebufferRenderbuffer(i.FRAMEBUFFER,re,i.RENDERBUFFER,ue)}}t.bindFramebuffer(i.FRAMEBUFFER,null)}function Te(N,w,G){let $=n.get(N);w!==void 0&&ge($.__webglFramebuffer,N,N.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),G!==void 0&&ve(N)}function Ze(N){let w=N.texture,G=n.get(N),$=n.get(w);N.addEventListener("dispose",x);let re=N.textures,ue=N.isWebGLCubeRenderTarget===!0,pe=re.length>1;if(pe||($.__webglTexture===void 0&&($.__webglTexture=i.createTexture()),$.__version=w.version,a.memory.textures++),ue){G.__webglFramebuffer=[];for(let ie=0;ie<6;ie++)if(w.mipmaps&&w.mipmaps.length>0){G.__webglFramebuffer[ie]=[];for(let ee=0;ee<w.mipmaps.length;ee++)G.__webglFramebuffer[ie][ee]=i.createFramebuffer()}else G.__webglFramebuffer[ie]=i.createFramebuffer()}else{if(w.mipmaps&&w.mipmaps.length>0){G.__webglFramebuffer=[];for(let ie=0;ie<w.mipmaps.length;ie++)G.__webglFramebuffer[ie]=i.createFramebuffer()}else G.__webglFramebuffer=i.createFramebuffer();if(pe)for(let ie=0,ee=re.length;ie<ee;ie++){let me=n.get(re[ie]);me.__webglTexture===void 0&&(me.__webglTexture=i.createTexture(),a.memory.textures++)}if(N.samples>0&&ye(N)===!1){G.__webglMultisampledFramebuffer=i.createFramebuffer(),G.__webglColorRenderbuffer=[],t.bindFramebuffer(i.FRAMEBUFFER,G.__webglMultisampledFramebuffer);for(let ie=0;ie<re.length;ie++){let ee=re[ie];G.__webglColorRenderbuffer[ie]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,G.__webglColorRenderbuffer[ie]);let me=s.convert(ee.format,ee.colorSpace),Se=s.convert(ee.type),Ee=y(ee.internalFormat,me,Se,ee.normalized,ee.colorSpace,N.isXRRenderTarget===!0),Ae=fe(N);i.renderbufferStorageMultisample(i.RENDERBUFFER,Ae,Ee,N.width,N.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+ie,i.RENDERBUFFER,G.__webglColorRenderbuffer[ie])}i.bindRenderbuffer(i.RENDERBUFFER,null),N.depthBuffer&&(G.__webglDepthRenderbuffer=i.createRenderbuffer(),ke(G.__webglDepthRenderbuffer,N,!0)),t.bindFramebuffer(i.FRAMEBUFFER,null)}}if(ue){t.bindTexture(i.TEXTURE_CUBE_MAP,$.__webglTexture),V(i.TEXTURE_CUBE_MAP,w);for(let ie=0;ie<6;ie++)if(w.mipmaps&&w.mipmaps.length>0)for(let ee=0;ee<w.mipmaps.length;ee++)ge(G.__webglFramebuffer[ie][ee],N,w,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+ie,ee);else ge(G.__webglFramebuffer[ie],N,w,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+ie,0);d(w)&&b(i.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(pe){for(let ie=0,ee=re.length;ie<ee;ie++){let me=re[ie],Se=n.get(me),Ee=i.TEXTURE_2D;(N.isWebGL3DRenderTarget||N.isWebGLArrayRenderTarget)&&(Ee=N.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(Ee,Se.__webglTexture),V(Ee,me),ge(G.__webglFramebuffer,N,me,i.COLOR_ATTACHMENT0+ie,Ee,0),d(me)&&b(Ee)}t.unbindTexture()}else{let ie=i.TEXTURE_2D;if((N.isWebGL3DRenderTarget||N.isWebGLArrayRenderTarget)&&(ie=N.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(ie,$.__webglTexture),V(ie,w),w.mipmaps&&w.mipmaps.length>0)for(let ee=0;ee<w.mipmaps.length;ee++)ge(G.__webglFramebuffer[ee],N,w,i.COLOR_ATTACHMENT0,ie,ee);else ge(G.__webglFramebuffer,N,w,i.COLOR_ATTACHMENT0,ie,0);d(w)&&b(ie),t.unbindTexture()}N.depthBuffer&&ve(N)}function Re(N){let w=N.textures;for(let G=0,$=w.length;G<$;G++){let re=w[G];if(d(re)){let ue=v(N),pe=n.get(re).__webglTexture;t.bindTexture(ue,pe),b(ue),t.unbindTexture()}}}let J=[],ne=[];function se(N){if(N.samples>0){if(ye(N)===!1){let w=N.textures,G=N.width,$=N.height,re=i.COLOR_BUFFER_BIT,ue=N.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,pe=n.get(N),ie=w.length>1;if(ie)for(let me=0;me<w.length;me++)t.bindFramebuffer(i.FRAMEBUFFER,pe.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.RENDERBUFFER,null),t.bindFramebuffer(i.FRAMEBUFFER,pe.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.TEXTURE_2D,null,0);t.bindFramebuffer(i.READ_FRAMEBUFFER,pe.__webglMultisampledFramebuffer);let ee=N.texture.mipmaps;ee&&ee.length>0?t.bindFramebuffer(i.DRAW_FRAMEBUFFER,pe.__webglFramebuffer[0]):t.bindFramebuffer(i.DRAW_FRAMEBUFFER,pe.__webglFramebuffer);for(let me=0;me<w.length;me++){if(N.resolveDepthBuffer&&(N.depthBuffer&&(re|=i.DEPTH_BUFFER_BIT),N.stencilBuffer&&N.resolveStencilBuffer&&(re|=i.STENCIL_BUFFER_BIT)),ie){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,pe.__webglColorRenderbuffer[me]);let Se=n.get(w[me]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,Se,0)}i.blitFramebuffer(0,0,G,$,0,0,G,$,re,i.NEAREST),c===!0&&(J.length=0,ne.length=0,J.push(i.COLOR_ATTACHMENT0+me),N.depthBuffer&&N.storeMultisampledDepthBuffer===!1&&(J.push(ue),ne.push(ue),i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,ne)),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,J))}if(t.bindFramebuffer(i.READ_FRAMEBUFFER,null),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),ie)for(let me=0;me<w.length;me++){t.bindFramebuffer(i.FRAMEBUFFER,pe.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.RENDERBUFFER,pe.__webglColorRenderbuffer[me]);let Se=n.get(w[me]).__webglTexture;t.bindFramebuffer(i.FRAMEBUFFER,pe.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.TEXTURE_2D,Se,0)}t.bindFramebuffer(i.DRAW_FRAMEBUFFER,pe.__webglMultisampledFramebuffer)}else if(N.depthBuffer&&N.storeMultisampledDepthBuffer===!1&&c){let w=N.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[w])}}}function fe(N){return Math.min(r.maxSamples,N.samples)}function ye(N){let w=n.get(N);return N.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&w.__useRenderToTexture!==!1}function H(N){let w=a.render.frame;u.get(N)!==w&&(u.set(N,w),N.update())}function et(N,w){let G=N.colorSpace,$=N.format,re=N.type;return N.isCompressedTexture===!0||N.isVideoTexture===!0||G!==Nn&&G!==Kn&&(vt.getTransfer(G)===Pt?($!==Tn||re!==En)&&it("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):ht("WebGLTextures: Unsupported texture color space:",G)),w}function Be(N){return typeof HTMLImageElement<"u"&&N instanceof HTMLImageElement?(l.width=N.naturalWidth||N.width,l.height=N.naturalHeight||N.height):typeof VideoFrame<"u"&&N instanceof VideoFrame?(l.width=N.displayWidth,l.height=N.displayHeight):(l.width=N.width,l.height=N.height),l}this.allocateTextureUnit=I,this.resetTextureUnits=B,this.getTextureUnits=C,this.setTextureUnits=U,this.setTexture2D=W,this.setTexture2DArray=L,this.setTexture3D=z,this.setTextureCube=j,this.rebindTextures=Te,this.setupRenderTarget=Ze,this.updateRenderTargetMipmap=Re,this.updateMultisampleRenderTarget=se,this.setupDepthRenderbuffer=ve,this.setupFrameBufferTexture=ge,this.useMultisampledRTT=ye,this.isReversedDepthBuffer=function(){return t.buffers.depth.getReversed()}}function gM(i,e){function t(n,r=Kn){let s,a=vt.getTransfer(r);if(n===En)return i.UNSIGNED_BYTE;if(n===ql)return i.UNSIGNED_SHORT_4_4_4_4;if(n===Yl)return i.UNSIGNED_SHORT_5_5_5_1;if(n===Th)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===Ah)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===wh)return i.BYTE;if(n===Eh)return i.SHORT;if(n===aa)return i.UNSIGNED_SHORT;if(n===Xl)return i.INT;if(n===Mi)return i.UNSIGNED_INT;if(n===Zn)return i.FLOAT;if(n===jn)return i.HALF_FLOAT;if(n===Rh)return i.ALPHA;if(n===Ch)return i.RGB;if(n===Tn)return i.RGBA;if(n===Li)return i.DEPTH_COMPONENT;if(n===Cr)return i.DEPTH_STENCIL;if(n===Zl)return i.RED;if(n===jl)return i.RED_INTEGER;if(n===Ir)return i.RG;if(n===Kl)return i.RG_INTEGER;if(n===$l)return i.RGBA_INTEGER;if(n===ao||n===oo||n===lo||n===co)if(a===Pt)if(s=e.get("WEBGL_compressed_texture_s3tc_srgb"),s!==null){if(n===ao)return s.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===oo)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===lo)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===co)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(s=e.get("WEBGL_compressed_texture_s3tc"),s!==null){if(n===ao)return s.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===oo)return s.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===lo)return s.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===co)return s.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===Jl||n===Ql||n===ec||n===tc)if(s=e.get("WEBGL_compressed_texture_pvrtc"),s!==null){if(n===Jl)return s.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===Ql)return s.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===ec)return s.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===tc)return s.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===nc||n===ic||n===rc||n===sc||n===ac||n===uo||n===oc)if(s=e.get("WEBGL_compressed_texture_etc"),s!==null){if(n===nc||n===ic)return a===Pt?s.COMPRESSED_SRGB8_ETC2:s.COMPRESSED_RGB8_ETC2;if(n===rc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:s.COMPRESSED_RGBA8_ETC2_EAC;if(n===sc)return s.COMPRESSED_R11_EAC;if(n===ac)return s.COMPRESSED_SIGNED_R11_EAC;if(n===uo)return s.COMPRESSED_RG11_EAC;if(n===oc)return s.COMPRESSED_SIGNED_RG11_EAC}else return null;if(n===lc||n===cc||n===uc||n===hc||n===fc||n===dc||n===pc||n===mc||n===gc||n===xc||n===yc||n===_c||n===vc||n===bc)if(s=e.get("WEBGL_compressed_texture_astc"),s!==null){if(n===lc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:s.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===cc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:s.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===uc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:s.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===hc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:s.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===fc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:s.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===dc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:s.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===pc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:s.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===mc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:s.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===gc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:s.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===xc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:s.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===yc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:s.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===_c)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:s.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===vc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:s.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===bc)return a===Pt?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:s.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Mc||n===Sc||n===wc)if(s=e.get("EXT_texture_compression_bptc"),s!==null){if(n===Mc)return a===Pt?s.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:s.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===Sc)return s.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===wc)return s.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Ec||n===Tc||n===ho||n===Ac)if(s=e.get("EXT_texture_compression_rgtc"),s!==null){if(n===Ec)return s.COMPRESSED_RED_RGTC1_EXT;if(n===Tc)return s.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===ho)return s.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===Ac)return s.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===oa?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:t}}var xM=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,yM=`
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

}`,rf=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new ja(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new yn({vertexShader:xM,fragmentShader:yM,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Vt(new vi(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},sf=class extends Ni{constructor(e,t){super();let n=this,r=null,s=1,a=null,o="local-floor",c=1,l=null,u=null,h=null,f=null,p=null,g=null,_=typeof XRWebGLBinding<"u",m=new rf,d={},b=t.getContextAttributes(),v=null,y=null,S=[],M=[],E=new ct,x=null,T=null,A=new an;A.viewport=new Ut;let O=new an;O.viewport=new Ut;let P=[A,O],B=new kl,C=null,U=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(k){let Y=S[k];return Y===void 0&&(Y=new Xs,S[k]=Y),Y.getTargetRaySpace()},this.getControllerGrip=function(k){let Y=S[k];return Y===void 0&&(Y=new Xs,S[k]=Y),Y.getGripSpace()},this.getHand=function(k){let Y=S[k];return Y===void 0&&(Y=new Xs,S[k]=Y),Y.getHandSpace()};function I(k){let Y=M.indexOf(k.inputSource);if(Y===-1)return;let _e=S[Y];_e!==void 0&&(_e.update(k.inputSource,k.frame,l||a),_e.dispatchEvent({type:k.type,data:k.inputSource}))}function D(){r.removeEventListener("select",I),r.removeEventListener("selectstart",I),r.removeEventListener("selectend",I),r.removeEventListener("squeeze",I),r.removeEventListener("squeezestart",I),r.removeEventListener("squeezeend",I),r.removeEventListener("end",D),r.removeEventListener("inputsourceschange",W);for(let k=0;k<S.length;k++){let Y=M[k];Y!==null&&(M[k]=null,S[k].disconnect(Y))}C=null,U=null,m.reset();for(let k in d)delete d[k];if(e.setRenderTarget(v),p=null,f=null,h=null,r=null,y=null,ce.stop(),n.isPresenting=!1,e.setPixelRatio(x),e.setSize(E.width,E.height,!1),T!==null){let k=T.camera;k.fov=T.fov,k.zoom=T.zoom,k.updateProjectionMatrix(),T=null}n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(k){s=k,n.isPresenting===!0&&it("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(k){o=k,n.isPresenting===!0&&it("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return l||a},this.setReferenceSpace=function(k){l=k},this.getBaseLayer=function(){return f!==null?f:p},this.getBinding=function(){return h===null&&_&&(h=new XRWebGLBinding(r,t)),h},this.getFrame=function(){return g},this.getSession=function(){return r},this.setSession=async function(k){if(r=k,r!==null){if(v=e.getRenderTarget(),r.addEventListener("select",I),r.addEventListener("selectstart",I),r.addEventListener("selectend",I),r.addEventListener("squeeze",I),r.addEventListener("squeezestart",I),r.addEventListener("squeezeend",I),r.addEventListener("end",D),r.addEventListener("inputsourceschange",W),b.xrCompatible!==!0&&await t.makeXRCompatible(),x=e.getPixelRatio(),e.getSize(E),_&&"createProjectionLayer"in XRWebGLBinding.prototype){let _e=null,Pe=null,ge=null;b.depth&&(ge=b.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,_e=b.stencil?Cr:Li,Pe=b.stencil?oa:Mi);let ke={colorFormat:t.RGBA8,depthFormat:ge,scaleFactor:s};h=this.getBinding(),f=h.createProjectionLayer(ke),r.updateRenderState({layers:[f]}),e.setPixelRatio(1),e.setSize(f.textureWidth,f.textureHeight,!1),y=new fn(f.textureWidth,f.textureHeight,{format:Tn,type:En,depthTexture:new Ar(f.textureWidth,f.textureHeight,Pe,void 0,void 0,void 0,void 0,void 0,void 0,_e),stencilBuffer:b.stencil,colorSpace:e.outputColorSpace,samples:b.antialias?4:0,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}else{let _e={antialias:b.antialias,alpha:!0,depth:b.depth,stencil:b.stencil,framebufferScaleFactor:s};p=new XRWebGLLayer(r,t,_e),r.updateRenderState({baseLayer:p}),e.setPixelRatio(1),e.setSize(p.framebufferWidth,p.framebufferHeight,!1),y=new fn(p.framebufferWidth,p.framebufferHeight,{format:Tn,type:En,colorSpace:e.outputColorSpace,stencilBuffer:b.stencil,resolveDepthBuffer:p.ignoreDepthValues===!1,resolveStencilBuffer:p.ignoreDepthValues===!1,storeMultisampledDepthBuffer:p.ignoreDepthValues===!1,storeMultisampledStencilBuffer:p.ignoreDepthValues===!1})}y.isXRRenderTarget=!0,this.setFoveation(c),l=null,a=await r.requestReferenceSpace(o),ce.setContext(r),ce.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return m.getDepthTexture()};function W(k){for(let Y=0;Y<k.removed.length;Y++){let _e=k.removed[Y],Pe=M.indexOf(_e);Pe>=0&&(M[Pe]=null,S[Pe].disconnect(_e))}for(let Y=0;Y<k.added.length;Y++){let _e=k.added[Y],Pe=M.indexOf(_e);if(Pe===-1){for(let ke=0;ke<S.length;ke++)if(ke>=M.length){M.push(_e),Pe=ke;break}else if(M[ke]===null){M[ke]=_e,Pe=ke;break}if(Pe===-1)break}let ge=S[Pe];ge&&ge.connect(_e)}}let L=new F,z=new F;function j(k,Y,_e){L.setFromMatrixPosition(Y.matrixWorld),z.setFromMatrixPosition(_e.matrixWorld);let Pe=L.distanceTo(z),ge=Y.projectionMatrix.elements,ke=_e.projectionMatrix.elements,ft=ge[14]/(ge[10]-1),ve=ge[14]/(ge[10]+1),Te=(ge[9]+1)/ge[5],Ze=(ge[9]-1)/ge[5],Re=(ge[8]-1)/ge[0],J=(ke[8]+1)/ke[0],ne=ft*Re,se=ft*J,fe=Pe/(-Re+J),ye=fe*-Re;if(Y.matrixWorld.decompose(k.position,k.quaternion,k.scale),k.translateX(ye),k.translateZ(fe),k.matrixWorld.compose(k.position,k.quaternion,k.scale),k.matrixWorldInverse.copy(k.matrixWorld).invert(),ge[10]===-1)k.projectionMatrix.copy(Y.projectionMatrix),k.projectionMatrixInverse.copy(Y.projectionMatrixInverse);else{let H=ft+fe,et=ve+fe,Be=ne-ye,N=se+(Pe-ye),w=Te*ve/et*H,G=Ze*ve/et*H;k.projectionMatrix.makePerspective(Be,N,w,G,H,et),k.projectionMatrixInverse.copy(k.projectionMatrix).invert()}}function K(k,Y){Y===null?k.matrixWorld.copy(k.matrix):k.matrixWorld.multiplyMatrices(Y.matrixWorld,k.matrix),k.matrixWorldInverse.copy(k.matrixWorld).invert()}this.updateCamera=function(k){if(r===null)return;let Y=k.near,_e=k.far;m.texture!==null&&(m.depthNear>0&&(Y=m.depthNear),m.depthFar>0&&(_e=m.depthFar)),B.near=O.near=A.near=Y,B.far=O.far=A.far=_e,(C!==B.near||U!==B.far)&&(r.updateRenderState({depthNear:B.near,depthFar:B.far}),C=B.near,U=B.far),B.layers.mask=k.layers.mask|6,A.layers.mask=B.layers.mask&-5,O.layers.mask=B.layers.mask&-3;let Pe=k.parent,ge=B.cameras;K(B,Pe);for(let ke=0;ke<ge.length;ke++)K(ge[ke],Pe);ge.length===2?j(B,A,O):B.projectionMatrix.copy(A.projectionMatrix),T===null&&k.isPerspectiveCamera&&(T={camera:k,fov:k.fov,zoom:k.zoom}),ae(k,B,Pe)};function ae(k,Y,_e){_e===null?k.matrix.copy(Y.matrixWorld):(k.matrix.copy(_e.matrixWorld),k.matrix.invert(),k.matrix.multiply(Y.matrixWorld)),k.matrix.decompose(k.position,k.quaternion,k.scale),k.updateMatrixWorld(!0),k.projectionMatrix.copy(Y.projectionMatrix),k.projectionMatrixInverse.copy(Y.projectionMatrixInverse),k.isPerspectiveCamera&&(k.fov=Xr*2*Math.atan(1/k.projectionMatrix.elements[5]),k.zoom=1)}this.getCamera=function(){return B},this.getFoveation=function(){if(!(f===null&&p===null))return c},this.setFoveation=function(k){c=k,f!==null&&(f.fixedFoveation=k),p!==null&&p.fixedFoveation!==void 0&&(p.fixedFoveation=k)},this.hasDepthSensing=function(){return m.texture!==null},this.getDepthSensingMesh=function(){return m.getMesh(B)},this.getCameraTexture=function(k){return d[k]};let oe=null;function V(k,Y){if(u=Y.getViewerPose(l||a),g=Y,u!==null){let _e=u.views;p!==null&&(e.setRenderTargetFramebuffer(y,p.framebuffer),e.setRenderTarget(y));let Pe=!1;_e.length!==B.cameras.length&&(B.cameras.length=0,Pe=!0);for(let ve=0;ve<_e.length;ve++){let Te=_e[ve],Ze=null;if(p!==null)Ze=p.getViewport(Te);else{let J=h.getViewSubImage(f,Te);Ze=J.viewport,ve===0&&(e.setRenderTargetTextures(y,J.colorTexture,J.depthStencilTexture),e.setRenderTarget(y))}let Re=P[ve];Re===void 0&&(Re=new an,Re.layers.enable(ve),Re.viewport=new Ut,P[ve]=Re),Re.matrix.fromArray(Te.transform.matrix),Re.matrix.decompose(Re.position,Re.quaternion,Re.scale),Re.projectionMatrix.fromArray(Te.projectionMatrix),Re.projectionMatrixInverse.copy(Re.projectionMatrix).invert(),Re.viewport.set(Ze.x,Ze.y,Ze.width,Ze.height),ve===0&&(B.matrix.copy(Re.matrix),B.matrix.decompose(B.position,B.quaternion,B.scale)),Pe===!0&&B.cameras.push(Re)}let ge=r.enabledFeatures;if(ge&&ge.includes("depth-sensing")&&r.depthUsage=="gpu-optimized"&&_){h=n.getBinding();let ve=h.getDepthInformation(_e[0]);ve&&ve.isValid&&ve.texture&&m.init(ve,r.renderState)}if(ge&&ge.includes("camera-access")&&_){e.state.unbindTexture(),h=n.getBinding();for(let ve=0;ve<_e.length;ve++){let Te=_e[ve].camera;if(Te){let Ze=d[Te];Ze||(Ze=new ja,d[Te]=Ze);let Re=h.getCameraImage(Te);Ze.sourceTexture=Re}}}}for(let _e=0;_e<S.length;_e++){let Pe=M[_e],ge=S[_e];Pe!==null&&ge!==void 0&&ge.update(Pe,Y,l||a)}oe&&oe(k,Y),Y.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:Y}),g=null}let ce=new Zm;ce.setAnimationLoop(V),this.setAnimationLoop=function(k){oe=k},this.dispose=function(){}}},_M=new Ke,eg=new dt;eg.set(-1,0,0,0,1,0,0,0,1);function vM(i,e){function t(m,d){m.matrixAutoUpdate===!0&&m.updateMatrix(),d.value.copy(m.matrix)}function n(m,d){d.color.getRGB(m.fogColor.value,Uh(i)),d.isFog?(m.fogNear.value=d.near,m.fogFar.value=d.far):d.isFogExp2&&(m.fogDensity.value=d.density)}function r(m,d,b,v,y){d.isNodeMaterial?d.uniformsNeedUpdate=!1:d.isMeshBasicMaterial?s(m,d):d.isMeshLambertMaterial?(s(m,d),d.envMap&&(m.envMapIntensity.value=d.envMapIntensity)):d.isMeshToonMaterial?(s(m,d),h(m,d)):d.isMeshPhongMaterial?(s(m,d),u(m,d),d.envMap&&(m.envMapIntensity.value=d.envMapIntensity)):d.isMeshStandardMaterial?(s(m,d),f(m,d),d.isMeshPhysicalMaterial&&p(m,d,y)):d.isMeshMatcapMaterial?(s(m,d),g(m,d)):d.isMeshDepthMaterial?s(m,d):d.isMeshDistanceMaterial?(s(m,d),_(m,d)):d.isMeshNormalMaterial?s(m,d):d.isLineBasicMaterial?(a(m,d),d.isLineDashedMaterial&&o(m,d)):d.isPointsMaterial?c(m,d,b,v):d.isSpriteMaterial?l(m,d):d.isShadowMaterial?(m.color.value.copy(d.color),m.opacity.value=d.opacity):d.isShaderMaterial&&(d.uniformsNeedUpdate=!1)}function s(m,d){m.opacity.value=d.opacity,d.color&&m.diffuse.value.copy(d.color),d.emissive&&m.emissive.value.copy(d.emissive).multiplyScalar(d.emissiveIntensity),d.map&&(m.map.value=d.map,t(d.map,m.mapTransform)),d.alphaMap&&(m.alphaMap.value=d.alphaMap,t(d.alphaMap,m.alphaMapTransform)),d.bumpMap&&(m.bumpMap.value=d.bumpMap,t(d.bumpMap,m.bumpMapTransform),m.bumpScale.value=d.bumpScale,d.side===Un&&(m.bumpScale.value*=-1)),d.normalMap&&(m.normalMap.value=d.normalMap,t(d.normalMap,m.normalMapTransform),m.normalScale.value.copy(d.normalScale),d.side===Un&&m.normalScale.value.negate()),d.displacementMap&&(m.displacementMap.value=d.displacementMap,t(d.displacementMap,m.displacementMapTransform),m.displacementScale.value=d.displacementScale,m.displacementBias.value=d.displacementBias),d.emissiveMap&&(m.emissiveMap.value=d.emissiveMap,t(d.emissiveMap,m.emissiveMapTransform)),d.specularMap&&(m.specularMap.value=d.specularMap,t(d.specularMap,m.specularMapTransform)),d.alphaTest>0&&(m.alphaTest.value=d.alphaTest);let b=e.get(d),v=b.envMap,y=b.envMapRotation;v&&(m.envMap.value=v,m.envMapRotation.value.setFromMatrix4(_M.makeRotationFromEuler(y)).transpose(),v.isCubeTexture&&v.isRenderTargetTexture===!1&&m.envMapRotation.value.premultiply(eg),m.reflectivity.value=d.reflectivity,m.ior.value=d.ior,m.refractionRatio.value=d.refractionRatio),d.lightMap&&(m.lightMap.value=d.lightMap,m.lightMapIntensity.value=d.lightMapIntensity,t(d.lightMap,m.lightMapTransform)),d.aoMap&&(m.aoMap.value=d.aoMap,m.aoMapIntensity.value=d.aoMapIntensity,t(d.aoMap,m.aoMapTransform))}function a(m,d){m.diffuse.value.copy(d.color),m.opacity.value=d.opacity,d.map&&(m.map.value=d.map,t(d.map,m.mapTransform))}function o(m,d){m.dashSize.value=d.dashSize,m.totalSize.value=d.dashSize+d.gapSize,m.scale.value=d.scale}function c(m,d,b,v){m.diffuse.value.copy(d.color),m.opacity.value=d.opacity,m.size.value=d.size*b,m.scale.value=v*.5,d.map&&(m.map.value=d.map,t(d.map,m.uvTransform)),d.alphaMap&&(m.alphaMap.value=d.alphaMap,t(d.alphaMap,m.alphaMapTransform)),d.alphaTest>0&&(m.alphaTest.value=d.alphaTest)}function l(m,d){m.diffuse.value.copy(d.color),m.opacity.value=d.opacity,m.rotation.value=d.rotation,d.map&&(m.map.value=d.map,t(d.map,m.mapTransform)),d.alphaMap&&(m.alphaMap.value=d.alphaMap,t(d.alphaMap,m.alphaMapTransform)),d.alphaTest>0&&(m.alphaTest.value=d.alphaTest)}function u(m,d){m.specular.value.copy(d.specular),m.shininess.value=Math.max(d.shininess,1e-4)}function h(m,d){d.gradientMap&&(m.gradientMap.value=d.gradientMap)}function f(m,d){m.metalness.value=d.metalness,d.metalnessMap&&(m.metalnessMap.value=d.metalnessMap,t(d.metalnessMap,m.metalnessMapTransform)),m.roughness.value=d.roughness,d.roughnessMap&&(m.roughnessMap.value=d.roughnessMap,t(d.roughnessMap,m.roughnessMapTransform)),d.envMap&&(m.envMapIntensity.value=d.envMapIntensity)}function p(m,d,b){m.ior.value=d.ior,d.sheen>0&&(m.sheenColor.value.copy(d.sheenColor).multiplyScalar(d.sheen),m.sheenRoughness.value=d.sheenRoughness,d.sheenColorMap&&(m.sheenColorMap.value=d.sheenColorMap,t(d.sheenColorMap,m.sheenColorMapTransform)),d.sheenRoughnessMap&&(m.sheenRoughnessMap.value=d.sheenRoughnessMap,t(d.sheenRoughnessMap,m.sheenRoughnessMapTransform))),d.clearcoat>0&&(m.clearcoat.value=d.clearcoat,m.clearcoatRoughness.value=d.clearcoatRoughness,d.clearcoatMap&&(m.clearcoatMap.value=d.clearcoatMap,t(d.clearcoatMap,m.clearcoatMapTransform)),d.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=d.clearcoatRoughnessMap,t(d.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),d.clearcoatNormalMap&&(m.clearcoatNormalMap.value=d.clearcoatNormalMap,t(d.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(d.clearcoatNormalScale),d.side===Un&&m.clearcoatNormalScale.value.negate())),d.dispersion>0&&(m.dispersion.value=d.dispersion),d.retroreflectivity>0&&(m.retroreflectivity.value=d.retroreflectivity),d.iridescence>0&&(m.iridescence.value=d.iridescence,m.iridescenceIOR.value=d.iridescenceIOR,m.iridescenceThicknessMinimum.value=d.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=d.iridescenceThicknessRange[1],d.iridescenceMap&&(m.iridescenceMap.value=d.iridescenceMap,t(d.iridescenceMap,m.iridescenceMapTransform)),d.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=d.iridescenceThicknessMap,t(d.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),d.transmission>0&&(m.transmission.value=d.transmission,m.transmissionSamplerMap.value=b.texture,m.transmissionSamplerSize.value.set(b.width,b.height),d.transmissionMap&&(m.transmissionMap.value=d.transmissionMap,t(d.transmissionMap,m.transmissionMapTransform)),m.thickness.value=d.thickness,d.thicknessMap&&(m.thicknessMap.value=d.thicknessMap,t(d.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=d.attenuationDistance,m.attenuationColor.value.copy(d.attenuationColor)),d.anisotropy>0&&(m.anisotropyVector.value.set(d.anisotropy*Math.cos(d.anisotropyRotation),d.anisotropy*Math.sin(d.anisotropyRotation)),d.anisotropyMap&&(m.anisotropyMap.value=d.anisotropyMap,t(d.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=d.specularIntensity,m.specularColor.value.copy(d.specularColor),d.specularColorMap&&(m.specularColorMap.value=d.specularColorMap,t(d.specularColorMap,m.specularColorMapTransform)),d.specularIntensityMap&&(m.specularIntensityMap.value=d.specularIntensityMap,t(d.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,d){d.matcap&&(m.matcap.value=d.matcap)}function _(m,d){let b=e.get(d).light;m.referencePosition.value.setFromMatrixPosition(b.matrixWorld),m.nearDistance.value=b.shadow.camera.near,m.farDistance.value=b.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:r}}function bM(i,e,t,n){let r={},s={},a=[],o=i.getParameter(i.MAX_UNIFORM_BUFFER_BINDINGS);function c(y,S){let M=S.program;n.uniformBlockBinding(y,M)}function l(y,S){let M=r[y.id];M===void 0&&(m(y),M=u(y),r[y.id]=M,y.addEventListener("dispose",b));let E=S.program;n.updateUBOMapping(y,E);let x=e.render.frame;s[y.id]!==x&&(f(y),s[y.id]=x)}function u(y){let S=h();y.__bindingPointIndex=S;let M=i.createBuffer(),E=y.__size,x=y.usage;return i.bindBuffer(i.UNIFORM_BUFFER,M),i.bufferData(i.UNIFORM_BUFFER,E,x),i.bindBuffer(i.UNIFORM_BUFFER,null),i.bindBufferBase(i.UNIFORM_BUFFER,S,M),M}function h(){for(let y=0;y<o;y++)if(a.indexOf(y)===-1)return a.push(y),y;return ht("WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function f(y){let S=r[y.id],M=y.uniforms,E=y.__cache;i.bindBuffer(i.UNIFORM_BUFFER,S);for(let x=0,T=M.length;x<T;x++){let A=M[x];if(Array.isArray(A))for(let O=0,P=A.length;O<P;O++)p(A[O],x,O,E);else p(A,x,0,E)}i.bindBuffer(i.UNIFORM_BUFFER,null)}function p(y,S,M,E){if(_(y,S,M,E)===!0){let x=y.__offset,T=y.value;if(Array.isArray(T)){let A=0;for(let O=0;O<T.length;O++){let P=T[O],B=d(P);g(P,y.__data,A),typeof P!="number"&&typeof P!="boolean"&&!P.isMatrix3&&!ArrayBuffer.isView(P)&&(A+=B.storage/Float32Array.BYTES_PER_ELEMENT)}}else g(T,y.__data,0);i.bufferSubData(i.UNIFORM_BUFFER,x,y.__data)}}function g(y,S,M){typeof y=="number"||typeof y=="boolean"?S[0]=y:y.isMatrix3?(S[0]=y.elements[0],S[1]=y.elements[1],S[2]=y.elements[2],S[3]=0,S[4]=y.elements[3],S[5]=y.elements[4],S[6]=y.elements[5],S[7]=0,S[8]=y.elements[6],S[9]=y.elements[7],S[10]=y.elements[8],S[11]=0):ArrayBuffer.isView(y)?S.set(new y.constructor(y.buffer,y.byteOffset,S.length)):y.toArray(S,M)}function _(y,S,M,E){let x=y.value,T=S+"_"+M;if(E[T]===void 0)return typeof x=="number"||typeof x=="boolean"?E[T]=x:ArrayBuffer.isView(x)?E[T]=x.slice():E[T]=x.clone(),!0;{let A=E[T];if(typeof x=="number"||typeof x=="boolean"){if(A!==x)return E[T]=x,!0}else{if(ArrayBuffer.isView(x))return!0;if(A.equals(x)===!1)return A.copy(x),!0}}return!1}function m(y){let S=y.uniforms,M=0,E=16;for(let T=0,A=S.length;T<A;T++){let O=Array.isArray(S[T])?S[T]:[S[T]];for(let P=0,B=O.length;P<B;P++){let C=O[P],U=Array.isArray(C.value)?C.value:[C.value];for(let I=0,D=U.length;I<D;I++){let W=U[I],L=d(W),z=M%E,j=z%L.boundary,K=z+j;M+=j,K!==0&&E-K<L.storage&&(M+=E-K),C.__data=new Float32Array(L.storage/Float32Array.BYTES_PER_ELEMENT),C.__offset=M,M+=L.storage}}}let x=M%E;return x>0&&(M+=E-x),y.__size=M,y.__cache={},this}function d(y){let S={boundary:0,storage:0};return typeof y=="number"||typeof y=="boolean"?(S.boundary=4,S.storage=4):y.isVector2?(S.boundary=8,S.storage=8):y.isVector3||y.isColor?(S.boundary=16,S.storage=12):y.isVector4?(S.boundary=16,S.storage=16):y.isMatrix3?(S.boundary=48,S.storage=48):y.isMatrix4?(S.boundary=64,S.storage=64):y.isTexture?it("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(y)?(S.boundary=16,S.storage=y.byteLength):it("WebGLRenderer: Unsupported uniform value type.",y),S}function b(y){let S=y.target;S.removeEventListener("dispose",b);let M=a.indexOf(S.__bindingPointIndex);a.splice(M,1),i.deleteBuffer(r[S.id]),delete r[S.id],delete s[S.id]}function v(){for(let y in r)i.deleteBuffer(r[y]);a=[],r={},s={}}return{bind:c,update:l,dispose:v}}var MM=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),zi=null;function SM(){return zi===null&&(zi=new js(MM,16,16,Ir,jn),zi.name="DFG_LUT",zi.minFilter=Ht,zi.magFilter=Ht,zi.wrapS=ci,zi.wrapT=ci,zi.generateMipmaps=!1,zi.needsUpdate=!0),zi}var Dc=class{constructor(e={}){let{canvas:t=_m(),context:n=null,depth:r=!0,stencil:s=!1,alpha:a=!1,antialias:o=!1,premultipliedAlpha:c=!0,preserveDrawingBuffer:l=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:h=!1,reversedDepthBuffer:f=!1,outputBufferType:p=En}=e;this.isWebGLRenderer=!0;let g;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");g=n.getContextAttributes().alpha}else g=a;let _=p,m=new Set([$l,Kl,jl]),d=new Set([En,Mi,aa,oa,ql,Yl]),b=new Uint32Array(4),v=new Int32Array(4),y=new F,S=null,M=null,E=[],x=[],T=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Yn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let A=this,O=!1,P=null,B=null,C=null,U=null;this._outputColorSpace=Xt;let I=0,D=0,W=null,L=-1,z=null,j=new Ut,K=new Ut,ae=null,oe=new tt(0),V=0,ce=t.width,k=t.height,Y=1,_e=null,Pe=null,ge=new Ut(0,0,ce,k),ke=new Ut(0,0,ce,k),ft=!1,ve=new Ks,Te=!1,Ze=!1,Re=new Ke,J=new F,ne=new Ut,se={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},fe=!1;function ye(){return W===null?Y:1}let H=n;function et(R,X){return t.getContext(R,X)}let Be,N,w,G,$,re,ue,pe,ie,ee,me,Se,Ee,Ae,Xe,je,st,q,Ce,he,Ie,Le,xe;try{let R={alpha:!0,depth:r,stencil:s,antialias:o,premultipliedAlpha:c,preserveDrawingBuffer:l,powerPreference:u,failIfMajorPerformanceCaveat:h};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"186"}`),t.addEventListener("webglcontextlost",yt,!1),t.addEventListener("webglcontextrestored",ze,!1),t.addEventListener("webglcontextcreationerror",we,!1),H===null){let X="webgl2";if(H=et(X,R),H===null)throw et(X)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}Qe()}catch(R){throw t.removeEventListener("webglcontextlost",yt,!1),t.removeEventListener("webglcontextrestored",ze,!1),t.removeEventListener("webglcontextcreationerror",we,!1),ht("WebGLRenderer: "+R.message),R}function Qe(){Be=new Iv(H),Be.init(),Ie=new gM(H,Be),N=new vv(H,Be,e,Ie),w=new pM(H,Be),N.reversedDepthBuffer&&f&&w.buffers.depth.setReversed(!0),B=H.createFramebuffer(),C=H.createFramebuffer(),U=H.createFramebuffer(),G=new Nv(H),$=new eM,re=new mM(H,Be,w,$,N,Ie,G),ue=new Cv(A),pe=new Ux(H),Le=new yv(H,pe),ie=new Pv(H,pe,G,Le),ee=new Uv(H,ie,pe,Le,G),q=new Dv(H,N,re),Xe=new bv($),me=new Qb(A,ue,Be,N,Le,Xe),Se=new vM(A,$),Ee=new nM,Ae=new lM(Be),st=new xv(A,ue,w,ee,g,c),je=new dM(A,ee,N),xe=new bM(H,G,N,w),Ce=new _v(H,Be,G),he=new Lv(H,Be,G),G.programs=me.programs,A.capabilities=N,A.extensions=Be,A.properties=$,A.renderLists=Ee,A.shadowMap=je,A.state=w,A.info=G}_!==En&&(T=new Ov(_,t.width,t.height,o,r,s));let $e=new sf(A,H);this.xr=$e,this.getContext=function(){return H},this.getContextAttributes=function(){return H.getContextAttributes()},this.forceContextLoss=function(){let R=Be.get("WEBGL_lose_context");R&&R.loseContext()},this.forceContextRestore=function(){let R=Be.get("WEBGL_lose_context");R&&R.restoreContext()},this.getPixelRatio=function(){return Y},this.setPixelRatio=function(R){R!==void 0&&(Y=R,this.setSize(ce,k,!1))},this.getSize=function(R){return R.set(ce,k)},this.setSize=function(R,X,le=!0){if($e.isPresenting){it("WebGLRenderer: Can't change size while VR device is presenting.");return}ce=R,k=X,t.width=Math.floor(R*Y),t.height=Math.floor(X*Y),le===!0&&(t.style.width=R+"px",t.style.height=X+"px"),T!==null&&T.setSize(t.width,t.height),this.setViewport(0,0,R,X)},this.getDrawingBufferSize=function(R){return R.set(ce*Y,k*Y).floor()},this.setDrawingBufferSize=function(R,X,le){ce=R,k=X,Y=le,t.width=Math.floor(R*le),t.height=Math.floor(X*le),this.setViewport(0,0,R,X)},this.setEffects=function(R){if(_===En){ht("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(R){for(let X=0;X<R.length;X++)if(R[X].isOutputPass===!0){it("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}T.setEffects(R||[])},this.getCurrentViewport=function(R){return R.copy(j)},this.getViewport=function(R){return R.copy(ge)},this.setViewport=function(R,X,le,Q){R.isVector4?ge.set(R.x,R.y,R.z,R.w):ge.set(R,X,le,Q),w.viewport(j.copy(ge).multiplyScalar(Y).round())},this.getScissor=function(R){return R.copy(ke)},this.setScissor=function(R,X,le,Q){R.isVector4?ke.set(R.x,R.y,R.z,R.w):ke.set(R,X,le,Q),w.scissor(K.copy(ke).multiplyScalar(Y).round())},this.getScissorTest=function(){return ft},this.setScissorTest=function(R){w.setScissorTest(ft=R)},this.setOpaqueSort=function(R){_e=R},this.setTransparentSort=function(R){Pe=R},this.getClearColor=function(R){return R.copy(st.getClearColor())},this.setClearColor=function(){st.setClearColor(...arguments)},this.getClearAlpha=function(){return st.getClearAlpha()},this.setClearAlpha=function(){st.setClearAlpha(...arguments)},this.clear=function(R=!0,X=!0,le=!0){let Q=0;if(R){let te=!1;if(W!==null){let De=W.texture.format;te=m.has(De)}if(te){let De=W.texture.type,Ve=d.has(De),Ne=st.getClearColor(),Ge=st.getClearAlpha(),Je=Ne.r,pt=Ne.g,_t=Ne.b;Ve?(b[0]=Je,b[1]=pt,b[2]=_t,b[3]=Ge,H.clearBufferuiv(H.COLOR,0,b)):(v[0]=Je,v[1]=pt,v[2]=_t,v[3]=Ge,H.clearBufferiv(H.COLOR,0,v))}else Q|=H.COLOR_BUFFER_BIT}X&&(Q|=H.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),le&&(Q|=H.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),Q!==0&&H.clear(Q)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(R){R.setRenderer(this),P=R},this.dispose=function(){t.removeEventListener("webglcontextlost",yt,!1),t.removeEventListener("webglcontextrestored",ze,!1),t.removeEventListener("webglcontextcreationerror",we,!1),st.dispose(),Ee.dispose(),Ae.dispose(),$.dispose(),ue.dispose(),ee.dispose(),Le.dispose(),xe.dispose(),me.dispose(),$e.dispose(),$e.removeEventListener("sessionstart",di),$e.removeEventListener("sessionend",vn),ei.stop()};function yt(R){R.preventDefault(),Ba("WebGLRenderer: Context Lost."),O=!0}function ze(){Ba("WebGLRenderer: Context Restored."),O=!1;let R=G.autoReset,X=je.enabled,le=je.autoUpdate,Q=je.needsUpdate,te=je.type;Qe(),G.autoReset=R,je.enabled=X,je.autoUpdate=le,je.needsUpdate=Q,je.type=te}function we(R){ht("WebGLRenderer: A WebGL context could not be created. Reason: ",R.statusMessage)}function ut(R){let X=R.target;X.removeEventListener("dispose",ut),gt(X)}function gt(R){lt(R),$.remove(R)}function lt(R){let X=$.get(R).programs;X!==void 0&&(X.forEach(function(le){me.releaseProgram(le)}),R.isShaderMaterial&&me.releaseShaderCache(R))}this.renderBufferDirect=function(R,X,le,Q,te,De){X===null&&(X=se);let Ve=te.isMesh&&te.matrixWorld.determinantAffine()<0,Ne=gn(R,X,le,Q,te);w.setMaterial(Q,Ve);let Ge=le.index,Je=1;if(Q.wireframe===!0){if(Ge=ie.getWireframeAttribute(le),Ge===void 0)return;Je=2}let pt=le.drawRange,_t=le.attributes.position,qe=pt.start*Je,wt=(pt.start+pt.count)*Je;De!==null&&(qe=Math.max(qe,De.start*Je),wt=Math.min(wt,(De.start+De.count)*Je)),Ge!==null?(qe=Math.max(qe,0),wt=Math.min(wt,Ge.count)):_t!=null&&(qe=Math.max(qe,0),wt=Math.min(wt,_t.count));let Yt=wt-qe;if(Yt<0||Yt===1/0)return;Le.setup(te,Q,Ne,le,Ge);let Lt,Nt=Ce;if(Ge!==null&&(Lt=pe.get(Ge),Nt=he,Nt.setIndex(Lt)),te.isMesh)Q.wireframe===!0?(w.setLineWidth(Q.wireframeLinewidth*ye()),Nt.setMode(H.LINES)):Nt.setMode(H.TRIANGLES);else if(te.isLine){let cn=Q.linewidth;cn===void 0&&(cn=1),w.setLineWidth(cn*ye()),te.isLineSegments?Nt.setMode(H.LINES):te.isLineLoop?Nt.setMode(H.LINE_LOOP):Nt.setMode(H.LINE_STRIP)}else te.isPoints?Nt.setMode(H.POINTS):te.isSprite&&Nt.setMode(H.TRIANGLES);if(te.isBatchedMesh)if(Be.get("WEBGL_multi_draw"))Nt.renderMultiDraw(te._multiDrawStarts,te._multiDrawCounts,te._multiDrawCount);else{let cn=te._multiDrawStarts,He=te._multiDrawCounts,xn=te._multiDrawCount,St=Ge?pe.get(Ge).bytesPerElement:1,On=$.get(Q).currentProgram.getUniforms();for(let ni=0;ni<xn;ni++)On.setValue(H,"_gl_DrawID",ni),Nt.render(cn[ni]/St,He[ni])}else if(te.isInstancedMesh)Nt.renderInstances(qe,Yt,te.count);else if(le.isInstancedBufferGeometry){let cn=le._maxInstanceCount!==void 0?le._maxInstanceCount:1/0,He=Math.min(le.instanceCount,cn);Nt.renderInstances(qe,Yt,He)}else Nt.render(qe,Yt)};function zt(R,X,le,Q){P!==null&&R.isNodeMaterial&&P.setObject(Q,R),Te===!0&&Xe.setState(R,le,!1),R.transparent===!0&&R.side===_n&&R.forceSinglePass===!1?(R.side=Un,R.needsUpdate=!0,qi(R,X,Q),R.side=Hn,R.needsUpdate=!0,qi(R,X,Q),R.side=_n):qi(R,X,Q)}this.compile=function(R,X,le=null){le===null&&(le=R),P!==null&&P.renderStart(R,X,le),M=Ae.get(le),M.init(X),x.push(M),le.traverseVisible(function(te){te.isLight&&te.layers.test(X.layers)&&(M.pushLight(te),te.castShadow&&M.pushShadow(te))}),R!==le&&R.traverseVisible(function(te){te.isLight&&te.layers.test(X.layers)&&(M.pushLight(te),te.castShadow&&M.pushShadow(te))}),M.setupLights(),P!==null&&P.updateLights(M.state.lightsArray),Ze=this.localClippingEnabled,Te=Xe.init(this.clippingPlanes,Ze),Te===!0&&Xe.setGlobalState(this.clippingPlanes,X),P!==null&&je.render(M.state.shadowsArray,le,X);let Q=new Set;return R.traverse(function(te){if(!(te.isMesh||te.isPoints||te.isLine||te.isSprite))return;let De=te.material;if(De)if(Array.isArray(De))for(let Ve=0;Ve<De.length;Ve++){let Ne=De[Ve];zt(Ne,le,X,te),Q.add(Ne)}else zt(De,le,X,te),Q.add(De)}),M=x.pop(),P!==null&&P.renderEnd(),Q},this.compileAsync=function(R,X,le=null){let Q=this.compile(R,X,le);return new Promise(te=>{function De(){if(Q.forEach(function(Ve){let Ge=$.get(Ve).currentProgram;(Ge===void 0||Ge.isReady())&&Q.delete(Ve)}),Q.size===0){te(R);return}setTimeout(De,10)}Be.get("KHR_parallel_shader_compile")!==null?De():setTimeout(De,10)})};let qt=null;function Qn(R){qt&&qt(R)}function di(){ei.stop()}function vn(){ei.start()}let ei=new Zm;ei.setAnimationLoop(Qn),typeof self<"u"&&ei.setContext(self),this.setAnimationLoop=function(R){qt=R,$e.setAnimationLoop(R),R===null?ei.stop():ei.start()},$e.addEventListener("sessionstart",di),$e.addEventListener("sessionend",vn),this.render=function(R,X){if(X!==void 0&&X.isCamera!==!0){ht("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(O===!0)return;P!==null&&P.renderStart(R,X);let le=$e.enabled===!0&&$e.isPresenting===!0,Q=T!==null&&(W===null||le)&&T.begin(A,W);if(R.matrixWorldAutoUpdate===!0&&R.updateMatrixWorld(),X.parent===null&&X.matrixWorldAutoUpdate===!0&&X.updateMatrixWorld(),$e.enabled===!0&&$e.isPresenting===!0&&(T===null||T.isCompositing()===!1)&&($e.cameraAutoUpdate===!0&&$e.updateCamera(X),X=$e.getCamera()),R.isScene===!0&&R.onBeforeRender(A,R,X,W),M=Ae.get(R,x.length),M.init(X),M.state.textureUnits=re.getTextureUnits(),x.push(M),Re.multiplyMatrices(X.projectionMatrix,X.matrixWorldInverse),ve.setFromProjectionMatrix(Re,yi,X.reversedDepth),Ze=this.localClippingEnabled,Te=Xe.init(this.clippingPlanes,Ze),S=Ee.get(R,E.length),S.init(),E.push(S),$e.enabled===!0&&$e.isPresenting===!0){let Ve=A.xr.getDepthSensingMesh();Ve!==null&&Si(Ve,X,-1/0,A.sortObjects)}Si(R,X,0,A.sortObjects),S.finish(),P!==null&&P.updateLights(M.state.lightsArray),A.sortObjects===!0&&S.sort(_e,Pe),fe=$e.enabled===!1||$e.isPresenting===!1||$e.hasDepthSensing()===!1,fe&&st.addToRenderList(S,R),this.info.render.frame++,this.info.autoReset===!0&&this.info.reset(),Te===!0&&Xe.beginShadows();let te=M.state.shadowsArray;if(je.render(te,R,X),Te===!0&&Xe.endShadows(),(Q&&T.hasRenderPass())===!1){let Ve=S.opaque,Ne=S.transmissive;if(M.setupLights(),X.isArrayCamera){let Ge=X.cameras;if(Ne.length>0)for(let Je=0,pt=Ge.length;Je<pt;Je++){let _t=Ge[Je];Xi(Ve,Ne,R,_t)}fe&&st.render(R);for(let Je=0,pt=Ge.length;Je<pt;Je++){let _t=Ge[Je];Rn(S,R,_t,_t.viewport)}}else Ne.length>0&&Xi(Ve,Ne,R,X),fe&&st.render(R),Rn(S,R,X)}W!==null&&D===0&&(re.updateMultisampleRenderTarget(W),re.updateRenderTargetMipmap(W)),Q&&T.end(A),R.isScene===!0&&R.onAfterRender(A,R,X),Le.resetDefaultState(),L=-1,z=null,x.pop(),x.length>0?(M=x[x.length-1],re.setTextureUnits(M.state.textureUnits),Te===!0&&Xe.setGlobalState(A.clippingPlanes,M.state.camera)):M=null,E.pop(),E.length>0?S=E[E.length-1]:S=null,P!==null&&P.renderEnd()};function Si(R,X,le,Q){if(R.visible===!1)return;if(R.layers.test(X.layers)){if(R.isGroup)le=R.renderOrder;else if(R.isLOD)R.autoUpdate===!0&&R.update(X);else if(R.isLightProbeGrid)M.pushLightProbeGrid(R);else if(R.isLight)M.pushLight(R),R.castShadow&&M.pushShadow(R);else if(R.isSprite){if(!R.frustumCulled||R.intersectsFrustum(ve)){Q&&ne.setFromMatrixPosition(R.matrixWorld).applyMatrix4(Re);let Ve=ee.update(R),Ne=R.material;Ne.visible&&S.push(R,Ve,Ne,le,ne.z,null,X)}}else if((R.isMesh||R.isLine||R.isPoints)&&(!R.frustumCulled||R.intersectsFrustum(ve))){let Ve=ee.update(R),Ne=R.material;if(Q&&(R.boundingSphere!==void 0?(R.boundingSphere===null&&R.computeBoundingSphere(),ne.copy(R.boundingSphere.center)):(Ve.boundingSphere===null&&Ve.computeBoundingSphere(),ne.copy(Ve.boundingSphere.center)),ne.applyMatrix4(R.matrixWorld).applyMatrix4(Re)),Array.isArray(Ne)){let Ge=Ve.groups;for(let Je=0,pt=Ge.length;Je<pt;Je++){let _t=Ge[Je],qe=Ne[_t.materialIndex];qe&&qe.visible&&S.push(R,Ve,qe,le,ne.z,_t,X)}}else Ne.visible&&S.push(R,Ve,Ne,le,ne.z,null,X)}}let De=R.children;for(let Ve=0,Ne=De.length;Ve<Ne;Ve++)Si(De[Ve],X,le,Q)}function Rn(R,X,le,Q){let{opaque:te,transmissive:De,transparent:Ve}=R;M.setupLightsView(le),Te===!0&&Xe.setGlobalState(A.clippingPlanes,le),Q&&w.viewport(j.copy(Q)),te.length>0&&It(te,X,le),De.length>0&&It(De,X,le),Ve.length>0&&It(Ve,X,le),w.buffers.depth.setTest(!0),w.buffers.depth.setMask(!0),w.buffers.color.setMask(!0),w.setPolygonOffset(!1)}function Xi(R,X,le,Q){if((le.isScene===!0?le.overrideMaterial:null)!==null)return;if(M.state.transmissionRenderTarget[Q.id]===void 0){let qe=Be.has("EXT_color_buffer_half_float")||Be.has("EXT_color_buffer_float");M.state.transmissionRenderTarget[Q.id]=new fn(1,1,{generateMipmaps:!0,type:qe?jn:En,minFilter:bi,samples:Math.max(4,N.samples),stencilBuffer:s,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:vt.workingColorSpace})}let De=M.state.transmissionRenderTarget[Q.id],Ve=Q.viewport||j;De.setSize(Ve.z*A.transmissionResolutionScale,Ve.w*A.transmissionResolutionScale);let Ne=A.getRenderTarget(),Ge=A.getActiveCubeFace(),Je=A.getActiveMipmapLevel();A.setRenderTarget(De),A.getClearColor(oe),V=A.getClearAlpha(),V<1&&A.setClearColor(16777215,.5),A.clear(),fe&&st.render(le);let pt=A.toneMapping;A.toneMapping=Yn;let _t=Q.viewport;if(Q.viewport!==void 0&&(Q.viewport=void 0),M.setupLightsView(Q),Te===!0&&Xe.setGlobalState(A.clippingPlanes,Q),It(R,le,Q),re.updateMultisampleRenderTarget(De),re.updateRenderTargetMipmap(De),Be.has("WEBGL_multisampled_render_to_texture")===!1){let qe=!1;for(let wt=0,Yt=X.length;wt<Yt;wt++){let Lt=X[wt],{object:Nt,geometry:cn,material:He,group:xn}=Lt;if(He.side===_n&&Nt.layers.test(Q.layers)){let St=He.side;He.side=Un,He.needsUpdate=!0,Lr(Nt,le,Q,cn,He,xn),He.side=St,He.needsUpdate=!0,qe=!0}}qe===!0&&(re.updateMultisampleRenderTarget(De),re.updateRenderTargetMipmap(De))}A.setRenderTarget(Ne,Ge,Je),A.setClearColor(oe,V),_t!==void 0&&(Q.viewport=_t),A.toneMapping=pt}function It(R,X,le){let Q=X.isScene===!0?X.overrideMaterial:null;for(let te=0,De=R.length;te<De;te++){let Ve=R[te],{object:Ne,geometry:Ge,group:Je}=Ve,pt=Ve.material;pt.allowOverride===!0&&Q!==null&&(pt=Q),Ne.layers.test(le.layers)&&Lr(Ne,X,le,Ge,pt,Je)}}function Lr(R,X,le,Q,te,De){P!==null&&te.isNodeMaterial&&P.setObject(R,te),R.onBeforeRender(A,X,le,Q,te,De),R.modelViewMatrix.multiplyMatrices(le.matrixWorldInverse,R.matrixWorld),R.normalMatrix.getNormalMatrix(R.modelViewMatrix),te.onBeforeRender(A,X,le,Q,R,De),te.transparent===!0&&te.side===_n&&te.forceSinglePass===!1?(te.side=Un,te.needsUpdate=!0,A.renderBufferDirect(le,X,Q,te,R,De),te.side=Hn,te.needsUpdate=!0,A.renderBufferDirect(le,X,Q,te,R,De),te.side=_n):A.renderBufferDirect(le,X,Q,te,R,De),R.onAfterRender(A,X,le,Q,te,De)}function qi(R,X,le){X.isScene!==!0&&(X=se);let Q=$.get(R),te=M.state.lights,De=M.state.shadowsArray,Ve=te.state.version,Ne=me.getParameters(R,te.state,De,X,le,M.state.lightProbeGridArray),Ge=me.getProgramCacheKey(Ne),Je=Q.programs;Q.environment=R.isMeshStandardMaterial||R.isMeshLambertMaterial||R.isMeshPhongMaterial?X.environment:null,Q.fog=X.fog;let pt=R.isMeshStandardMaterial||R.isMeshLambertMaterial&&!R.envMap||R.isMeshPhongMaterial&&!R.envMap;Q.envMap=ue.get(R.envMap||Q.environment,pt),Q.envMapRotation=Q.environment!==null&&R.envMap===null?X.environmentRotation:R.envMapRotation,Je===void 0&&(R.addEventListener("dispose",ut),Je=new Map,Q.programs=Je);let _t=Je.get(Ge);if(_t!==void 0){if(Q.currentProgram===_t&&Q.lightsStateVersion===Ve)return Yi(R,Ne),_t}else Ne.uniforms=me.getUniforms(R),P!==null&&R.isNodeMaterial&&P.build(R,le,Ne),R.onBeforeCompile(Ne,A),_t=me.acquireProgram(Ne,Ge),Je.set(Ge,_t),Q.uniforms=Ne.uniforms;let qe=Q.uniforms;return(!R.isShaderMaterial&&!R.isRawShaderMaterial||R.clipping===!0)&&(qe.clippingPlanes=Xe.uniform),Yi(R,Ne),Q.needsLights=Kc(R),Q.lightsStateVersion=Ve,Q.needsLights&&(qe.ambientLightColor.value=te.state.ambient,qe.lightProbe.value=te.state.probe,qe.sunLights.value=te.state.sun,qe.sunLightShadows.value=te.state.sunShadow,qe.directionalLights.value=te.state.directional,qe.directionalLightShadows.value=te.state.directionalShadow,qe.spotLights.value=te.state.spot,qe.spotLightShadows.value=te.state.spotShadow,qe.rectAreaLights.value=te.state.rectArea,qe.ltc_1.value=te.state.rectAreaLTC1,qe.ltc_2.value=te.state.rectAreaLTC2,qe.pointLights.value=te.state.point,qe.pointLightShadows.value=te.state.pointShadow,qe.hemisphereLights.value=te.state.hemi,qe.sunShadowMatrix.value=te.state.sunShadowMatrix,qe.sunShadowCascade.value=te.state.sunShadowCascade,qe.directionalShadowMatrix.value=te.state.directionalShadowMatrix,qe.spotLightMatrix.value=te.state.spotLightMatrix,qe.spotLightMap.value=te.state.spotLightMap,qe.pointShadowMatrix.value=te.state.pointShadowMatrix),Q.lightProbeGrid=M.state.lightProbeGridArray.length>0,Q.currentProgram=_t,Q.uniformsList=null,_t}function os(R){if(R.uniformsList===null){let X=R.currentProgram.getUniforms();R.uniformsList=ha.seqWithValue(X.seq,R.uniforms)}return R.uniformsList}function Yi(R,X){let le=$.get(R);le.outputColorSpace=X.outputColorSpace,le.batching=X.batching,le.batchingColor=X.batchingColor,le.instancing=X.instancing,le.instancingColor=X.instancingColor,le.instancingMorph=X.instancingMorph,le.skinning=X.skinning,le.morphTargets=X.morphTargets,le.morphNormals=X.morphNormals,le.morphColors=X.morphColors,le.morphTargetsCount=X.morphTargetsCount,le.numClippingPlanes=X.numClippingPlanes,le.numIntersection=X.numClipIntersection,le.vertexAlphas=X.vertexAlphas,le.vertexTangents=X.vertexTangents,le.toneMapping=X.toneMapping}function ti(R,X){if(R.length===0)return null;if(R.length===1)return R[0].texture!==null?R[0]:null;y.setFromMatrixPosition(X.matrixWorld);for(let le=0,Q=R.length;le<Q;le++){let te=R[le];if(te.texture!==null&&te.boundingBox.containsPoint(y))return te}return null}function gn(R,X,le,Q,te){X.isScene!==!0&&(X=se),re.resetTextureUnits();let De=X.fog,Ve=Q.isMeshStandardMaterial||Q.isMeshLambertMaterial||Q.isMeshPhongMaterial?X.environment:null,Ne=W===null?A.outputColorSpace:W.isXRRenderTarget===!0?W.texture.colorSpace:vt.workingColorSpace,Ge=Q.isMeshStandardMaterial||Q.isMeshLambertMaterial&&!Q.envMap||Q.isMeshPhongMaterial&&!Q.envMap,Je=ue.get(Q.envMap||Ve,Ge),pt=Q.vertexColors===!0&&!!le.attributes.color&&le.attributes.color.itemSize===4,_t=!!le.attributes.tangent&&(!!Q.normalMap||Q.anisotropy>0),qe=!!le.morphAttributes.position,wt=!!le.morphAttributes.normal,Yt=!!le.morphAttributes.color,Lt=Yn;Q.toneMapped&&(W===null||W.isXRRenderTarget===!0)&&(Lt=A.toneMapping);let Nt=le.morphAttributes.position||le.morphAttributes.normal||le.morphAttributes.color,cn=Nt!==void 0?Nt.length:0,He=$.get(Q),xn=M.state.lights;if(Te===!0&&(Ze===!0||R!==z)){let Ot=R===z&&Q.id===L;Xe.setState(Q,R,Ot)}let St=!1;Q.version===He.__version?(He.needsLights&&He.lightsStateVersion!==xn.state.version||He.outputColorSpace!==Ne||te.isBatchedMesh&&He.batching===!1||!te.isBatchedMesh&&He.batching===!0||te.isBatchedMesh&&He.batchingColor===!0&&te._colorsTexture===null||te.isBatchedMesh&&He.batchingColor===!1&&te._colorsTexture!==null||te.isInstancedMesh&&He.instancing===!1||!te.isInstancedMesh&&He.instancing===!0||te.isSkinnedMesh&&He.skinning===!1||!te.isSkinnedMesh&&He.skinning===!0||te.isInstancedMesh&&He.instancingColor===!0&&te.instanceColor===null||te.isInstancedMesh&&He.instancingColor===!1&&te.instanceColor!==null||te.isInstancedMesh&&He.instancingMorph===!0&&te.morphTexture===null||te.isInstancedMesh&&He.instancingMorph===!1&&te.morphTexture!==null||He.envMap!==Je||Q.fog===!0&&He.fog!==De||He.numClippingPlanes!==void 0&&(He.numClippingPlanes!==Xe.numPlanes||He.numIntersection!==Xe.numIntersection)||He.vertexAlphas!==pt||He.vertexTangents!==_t||He.morphTargets!==qe||He.morphNormals!==wt||He.morphColors!==Yt||He.toneMapping!==Lt||He.morphTargetsCount!==cn||!!He.lightProbeGrid!=M.state.lightProbeGridArray.length>0)&&(St=!0):(St=!0,He.__version=Q.version);let On=He.currentProgram;St===!0&&(On=qi(Q,X,te),P&&Q.isNodeMaterial&&P.onUpdateProgram(Q,On,He));let ni=!1,wi=!1,mr=!1,Tt=On.getUniforms(),Bt=He.uniforms;if(w.useProgram(On.program)&&(ni=!0,wi=!0,mr=!0),Q.id!==L&&(L=Q.id,wi=!0),He.needsLights){let Ot=ti(M.state.lightProbeGridArray,te);He.lightProbeGrid!==Ot&&(He.lightProbeGrid=Ot,wi=!0)}if(ni||z!==R){w.buffers.depth.getReversed()&&R.reversedDepth!==!0&&(R._reversedDepth=!0,R.updateProjectionMatrix()),Tt.setValue(H,"projectionMatrix",R.projectionMatrix),Tt.setValue(H,"viewMatrix",R.matrixWorldInverse);let Ti=Tt.map.cameraPosition;Ti!==void 0&&Ti.setValue(H,J.setFromMatrixPosition(R.matrixWorld)),N.logarithmicDepthBuffer&&Tt.setValue(H,"logDepthBufFC",2/(Math.log(R.far+1)/Math.LN2)),(Q.isMeshPhongMaterial||Q.isMeshToonMaterial||Q.isMeshLambertMaterial||Q.isMeshBasicMaterial||Q.isMeshStandardMaterial||Q.isShaderMaterial)&&Tt.setValue(H,"isOrthographic",R.isOrthographicCamera===!0),z!==R&&(z=R,wi=!0,mr=!0)}if(He.needsLights&&(xn.state.sunShadowMap.length>0&&Tt.setValue(H,"sunShadowMap",xn.state.sunShadowMap,re),xn.state.directionalShadowMap.length>0&&Tt.setValue(H,"directionalShadowMap",xn.state.directionalShadowMap,re),xn.state.spotShadowMap.length>0&&Tt.setValue(H,"spotShadowMap",xn.state.spotShadowMap,re),xn.state.pointShadowMap.length>0&&Tt.setValue(H,"pointShadowMap",xn.state.pointShadowMap,re)),te.isSkinnedMesh){Tt.setOptional(H,te,"bindMatrix"),Tt.setOptional(H,te,"bindMatrixInverse");let Ot=te.skeleton;Ot&&(Ot.boneTexture===null&&Ot.computeBoneTexture(),Tt.setValue(H,"boneTexture",Ot.boneTexture,re))}te.isBatchedMesh&&(Tt.setOptional(H,te,"batchingTexture"),Tt.setValue(H,"batchingTexture",te._matricesTexture,re),Tt.setOptional(H,te,"batchingIdTexture"),Tt.setValue(H,"batchingIdTexture",te._indirectTexture,re),Tt.setOptional(H,te,"batchingColorTexture"),te._colorsTexture!==null&&Tt.setValue(H,"batchingColorTexture",te._colorsTexture,re));let Ei=le.morphAttributes;if((Ei.position!==void 0||Ei.normal!==void 0||Ei.color!==void 0)&&q.update(te,le,On),(wi||He.receiveShadow!==te.receiveShadow)&&(He.receiveShadow=te.receiveShadow,Tt.setValue(H,"receiveShadow",te.receiveShadow)),(Q.isMeshStandardMaterial||Q.isMeshLambertMaterial||Q.isMeshPhongMaterial)&&Q.envMap===null&&X.environment!==null&&(Bt.envMapIntensity.value=X.environmentIntensity),Bt.dfgLUT!==void 0&&(Bt.dfgLUT.value=SM()),wi){if(Tt.setValue(H,"toneMappingExposure",A.toneMappingExposure),He.needsLights&&jc(Bt,mr),De&&Q.fog===!0&&Se.refreshFogUniforms(Bt,De),Se.refreshMaterialUniforms(Bt,Q,Y,k,M.state.transmissionRenderTarget[R.id]),He.needsLights&&He.lightProbeGrid){let Ot=He.lightProbeGrid;Bt.probesSH.value=Ot.texture,Bt.probesMin.value.copy(Ot.boundingBox.min),Bt.probesMax.value.copy(Ot.boundingBox.max),Bt.probesResolution.value.copy(Ot.resolution)}ha.upload(H,os(He),Bt,re)}if(Q.isShaderMaterial&&Q.uniformsNeedUpdate===!0&&(ha.upload(H,os(He),Bt,re),Q.uniformsNeedUpdate=!1),Q.isSpriteMaterial&&Tt.setValue(H,"center",te.center),Tt.setValue(H,"modelViewMatrix",te.modelViewMatrix),Tt.setValue(H,"normalMatrix",te.normalMatrix),Tt.setValue(H,"modelMatrix",te.matrixWorld),Q.uniformsGroups!==void 0){let Ot=Q.uniformsGroups;for(let Ti=0,de=Ot.length;Ti<de;Ti++){let Z=Ot[Ti];xe.update(Z,On),xe.bind(Z,On)}}return On}function jc(R,X){R.ambientLightColor.needsUpdate=X,R.lightProbe.needsUpdate=X,R.sunLights.needsUpdate=X,R.sunLightShadows.needsUpdate=X,R.directionalLights.needsUpdate=X,R.directionalLightShadows.needsUpdate=X,R.pointLights.needsUpdate=X,R.pointLightShadows.needsUpdate=X,R.spotLights.needsUpdate=X,R.spotLightShadows.needsUpdate=X,R.rectAreaLights.needsUpdate=X,R.hemisphereLights.needsUpdate=X}function Kc(R){return R.isMeshLambertMaterial||R.isMeshToonMaterial||R.isMeshPhongMaterial||R.isMeshStandardMaterial||R.isShadowMaterial||R.isShaderMaterial&&R.lights===!0}this.getActiveCubeFace=function(){return I},this.getActiveMipmapLevel=function(){return D},this.getRenderTarget=function(){return W},this.setRenderTargetTextures=function(R,X,le){let Q=$.get(R);Q.__autoAllocateDepthBuffer=R.resolveDepthBuffer===!1,Q.__autoAllocateDepthBuffer===!1&&(Q.__useRenderToTexture=!1),$.get(R.texture).__webglTexture=X,$.get(R.depthTexture).__webglTexture=Q.__autoAllocateDepthBuffer?void 0:le,Q.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(R,X){let le=$.get(R);le.__webglFramebuffer=X,le.__useDefaultFramebuffer=X===void 0},this.setRenderTarget=function(R,X=0,le=0){W=R,I=X,D=le;let Q=null,te=!1,De=!1;if(R){let Ne=$.get(R);if(Ne.__useDefaultFramebuffer!==void 0){w.bindFramebuffer(H.FRAMEBUFFER,Ne.__webglFramebuffer),j.copy(R.viewport),K.copy(R.scissor),ae=R.scissorTest,w.viewport(j),w.scissor(K),w.setScissorTest(ae),L=-1;return}else if(Ne.__webglFramebuffer===void 0)re.setupRenderTarget(R);else if(Ne.__hasExternalTextures)re.rebindTextures(R,$.get(R.texture).__webglTexture,$.get(R.depthTexture).__webglTexture);else if(R.depthBuffer){let pt=R.depthTexture;if(Ne.__boundDepthTexture!==pt){if(pt!==null&&$.has(pt)&&(R.width!==pt.image.width||R.height!==pt.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");re.setupDepthRenderbuffer(R)}}let Ge=R.texture;(Ge.isData3DTexture||Ge.isDataArrayTexture||Ge.isCompressedArrayTexture)&&(De=!0);let Je=$.get(R).__webglFramebuffer;R.isWebGLCubeRenderTarget?(Array.isArray(Je[X])?Q=Je[X][le]:Q=Je[X],te=!0):R.samples>0&&re.useMultisampledRTT(R)===!1?Q=$.get(R).__webglMultisampledFramebuffer:Array.isArray(Je)?Q=Je[le]:Q=Je,j.copy(R.viewport),K.copy(R.scissor),ae=R.scissorTest}else j.copy(ge).multiplyScalar(Y).floor(),K.copy(ke).multiplyScalar(Y).floor(),ae=ft;if(le!==0&&(Q=B),w.bindFramebuffer(H.FRAMEBUFFER,Q)&&w.drawBuffers(R,Q),w.viewport(j),w.scissor(K),w.setScissorTest(ae),te){let Ne=$.get(R.texture);H.framebufferTexture2D(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_CUBE_MAP_POSITIVE_X+X,Ne.__webglTexture,le)}else if(De){let Ne=X;for(let Ge=0;Ge<R.textures.length;Ge++){let Je=$.get(R.textures[Ge]);H.framebufferTextureLayer(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0+Ge,Je.__webglTexture,le,Ne)}}else if(R!==null&&le!==0){let Ne=$.get(R.texture);H.framebufferTexture2D(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,Ne.__webglTexture,le)}L=-1};function Nr(R){let X=$.get(R);return(X.__readFormat!==R.format||X.__readType!==R.type)&&(X.__readFormat=R.format,X.__readType=R.type,X.__formatReadable=N.textureFormatReadable(R.format),X.__typeReadable=N.textureTypeReadable(R.type)),X}this.readRenderTargetPixels=function(R,X,le,Q,te,De,Ve,Ne=0){if(!(R&&R.isWebGLRenderTarget)){ht("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ge=$.get(R).__webglFramebuffer;if(R.isWebGLCubeRenderTarget&&Ve!==void 0&&(Ge=Ge[Ve]),Ge){w.bindFramebuffer(H.FRAMEBUFFER,Ge);try{let Je=R.textures[Ne],pt=Je.format,_t=Je.type;R.textures.length>1&&H.readBuffer(H.COLOR_ATTACHMENT0+Ne);let qe=Nr(Je);if(qe.__formatReadable===!1){ht("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(qe.__typeReadable===!1){ht("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}X>=0&&X<=R.width-Q&&le>=0&&le<=R.height-te&&H.readPixels(X,le,Q,te,Ie.convert(pt),Ie.convert(_t),De)}finally{let Je=W!==null?$.get(W).__webglFramebuffer:null;w.bindFramebuffer(H.FRAMEBUFFER,Je)}}},this.readRenderTargetPixelsAsync=async function(R,X,le,Q,te,De,Ve,Ne=0){if(!(R&&R.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ge=$.get(R).__webglFramebuffer;if(R.isWebGLCubeRenderTarget&&Ve!==void 0&&(Ge=Ge[Ve]),Ge)if(X>=0&&X<=R.width-Q&&le>=0&&le<=R.height-te){w.bindFramebuffer(H.FRAMEBUFFER,Ge);let Je=R.textures[Ne],pt=Je.format,_t=Je.type;R.textures.length>1&&H.readBuffer(H.COLOR_ATTACHMENT0+Ne);let qe=Nr(Je);if(qe.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(qe.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let wt=H.createBuffer();H.bindBuffer(H.PIXEL_PACK_BUFFER,wt),H.bufferData(H.PIXEL_PACK_BUFFER,De.byteLength,H.STREAM_READ),H.readPixels(X,le,Q,te,Ie.convert(pt),Ie.convert(_t),0),H.bindBuffer(H.PIXEL_PACK_BUFFER,null);let Yt=W!==null?$.get(W).__webglFramebuffer:null;w.bindFramebuffer(H.FRAMEBUFFER,Yt);let Lt=H.fenceSync(H.SYNC_GPU_COMMANDS_COMPLETE,0);return H.flush(),await bm(H,Lt,4),H.bindBuffer(H.PIXEL_PACK_BUFFER,wt),H.getBufferSubData(H.PIXEL_PACK_BUFFER,0,De),H.bindBuffer(H.PIXEL_PACK_BUFFER,null),H.deleteBuffer(wt),H.deleteSync(Lt),De}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(R,X=null,le=0){let Q=Math.pow(2,-le),te=Math.floor(R.image.width*Q),De=Math.floor(R.image.height*Q),Ve=X!==null?X.x:0,Ne=X!==null?X.y:0;re.setTexture2D(R,0),H.copyTexSubImage2D(H.TEXTURE_2D,le,0,0,Ve,Ne,te,De),w.unbindTexture()},this.copyTextureToTexture=function(R,X,le=null,Q=null,te=0,De=0){let Ve,Ne,Ge,Je,pt,_t,qe,wt,Yt,Lt=R.isCompressedTexture?R.mipmaps[De]:R.image;if(le!==null)Ve=le.max.x-le.min.x,Ne=le.max.y-le.min.y,Ge=le.isBox3?le.max.z-le.min.z:1,Je=le.min.x,pt=le.min.y,_t=le.isBox3?le.min.z:0;else{let Bt=Math.pow(2,-te);Ve=Math.floor(Lt.width*Bt),Ne=Math.floor(Lt.height*Bt),R.isDataArrayTexture?Ge=Lt.depth:R.isData3DTexture?Ge=Math.floor(Lt.depth*Bt):Ge=1,Je=0,pt=0,_t=0}Q!==null?(qe=Q.x,wt=Q.y,Yt=Q.z):(qe=0,wt=0,Yt=0);let Nt=Ie.convert(X.format),cn=Ie.convert(X.type),He;X.isData3DTexture?(re.setTexture3D(X,0),He=H.TEXTURE_3D):X.isDataArrayTexture||X.isCompressedArrayTexture?(re.setTexture2DArray(X,0),He=H.TEXTURE_2D_ARRAY):(re.setTexture2D(X,0),He=H.TEXTURE_2D),w.activeTexture(H.TEXTURE0),w.pixelStorei(H.UNPACK_FLIP_Y_WEBGL,X.flipY),w.pixelStorei(H.UNPACK_PREMULTIPLY_ALPHA_WEBGL,X.premultiplyAlpha),w.pixelStorei(H.UNPACK_ALIGNMENT,X.unpackAlignment);let xn=w.getParameter(H.UNPACK_ROW_LENGTH),St=w.getParameter(H.UNPACK_IMAGE_HEIGHT),On=w.getParameter(H.UNPACK_SKIP_PIXELS),ni=w.getParameter(H.UNPACK_SKIP_ROWS),wi=w.getParameter(H.UNPACK_SKIP_IMAGES);w.pixelStorei(H.UNPACK_ROW_LENGTH,Lt.width),w.pixelStorei(H.UNPACK_IMAGE_HEIGHT,Lt.height),w.pixelStorei(H.UNPACK_SKIP_PIXELS,Je),w.pixelStorei(H.UNPACK_SKIP_ROWS,pt),w.pixelStorei(H.UNPACK_SKIP_IMAGES,_t);let mr=R.isDataArrayTexture||R.isData3DTexture,Tt=X.isDataArrayTexture||X.isData3DTexture;if(R.isDepthTexture){let Bt=$.get(R),Ei=$.get(X),Ot=$.get(Bt.__renderTarget),Ti=$.get(Ei.__renderTarget);w.bindFramebuffer(H.READ_FRAMEBUFFER,Ot.__webglFramebuffer),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,Ti.__webglFramebuffer);for(let de=0;de<Ge;de++)mr&&(H.framebufferTextureLayer(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,$.get(R).__webglTexture,te,_t+de),H.framebufferTextureLayer(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,$.get(X).__webglTexture,De,Yt+de)),H.blitFramebuffer(Je,pt,Ve,Ne,qe,wt,Ve,Ne,H.DEPTH_BUFFER_BIT,H.NEAREST);w.bindFramebuffer(H.READ_FRAMEBUFFER,null),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,null)}else if(te!==0||R.isRenderTargetTexture||$.has(R)){let Bt=$.get(R),Ei=$.get(X);w.bindFramebuffer(H.READ_FRAMEBUFFER,C),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,U);for(let Ot=0;Ot<Ge;Ot++)mr?H.framebufferTextureLayer(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,Bt.__webglTexture,te,_t+Ot):H.framebufferTexture2D(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,Bt.__webglTexture,te),Tt?H.framebufferTextureLayer(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,Ei.__webglTexture,De,Yt+Ot):H.framebufferTexture2D(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,Ei.__webglTexture,De),te!==0?H.blitFramebuffer(Je,pt,Ve,Ne,qe,wt,Ve,Ne,H.COLOR_BUFFER_BIT,H.NEAREST):Tt?H.copyTexSubImage3D(He,De,qe,wt,Yt+Ot,Je,pt,Ve,Ne):H.copyTexSubImage2D(He,De,qe,wt,Je,pt,Ve,Ne);w.bindFramebuffer(H.READ_FRAMEBUFFER,null),w.bindFramebuffer(H.DRAW_FRAMEBUFFER,null)}else Tt?R.isDataTexture||R.isData3DTexture?H.texSubImage3D(He,De,qe,wt,Yt,Ve,Ne,Ge,Nt,cn,Lt.data):X.isCompressedArrayTexture?H.compressedTexSubImage3D(He,De,qe,wt,Yt,Ve,Ne,Ge,Nt,Lt.data):H.texSubImage3D(He,De,qe,wt,Yt,Ve,Ne,Ge,Nt,cn,Lt):R.isDataTexture?H.texSubImage2D(H.TEXTURE_2D,De,qe,wt,Ve,Ne,Nt,cn,Lt.data):R.isCompressedTexture?H.compressedTexSubImage2D(H.TEXTURE_2D,De,qe,wt,Lt.width,Lt.height,Nt,Lt.data):H.texSubImage2D(H.TEXTURE_2D,De,qe,wt,Ve,Ne,Nt,cn,Lt);w.pixelStorei(H.UNPACK_ROW_LENGTH,xn),w.pixelStorei(H.UNPACK_IMAGE_HEIGHT,St),w.pixelStorei(H.UNPACK_SKIP_PIXELS,On),w.pixelStorei(H.UNPACK_SKIP_ROWS,ni),w.pixelStorei(H.UNPACK_SKIP_IMAGES,wi),De===0&&X.generateMipmaps&&H.generateMipmap(He),w.unbindTexture()},this.initRenderTarget=function(R){$.get(R).__webglFramebuffer===void 0&&re.setupRenderTarget(R)},this.initTexture=function(R){R.isCubeTexture?re.setTextureCube(R,0):R.isData3DTexture?re.setTexture3D(R,0):R.isDataArrayTexture||R.isCompressedArrayTexture?re.setTexture2DArray(R,0):re.setTexture2D(R,0),w.unbindTexture()},this.resetState=function(){I=0,D=0,W=null,w.reset(),Le.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return yi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=vt._getDrawingBufferColorSpace(e),t.unpackColorSpace=vt._getUnpackColorSpace()}};function tg(i,e,t,n,{maxOffset:r=.16,maxFraction:s=.2,hipLimits:a=[22,15],kneeLimit:o=30,hipTwist:c=0,iterations:l=14}={}){if(e.parent!==i||t.parent!==e)throw new Error("Invalid leg chain");let u=D=>D.getWorldPosition(new F),h=[i,e,t].map(D=>D.quaternion.clone());i.updateWorldMatrix(!0,!0);let f=u(i),p=u(e),g=u(t),_=f.distanceTo(p)+p.distanceTo(g),m=n.clone().sub(g);if(![...n.toArray(),_].every(Number.isFinite)||_<.05)throw new Error("Invalid leg target");m.clampLength(0,Math.min(r,_*s));let d=g.clone().add(m),b=p.clone().sub(f).cross(g.clone().sub(p));if(b.lengthSq()<1e-8)return{accepted:!1,reason:"straight-leg-pole"};b.normalize();function v(D,W){let L=u(D);return D.worldToLocal(L.clone().add(W)).sub(D.worldToLocal(L)).normalize()}let y=v(i,b),S=v(e,b),M=p.clone().sub(f).normalize(),E=v(i,new F().crossVectors(b,M).normalize()),x=Math.PI-f.clone().sub(p).angleTo(g.clone().sub(p)),T=c?[0,0,0,0]:[0,0,0],A=[be.degToRad(a[0]),be.degToRad(a[1]),...c?[be.degToRad(c)]:[],be.degToRad(o)],O=v(i,M);function P(D){return i.quaternion.copy(h[0]).multiply(new Ye().setFromAxisAngle(y,D[0])).multiply(new Ye().setFromAxisAngle(E,D[1])),c&&i.quaternion.multiply(new Ye().setFromAxisAngle(O,D[2])),e.quaternion.copy(h[1]).multiply(new Ye().setFromAxisAngle(S,D[D.length-1])),t.quaternion.copy(h[2]),i.updateWorldMatrix(!0,!0),u(t)}function B(){let D=u(i),W=u(e),L=u(t),z=W.clone().sub(D).cross(L.clone().sub(W)),j=Math.PI-D.clone().sub(W).angleTo(L.clone().sub(W));return z.dot(b)>0&&j>=Math.min(x,be.degToRad(5))-.001&&j<=Math.max(x,be.degToRad(150))+.001}let C=T.slice(),U=g.distanceToSquared(d),I=.001;for(let D=0;D<l;D++){let W=P(T),L=d.clone().sub(W);if(L.length()<8e-4)break;let z=T.map((V,ce)=>{let k=T.slice();return k[ce]+=I,P(k).sub(W).multiplyScalar(1/I)});P(T);let j=new dt().set(...[0,1,2].flatMap(V=>[0,1,2].map(ce=>z.reduce((k,Y)=>k+Y.getComponent(V)*Y.getComponent(ce),0)+(V===ce?5e-4:0)))),K=L.clone().applyMatrix3(j.invert()),ae=z.map(V=>V.dot(K)),oe=!1;for(let V of[1,.5,.25,.125]){let ce=T.map((Y,_e)=>be.clamp(Y+be.clamp(ae[_e],-.15,.15)*V,-A[_e],A[_e]));if(P(ce),!B())continue;let k=u(t).distanceToSquared(d);if(!(k>=U)){C=ce.slice(),U=k,T.splice(0,T.length,...ce),oe=!0;break}}if(!oe)break}return P(C),{accepted:!0,angles:C,offset:m.length(),error:Math.sqrt(U),nativeFlex:x,flex:Math.PI-u(i).sub(u(e)).angleTo(u(t).sub(u(e))),kneePlaneDot:u(e).sub(u(i)).cross(u(t).sub(u(e))).normalize().dot(b)}}function ng(i,e,t,n,r,s,a="Enya"){let o=r?.schema==="snowbreak-official-scenes/1";if(o&&r.characterId!==a)throw new Error("Scene interaction character mismatch");let c=o||r?.schema==="enya-official-scenes/1"?r.profiles:[];if(!Array.isArray(c)||c.length>16||new Set(c.map(J=>J.id)).size!==c.length)throw new Error("Invalid scene profiles");if(o)for(let J of c){if(typeof J.id!="string"||!Array.isArray(J.contacts)||J.contacts.length>16)throw new Error("Invalid source contacts");for(let ne of J.contacts){if(typeof ne.bone!="string"||!["ik","unsupported"].includes(ne.kind))throw new Error("Unknown source contact");if(ne.kind==="ik"&&(!i.getObjectByName(ne.ikBone)||!ne.drag||!ne.sizeCm||![ne.sizeCm.X,ne.sizeCm.Y,ne.sizeCm.Z,...Object.values(ne.drag.ScreenPercentToWorld||{}),...Object.values(ne.drag.WorldSpaceLimit||{}),...Object.values(ne.drag.WorldSpaceLmitLeftUp||{}),ne.drag.DragRecoverTime].every(Number.isFinite)))throw new Error("Invalid source IK limits")}}let l={},u=[],h=null,f=!1,p=null,g=[],_=null,m={},d="",b=!0,v=new Map,y=new Map,S=new Map,M=new Map,E=new Map,x=J=>J.getWorldPosition(new F),T=()=>c.find(J=>J.id===(l.scene?.()||"main")),A=()=>a==="Enya"&&["show_04","show_05"].includes(T()?.id),O=()=>A()||b,P=()=>(T()?.contacts||[]).filter(J=>J.kind==="ik"),B=document.createElement("div");B.style.cssText="position:fixed;inset:0;pointer-events:none;z-index:3",document.body.append(B);let C=document.createElement("div");B.append(C);let U=document.createElement("button");U.textContent="\u8FD8\u539F\u817F\u90E8",U.style.cssText="position:fixed;right:5%;top:24%;pointer-events:auto;border:1px solid #8fc9ab;border-radius:18px;background:#203b32dd;color:white;padding:8px",U.onclick=()=>Pe("lower_legs"),B.append(U);function I(){for(let J of u)J.bone.quaternion.copy(J.base);u=[]}function D(){return(T()?.contacts||[]).map(J=>{let ne=i.getObjectByName(J.bone);if(!ne)return null;let se=x(ne).project(e),fe=t.getBoundingClientRect();return{id:J.id,label:/Foot/.test(J.bone)?J.bone.includes("-L-")?"\u5DE6\u811A":"\u53F3\u811A":/Hand/.test(J.bone)?"\u624B\u90E8":"\u5934\u90E8",x:fe.left+(se.x+1)*fe.width/2,y:fe.top+(1-se.y)*fe.height/2,supportedIK:J.kind==="ik"}}).filter(Boolean)}function W(J){let ne=i.getObjectByName(J.ikBone),se=ne?.parent,fe=se?.parent;if(!fe?.isBone||!se?.isBone)throw Error("\u817F\u90E8\u9AA8\u9ABC\u5C42\u7EA7\u4E0D\u5B8C\u6574");return i.updateWorldMatrix(!0,!0),{contact:J,foot:ne,calf:se,thigh:fe,base:[fe,se,ne].map(ye=>ye.quaternion.clone()),anchor:i.worldToLocal(x(ne)),offset:new F,dx:0,dy:0}}function L(J){if(!J?.alphaVerified)return null;for(let ne of P()){let se=i.getObjectByName(ne.ikBone),fe=se?.worldToLocal(new F().fromArray(J.point)),ye=ne.sizeCm;if(fe&&Math.abs(fe.x)<ye.X*.01&&Math.abs(fe.y)<ye.Z*.01&&Math.abs(fe.z)<ye.Y*.01)return ne}for(let ne of P()){let se=ne.ikBone.includes("-L-")?"L":"R";if((J.skinBones||[]).some(fe=>fe?.startsWith("Bip001-"+se+"-")&&/Thigh|Calf|Foot/.test(fe)))return ne}return null}function z(J,ne){if(!ne||t.dataset.snowbreakPaused==="true"||t.dataset.snowbreakFrameEdit==="true"||document.querySelector("#snowSurfaceEdit")?.checked)return;for(let[et,Be]of v)Be.contact.ikBone===ne.ikBone&&K(et,!0);J.preventDefault(),J.stopImmediatePropagation(),l.beforeDrag?.();let se=y.get(ne.ikBone),fe=se?i.worldToLocal(x(se.foot)):null;I();let ye=W(ne);se&&(ye.base=se.base,ye.anchor=fe),S.delete(ne.ikBone);let H=!1;try{t.setPointerCapture(J.pointerId),H=!0}catch{}Object.assign(ye,{pointerId:J.pointerId,x:J.clientX,y:J.clientY,dragging:!1,triggered:!1,captured:H,pendingTrigger:null,pendingVoiceId:ne.voiceId||null}),v.set(J.pointerId,ye),p={contact:ne.id,handle:J.target?.dataset?.legHandle||null},l.interacting?.(!0),!b&&ne.voiceId&&l.voice?.(ne.voiceId)}function j(J){z(J,L(n(J.clientX,J.clientY)))}function K(J,ne=!1){let se=v.get(J);if(se){v.delete(J);try{t.hasPointerCapture(J)&&t.releasePointerCapture(J)}catch{}v.size===0&&l.interacting?.(!1),se.dragging&&(!ne&&(A()||b&&!se.pendingTrigger)?(y.set(se.contact.ikBone,se),d="\u5DF2\u4FDD\u6301\u817F\u90E8\u8C03\u6574\uFF1B\u677E\u624B\u540E\u518D\u56DE\u5E94\uFF0C\u53EF\u968F\u65F6\u8FD8\u539F\u817F\u90E8\u3002"):y.has(se.contact.ikBone)||S.set(se.contact.ikBone,{...se,releasedAt:performance.now()})),ne||(se.pendingTrigger?(h=se.pendingTrigger,l.reaction?.(se.pendingTrigger.sampleId)):!se.dragging&&se.pendingVoiceId&&!b&&l.voice?.(se.pendingVoiceId),l.event?.({type:"touch",region:"leg",label:se.contact.ikBone.includes("-L-")?"\u5DE6\u817F\uFF0F\u811A":"\u53F3\u817F\uFF0F\u811A",gesture:se.dragging?"drag":"tap",dx:Math.round(se.dx*10)/10,dy:Math.round(se.dy*10)/10,held:y.has(se.contact.ikBone),source:"bounded-leg-control",confidence:1,completed:!0}))}}function ae(J,ne,se){return se?.endsWith("::Less")?J<ne:se?.endsWith("::Greater")?J>ne:null}function oe(J){let ne=v.get(J.pointerId);if(!ne||(J.stopImmediatePropagation(),!ne.dragging&&Math.hypot(J.clientX-ne.x,J.clientY-ne.y)<5))return;ne.dragging=!0;let se=t.getBoundingClientRect(),fe=ne.contact.drag,ye=O()?55:0,H=(J.clientX-ne.x)/Math.max(1,se.width)*(O()?100:fe.ScreenPercentToWorld?.X||0),et=(J.clientY-ne.y)/Math.max(1,se.height)*(O()?100:fe.ScreenPercentToWorld?.Y||0);ne.dx=be.clamp(H,-Math.max(ye,fe.WorldSpaceLmitLeftUp?.X||0),Math.max(ye,fe.WorldSpaceLimit?.X||0)),ne.dy=be.clamp(et,-Math.max(ye,fe.WorldSpaceLmitLeftUp?.Y||0),Math.max(ye,fe.WorldSpaceLimit?.Y||0));let Be=new F().setFromMatrixColumn(e.matrixWorld,0),N=new F().setFromMatrixColumn(e.matrixWorld,1),w=Be.multiplyScalar(ne.dx*.01).addScaledVector(N,-ne.dy*.01);if(ne.offset.copy(i.worldToLocal(i.getWorldPosition(new F).add(w))),!A())for(let G of ne.contact.thresholds||[]){let $=[ae(ne.dx,G.limit.X,G.xCompare),ae(ne.dy,G.limit.Y,G.yCompare)].filter(re=>re!==null);if(!ne.triggered&&$.length&&$.every(Boolean)){ne.triggered=!0;let re={sampleId:G.sampleId,dx:ne.dx,dy:ne.dy,source:"serialized-drag-threshold"};b?ne.pendingTrigger=re:(h=re,K(J.pointerId),l.reaction?.(G.sampleId));break}}}function V(J){v.has(J.pointerId)&&(J.stopImmediatePropagation(),K(J.pointerId))}function ce(J){K(J.pointerId,!0)}function k(){for(let J of[...v.keys()])K(J,!0);I()}function Y(){k(),y.clear(),S.clear(),E.clear(),d=""}function _e(){let J=P().map(ne=>ne.ikBone.includes("-L-")?"left":"right");return[...new Set(J.map(ne=>"raise_"+ne+"_leg")),...J.includes("left")&&J.includes("right")?["spread_legs"]:[],...J.length?["lower_legs"]:[]]}function Pe(J){if(!_e().includes(J))throw Error("\u5F53\u524D\u59FF\u52BF\u672A\u7ED1\u5B9A\u8BE5\u817F\u90E8\u52A8\u4F5C");if(k(),J==="lower_legs"){for(let[fe,ye]of y)S.set(fe,{...ye,releasedAt:performance.now()});y.clear(),d="\u6B63\u5728\u653E\u4E0B\u53CC\u817F\uFF0C\u6062\u590D\u5F53\u524D\u539F\u4F5C\u59FF\u6001\u3002";return}I();let ne=P(),se=ne.filter(fe=>J==="spread_legs"||J.includes(fe.ikBone.includes("-L-")?"left":"right"));for(let fe of se){let ye=W(fe),H=i.getObjectByName(fe.ikBone.includes("-L-")?"Bip001-R-Thigh":"Bip001-L-Thigh"),et=x(ye.thigh).sub(x(H||ye.thigh.parent));if(et.lengthSq()<1e-8)continue;et.normalize();let Be=new F(0,1,0).transformDirection(i.matrixWorld),N=x(ye.thigh).distanceTo(x(ye.calf))+x(ye.calf).distanceTo(x(ye.foot)),w=J==="spread_legs"?et.multiplyScalar(N*(A()?.48:.18)).addScaledVector(Be,N*.08):Be.multiplyScalar(N*(A()?.36:.18)).addScaledVector(x(ye.thigh).sub(x(ye.foot)).normalize(),N*(A()?.2:0));ye.offset.copy(i.worldToLocal(i.getWorldPosition(new F).add(w))),ye.startedAt=performance.now(),y.set(fe.ikBone,ye),S.delete(fe.ikBone)}d=J==="spread_legs"?"\u6B63\u5728\u6309\u5173\u8282\u8303\u56F4\u5206\u5F00\u53CC\u817F\u3002":J.includes("left")?"\u6B63\u5728\u62AC\u8D77\u5DE6\u817F\u3002":"\u6B63\u5728\u62AC\u8D77\u53F3\u817F\u3002"}let ge=new Map;function ke(J,ne=!1){if(!ge.has(J.name)){let fe=[];i.traverse(ye=>{if(!ye.isSkinnedMesh)return;let H=ye.geometry.getAttribute("skinIndex"),et=ye.geometry.getAttribute("skinWeight");if(!H||!et)return;let Be=new Set(ye.skeleton.bones.map((w,G)=>w.name===J.name||w.name===J.name.replace("-Foot","-Toe0")?G:-1).filter(w=>w>=0)),N=[];for(let w=0;w<H.count;w++){let G=0;for(let $=0;$<4;$++)Be.has(H.getComponent(w,$))&&(G+=et.getComponent(w,$));G>.45&&N.push(w)}if(N.length){let w=ye.geometry.getAttribute("position"),G=new Set;for(let $ of[-1,0,1])for(let re of[-1,0,1])for(let ue of[-1,0,1]){if($===0&&re===0&&ue===0)continue;let pe=-1/0,ie=N[0];for(let ee of N){let me=w.getX(ee)*$+w.getY(ee)*re+w.getZ(ee)*ue;me>pe&&(pe=me,ie=ee)}G.add(ie)}fe.push({mesh:ye,vertices:N,probes:[...G]})}}),ge.set(J.name,fe)}let se=[];for(let{mesh:fe,vertices:ye,probes:H}of ge.get(J.name))for(let et of ne?ye:H)se.push(fe.getVertexPosition(et,new F).applyMatrix4(fe.matrixWorld));return se}function ft(J,ne){let se=x(J).dot(ne);return be.clamp(Math.max(.04,...ke(J).map(fe=>se-fe.dot(ne)))+.015,.055,.16)}function ve(){let J=P(),ne=t.dataset.snowbreakFrameEdit==="true"||t.dataset.snowbreakPaused==="true"||document.querySelector("#snowSurfaceEdit")?.checked;for(let[se,fe]of M)J.some(ye=>ye.id===se)||(fe.remove(),M.delete(se));for(let se of J){let fe=i.getObjectByName(se.ikBone);if(!fe)continue;let ye=M.get(se.id);ye||(ye=document.createElement("button"),ye.dataset.legHandle=String(se.id),ye.textContent=se.ikBone.includes("-L-")?"\u2195 \u62D6\u52A8\u5DE6\u817F":"\u2195 \u62D6\u52A8\u53F3\u817F",ye.style.cssText="position:fixed;pointer-events:auto;touch-action:none;border:1px solid #8fffc5;border-radius:22px;background:#203b32dd;color:white;font-size:12px;padding:9px;transform:translate(-50%,-50%);margin:0",ye.addEventListener("pointerdown",Be=>z(Be,se)),M.set(se.id,ye),B.append(ye));let H=t.getBoundingClientRect(),et=x(fe).lerp(x(fe.parent),.5).project(e);ye.hidden=!!ne,ye.style.left=be.clamp(H.left+(et.x+1)*H.width/2,55,H.right-55)+"px",ye.style.top=be.clamp(H.top+(1-et.y)*H.height/2,100,H.bottom-150)+"px"}U.hidden=ne||!y.size}function Te(){let J=performance.now();for(let[se,fe]of v)fe.captured&&!t.hasPointerCapture(se)&&K(se,!0);if(ve(),f){C.replaceChildren();for(let se of D()){let fe=document.createElement("span");fe.textContent=se.label,fe.style.cssText=`position:absolute;left:${se.x}px;top:${se.y}px;color:white;background:#222a;border-radius:14px;padding:5px`,C.append(fe)}}let ne=new Map(y);for(let se of v.values())se.dragging&&ne.set(se.contact.ikBone,se);for(let[se,fe]of S)fe.weight=Math.max(0,1-(J-fe.releasedAt)/(1e3*Math.max(.15,fe.contact.drag.DragRecoverTime||.35))),fe.weight===0?S.delete(se):ne.has(se)||ne.set(se,fe);if(A()){for(let se of P())if(!ne.has(se.ikBone)){let fe=W(se);fe.passive=!0,ne.set(se.ikBone,fe)}}g=[],m={};for(let se of ne.values()){let fe=[se.thigh,se.calf,se.foot],ye=fe.map(ue=>ue.quaternion.clone()),H=se.weight??(se.startedAt?be.smoothstep(Math.min(1,(J-se.startedAt)/450),0,1):1);fe.forEach((ue,pe)=>ue.quaternion.copy(se.base[pe])),i.updateWorldMatrix(!0,!0);let et=x(se.calf),Be=x(se.foot),N=i.localToWorld(se.anchor.clone().add(se.offset)),w=0,G=.055,$=[...se.thigh.parent.matrixWorld.elements,...se.base.flatMap(ue=>ue.toArray()),...N.toArray(),...fe.flatMap(ue=>[...ue.position.toArray(),...ue.scale.toArray()])],re=E.get(se.contact.ikBone);if(re&&re.key.length===$.length&&$.every((ue,pe)=>Math.abs(ue-re.key[pe])<1e-4)){fe.forEach((ue,pe)=>{ue.quaternion.copy(ye[pe]).slerp(re.quaternions[pe],H).normalize(),u.push({bone:ue,base:ye[pe],applied:ue.quaternion.clone()})}),_={...re.report,cached:!0},m[se.contact.ikBone]=_;continue}if(A()&&s){let ue=s(Be);if(ue&&ue.clearance>-.5&&ue.clearance<.5){G=ft(se.foot,ue.normal);for(let pe=0;pe<3;pe++){let ie=0,ee=ue.normal;for(let me of[.7,.85,1]){let Se=s(et.clone().lerp(N,me));Se&&(ie=Math.max(ie,(G-Se.clearance)/me),ee=Se.normal)}if(ie=be.clamp(ie,0,.65-w),ie<5e-4)break;N.addScaledVector(ee,ie),w+=ie}}}w>0&&g.push({bone:se.foot.name,correction:w,radius:G});try{let ue=A()?{maxOffset:.6,maxFraction:.8,hipLimits:[75,65],kneeLimit:95,hipTwist:45,iterations:36}:void 0;for(let pe=0;pe<4&&(fe.forEach((me,Se)=>me.quaternion.copy(se.base[Se])),_=tg(se.thigh,se.calf,se.foot,N,ue),i.updateWorldMatrix(!0,!0),!(!A()||!s));pe++){let ie=1/0,ee=new F(0,1,0);for(let me of ke(se.foot)){let Se=s(me);Se&&Se.clearance<ie&&(ie=Se.clearance,ee=Se.normal)}if(_.footClearance=Number.isFinite(ie)?ie:null,ie>=.012)break;N.addScaledVector(ee,Math.min(.2,.018-ie))}E.set(se.contact.ikBone,{key:$,quaternions:fe.map(pe=>pe.quaternion.clone()),report:{..._}}),m[se.contact.ikBone]={..._,target:N.toArray(),actual:x(se.foot).toArray()},fe.forEach((pe,ie)=>{let ee=pe.quaternion.clone();pe.quaternion.copy(ye[ie]).slerp(ee,H).normalize(),u.push({bone:pe,base:ye[ie],applied:pe.quaternion.clone()})})}catch(ue){fe.forEach((pe,ie)=>pe.quaternion.copy(ye[ie])),d="\u817F\u90E8\u8C03\u6574\u53D7\u9650\uFF1A"+ue.message}}if(ne.size){i.updateWorldMatrix(!0,!0);let se=new Set;i.traverse(fe=>{fe.isSkinnedMesh&&!se.has(fe.skeleton)&&(fe.skeleton.update(),se.add(fe.skeleton))})}}let Ze=[["pointerdown",j],["pointermove",oe],["pointerup",V],["pointercancel",ce],["lostpointercapture",ce]];for(let[J,ne]of Ze)t.addEventListener(J,ne);let Re=()=>k();return window.addEventListener("blur",Re),{configure:J=>l=J,setDeferredFeedback:J=>(b=!!J,b),hitTest:(J,ne)=>L(n(J,ne))?.id,restore:I,tick:Te,cancel:Y,suspend:k,command:Pe,available:_e,profile:T,points:D,togglePoints(){return f=!f,f||C.replaceChildren(),D().length},headReaction:()=>T()?.contacts.find(J=>/hari|Head/.test(J.bone))?.thresholds?.[0]?.sampleId,legState:()=>({legs:y.size?"\u4FDD\u6301\u817F\u90E8\u59FF\u6001\uFF1A"+[...y.keys()].map(J=>J.includes("-L-")?"\u5DE6\u817F":"\u53F3\u817F").join("\u3001"):S.size?"\u6B63\u5728\u6062\u590D\u817F\u90E8\u59FF\u6001":"\u539F\u4F5C\u817F\u90E8\u59FF\u6001",lastResult:d,available:_e()}),footMeshContacts:()=>Object.fromEntries(P().map(J=>{let ne=i.getObjectByName(J.ikBone),se=ne?ke(ne,!0).map(fe=>s?.(fe)?.clearance).filter(Number.isFinite):[];return[J.ikBone,{samples:se.length,minClearance:se.length?Math.min(...se):null}]})),snapshot:()=>({scene:T()?.id,deferredFeedback:b,legSolve:_,solves:m,bedCorrections:g,lastPick:p,active:v.size>0,offset:v.size?[v.values().next().value.dx,v.values().next().value.dy]:null,recovering:S.size>0,held:[...y.keys()],lastEvent:h}),dispose(){Y(),B.remove();for(let[J,ne]of Ze)t.removeEventListener(J,ne);window.removeEventListener("blur",Re)}}}var ig={chest:{frequency:2.8,damping:.38,compression:.0035,limit:.007,radius:.075},hips:{frequency:2.5,damping:.42,compression:.003,limit:.006,radius:.08},head:{frequency:5,damping:.9,compression:5e-4,limit:.001,radius:.045},face:{frequency:5,damping:.9,compression:3e-4,limit:7e-4,radius:.03},body:{frequency:4,damping:.68,compression:.0012,limit:.003,radius:.055}},Oc=class{constructor(e="body"){e={forehead:"head",hair:"head",left_cheek:"face",right_cheek:"face"}[e]||e,this.profile=ig[e]||ig.body,this.offset=0,this.velocity=0,this.pressed=!1}press(){this.pressed=!0,this.velocity=Math.min(.12,this.velocity+this.profile.compression*8)}release(){this.pressed=!1}step(e){if(!Number.isFinite(e)||e<=0||e>.15){this.offset=this.velocity=0;return}let t=this.profile,n=2*Math.PI*t.frequency,r=Math.ceil(e*240),s=e/r;for(let a=0;a<r;a++)this.velocity+=((this.pressed?t.compression:0)-this.offset)*n*n*s-2*t.damping*n*this.velocity*s,this.velocity=Math.max(-.12,Math.min(.12,this.velocity)),this.offset+=this.velocity*s,Math.abs(this.offset)>t.limit&&(this.offset=Math.sign(this.offset)*t.limit,this.offset*this.velocity>0&&(this.velocity=0));!this.pressed&&Math.abs(this.offset)+Math.abs(this.velocity)<1e-5&&(this.offset=this.velocity=0)}get active(){return this.pressed||this.offset!==0||this.velocity!==0}};function rg(i,e,t){let n=new ct,r=new ct,s=0,a=0,o=!1,c=0,l=0,u=!1,h=!0,f=!1,p=0,g=[],_=new Map,m={value:Array.from({length:4},()=>new F)},d={value:Array.from({length:4},()=>new F)},b={value:[.05,.05,.05,.05]},v=new F,y=null;i.traverse(I=>{I.isMesh&&I.userData.snowbreakSurfaceKey&&_.set(I.userData.snowbreakSurfaceKey,I)});function S(I){let D=I.hit,W=_.get(D.mesh);if(!W||!D.barycentric)return new F().fromArray(D.point);let L=W.geometry.index,z=new F;for(let j=0;j<3;j++){let K=L?L.getX(D.triangle*3+j):D.triangle*3+j;z.addScaledVector(W.getVertexPosition(K,new F),D.barycentric[j])}return W.localToWorld(z)}let M=[],E=new Map,x=new Set;i.traverse(I=>{if(I.isSkinnedMesh&&x.add(I.skeleton),I.isBone&&/^EyeJoint_[LR]$/.test(I.name)&&M.push(I),!I.isSkinnedMesh||!["skin","cloth-or-room"].includes(I.material?.userData.profile))return;let D=I.material,W=D.onBeforeCompile,L=D.customProgramCacheKey.bind(D);D.onBeforeCompile=z=>{W(z),Object.assign(z.uniforms,{senseCenters:m,senseOffsets:d,senseRadii:b}),z.vertexShader=`uniform vec3 senseCenters[4];uniform vec3 senseOffsets[4];uniform float senseRadii[4];
`+z.vertexShader,z.vertexShader=z.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
vec3 senseWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
for(int senseI=0;senseI<4;senseI++){vec3 senseDelta=senseWorld-senseCenters[senseI];float senseWeight=exp(-dot(senseDelta,senseDelta)/(senseRadii[senseI]*senseRadii[senseI]));mvPosition.xyz+=(viewMatrix*vec4(senseOffsets[senseI]*senseWeight,0.0)).xyz;}
gl_Position=projectionMatrix*mvPosition;`)},D.customProgramCacheKey=()=>L()+"-surface-spring-v2",D.needsUpdate=!0});function T(I,D,W="camera"){W==="camera"&&(f||performance.now()<p)||!Number.isFinite(I)||!Number.isFinite(D)||(n.set(be.clamp(I,-1,1),be.clamp(D,-1,1)),s=performance.now()+1600)}function A(I){if(t.dataset.snowbreakFrameEdit==="true"||t.dataset.snowbreakPaused==="true")return;let D=t.getBoundingClientRect();p=performance.now()+1600,T((I.clientX-D.left)/D.width*2-1,1-(I.clientY-D.top)/D.height*2,"touch")}function O(I,D){if(!h||!I?.alphaVerified||!Array.isArray(I.point)||!_.has(I.mesh))return!1;y?.spring.release();let W=D?.id||I.anatomy?.id||"body",L=g.find(z=>!z.spring.pressed&&z.region===W&&S(z).distanceTo(new F().fromArray(I.point))<.04);return L?(y=L,y.hit=I):(g.length===4&&g.shift(),y={hit:I,region:W,spring:new Oc(W),direction:e.getWorldDirection(new F)},g.push(y)),y.spring.press(),o=u=!0,!0}let P=I=>{f=!0,A(I)},B=()=>{o=!1,f=!1,y?.spring.release(),y=null,p=performance.now()+1e3};t.addEventListener("pointerdown",P),t.addEventListener("pointermove",A),t.addEventListener("pointerup",B),t.addEventListener("pointercancel",B),t.addEventListener("lostpointercapture",B);function C(I=performance.now()){let D=Math.min(.04,Math.max(0,(I-a)/1e3));a=I,I>s&&n.set(0,0),r.lerp(n,1-Math.exp(-D*12));let W=new F().setFromMatrixColumn(e.matrixWorld,1),L=new F().setFromMatrixColumn(e.matrixWorld,0);for(let z of M){let j=z.quaternion.clone(),K=new Ke().extractRotation(z.parent.matrixWorld),ae=new Ke().makeRotationFromQuaternion(new Ye().setFromAxisAngle(W,r.x*.07).multiply(new Ye().setFromAxisAngle(L,-r.y*.05))),oe=K.clone().invert().multiply(ae).multiply(K);z.quaternion.premultiply(new Ye().setFromRotationMatrix(oe)).normalize(),z.updateWorldMatrix(!1,!0),E.set(z,{base:j,applied:z.quaternion.clone()})}for(let z=g.length-1;z>=0;z--)g[z].spring.step(D),g[z].spring.active||g.splice(z,1);l=0,c=0,u=g.length>0;for(let z=0;z<4;z++){let j=g[z];d.value[z].set(0,0,0),j&&(m.value[z].copy(S(j)),b.value[z]=j.spring.profile.radius,d.value[z].copy(j.direction).multiplyScalar(j.spring.offset),Math.abs(j.spring.offset)>Math.abs(l)&&(l=j.spring.offset),c+=Math.abs(j.spring.velocity))}if(M.length)for(let z of x)z.update()}function U(){for(let[I,D]of E)I.quaternion.angleTo(D.applied)<1e-6&&I.quaternion.copy(D.base);E.clear()}return{gaze:T,touch:O,tick:C,restore:U,reset(){U(),o=u=f=!1,p=0,l=c=0,g.length=0,y=null;for(let I of d.value)I.set(0,0,0);n.set(0,0),r.set(0,0)},snapshot:()=>({eyes:M.length,gaze:r.toArray(),offset:l,pressed:o,active:u,contacts:g.map(I=>({region:I.region,offset:I.spring.offset,velocity:I.spring.velocity,pressed:I.spring.pressed,center:S(I).toArray()}))}),dispose(){for(let[I,D]of[["pointerdown",P],["pointermove",A],["pointerup",B],["pointercancel",B],["lostpointercapture",B]])t.removeEventListener(I,D)}}}function af(i,e,t,n,r,{minFlex:s=0,maxFlex:a=180}={}){if(!Number.isFinite(s)||!Number.isFinite(a)||s<0||a>180||s>=a)throw new Error("Invalid elbow limits");let o=M=>M.getWorldPosition(new F);i.updateWorldMatrix(!0,!0);for(let M of[i,e,t]){let E=M.getWorldScale(new F);if(Math.min(E.x,E.y,E.z)<=0||Math.max(E.x,E.y,E.z)-Math.min(E.x,E.y,E.z)>1e-5)throw new Error("Unsupported arm scale")}let c=o(i),l=o(e),u=o(t),h=c.distanceTo(l),f=l.distanceTo(u);if(![...n.toArray(),...r.toArray(),h,f].every(Number.isFinite)||Math.min(h,f)<1e-6)throw new Error("Invalid arm geometry");let p=n.clone().sub(c),g=p.length();if(g<1e-7)throw new Error("Arm target at shoulder");p.normalize();let _=M=>Math.sqrt(Math.max(0,h*h+f*f+2*h*f*Math.cos(be.degToRad(M)))),m=be.clamp(g,Math.max(Math.abs(h-f)+1e-6,_(a)),Math.min(h+f-1e-6,_(s))),d=r.clone().sub(c).addScaledVector(p,-r.clone().sub(c).dot(p));if(d.lengthSq()<1e-10)throw new Error("Ambiguous elbow pole");d.normalize();let b=(h*h-f*f+m*m)/(2*m),v=c.clone().addScaledVector(p,b).addScaledVector(d,Math.sqrt(Math.max(0,h*h-b*b))),y=c.clone().addScaledVector(p,m);function S(M,E,x){let T=o(M),A=o(E).sub(T).normalize(),O=x.clone().sub(T).normalize(),P=M.getWorldQuaternion(new Ye);P.premultiply(new Ye().setFromUnitVectors(A,O)),M.quaternion.copy(M.parent.getWorldQuaternion(new Ye).invert().multiply(P)).normalize(),M.updateWorldMatrix(!0,!0)}return S(i,e,v),S(e,t,y),{requested:n.toArray(),reachable:y.toArray(),hand:o(t).toArray(),clamped:Math.abs(m-g)>1e-5,error:o(t).distanceTo(y),elbowFlex:be.radToDeg(Math.acos(be.clamp((m*m-h*h-f*f)/(2*h*f),-1,1)))}}var ts=Object.freeze({upper:100,lower:140,wrist:60,minFlex:8,maxFlex:145});function of(i,{side:e="right"}={}){if(!["left","right"].includes(e))throw new Error("Invalid arm side");let t=e==="right"?"R":"L",n=i.getObjectByName(`Bip001-${t}-UpperArm`),r=i.getObjectByName(`Bip001-${t}-Forearm`),s=i.getObjectByName(`Bip001-${t}-Hand`),a=i.getObjectByName("Bip001-Head"),o=!!(n?.isBone&&r?.parent===n&&s?.parent===r&&a?.isBone),c=null,l=null,u=g=>g.getWorldPosition(new F);function h(){c&&(n.quaternion.copy(c.upper),r.quaternion.copy(c.lower),s.quaternion.copy(c.wrist),i.updateWorldMatrix(!0,!0)),c=null}function f(){if(h(),!o)throw new Error("Original arm chain unavailable");i.updateWorldMatrix(!0,!0);let g=u(n),_=u(r),m=u(s),d=u(a),b=g.distanceTo(_)+_.distanceTo(m),v=g.clone().sub(d);if(v.y=0,v.length()<1e-5)throw new Error("Ambiguous shoulder direction");v.normalize();let y=d.clone().addScaledVector(v,b*.55);y.y+=b*.15;let S=g.clone().addScaledVector(v,b);S.y-=b*.35,c={upper:n.quaternion.clone(),lower:r.quaternion.clone(),wrist:s.quaternion.clone(),wristWorld:s.getWorldQuaternion(new Ye),start:m,target:y,pole:S},l=null}function p(g){if(!Number.isFinite(g))throw new Error("Invalid arm progress");if(!c)return;n.quaternion.copy(c.upper),r.quaternion.copy(c.lower),s.quaternion.copy(c.wrist),i.updateWorldMatrix(!0,!0);let _=be.clamp(g,0,1),m=_<.3?_/.3:_>.7?(1-_)/.3:1,d=m*m*(3-2*m);if(d<1e-6)return;l=af(n,r,s,c.target,c.pole,ts);let b={},v=[];function y(S,M,E,x,T){let A=S.quaternion.clone(),O=M.angleTo(A),P=be.degToRad(E);O>P&&v.push(T),S.quaternion.copy(M).slerp(A,x*Math.min(1,P/Math.max(O,1e-10))).normalize(),b[T]=be.radToDeg(M.angleTo(S.quaternion))}y(n,c.upper,ts.upper,d,"upper"),y(r,c.lower,ts.lower,d,"lower"),i.updateWorldMatrix(!0,!0),s.quaternion.copy(s.parent.getWorldQuaternion(new Ye).invert().multiply(c.wristWorld)),y(s,c.wrist,ts.wrist,1,"wrist"),i.updateWorldMatrix(!0,!0),l={...l,solverError:l.error,hand:u(s).toArray(),error:u(s).distanceTo(c.target),angles:b,limited:v,weight:d}}return{begin:f,apply:p,restore:h,snapshot:()=>({available:o,active:!!c,side:"anatomical-"+e,experimental:!0,limits:ts,result:l,hand:o?u(s).toArray():null,wrist:o?s.quaternion.toArray():null})}}function sg(i,e,t=()=>0){let n={};for(let[I,D]of[["left","L"],["right","R"]]){let W=i.getObjectByName(`Bip001-${D}-UpperArm`),L=i.getObjectByName(`Bip001-${D}-Forearm`),z=i.getObjectByName(`Bip001-${D}-Hand`);W?.isBone&&L?.parent===W&&z?.parent===L&&(n[I]={upper:W,lower:L,hand:z})}let r=i.getObjectByName("Bip001-Head")||i.getObjectByName("Bone_head"),s=[],a=new Set;i.traverse(I=>{I.isSkinnedMesh&&a.add(I.skeleton)}),i.traverse(I=>{if(I.isMesh&&I.morphTargetInfluences){let D=I.morphTargetDictionary||{},W=D.L_Eye_close??D.L_eye_close??D.eyecloseL??D.L_Eye_close_Spcl_Ty_neg_1,L=D.R_Eye_close??D.R_eye_close??D.eyecloseR??D.R_Eye_close_Spcl_Ty_neg_1;Number.isInteger(W)&&s.push({mesh:I,index:W,name:"L_Eye_close"}),Number.isInteger(L)&&s.push({mesh:I,index:L,name:"R_Eye_close"})}});let o=["turn_left","turn_right","turn_back","face_front"];r&&n.left&&o.push("raise_left_hand"),r&&n.right&&o.push("raise_right_hand"),r&&n.left&&n.right&&o.push("raise_both_hands","lower_hands"),s.some(I=>I.name==="L_Eye_close")&&s.some(I=>I.name==="R_Eye_close")&&o.push("close_eyes","open_eyes"),r&&o.push("gesture_shy","gesture_nod","gesture_shake","gesture_tilt_left","gesture_tilt_right","gesture_look_left","gesture_look_right","gesture_bow"),r&&n.left&&n.right&&o.push("gesture_open_arms","gesture_wave_left","gesture_wave_right");let c=i.getObjectByName("Bip001-Spine2")||i.getObjectByName("Bip001-Spine"),l=null,u=0,h=0,f=[],p=[];i.traverse(I=>{if(I.isMesh&&I.morphTargetDictionary&&I.morphTargetInfluences){let D=I.morphTargetDictionary.Viseme_A;if(!Number.isInteger(D))return;let W=0,L=I.geometry?.morphAttributes?.position?.[D];if(L)for(let j=0;j<L.count;j++){let K=Math.hypot(L.getX(j),L.getY(j),L.getZ(j));K>W&&(W=K)}let z=W>.001?be.clamp(.0125/W,.85,2.2):.85;p.push({mesh:I,index:D,gain:z})}});function g(I,D){if(!o.includes(I)||!I.startsWith("gesture_")||!Number.isFinite(D?.duration)||D.duration<1||D.duration>8||!Array.isArray(D.poses)||D.poses.length<2||D.poses.length>8)throw new Error("\u65E0\u6548\u80A2\u4F53\u52A8\u4F5C");let W=-1;for(let L of D.poses){if(L.smile!==void 0&&(!Number.isFinite(L.smile)||L.smile<0||L.smile>1))throw new Error("\u8868\u60C5\u8D8A\u754C");if(!Number.isFinite(L.time)||L.time<=W||L.time<0||L.time>D.duration)throw new Error("\u52A8\u4F5C\u65F6\u95F4\u65E0\u6548");W=L.time;for(let[z,j]of[["head",[45,25,20]],["torso",[20,15,15]],["leftHand",[1.5,2,1.5]],["rightHand",[1.5,2,1.5]]])if(L[z]&&(!Array.isArray(L[z])||L[z].length!==3||L[z].some((K,ae)=>!Number.isFinite(K)||Math.abs(K)>j[ae])))throw new Error("\u52A8\u4F5C\u76EE\u6807\u8D8A\u754C")}if(D.poses[0].time!==0||W!==D.duration)throw new Error("\u52A8\u4F5C\u9996\u5C3E\u65E0\u6548");m.clear(),l={id:I,plan:D,start:performance.now()},S="\u6B63\u5728\u6267\u884C\uFF1A"+I}function _(I){if(!l)return null;let{plan:D}=l,W=(I-l.start)/1e3;if(W>=D.duration)return S="\u5DF2\u5B8C\u6210\uFF1A"+l.id,l=null,null;let L=Math.max(0,D.poses.findIndex(V=>V.time>=W)-1),z=D.poses[L],j=D.poses[L+1],K=be.clamp((W-z.time)/(j.time-z.time),0,1),ae=K*K*(3-2*K),oe={};for(let V of["head","torso","leftHand","rightHand"])(z[V]||j[V])&&(oe[V]=[0,1,2].map(ce=>(z[V]?.[ce]||0)+((j[V]?.[ce]||0)-(z[V]?.[ce]||0))*ae));return oe.smile=(z.smile||0)+((j.smile||0)-(z.smile||0))*ae,oe}let m=new Set,d=!1,b=0,v=0,y=performance.now(),S="\u5C1A\u65E0\u52A8\u4F5C\u56DE\u6267",M={left:0,right:0},E=0,x=[],T=[],A={left:!1,right:!1};function O(){for(let I of x)I.bone.quaternion.angleTo(I.applied)<1e-6&&I.bone.quaternion.copy(I.base);x.length=0;for(let I of[...T,...f])Math.abs(I.mesh.morphTargetInfluences[I.index]-I.applied)<1e-6&&(I.mesh.morphTargetInfluences[I.index]=I.base);T.length=f.length=0}function P(I){if(!o.includes(I))throw new Error("\u5F53\u524D\u6A21\u578B\u4E0D\u652F\u6301\u8BE5\u8EAB\u4F53\u6307\u4EE4");return l=null,I==="raise_left_hand"&&m.add("left"),I==="raise_right_hand"&&m.add("right"),I==="raise_both_hands"&&(m=new Set(["left","right"])),I==="lower_hands"&&m.clear(),I==="close_eyes"&&(d=!0),I==="open_eyes"&&(d=!1),I==="turn_left"&&(v+=90),I==="turn_right"&&(v-=90),I==="turn_back"&&(v=180-t()),I==="face_front"&&(v=-t()),S="\u5DF2\u63A5\u6536\uFF1A"+I,C()}function B(){let I=performance.now(),D=Math.min(.25,(I-y)/1e3);y=I;let W=1-Math.exp(-9*D),L=_(I);if(L){i.updateWorldMatrix(!0,!0);let oe=ge=>ge.getWorldPosition(new F),V=i.getObjectByName("Bip001-Pelvis"),ce=r&&V?oe(r).sub(oe(V)).normalize():new F(0,1,0),k=new F(0,0,1).applyQuaternion(i.getWorldQuaternion(new Ye)),Y=i.getObjectByName("EyeJoint_L"),_e=i.getObjectByName("EyeJoint_R");if(r&&Y&&_e){let ge=oe(Y).add(oe(_e)).multiplyScalar(.5).sub(oe(r));ge.addScaledVector(ce,-ge.dot(ce)),ge.length()>1e-5&&(k=ge.normalize())}let Pe=new F().crossVectors(ce,k).normalize();k.crossVectors(Pe,ce).normalize();for(let[ge,ke]of[[r,L.head],[c,L.torso]])if(ge&&ke){let ft=ge.quaternion.clone(),ve=ge.parent.getWorldQuaternion(new Ye),Te=new Ye().setFromAxisAngle(ce,be.degToRad(-ke[0])).multiply(new Ye().setFromAxisAngle(Pe,be.degToRad(ke[1]))).multiply(new Ye().setFromAxisAngle(k,be.degToRad(ke[2])));ge.quaternion.premultiply(ve.clone().invert().multiply(Te).multiply(ve)).normalize(),x.push({bone:ge,base:ft,applied:ge.quaternion.clone()}),ge.updateWorldMatrix(!1,!0)}}b+=(v-b)*W,e(b),A={left:!1,right:!1},i.updateWorldMatrix(!0,!0);let z=new F(0,1,0),j=i.getObjectByName("EyeJoint_L"),K=i.getObjectByName("EyeJoint_R"),ae=new F(0,0,1).applyQuaternion(i.getWorldQuaternion(new Ye));r&&j&&K&&(ae.copy(j.getWorldPosition(new F).add(K.getWorldPosition(new F)).multiplyScalar(.5).sub(r.getWorldPosition(new F))),ae.y=0,ae.length()<1e-5&&ae.set(0,0,1),ae.normalize());for(let oe of["left","right"]){M[oe]+=((m.has(oe)?1:0)-M[oe])*W;let V=L?.[oe+"Hand"],ce=V?be.smoothstep(Math.hypot(...V),0,.25):M[oe],k=n[oe];if(!k||!r||ce<.001)continue;let Y=Re=>Re.getWorldPosition(new F),_e=Y(r),Pe=Y(k.upper),ge=Pe.distanceTo(Y(k.lower))+Y(k.lower).distanceTo(Y(k.hand)),ke=Pe.clone().sub(_e);if(ke.y=0,ke.length()<1e-6)continue;ke.normalize();let ft=_e.clone().addScaledVector(ke,ge*.45);ft.y+=ge*.18,V&&(ft.copy(Y(k.hand)).addScaledVector(ke,Math.abs(V[0])*ge),ft.y+=V[1]*ge,ft.addScaledVector(ae,V[2]*ge));let ve=Pe.clone().addScaledVector(ae,ge*.7).addScaledVector(ke,ge*.2).addScaledVector(z,-ge*.2),Te=k.hand.getWorldQuaternion(new Ye),Ze=[k.upper,k.lower,k.hand].map(Re=>({bone:Re,base:Re.quaternion.clone()}));try{af(k.upper,k.lower,k.hand,ft,ve,ts);for(let[et,Be]of[k.upper,k.lower].entries()){let N=Ze[et].base,w=Be.quaternion.clone(),G=N.angleTo(w),$=be.degToRad([100,140][et]);Be.quaternion.copy(N).slerp(w,ce*Math.min(1,$/Math.max(G,1e-8))).normalize(),Be.updateWorldMatrix(!1,!0)}let Re=Te.clone(),J=et=>i.getObjectByName(`Bip001-${oe==="left"?"L":"R"}-Finger${et}`),ne=J(1),se=J(2),fe=J(4);if(ne&&se&&fe){let et=Y(ne).sub(Y(fe)).normalize(),Be=Y(se).sub(Y(k.hand));Be.addScaledVector(et,-Be.dot(et)).normalize();let N=new Ke().makeBasis(et,Be,new F().crossVectors(et,Be).normalize()),w=l?.id==="gesture_open_arms"?ke.clone():z.clone(),G=ae.clone().multiplyScalar(oe==="left"?1:-1),$=new F().crossVectors(w,G).normalize();w.crossVectors(G,$).normalize();let re=new Ke().makeBasis($,w,new F().crossVectors($,w).normalize());Re=new Ye().setFromRotationMatrix(re.multiply(N.invert())).multiply(k.hand.getWorldQuaternion(new Ye));let ue=Re.clone().multiply(k.hand.getWorldQuaternion(new Ye).invert()),pe=Y(k.hand).sub(Y(k.lower)).normalize(),ie=new F(ue.x,ue.y,ue.z).dot(pe),ee=be.clamp(2*Math.atan2(ie,ue.w),-Math.PI/2,Math.PI/2)*.6*ce;k.lower.quaternion.multiply(new Ye().setFromAxisAngle(k.hand.position.clone().normalize(),ee)).normalize(),k.lower.updateWorldMatrix(!1,!0)}let ye=k.hand.parent.getWorldQuaternion(new Ye).invert().multiply(Re),H=Ze[2].base.angleTo(ye);k.hand.quaternion.copy(Ze[2].base).slerp(ye,ce*Math.min(1,be.degToRad(90)/Math.max(H,1e-8))).normalize(),k.hand.updateWorldMatrix(!1,!0);for(let et of Ze)x.push({...et,applied:et.bone.quaternion.clone()});A[oe]=Y(k.hand).y>Pe.y+ge*.25}catch(Re){for(let J of Ze)J.bone.quaternion.copy(J.base);S="\u4E3E\u624B\u5931\u8D25\uFF1A"+Re.message,m.delete(oe)}}E+=((d?1:0)-E)*W;for(let oe of s){let V=oe.mesh.morphTargetInfluences[oe.index]||0,ce=be.lerp(V,d?1:0,E);T.push({...oe,base:V,applied:ce}),oe.mesh.morphTargetInfluences[oe.index]=ce}L?.smile&&i.traverse(oe=>{if(!oe.isMesh||!oe.morphTargetInfluences)return;let V=oe.morphTargetDictionary||{};for(let ce of[V.L_Eye_smile??V.L_eye_smile??V.eyemileL??V.eyesmileL,V.R_Eye_smile??V.R_eye_smile??V.eyemileR??V.eyesmileR]){if(!Number.isInteger(ce))continue;let k=oe.morphTargetInfluences[ce]||0,Y=Math.max(k,Math.min(.5,L.smile));f.push({mesh:oe,index:ce,base:k,applied:Y}),oe.morphTargetInfluences[ce]=Y}}),h+=(u-h)*(1-Math.exp(-D*(u>h?24:16)));for(let oe of p){let V=oe.mesh.morphTargetInfluences[oe.index]||0,ce=Math.max(V,h*(oe.gain||.85));f.push({...oe,base:V,applied:ce}),oe.mesh.morphTargetInfluences[oe.index]=ce}i.updateWorldMatrix(!0,!0);for(let oe of a)oe.update()}function C(){i.updateWorldMatrix(!0,!0);for(let W of["left","right"]){let L=n[W];if(!L)continue;let z=L.upper.getWorldPosition(new F),j=L.lower.getWorldPosition(new F),K=L.hand.getWorldPosition(new F);A[W]=K.y>z.y+(z.distanceTo(j)+j.distanceTo(K))*.25}let I=s.length?s.reduce((W,L)=>W+(L.mesh.morphTargetInfluences[L.index]||0),0)/s.length:0,D=b+t();return{available:[...o],eyes:s.length?I>.95?"\u5DF2\u95ED\u5408":I<.1?"\u7741\u5F00\u6216\u81EA\u7136\u7728\u773C":"\u534A\u95ED\u6216\u7728\u773C":"\u672A\u7ED1\u5B9A\u95ED\u773C\u5F62\u6001",handRaised:{...A},hands:A.left&&A.right?"\u53CC\u624B\u62AC\u8D77":A.left?"\u5DE6\u624B\u62AC\u8D77":A.right?"\u53F3\u624B\u62AC\u8D77":m.size?"\u6B63\u5728\u62AC\u624B\u6216\u53D7\u5173\u8282\u9650\u5236":"\u672A\u4FDD\u6301\u4E3E\u624B",facing:Math.abs(b-v)>2?"\u6B63\u5728\u8F6C\u8EAB":Math.abs((D%360+360)%360-180)<3?"\u80CC\u5411\u955C\u5934":Math.abs(D%360)<3?"\u9762\u5411\u955C\u5934":`\u76F8\u5BF9\u6B63\u9762\u8F6C\u5411${Math.round(D)}\u5EA6`,yaw:D,lastResult:S}}function U(){O(),u=h=0,l=null,m.clear(),d=!1,M.left=M.right=E=0,b=v=0,e(0),S="\u5DF2\u505C\u6B62\u5E76\u590D\u4F4D"}return{command:P,playGesture:g,tick:B,restore:O,snapshot:C,reset:U,setSpeechLevel:I=>{u=Number.isFinite(I)?be.clamp(I,0,1):0},speechState:()=>({level:h,targets:p.length,weights:p.map(I=>I.mesh.morphTargetInfluences[I.index])}),releaseHands:()=>{m.clear(),l=null}}}function ag(i){return/UpperArm|Forearm|Hand|Finger/.test(i.bone)?{...i,keys:i.keys.map(()=>i.keys[0])}:lf(i)}function lf(i){let e=i.keys.length-1;if(e<3)return i;let t=/BONE_(hari|hair|PD)_/.test(i.bone)?.22:.6,n=i.keys[0],r=i.keys.map((s,a)=>{let o=i.keys[(a-1+e)%e],c=i.keys[a%e],l=i.keys[(a+1)%e],u=s.slice();for(let f=0;f<3;f++)u[f]=n[f]+(.2*o[f]+.6*c[f]+.2*l[f]-n[f])*t;let h=new Ye().fromArray(o,3).slerp(new Ye().fromArray(c,3),.75).slerp(new Ye().fromArray(l,3),.2);return new Ye().fromArray(n,3).slerp(h,t).normalize().toArray(u,3),u});return r[e]=r[0].slice(),{...i,keys:r}}function og(i,e,t,n,r=null,s=null){if(n.opacity===0){let b=new pn({visible:!1,transparent:!0,opacity:0,depthWrite:!1});return b.userData.profile="hidden",b}let a=/eye01/.test(i),o=/eye01_shadow/.test(i),c=/face01_inst_2/.test(i),l=/face01/.test(i),u=/hair01/.test(i),h=/body00(?:_ma)?_inst|face01/.test(i),f=n.surface||"",p=f==="black-stocking",g=f==="white-stocking",_=p||g;if(n.opacity!==void 0&&(!Number.isFinite(n.opacity)||n.opacity<0||n.opacity>1))throw new Error("Invalid material opacity");let m={opacity:n.opacity??1,color:e?16777215:13289411,map:e,transparent:!!n.transparent,depthWrite:!n.transparent,alphaTest:e&&n.alphaCutoff||0,side:n.doubleSided===!1?Hn:_n},d;if(a&&!o)d=new pn(m),d.onBeforeCompile=b=>{b.vertexShader=b.vertexShader.replace("#include <common>",`#include <common>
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
    `)},d.customProgramCacheKey=()=>"snowbreak-wet-eye-v1";else if(o)d=new pn(m);else{let b=l?.2:h?.28:_?.34:.58,v={...m,normalMap:t||null,normalScale:new ct(b,-b)};if(u?Object.assign(v,{roughness:.3,metalness:.05,clearcoat:.52,clearcoatRoughness:.22,sheen:.45,sheenRoughness:.4,sheenColor:new tt(16777215),envMapIntensity:1.15}):l?Object.assign(v,{roughness:.48,metalness:0,clearcoat:.16,clearcoatRoughness:.38,sheen:.24,sheenRoughness:.52,sheenColor:new tt(16770778),envMapIntensity:.48}):h?Object.assign(v,{roughness:.42,metalness:0,clearcoat:.28,clearcoatRoughness:.34,sheen:.32,sheenRoughness:.44,sheenColor:new tt(16769748),envMapIntensity:.68}):p?Object.assign(v,{roughness:r?.9:.34,metalness:r?.3:.04,roughnessMap:r||null,metalnessMap:r||null,clearcoat:.42,clearcoatRoughness:.24,sheen:.75,sheenRoughness:.34,sheenColor:new tt(11058400),envMapIntensity:1.15}):g?Object.assign(v,{roughness:r?.9:.32,metalness:r?.18:.02,roughnessMap:r||null,metalnessMap:r||null,clearcoat:.44,clearcoatRoughness:.24,sheen:.78,sheenRoughness:.32,sheenColor:new tt(16185599),envMapIntensity:1.15}):r?Object.assign(v,{roughness:.92,metalness:.98,roughnessMap:r,metalnessMap:r,clearcoat:.55,clearcoatRoughnessMap:r,clearcoatRoughness:.52,envMapIntensity:1.55}):Object.assign(v,{roughness:.4,metalness:.12,clearcoat:.32,clearcoatRoughness:.32,envMapIntensity:1.05}),d=new wn(v),l||h){let y=!!(l&&s);d.onBeforeCompile=S=>{y&&(S.uniforms.uFaceShadowMap={value:s},S.fragmentShader=S.fragmentShader.replace("#include <common>",`#include <common>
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
      }`)},d.customProgramCacheKey=()=>l?y?"sb-face-sss-sdf-v3":"sb-face-sss-v3":"sb-skin-sss-v3"}else if(u){let y=!!s;d.onBeforeCompile=S=>{y&&(S.uniforms.uHairHighlightMap={value:s},S.fragmentShader=S.fragmentShader.replace("#include <common>",`#include <common>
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
     }`)},d.customProgramCacheKey=()=>y?"sb-hair-angelring-hl-v1":"sb-hair-angelring-v1"}else p?(d.onBeforeCompile=y=>{y.fragmentShader=y.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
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
      }`)},d.customProgramCacheKey=()=>"sb-black-stocking-v2"):g?(d.onBeforeCompile=y=>{y.fragmentShader=y.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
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
      }`)},d.customProgramCacheKey=()=>"sb-white-stocking-v2"):(d.onBeforeCompile=y=>{y.fragmentShader=y.fragmentShader.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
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
     }`)},d.customProgramCacheKey=()=>r?"sb-equip-orm-v2":"sb-equip-v2")}return c?(d.polygonOffset=!0,d.polygonOffsetFactor=-1.5,d.polygonOffsetUnits=-1.5):n.transparent&&!o&&(d.polygonOffset=!0,d.polygonOffsetFactor=-.25,d.polygonOffsetUnits=-.25),d.userData.profile=a?"eye":l?"soft-face":u?"hair":h?"skin":"cloth-or-room",d}function lg(i,e){e.outputColorSpace=Xt,e.toneMapping=ro,e.toneMappingExposure=1.06;let t=new Ja(16774896,7242408,.94);i.add(t);let n=new hr(16772569,2.25);n.position.set(-2.6,3.8,4.6),i.add(n),i.add(n.target),n.castShadow=!0,n.shadow.mapSize.set(2048,2048),n.shadow.bias=-12e-5,n.shadow.normalBias=.006,n.shadow.radius=2.2,e.shadowMap.enabled=!0,e.shadowMap.type=Hl;let r=new hr(13689599,.84);r.position.set(3.6,1.8,3.8),i.add(r);let s=new hr(16773375,1.55);s.position.set(1.2,3.4,-4.2),i.add(s);let a=new sr;a.background=new tt(.07,.08,.11);let o=new vi(1,1),c=[];for(let[m,d,b,v]of[[[-4.2,4,4.8],[3.8,7.2],16773858,7.5],[[5,2.2,3.4],[3.2,6.2],14084351,4.8],[[0,6.2,1.6],[6,1.8],16777215,5.8],[[-2.8,4.5,-4.6],[3.5,5.5],16770294,5.5],[[3.2,4.2,-4.4],[3.5,5.5],15003391,5.2],[[0,-3.5,2.5],[9,9],16771808,.45]]){let y=new pn({color:b,side:_n});y.color.multiplyScalar(v),c.push(y);let S=new Vt(o,y);S.position.fromArray(m),S.scale.set(d[0],d[1],1),S.lookAt(0,1,0),a.add(S)}let l=new fa(e),u=l.fromScene(a,.025,.1,30);l.dispose(),o.dispose();for(let m of c)m.dispose();i.environment=u.texture;let h=2048;function f(m){n.shadow.mapSize.x!==m&&(n.shadow.mapSize.set(m,m),n.shadow.map?.dispose(),n.shadow.map=null,n.shadow.needsUpdate=!0)}let p={exposure:1.06,warmth:.5,reflection:1,shadows:!0,shadowSize:2048,key:2.25,fill:.84,rim:1.55};function g(m){let d={...p,...m};if(![d.exposure,d.warmth,d.reflection].every(Number.isFinite)||typeof d.shadows!="boolean"||d.exposure<.65||d.exposure>1.45||d.warmth<0||d.warmth>1||d.reflection<0||d.reflection>1.5)throw new Error("Invalid lighting settings");if(![512,1024,2048].includes(d.shadowSize)||![d.key,d.fill,d.rim].every(b=>Number.isFinite(b)&&b>=0&&b<=3))throw new Error("Invalid light quality");return f(Math.min(d.shadowSize,h)),p={exposure:d.exposure,warmth:d.warmth,reflection:d.reflection,shadows:d.shadows,shadowSize:d.shadowSize,key:d.key,fill:d.fill,rim:d.rim},n.intensity=p.key,r.intensity=p.fill,s.intensity=p.rim,e.toneMappingExposure=p.exposure,e.shadowMap.enabled=p.shadows,n.color.set(15331839).lerp(new tt(16769214),p.warmth),i.environmentIntensity=p.reflection,{...p}}function _(m){let d=m.getCenter(new F),b=Math.max(1.5,m.getSize(new F).length()*.7);n.target.position.copy(d),n.position.copy(d).add(new F(-2.6,3.8,4.6).normalize().multiplyScalar(b*3)),Object.assign(n.shadow.camera,{left:-b,right:b,top:b,bottom:-b,near:.1,far:b*6}),n.shadow.camera.updateProjectionMatrix(),n.target.updateMatrixWorld()}return{set:g,frame:_,setBudget(m){let d=m.mode==="quality"||m.mode==="performance",b=m.mode==="battery"||m.mode==="powersave";h=d?2048:b||m.thermal==="critical"?512:m.thermal==="serious"||m.lowPower?1024:2048;let v=d?2048:b?512:p.shadowSize;f(Math.min(v,h))},snapshot:()=>({...p,environment:!0,shadowMapSize:n.shadow.mapSize.x}),dispose(){i.environment=null,u.dispose(),n.shadow.dispose(),n.shadow.map=null,n.target.removeFromParent();for(let m of[t,n,r,s])m.removeFromParent()}}}var cf=`
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`,wM=`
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
`,EM=`
uniform sampler2D tDiffuse;
uniform vec2 uStep;
varying vec2 vUv;
void main(){
  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.22702703;
  sum += (texture2D(tDiffuse, vUv + uStep * 1.38461538).rgb + texture2D(tDiffuse, vUv - uStep * 1.38461538).rgb) * 0.31621622;
  sum += (texture2D(tDiffuse, vUv + uStep * 3.23076923).rgb + texture2D(tDiffuse, vUv - uStep * 3.23076923).rgb) * 0.07027027;
  gl_FragColor = vec4(sum, 1.0);
}
`,TM=`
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
`;function cg(i){let e=i.getContext(),t=i.capabilities.isWebGL2,n=t&&(!!e.getExtension("EXT_color_buffer_float")||!!e.getExtension("EXT_color_buffer_half_float")),r=n?jn:En,s=t?Math.min(4,i.capabilities.maxSamples||0):0,a=n,o=0,c=0,l=Math.min(2,s),u=0,h=null,f=[],p=new ct,g=new sr,_=new Bi(-1,1,1,-1,0,1),m=new vi(2,2),d=new yn({vertexShader:cf,fragmentShader:wM,uniforms:{tDiffuse:{value:null},uThreshold:{value:1.04},uKnee:{value:.36}},depthTest:!1,depthWrite:!1}),b=new yn({vertexShader:cf,fragmentShader:EM,uniforms:{tDiffuse:{value:null},uStep:{value:new ct(1,0)}},depthTest:!1,depthWrite:!1}),v=new yn({vertexShader:cf,fragmentShader:TM,uniforms:{tScene:{value:null},tBloom1:{value:null},tBloom2:{value:null},tBloom3:{value:null},uTexelSize:{value:new ct(1/1e3,1/1e3)},uExposure:{value:1.06},uBloomStrength:{value:.24},uVibrance:{value:.08},uSharpness:{value:.85}},depthTest:!1,depthWrite:!1}),y=new Vt(m,v);g.add(y);function S(){d.uniforms.tDiffuse.value=null,b.uniforms.tDiffuse.value=null,v.uniforms.tScene.value=null,v.uniforms.tBloom1.value=null,v.uniforms.tBloom2.value=null,v.uniforms.tBloom3.value=null}function M(){S(),h?.dispose(),h=null;for(let O of f)O.a.dispose(),O.b.dispose();f=[],o=0,c=0,u=0}function E(O,P){let B=typeof i.getPixelRatio=="function"?i.getPixelRatio():1,C=Number.isFinite(B)&&B>2?2/B:1;return[Math.max(1,Math.round(O*C)),Math.max(1,Math.round(P*C))]}function x(O,P){if(!a)return;let[B,C]=E(O,P),U=l;if(h&&o===B&&c===C&&u===U)return;M(),o=B,c=C,u=U;let I={type:r,format:Tn,minFilter:Ht,magFilter:Ht,depthBuffer:!0,stencilBuffer:!1};U>0&&(I.samples=U),h=new fn(B,C,I);for(let D of[2,4,8]){let W=Math.max(1,Math.round(B/D)),L=Math.max(1,Math.round(C/D)),z={type:r,format:Tn,minFilter:Ht,magFilter:Ht,depthBuffer:!1,stencilBuffer:!1};f.push({a:new fn(W,L,z),b:new fn(W,L,z),w:W,h:L})}}function T(O={}){let P=O.mode||"adaptive",B=O.thermal||"nominal",C=!!O.lowPower,U=Math.min(2,s);P==="battery"||B==="critical"||P!=="quality"&&(B==="serious"||C)?U=0:P==="quality"&&(U=Math.min(4,s)),l=U,h&&u!==l&&M()}function A(O,P){if(!a||e.isContextLost?.()){e.isContextLost?.()||i.render(O,P);return}let B=i.getDrawingBufferSize(p);if(B.x<=0||B.y<=0)return;x(B.x,B.y);let C=i.toneMapping,U=i.autoClear;try{i.toneMapping=Yn,i.setRenderTarget(h),i.clear(!0,!0,!1),i.render(O,P),i.autoClear=!1,y.material=d,d.uniforms.tDiffuse.value=h.texture,i.setRenderTarget(f[0].a),i.clear(!0,!1,!1),i.render(g,_),y.material=b;for(let I=0;I<f.length;I++){let D=I===0?f[0].a.texture:f[I-1].a.texture;b.uniforms.tDiffuse.value=D,b.uniforms.uStep.value.set(1/f[I].w,0),i.setRenderTarget(f[I].b),i.render(g,_),b.uniforms.tDiffuse.value=f[I].b.texture,b.uniforms.uStep.value.set(0,1/f[I].h),i.setRenderTarget(f[I].a),i.render(g,_)}y.material=v,v.uniforms.tScene.value=h.texture,v.uniforms.tBloom1.value=f[0].a.texture,v.uniforms.tBloom2.value=f[1].a.texture,v.uniforms.tBloom3.value=f[2].a.texture,v.uniforms.uTexelSize.value.set(1/o,1/c),v.uniforms.uExposure.value=i.toneMappingExposure,i.setRenderTarget(null),i.clear(!0,!1,!1),i.render(g,_)}finally{i.setRenderTarget(null),i.toneMapping=C,i.autoClear=U}}return{render:A,setEnabled(O){let P=n&&!!O;a!==P&&(a=P,a||M())},setBudget:T,setBloom(O){Number.isFinite(O)&&(v.uniforms.uBloomStrength.value=be.clamp(O,0,.8))},snapshot:()=>({enabled:a,hasFloat:n,msaaSamples:a?l:0,renderTargetCount:(h?1:0)+f.length*2,targetSize:[o,c],bloomStrength:v.uniforms.uBloomStrength.value}),dispose(){M(),m.dispose(),d.dispose(),b.dispose(),v.dispose()}}}var AM=[["Bip001-Pelvis",.66],["Bip001-L-Thigh",.8],["Bip001-R-Thigh",.8],["Bip001-L-Foot",1.24],["Bip001-R-Foot",1.24],["Bip001-L-UpperArm",.84],["Bip001-R-UpperArm",.84],["Bip001-L-Hand",1.22],["Bip001-R-Hand",1.22],["Bip001-Neck",.86],["Bip001-Head",2.22]];function ug(i,e,{isArActive:t=()=>!1}={}){let n="normal",r=0,s=0,a=[],o=!1,c=performance.now(),l=new F,u=i.getObjectByName("Bip001-L-Foot"),h=i.getObjectByName("Bip001-R-Foot"),f=AM.map(([d,b])=>({bone:i.getObjectByName(d),factor:b})).filter(d=>d.bone);function p(){for(let d of a)d.bone.scale.copy(d.base);a=[],o&&(i.position.copy(l),o=!1)}function g(){let d=performance.now(),b=Math.min(.25,Math.max(.001,(d-c)/1e3));if(c=d,r+=(s-r)*(1-Math.exp(-b*10)),Math.abs(r-s)<.002&&(r=s),r<=.001||!f.length)return;let v=r*r*(3-2*r);e.updateMatrixWorld(!0);let y=u&&h?Math.min(u.getWorldPosition(new F).y,h.getWorldPosition(new F).y):null;l.copy(i.position),o=!0;for(let{bone:M,factor:E}of f){let x=M.scale.clone();a.push({bone:M,base:x}),M.scale.multiplyScalar(be.lerp(1,E,v))}if(e.updateMatrixWorld(!0),y!==null){let M=Math.min(u.getWorldPosition(new F).y,h.getWorldPosition(new F).y),E=y-M;i.position.y+=E*(t()?1:.88)}e.updateMatrixWorld(!0);let S=new Set;i.traverse(M=>{M.isSkinnedMesh&&!S.has(M.skeleton)&&(M.skeleton.update(),S.add(M.skeleton))})}function _(d){return n=d==="chibi"?"chibi":"normal",s=n==="chibi"?1:0,{mode:n,blend:r}}function m(){return{mode:n,blend:r}}return{restore:p,apply:g,setMode:_,state:m}}function hg(i,e,t,n,r=null){let s=[t,r].filter(Boolean);if(!s.length)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};let a=P=>["companion-upper-body-transfer/1","companion-upper-body-transfer/2","companion-upper-body-transfer/3"].includes(P.schema)&&["Yuki","UniversalMMD","SnowbreakAR"].includes(P.sourceCharacter)&&/^[A-Za-z0-9_-]{1,64}$/.test(P.targetCharacter)&&Array.isArray(P.clips)&&P.clips.length<=24;for(let P of s){if(!a(P))throw new Error("Invalid learned motion catalog");if(P.schema.endsWith("/3")&&P.targetCharacter!=="Universal"&&(P.stance!=="standing"||n!=="standing"))throw new Error("Standing motion requires standing source")}let o=n==="standing",c=P=>{let B=[];if(i.traverse(C=>{C.isBone&&C.name===P&&B.push(C)}),B.length!==1)throw new Error("Learned motion bone missing/ambiguous: "+P);return B[0]},l=P=>{let B=[];return i.traverse(C=>{C.isBone&&C.name===P&&B.push(C)}),B.length===1?B[0]:null},u=l("Bip001-Head")||l("Bone_head");if(!u)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};let h=l("Bip001-Spine3")||l("Bip001-Spine2")||l("Bip001-Spine");if(!h)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};let f={};for(let[P,B]of[["left","L"],["right","R"]]){let C=l(`Bip001-${B}-UpperArm`),U=l(`Bip001-${B}-Forearm`),I=l(`Bip001-${B}-Hand`);if(!C||!U||!I||U.parent!==C||I.parent!==U)return{available:()=>[],apply(){},snapshot:()=>({available:!1})};f[P]={upper:C,lower:U,hand:I}}let p=P=>P.getWorldPosition(new F);i.updateWorldMatrix(!0,!0);let g=1,_=p(f.right.upper).sub(p(f.left.upper)).normalize(),m=p(u).sub(p(h)).normalize();new F().crossVectors(_,m).dot(e.position.clone().sub(p(h)))<0&&(g=-1);let d=new Map;for(let P of s){let B=P.schema.endsWith("/3")&&P.stance==="standing",C=P.targetCharacter==="Universal";for(let U of P.clips){if(!(["yuki_hello","yuki_Yes","yuki_No","yuki_Peace_hand","yuki_dance_90bpm","yuki_dance_120bpm","yuki_f_vibe_dance_60_bpm_002"].includes(U.id)||/^(mmd|ar)_[a-zA-Z0-9_-]{1,48}$/.test(U.id))||d.has(U.id)||!Number.isInteger(U.frames)||U.frames<2||U.frames>1800||!Number.isFinite(U.fps)||U.fps<=0||U.fps>60)throw new Error("Invalid learned clip");let D={};for(let[ae,oe]of Object.entries(U.channels||{})){let V=/^(left|right)(Curl[0-4]_[0-2]|Spread[0-4])$/.test(ae)?1:["headDelta","chestDelta",...B?["pelvisDelta","leftFootDelta","rightFootDelta"]:[]].includes(ae)?4:["leftUpper","leftLower","rightUpper","rightLower","rightHandWidth","rightHandForward","leftHandWidth","leftHandForward",...B?["leftThigh","rightThigh","leftCalf","rightCalf"]:[]].includes(ae)||/^(left|right)Finger[0-4]_[0-2]$/.test(ae)?3:0;if(!V||typeof oe!="string")throw new Error("Invalid learned channel");let ce=Uint8Array.from(atob(oe),Y=>Y.charCodeAt(0));if(ce.byteLength!==U.frames*V*4)throw new Error("Learned channel truncated");let k=new Float32Array(ce.buffer);if(!k.every(Number.isFinite))throw new Error("Non-finite learned pose");if(V===1&&k.some(Y=>Y<-.31||Y>1.11))throw new Error("Invalid learned finger angle");for(let Y=0;V>1&&Y<U.frames;Y++){let _e=0;for(let Pe=0;Pe<V;Pe++)_e+=k[Y*V+Pe]**2;if(Math.abs(_e-1)>.01)throw new Error("Invalid learned direction/quaternion")}D[ae]={values:k,width:V}}if(!D.headDelta)throw new Error("Missing learned head reference");let W=U.id.startsWith("mmd_")||U.id.startsWith("ar_"),L=U.id.includes("dance")||W,z=L?B?"standing-dance":"seated-dance":U.id==="yuki_Peace_hand"?"peace":U.id==="yuki_hello"?"greeting":"head",j=L?["left","right"]:z==="head"?[]:["right"];if(!P.schema.endsWith("/1")&&(U.motionKind!==z||JSON.stringify(U.arms)!==JSON.stringify(j)))throw new Error("Invalid learned action capability");if(L&&!o&&!C)continue;let K=L?o&&B?"standing-dance":"seated-dance":z;if(K==="standing-dance"&&["pelvisDelta","leftThigh","rightThigh","leftCalf","rightCalf","leftFootDelta","rightFootDelta"].some(ae=>!D[ae]))throw new Error("Missing standing body channels");d.set(U.id,{...U,kind:K,arms:j,channels:D,duration:(U.frames-1)/U.fps})}}let b=Object.fromEntries([["left","L"],["right","R"]].map(([P,B])=>[P,Array.from({length:5},(C,U)=>[l(`Bip001-${B}-Finger${U}`),l(`Bip001-${B}-Finger${U}1`),l(`Bip001-${B}-Finger${U}2`)])])),v=o?l("Bip001-Pelvis"):null,y=o?Object.fromEntries([["left","L"],["right","R"]].map(([P,B])=>[P,{thigh:l(`Bip001-${B}-Thigh`),calf:l(`Bip001-${B}-Calf`),foot:l(`Bip001-${B}-Foot`),toe:l(`Bip001-${B}-Toe0`)}])):{},S=!!v&&Object.values(y).every(P=>P.thigh&&P.calf&&P.foot&&P.calf.parent===P.thigh&&P.foot.parent===P.calf),M={available:!0,mappedArmBones:4,mappedHeadBones:1,limited:0,legWrites:0,fingerWrites:0};function E(){let P=p(f.right.upper).sub(p(f.left.upper)).normalize(),B=p(u).sub(p(h));B.addScaledVector(P,-B.dot(P)).normalize();let C=new F().crossVectors(P,B).multiplyScalar(g).normalize();return{right:P,up:B,front:C,vector:U=>P.clone().multiplyScalar(U[0]).addScaledVector(B,U[1]).addScaledVector(C,U[2])}}let x=new Map,T=null,A=-1;function O(P,B,C,U={}){let I=d.get(P);if(!I||C<=0)return;let D=I.kind==="standing-dance"&&S,W=D&&Number.isFinite(U.amplitude)?be.clamp(U.amplitude,.5,1.2):1;M.fingerWrites=0,M.armWrites=0,M.chestWrites=0,M.workspaceAdjusted=0,(P!==T||B<=A||B-A>.2)&&x.clear(),T=P,A=B,i.updateWorldMatrix(!0,!0);let L=E(),z=be.clamp(B*I.fps,0,I.frames-1),j=Math.floor(z),K=Math.min(j+1,I.frames-1),ae=z-j;function oe(ve){let Te=I.channels[ve];if(!Te)return null;if(D&&Te.width===1)return[be.lerp(Te.values[j],Te.values[K],ae)];if(D&&Te.width===3)return new F().fromArray(Te.values,j*3).lerp(new F().fromArray(Te.values,K*3),ae).normalize().toArray();if(Te.width===1){let Re=0;for(let J of[-2,-1,0,1,2]){let ne=be.clamp(z+J,0,I.frames-1),se=Math.floor(ne),fe=Math.min(se+1,I.frames-1);Re+=(Te.values[se]+(Te.values[fe]-Te.values[se])*(ne-se))*(J===0?.4:Math.abs(J)===1?.2:.1)}return[Re]}if(Te.width===4)return new Ye().fromArray(Te.values,j*4).slerp(new Ye().fromArray(Te.values,K*4),ae).normalize().toArray();let Ze=new F;for(let Re of[-2,-1,0,1,2]){let J=be.clamp(z+Re,0,I.frames-1),ne=Math.floor(J),se=Math.min(ne+1,I.frames-1);Ze.add(new F().fromArray(Te.values,ne*3).lerp(new F().fromArray(Te.values,se*3),J-ne).multiplyScalar(Re===0?.4:Math.abs(Re)===1?.2:.1))}return Ze.normalize().toArray()}function V(ve,Te,Ze,Re,J=C){let ne=Te.angleTo(Ze),se=be.degToRad(Re);ne>se&&M.limited++,ve.quaternion.copy(Te).slerp(Ze,J*Math.min(W,se/Math.max(ne,1e-8))).normalize()}function ce(ve,Te,Ze,Re,J=C){ve.parent.updateWorldMatrix(!0,!1);let ne=ve.quaternion.clone(),se=ne.clone(),fe=(Te?Te.position.clone():new F(1,0,0)).multiply(ve.scale).applyQuaternion(se).normalize(),ye=Ze.clone().transformDirection(ve.parent.matrixWorld.clone().invert()),H=new Ye().setFromUnitVectors(fe,ye).multiply(se).normalize();x.set(ve,H.clone()),V(ve,ne,H,Re,J),ve.updateWorldMatrix(!1,!0)}function k(ve,Te,Ze,Re){let J=new Ke().makeBasis(L.right,L.up,L.front),ne=new Ke().makeRotationFromQuaternion(new Ye(...Te)),se=J.clone().multiply(ne).multiply(J.clone().invert());ve.parent.updateWorldMatrix(!0,!1);let fe=new Ke().extractRotation(ve.parent.matrixWorld),ye=fe.clone().invert().multiply(se).multiply(fe),H=ve.quaternion.clone(),et=new Ye().setFromRotationMatrix(ye).multiply(H).normalize();V(ve,H,et,Ze,Re),ve.updateWorldMatrix(!1,!0)}let Y=new F(0,1,0).transformDirection(i.parent.matrixWorld),_e=D?Math.min(...Object.values(y).map(ve=>p(ve.foot).dot(Y))):0;M.legWrites=0,M.groundCorrection=0,M.sourceTime=B,M.sourceFrame=z,M.sourceFPS=I.fps,M.amplitude=W,M.sourceBPM=D?P.includes("90bpm")?90:P.includes("120bpm")?120:60:null,D&&(k(v,oe("pelvisDelta"),30,C),L=E());let Pe=oe("chestDelta");if(Pe&&(k(h,Pe,D?35:10,C*(D?1:.35)),L=E(),M.chestWrites=1),D){for(let[J,ne]of Object.entries(y)){if(ne.calf.parent!==ne.thigh||ne.foot.parent!==ne.calf)throw new Error("Standing leg hierarchy mismatch");ce(ne.thigh,ne.calf,L.vector(oe(J+"Thigh")),110,C),ce(ne.calf,ne.foot,L.vector(oe(J+"Calf")),150,C),k(ne.foot,oe(J+"FootDelta"),45,C),M.legWrites+=3}let ve=be.clamp(_e-Math.min(...Object.values(y).map(J=>p(J.foot).dot(Y))),-.18,.18),Te=p(v),Ze=v.parent.matrixWorld.clone().invert(),Re=Te.clone().addScaledVector(Y,ve).applyMatrix4(Ze).sub(Te.clone().applyMatrix4(Ze));v.position.add(Re),v.updateWorldMatrix(!1,!0),M.groundCorrection=ve}function ge(ve,Te,Ze,Re){let J=p(ve.upper),ne=p(ve.lower).distanceTo(J),se=p(ve.hand).distanceTo(p(ve.lower)),fe=J.clone().addScaledVector(L.vector(Te),ne),ye=fe.clone().addScaledVector(L.vector(Ze),se),H=p(h),et=ye.clone().sub(H),Be=et.dot(L.right),N=et.dot(L.up),w=et.dot(L.front),G=[Be,N,w];N=be.clamp(N,-.16,.6);let $=(1-be.smoothstep(Math.abs(Be),.16,.28))*be.smoothstep(N,-.42,-.32)*(1-be.smoothstep(N,.18,.32));w+=Math.max(0,.23-w)*$,ye.copy(H).addScaledVector(L.right,Be).addScaledVector(L.up,N).addScaledVector(L.front,w);let re=ye.clone().sub(p(u));re.length()<.14&&ye.copy(p(u)).add(re.length()>.001?re.setLength(.14):L.front.clone().multiplyScalar(.14)),(G[1]!==N||G[2]!==w)&&M.workspaceAdjusted++;let ue=ye.clone().sub(J),pe=be.clamp(ue.length(),Math.abs(ne-se)+.015,(ne+se)*.98);ue.normalize(),ye.copy(J).addScaledVector(ue,pe);let ie=L.right.clone().multiplyScalar(Re==="right"?1:-1),ee=ie.clone().addScaledVector(L.front,.3).addScaledVector(L.up,.2);ee.addScaledVector(ue,-ee.dot(ue)),ee.length()<1e-4&&ee.copy(L.front).addScaledVector(ue,-L.front.dot(ue)),ee.normalize();let me=(ne*ne-se*se+pe*pe)/(2*pe),Se=Math.sqrt(Math.max(0,ne*ne-me*me)),Ee=J.clone().addScaledVector(ue,me).addScaledVector(ee,Se);return{upper:Ee.clone().sub(J).normalize(),lower:ye.sub(Ee).normalize()}}for(let ve of I.arms){let et=function(){let ee=p(Ze[1][0]).sub(p(Ze[4][0])).normalize(),me=p(Ze[2][0]).sub(p(Te.hand));return me.addScaledVector(ee,-me.dot(ee)).normalize(),new Ke().makeBasis(ee,me,new F().crossVectors(ee,me).normalize())},Te=f[ve],Ze=b[ve],Re=oe(ve+"Upper"),J=oe(ve+"Lower");if(!Re||!J)continue;let ne=["greeting","peace"].includes(I.kind)?C*be.smoothstep(J[1],-1,1):C*(D?1:.72),se=I.kind==="seated-dance"?ge(Te,Re,J,ve):{upper:L.vector(Re),lower:L.vector(J)};ce(Te.upper,Te.lower,se.upper,120,ne),ce(Te.lower,Te.hand,se.lower,170,ne),M.armWrites+=2;let fe=oe(ve+"HandWidth"),ye=oe(ve+"HandForward"),H=Ze[1]?.[0]&&Ze[2]?.[0]&&Ze[4]?.[0];if(!fe||!ye||!H)continue;i.updateWorldMatrix(!0,!0);let Be=L.vector(fe).normalize(),N=L.vector(ye);N.addScaledVector(Be,-N.dot(Be)).normalize();let w=new Ke().makeBasis(Be,N,new F().crossVectors(Be,N).normalize()),G=w.multiply(et().invert()),$=Te.hand,re=new Ke().extractRotation($.parent.matrixWorld),ue=re.clone().invert().multiply(G).multiply(re),pe=$.quaternion.clone(),ie=new Ye().setFromRotationMatrix(ue).multiply(pe).normalize();V($,pe,ie,I.kind==="greeting"?110:I.kind==="seated-dance"?75:110,ne*(I.kind==="seated-dance"?.7:1)),$.updateWorldMatrix(!1,!0);for(let ee=0;ee<5;ee++)for(let me=0;me<3;me++){let Se=Ze[ee]?.[me];if(!Se)continue;let Ee=oe(`${ve}Finger${ee}_${me}`);if(!Ee)continue;let Ae=new F(...Ee).normalize(),Xe=me?new F(...oe(`${ve}Finger${ee}_${me-1}`)).normalize():new F(0,1,0),je=be.clamp(Math.atan2(-Ae.z,Math.max(.1,Ae.y))-Math.atan2(-Xe.z,Math.max(.1,Xe.y)),-.15,ee===0?.45:1.1),st=me===0&&ee!==0?be.clamp(Math.atan2(Ae.x,Ae.y),-.3,.3):0,q=oe(`${ve}Curl${ee}_${me}`),Ce=oe(`${ve}Spread${ee}`);q&&(je=q[0]),me===0&&ee!==0&&Ce&&(st=Ce[0]),I.kind==="peace"&&(je=ee===1||ee===2?.02:ee===0?.4:.95,me===0&&(st=ee===1?.14:ee===2?-.08:0));let he=ve==="left"?-1:1,Ie=Se.quaternion.clone(),xe=new Ye().fromArray(Se.userData.bindLocalQuaternion||Ie.toArray()).multiply(new Ye().setFromAxisAngle(new F(0,0,1),st*he)).multiply(new Ye().setFromAxisAngle(new F(0,1,0),je*he));Se.quaternion.copy(Ie).slerp(xe,C).normalize(),M.fingerWrites++}}let ke=oe("headDelta");if(ke){let ve=new Ke().makeBasis(L.right,L.up,L.front),Te=new Ke().makeRotationFromQuaternion(new Ye(...ke)),Ze=ve.clone().multiply(Te).multiply(ve.clone().invert());u.parent.updateWorldMatrix(!0,!1);let Re=new Ke().extractRotation(u.parent.matrixWorld),J=Re.clone().invert().multiply(Ze).multiply(Re),ne=u.quaternion.clone(),se=new Ye().setFromRotationMatrix(J).multiply(ne).normalize();V(u,ne,se,40)}i.updateWorldMatrix(!0,!0);let ft=new Set;i.traverse(ve=>{ve.isSkinnedMesh&&!ft.has(ve.skeleton)&&(ve.skeleton.update(),ft.add(ve.skeleton))})}return{available:()=>[...d.values()].map(P=>({id:P.id,label:P.label,duration:P.duration,arms:[...P.arms],kind:P.kind})),apply:O,snapshot:()=>{i.updateWorldMatrix(!0,!0);let P=E(),B=f.right;return{...M,parentDeterminant:B.upper.parent.matrixWorld.determinant(),rightUpper:p(B.lower).sub(p(B.upper)).normalize().toArray(),rightLower:p(B.hand).sub(p(B.lower)).normalize().toArray(),handHeight:p(B.hand).sub(p(B.lower)).dot(P.up)}}}}function uf(i,e){if(e===Ih)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),i;if(e===la||e===fo){let t=i.getIndex();if(t===null){let s=[],a=i.getAttribute("position");if(a!==void 0){for(let o=0;o<a.count;o++)s.push(o);i.setIndex(s),t=i.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),i}let n=t.count-2,r=[];if(e===la)for(let s=1;s<=n;s++)r.push(t.getX(0)),r.push(t.getX(s)),r.push(t.getX(s+1));else for(let s=0;s<n;s++)s%2===0?(r.push(t.getX(s)),r.push(t.getX(s+1)),r.push(t.getX(s+2))):(r.push(t.getX(s+2)),r.push(t.getX(s+1)),r.push(t.getX(s)));return r.length/3!==n&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles."),i.setIndex(r),i.clearGroups(),i}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),i}function fg(i){let e=new Map,t=new Map,n=i.clone();return dg(i,n,function(r,s){e.set(s,r),t.set(r,s)}),n.traverse(function(r){if(!r.isSkinnedMesh)return;let s=r,a=e.get(r),o=a.skeleton.bones;s.skeleton=a.skeleton.clone(),s.bindMatrix.copy(a.bindMatrix),s.skeleton.bones=o.map(function(c){return t.get(c)}),s.bind(s.skeleton,s.bindMatrix)}),n}function dg(i,e,t){t(i,e);for(let n=0;n<i.children.length;n++)dg(i.children[n],e.children[n],t)}var is=class extends Fi{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(t){return new xf(t)}),this.register(function(t){return new yf(t)}),this.register(function(t){return new Af(t)}),this.register(function(t){return new Rf(t)}),this.register(function(t){return new Cf(t)}),this.register(function(t){return new vf(t)}),this.register(function(t){return new bf(t)}),this.register(function(t){return new Mf(t)}),this.register(function(t){return new Sf(t)}),this.register(function(t){return new gf(t)}),this.register(function(t){return new wf(t)}),this.register(function(t){return new _f(t)}),this.register(function(t){return new Tf(t)}),this.register(function(t){return new Ef(t)}),this.register(function(t){return new pf(t)}),this.register(function(t){return new Bc(t,bt.EXT_MESHOPT_COMPRESSION)}),this.register(function(t){return new Bc(t,bt.KHR_MESHOPT_COMPRESSION)}),this.register(function(t){return new If(t)})}load(e,t,n,r){let s=this,a;if(this.resourcePath!=="")a=this.resourcePath;else if(this.path!==""){let l=fr.extractUrlBase(e);a=fr.resolveURL(l,this.path)}else a=fr.extractUrlBase(e);this.manager.itemStart(e);let o=function(l){r?r(l):console.error(l),s.manager.itemError(e),s.manager.itemEnd(e)},c=new ta(this.manager);c.setPath(this.path),c.setResponseType("arraybuffer"),c.setRequestHeader(this.requestHeader),c.setWithCredentials(this.withCredentials),c.load(e,function(l){try{s.parse(l,a,function(u){t(u),s.manager.itemEnd(e)},o)}catch(u){o(u)}},n,o)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,n,r){let s,a={},o={},c=new TextDecoder;if(typeof e=="string")s=JSON.parse(e);else if(e instanceof ArrayBuffer)if(c.decode(new Uint8Array(e,0,4))===yg){try{a[bt.KHR_BINARY_GLTF]=new Pf(e)}catch(h){r&&r(h);return}s=JSON.parse(a[bt.KHR_BINARY_GLTF].content)}else s=JSON.parse(c.decode(e));else s=e;if(s.asset===void 0||s.asset.version[0]<2){r&&r(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}let l=new Bf(s,{path:t||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});l.fileLoader.setRequestHeader(this.requestHeader);for(let u=0;u<this.pluginCallbacks.length;u++){let h=this.pluginCallbacks[u](l);h.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),o[h.name]=h,a[h.name]=!0}if(s.extensionsUsed)for(let u=0;u<s.extensionsUsed.length;++u){let h=s.extensionsUsed[u],f=s.extensionsRequired||[];switch(h){case bt.KHR_MATERIALS_UNLIT:a[h]=new mf;break;case bt.KHR_DRACO_MESH_COMPRESSION:a[h]=new Lf(s,this.dracoLoader);break;case bt.KHR_TEXTURE_TRANSFORM:a[h]=new Nf;break;case bt.KHR_MESH_QUANTIZATION:a[h]=new Df;break;default:f.indexOf(h)>=0&&o[h]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+h+'".')}}l.setExtensions(a),l.setPlugins(o),l.parse(n,r)}parseAsync(e,t){let n=this;return new Promise(function(r,s){n.parse(e,t,r,s)})}};function RM(){let i={};return{get:function(e){return i[e]},add:function(e,t){i[e]=t},remove:function(e){delete i[e]},removeAll:function(){i={}}}}function tn(i,e,t){let n=i.json.materials[e];return n.extensions&&n.extensions[t]?n.extensions[t]:null}var bt={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",KHR_MESHOPT_COMPRESSION:"KHR_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"},pf=class{constructor(e){this.parser=e,this.name=bt.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,t=this.parser.json.nodes||[];for(let n=0,r=t.length;n<r;n++){let s=t[n];s.extensions&&s.extensions[this.name]&&s.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,s.extensions[this.name].light)}}_loadLight(e){let t=this.parser,n="light:"+e,r=t.cache.get(n);if(r)return r;let s=t.json,c=((s.extensions&&s.extensions[this.name]||{}).lights||[])[e],l,u=new tt(16777215);c.color!==void 0&&u.setRGB(c.color[0],c.color[1],c.color[2],Nn);let h=c.range!==void 0?c.range:0;switch(c.type){case"directional":l=new hr(u),l.target.position.set(0,0,-1),l.add(l.target);break;case"point":l=new to(u),l.distance=h;break;case"spot":l=new eo(u),l.distance=h,c.spot=c.spot||{},c.spot.innerConeAngle=c.spot.innerConeAngle!==void 0?c.spot.innerConeAngle:0,c.spot.outerConeAngle=c.spot.outerConeAngle!==void 0?c.spot.outerConeAngle:Math.PI/4,l.angle=c.spot.outerConeAngle,l.penumbra=1-c.spot.innerConeAngle/c.spot.outerConeAngle,l.target.position.set(0,0,-1),l.add(l.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+c.type)}return l.position.set(0,0,0),Vi(l,c),c.intensity!==void 0&&(l.intensity=c.intensity),l.name=t.createUniqueName(c.name||"light_"+e),r=Promise.resolve(l),t.cache.add(n,r),r}getDependency(e,t){if(e==="light")return this._loadLight(t)}createNodeAttachment(e){let t=this,n=this.parser,s=n.json.nodes[e],o=(s.extensions&&s.extensions[this.name]||{}).light;return o===void 0?null:this._loadLight(o).then(function(c){return n._getNodeRef(t.cache,o,c)})}},mf=class{constructor(){this.name=bt.KHR_MATERIALS_UNLIT}getMaterialType(){return pn}extendParams(e,t,n){let r=[];e.color=new tt(1,1,1),e.opacity=1;let s=t.pbrMetallicRoughness;if(s){if(Array.isArray(s.baseColorFactor)){let a=s.baseColorFactor;e.color.setRGB(a[0],a[1],a[2],Nn),e.opacity=a[3]}s.baseColorTexture!==void 0&&r.push(n.assignTexture(e,"map",s.baseColorTexture,Xt))}return Promise.all(r)}},gf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);return n===null||n.emissiveStrength!==void 0&&(t.emissiveIntensity=n.emissiveStrength),Promise.resolve()}},xf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(n.clearcoatFactor!==void 0&&(t.clearcoat=n.clearcoatFactor),n.clearcoatTexture!==void 0&&r.push(this.parser.assignTexture(t,"clearcoatMap",n.clearcoatTexture)),n.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=n.clearcoatRoughnessFactor),n.clearcoatRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,"clearcoatRoughnessMap",n.clearcoatRoughnessTexture)),n.clearcoatNormalTexture!==void 0&&(r.push(this.parser.assignTexture(t,"clearcoatNormalMap",n.clearcoatNormalTexture)),n.clearcoatNormalTexture.scale!==void 0)){let s=n.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new ct(s,s)}return Promise.all(r)}},yf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_DISPERSION}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);return n===null||(t.dispersion=n.dispersion!==void 0?n.dispersion:0),Promise.resolve()}},_f=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.iridescenceFactor!==void 0&&(t.iridescence=n.iridescenceFactor),n.iridescenceTexture!==void 0&&r.push(this.parser.assignTexture(t,"iridescenceMap",n.iridescenceTexture)),n.iridescenceIor!==void 0&&(t.iridescenceIOR=n.iridescenceIor),t.iridescenceThicknessRange===void 0&&(t.iridescenceThicknessRange=[100,400]),n.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessRange[0]=n.iridescenceThicknessMinimum),n.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessRange[1]=n.iridescenceThicknessMaximum),n.iridescenceThicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,"iridescenceThicknessMap",n.iridescenceThicknessTexture)),Promise.all(r)}},vf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_SHEEN}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(t.sheenColor=new tt(0,0,0),t.sheenRoughness=0,t.sheen=1,n.sheenColorFactor!==void 0){let s=n.sheenColorFactor;t.sheenColor.setRGB(s[0],s[1],s[2],Nn)}return n.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=n.sheenRoughnessFactor),n.sheenColorTexture!==void 0&&r.push(this.parser.assignTexture(t,"sheenColorMap",n.sheenColorTexture,Xt)),n.sheenRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,"sheenRoughnessMap",n.sheenRoughnessTexture)),Promise.all(r)}},bf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.transmissionFactor!==void 0&&(t.transmission=n.transmissionFactor),n.transmissionTexture!==void 0&&r.push(this.parser.assignTexture(t,"transmissionMap",n.transmissionTexture)),Promise.all(r)}},Mf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_VOLUME}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.thickness=n.thicknessFactor!==void 0?n.thicknessFactor:0,n.thicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,"thicknessMap",n.thicknessTexture)),t.attenuationDistance=n.attenuationDistance||1/0;let s=n.attenuationColor||[1,1,1];return t.attenuationColor=new tt().setRGB(s[0],s[1],s[2],Nn),Promise.all(r)}},Sf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_IOR}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);return n===null||(t.ior=n.ior!==void 0?n.ior:1.5,t.ior===0&&(t.ior=1e3)),Promise.resolve()}},wf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_SPECULAR}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.specularIntensity=n.specularFactor!==void 0?n.specularFactor:1,n.specularTexture!==void 0&&r.push(this.parser.assignTexture(t,"specularIntensityMap",n.specularTexture));let s=n.specularColorFactor||[1,1,1];return t.specularColor=new tt().setRGB(s[0],s[1],s[2],Nn),n.specularColorTexture!==void 0&&r.push(this.parser.assignTexture(t,"specularColorMap",n.specularColorTexture,Xt)),Promise.all(r)}},Ef=class{constructor(e){this.parser=e,this.name=bt.EXT_MATERIALS_BUMP}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.bumpScale=n.bumpFactor!==void 0?n.bumpFactor:1,n.bumpTexture!==void 0&&r.push(this.parser.assignTexture(t,"bumpMap",n.bumpTexture)),Promise.all(r)}},Tf=class{constructor(e){this.parser=e,this.name=bt.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return tn(this.parser,e,this.name)!==null?wn:null}extendMaterialParams(e,t){let n=tn(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.anisotropyStrength!==void 0&&(t.anisotropy=n.anisotropyStrength),n.anisotropyRotation!==void 0&&(t.anisotropyRotation=n.anisotropyRotation),n.anisotropyTexture!==void 0&&r.push(this.parser.assignTexture(t,"anisotropyMap",n.anisotropyTexture)),Promise.all(r)}},Af=class{constructor(e){this.parser=e,this.name=bt.KHR_TEXTURE_BASISU}loadTexture(e){let t=this.parser,n=t.json,r=n.textures[e];if(!r.extensions||!r.extensions[this.name])return null;let s=r.extensions[this.name],a=t.options.ktx2Loader;if(!a){if(n.extensionsRequired&&n.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return t.loadTextureImage(e,s.source,a)}},Rf=class{constructor(e){this.parser=e,this.name=bt.EXT_TEXTURE_WEBP}loadTexture(e){let t=this.name,n=this.parser,r=n.json,s=r.textures[e];if(!s.extensions||!s.extensions[t])return null;let a=s.extensions[t],o=r.images[a.source],c=n.textureLoader;if(o.uri){let l=n.options.manager.getHandler(o.uri);l!==null&&(c=l)}return n.loadTextureImage(e,a.source,c)}},Cf=class{constructor(e){this.parser=e,this.name=bt.EXT_TEXTURE_AVIF}loadTexture(e){let t=this.name,n=this.parser,r=n.json,s=r.textures[e];if(!s.extensions||!s.extensions[t])return null;let a=s.extensions[t],o=r.images[a.source],c=n.textureLoader;if(o.uri){let l=n.options.manager.getHandler(o.uri);l!==null&&(c=l)}return n.loadTextureImage(e,a.source,c)}},Bc=class{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){let t=this.parser.json,n=t.bufferViews[e];if(n.extensions&&n.extensions[this.name]){let r=n.extensions[this.name],s=this.parser.getDependency("buffer",r.buffer),a=this.parser.options.meshoptDecoder;if(!a||!a.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return s.then(function(o){let c=r.byteOffset||0,l=r.byteLength||0,u=r.count,h=r.byteStride,f=new Uint8Array(o,c,l);return a.decodeGltfBufferAsync?a.decodeGltfBufferAsync(u,h,f,r.mode,r.filter).then(function(p){return p.buffer}):a.ready.then(function(){let p=new ArrayBuffer(u*h);return a.decodeGltfBuffer(new Uint8Array(p),u,h,f,r.mode,r.filter),p})})}else return null}},If=class{constructor(e){this.name=bt.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let t=this.parser.json,n=t.nodes[e];if(!n.extensions||!n.extensions[this.name]||n.mesh===void 0)return null;let r=t.meshes[n.mesh];for(let l of r.primitives)if(l.mode!==ui.TRIANGLES&&l.mode!==ui.TRIANGLE_STRIP&&l.mode!==ui.TRIANGLE_FAN&&l.mode!==void 0)return null;let a=n.extensions[this.name].attributes,o=[],c={};for(let l in a)o.push(this.parser.getDependency("accessor",a[l]).then(u=>(c[l]=u,c[l])));return o.length<1?null:(o.push(this.parser.createNodeMesh(e)),Promise.all(o).then(l=>{let u=l.pop(),h=u.isGroup?u.children:[u],f=l[0].count,p=[];for(let g of h){let _=new Ke,m=new F,d=new Ye,b=new F(1,1,1),v=new Wa(g.geometry,g.material,f);for(let S=0;S<f;S++)c.TRANSLATION&&m.fromBufferAttribute(c.TRANSLATION,S),c.ROTATION&&d.fromBufferAttribute(c.ROTATION,S),c.SCALE&&b.fromBufferAttribute(c.SCALE,S),v.setMatrixAt(S,_.compose(m,d,b));let y=null;for(let S in c)if(S==="_COLOR_0"){let M=c[S];v.instanceColor=new ar(M.array,M.itemSize,M.normalized)}else if(S!=="TRANSLATION"&&S!=="ROTATION"&&S!=="SCALE"){if(y===null){let E=v.geometry;y=new dn,y.name=E.name;for(let x in E.attributes)y.setAttribute(x,E.attributes[x]);for(let x in E.morphAttributes)y.morphAttributes[x]=E.morphAttributes[x];E.index!==null&&y.setIndex(E.index),y.morphTargetsRelative=E.morphTargetsRelative;for(let x of E.groups)y.addGroup(x.start,x.count,x.materialIndex);E.boundingBox!==null&&(y.boundingBox=E.boundingBox.clone()),E.boundingSphere!==null&&(y.boundingSphere=E.boundingSphere.clone()),y.drawRange.start=E.drawRange.start,y.drawRange.count=E.drawRange.count,y.userData=Object.assign({},E.userData),v.geometry=y}let M=c[S];y.setAttribute(S,new ar(M.array,M.itemSize,M.normalized))}Gt.prototype.copy.call(v,g),this.parser.assignFinalMaterial(v),p.push(v)}return u.isGroup?(u.clear(),u.add(...p),u):p[0]}))}},yg="glTF",yo=12,pg={JSON:1313821514,BIN:5130562},Pf=class{constructor(e){this.name=bt.KHR_BINARY_GLTF,this.content=null,this.body=null;let t=new DataView(e,0,yo),n=new TextDecoder;if(this.header={magic:n.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==yg)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");let r=this.header.length-yo,s=new DataView(e,yo),a=0;for(;a<r;){let o=s.getUint32(a,!0);a+=4;let c=s.getUint32(a,!0);if(a+=4,c===pg.JSON){let l=new Uint8Array(e,yo+a,o);this.content=n.decode(l)}else if(c===pg.BIN){let l=yo+a;this.body=e.slice(l,l+o)}a+=o}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}},Lf=class{constructor(e,t){if(!t)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=bt.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){let n=this.json,r=this.dracoLoader,s=e.extensions[this.name].bufferView,a=e.extensions[this.name].attributes,o={},c={},l={};for(let u in a){let h=Ff[u]||u.toLowerCase();o[h]=a[u]}for(let u in e.attributes){let h=Ff[u]||u.toLowerCase();if(a[u]!==void 0){let f=n.accessors[e.attributes[u]],p=pa[f.componentType];l[h]=p.name,c[h]=f.normalized===!0}}return t.getDependency("bufferView",s).then(function(u){return new Promise(function(h,f){r.decodeDracoFile(u,function(p){for(let g in p.attributes){let _=p.attributes[g],m=c[g];m!==void 0&&(_.normalized=m)}h(p)},o,l,Nn,f)})})}},Nf=class{constructor(){this.name=bt.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){if((t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0)return e;if(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),t.rotation!==void 0){let n=Math.cos(e.rotation),r=Math.sin(e.rotation);e.matrix.set(e.repeat.x*n,e.repeat.y*r,e.offset.x,-e.repeat.x*r,e.repeat.y*n,e.offset.y,0,0,1),e.matrixAutoUpdate=!1}return e.needsUpdate=!0,e}},Df=class{constructor(){this.name=bt.KHR_MESH_QUANTIZATION}},kc=class extends Di{constructor(e,t,n,r){super(e,t,n,r)}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,s=e*r*3+r;for(let a=0;a!==r;a++)t[a]=n[s+a];return t}interpolate_(e,t,n,r){let s=this.resultBuffer,a=this.sampleValues,o=this.valueSize,c=o*2,l=o*3,u=r-t,h=(n-t)/u,f=h*h,p=f*h,g=e*l,_=g-l,m=-2*p+3*f,d=p-f,b=1-m,v=d-f+h;for(let y=0;y!==o;y++){let S=a[_+y+o],M=a[_+y+c]*u,E=a[g+y+o],x=a[g+y]*u;s[y]=b*S+v*M+m*E+d*x}return s}},CM=new Ye,Uf=class extends kc{interpolate_(e,t,n,r){let s=super.interpolate_(e,t,n,r);return CM.fromArray(s).normalize().toArray(s),s}},ui={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},pa={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},mg={9728:Qt,9729:Ht,9984:Wl,9985:sa,9986:Jr,9987:bi},gg={33071:ci,33648:ks,10497:qn},hf={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},Ff={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},Pr={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},IM={CUBICSPLINE:void 0,LINEAR:Wr,STEP:Gr},ff={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function PM(i){return i.DefaultMaterial===void 0&&(i.DefaultMaterial=new Yr({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:Hn})),i.DefaultMaterial}function ns(i,e,t){for(let n in t.extensions)i[n]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[n]=t.extensions[n])}function Vi(i,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(i.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function LM(i,e,t){let n=!1,r=!1,s=!1;for(let l=0,u=e.length;l<u;l++){let h=e[l];if(h.POSITION!==void 0&&(n=!0),h.NORMAL!==void 0&&(r=!0),h.COLOR_0!==void 0&&(s=!0),n&&r&&s)break}if(!n&&!r&&!s)return Promise.resolve(i);let a=[],o=[],c=[];for(let l=0,u=e.length;l<u;l++){let h=e[l];if(n){let f=h.POSITION!==void 0?t.getDependency("accessor",h.POSITION):i.attributes.position;a.push(f)}if(r){let f=h.NORMAL!==void 0?t.getDependency("accessor",h.NORMAL):i.attributes.normal;o.push(f)}if(s){let f=h.COLOR_0!==void 0?t.getDependency("accessor",h.COLOR_0):i.attributes.color;c.push(f)}}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(c)]).then(function(l){let u=l[0],h=l[1],f=l[2];return n&&(i.morphAttributes.position=u),r&&(i.morphAttributes.normal=h),s&&(i.morphAttributes.color=f),i.morphTargetsRelative=!0,i})}function NM(i,e){if(i.updateMorphTargets(),e.weights!==void 0)for(let t=0,n=e.weights.length;t<n;t++)i.morphTargetInfluences[t]=e.weights[t];if(e.extras&&Array.isArray(e.extras.targetNames)){let t=e.extras.targetNames;if(i.morphTargetInfluences.length===t.length){i.morphTargetDictionary={};for(let n=0,r=t.length;n<r;n++)i.morphTargetDictionary[t[n]]=n}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function DM(i){let e,t=i.extensions&&i.extensions[bt.KHR_DRACO_MESH_COMPRESSION];if(t?e="draco:"+t.bufferView+":"+t.indices+":"+df(t.attributes):e=i.indices+":"+df(i.attributes)+":"+i.mode,i.targets!==void 0)for(let n=0,r=i.targets.length;n<r;n++)e+=":"+df(i.targets[n]);return e}function df(i){let e="",t=Object.keys(i).sort();for(let n=0,r=t.length;n<r;n++)e+=t[n]+":"+i[t[n]]+";";return e}function Of(i){switch(i){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function UM(i){return i.search(/\.jpe?g($|\?)/i)>0||i.search(/^data\:image\/jpeg/)===0?"image/jpeg":i.search(/\.webp($|\?)/i)>0||i.search(/^data\:image\/webp/)===0?"image/webp":i.search(/\.ktx2($|\?)/i)>0||i.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}var FM=new Ke,Bf=class{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new RM,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let n=!1,r=-1,s=!1,a=-1;if(typeof navigator<"u"&&typeof navigator.userAgent<"u"){let o=navigator.userAgent;n=/^((?!chrome|android).)*safari/i.test(o)===!0;let c=o.match(/Version\/(\d+)/);r=n&&c?parseInt(c[1],10):-1,s=o.indexOf("Firefox")>-1,a=s?o.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||n&&r<17||s&&a<98?this.textureLoader=new Oi(this.options.manager):this.textureLoader=new no(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new ta(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){let n=this,r=this.json,s=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(a){return a._markDefs&&a._markDefs()}),Promise.all(this._invokeAll(function(a){return a.beforeRoot&&a.beforeRoot()})).then(function(){return Promise.all([n.getDependencies("scene"),n.getDependencies("animation"),n.getDependencies("camera")])}).then(function(a){let o={scene:a[0][r.scene||0],scenes:a[0],animations:a[1],cameras:a[2],asset:r.asset,parser:n,userData:{}};return ns(s,o,r),Vi(o,r),Promise.all(n._invokeAll(function(c){return c.afterRoot&&c.afterRoot(o)})).then(function(){for(let c of o.scenes)c.updateMatrixWorld();e(o)})}).catch(t)}_markDefs(){let e=this.json.nodes||[],t=this.json.skins||[],n=this.json.meshes||[];for(let r=0,s=t.length;r<s;r++){let a=t[r].joints;for(let o=0,c=a.length;o<c;o++)e[a[o]].isBone=!0}for(let r=0,s=e.length;r<s;r++){let a=e[r];a.mesh!==void 0&&(this._addNodeRef(this.meshCache,a.mesh),a.skin!==void 0&&(n[a.mesh].isSkinnedMesh=!0)),a.camera!==void 0&&this._addNodeRef(this.cameraCache,a.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,n){if(e.refs[t]<=1)return n;let r=n.clone(),s=(a,o)=>{let c=this.associations.get(a);c!=null&&this.associations.set(o,c);for(let[l,u]of a.children.entries())s(u,o.children[l])};return s(n,r),r.name+="_instance_"+e.uses[t]++,r}_invokeOne(e){let t=Object.values(this.plugins);t.push(this);for(let n=0;n<t.length;n++){let r=e(t[n]);if(r)return r}return null}_invokeAll(e){let t=Object.values(this.plugins);t.unshift(this);let n=[];for(let r=0;r<t.length;r++){let s=e(t[r]);s&&n.push(s)}return n}getDependency(e,t){let n=e+":"+t,r=this.cache.get(n);if(!r){switch(e){case"scene":r=this.loadScene(t);break;case"node":r=this._invokeOne(function(s){return s.loadNode&&s.loadNode(t)});break;case"mesh":r=this._invokeOne(function(s){return s.loadMesh&&s.loadMesh(t)});break;case"accessor":r=this.loadAccessor(t);break;case"bufferView":r=this._invokeOne(function(s){return s.loadBufferView&&s.loadBufferView(t)});break;case"buffer":r=this.loadBuffer(t);break;case"material":r=this._invokeOne(function(s){return s.loadMaterial&&s.loadMaterial(t)});break;case"texture":r=this._invokeOne(function(s){return s.loadTexture&&s.loadTexture(t)});break;case"skin":r=this.loadSkin(t);break;case"animation":r=this._invokeOne(function(s){return s.loadAnimation&&s.loadAnimation(t)});break;case"camera":r=this.loadCamera(t);break;default:if(r=this._invokeOne(function(s){return s!=this&&s.getDependency&&s.getDependency(e,t)}),!r)throw new Error("Unknown type: "+e);break}this.cache.add(n,r)}return r}getDependencies(e){let t=this.cache.get(e);if(!t){let n=this,r=this.json[e+(e==="mesh"?"es":"s")]||[];t=Promise.all(r.map(function(s,a){return n.getDependency(e,a)})),this.cache.add(e,t)}return t}loadBuffer(e){let t=this.json.buffers[e],n=this.fileLoader;if(t.type&&t.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+t.type+" buffer type is not supported.");if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[bt.KHR_BINARY_GLTF].body);let r=this.options;return new Promise(function(s,a){n.load(fr.resolveURL(t.uri,r.path),s,void 0,function(){a(new Error('THREE.GLTFLoader: Failed to load buffer "'+t.uri+'".'))})})}loadBufferView(e){let t=this.json.bufferViews[e];return this.getDependency("buffer",t.buffer).then(function(n){let r=t.byteLength||0,s=t.byteOffset||0;return n.slice(s,s+r)})}loadAccessor(e){let t=this,n=this.json,r=this.json.accessors[e];if(r.bufferView===void 0&&r.sparse===void 0){let a=hf[r.type],o=pa[r.componentType],c=r.normalized===!0,l=new o(r.count*a);return Promise.resolve(new Zt(l,a,c))}let s=[];return r.bufferView!==void 0?s.push(this.getDependency("bufferView",r.bufferView)):s.push(null),r.sparse!==void 0&&(s.push(this.getDependency("bufferView",r.sparse.indices.bufferView)),s.push(this.getDependency("bufferView",r.sparse.values.bufferView))),Promise.all(s).then(function(a){let o=a[0],c=hf[r.type],l=pa[r.componentType],u=l.BYTES_PER_ELEMENT,h=u*c,f=r.byteOffset||0,p=r.bufferView!==void 0?n.bufferViews[r.bufferView].byteStride:void 0,g=r.normalized===!0,_,m;if(p&&p!==h){let d=Math.floor(f/p),b="InterleavedBuffer:"+r.bufferView+":"+r.componentType+":"+d+":"+r.count,v=t.cache.get(b);v||(_=new l(o,d*p,r.count*p/u),v=new qs(_,p/u),t.cache.add(b,v)),m=new Ys(v,c,f%p/u,g)}else o===null?_=new l(r.count*c):_=new l(o,f,r.count*c),m=new Zt(_,c,g);if(r.sparse!==void 0){let d=hf.SCALAR,b=pa[r.sparse.indices.componentType],v=r.sparse.indices.byteOffset||0,y=r.sparse.values.byteOffset||0,S=new b(a[1],v,r.sparse.count*d),M=new l(a[2],y,r.sparse.count*c);o!==null&&(m=new Zt(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let E=0,x=S.length;E<x;E++){let T=S[E];if(m.setX(T,M[E*c]),c>=2&&m.setY(T,M[E*c+1]),c>=3&&m.setZ(T,M[E*c+2]),c>=4&&m.setW(T,M[E*c+3]),c>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}m.normalized=g}return m})}loadTexture(e){let t=this.json,n=this.options,s=t.textures[e].source,a=t.images[s],o=this.textureLoader;if(a.uri){let c=n.manager.getHandler(a.uri);c!==null&&(o=c)}return this.loadTextureImage(e,s,o)}loadTextureImage(e,t,n){let r=this,s=this.json,a=s.textures[e],o=s.images[t],c=(o.uri||o.bufferView)+":"+a.sampler;if(this.textureCache[c])return this.textureCache[c];let l=this.loadImageSource(t,n).then(function(u){u.flipY=!1,u.name=a.name||o.name||"",u.name===""&&typeof o.uri=="string"&&o.uri.startsWith("data:image/")===!1&&(u.name=o.uri);let f=(s.samplers||{})[a.sampler]||{};return u.magFilter=mg[f.magFilter]||Ht,u.minFilter=mg[f.minFilter]||bi,u.wrapS=gg[f.wrapS]||qn,u.wrapT=gg[f.wrapT]||qn,u.generateMipmaps=!u.isCompressedTexture&&u.minFilter!==Qt&&u.minFilter!==Ht,r.associations.set(u,{textures:e}),u}).catch(function(){return null});return this.textureCache[c]=l,l}loadImageSource(e,t){let n=this,r=this.json,s=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(h=>h.clone());let a=r.images[e],o=self.URL||self.webkitURL,c=a.uri||"",l=!1;if(a.bufferView!==void 0)c=n.getDependency("bufferView",a.bufferView).then(function(h){l=!0;let f=new Blob([h],{type:a.mimeType});return c=o.createObjectURL(f),c});else if(a.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");let u=Promise.resolve(c).then(function(h){return new Promise(function(f,p){let g=f;t.isImageBitmapLoader===!0&&(g=function(_){let m=new hn(_);m.needsUpdate=!0,f(m)}),t.load(fr.resolveURL(h,s.path),g,void 0,p)})}).then(function(h){return l===!0&&o.revokeObjectURL(c),Vi(h,a),h.userData.mimeType=a.mimeType||UM(a.uri),h}).catch(function(h){throw console.error("THREE.GLTFLoader: Couldn't load texture",c),h});return this.sourceCache[e]=u,u}assignTexture(e,t,n,r){let s=this;return this.getDependency("texture",n.index).then(function(a){if(!a)return null;if(n.texCoord!==void 0&&n.texCoord>0&&(a=a.clone(),a.channel=n.texCoord),s.extensions[bt.KHR_TEXTURE_TRANSFORM]){let o=n.extensions!==void 0?n.extensions[bt.KHR_TEXTURE_TRANSFORM]:void 0;if(o){let c=s.associations.get(a);a=s.extensions[bt.KHR_TEXTURE_TRANSFORM].extendTexture(a,o),s.associations.set(a,c)}}return r!==void 0&&(a.colorSpace=r),e[t]=a,a})}assignFinalMaterial(e){let t=e.geometry,n=e.material,r=t.attributes.tangent===void 0,s=t.attributes.color!==void 0,a=t.attributes.normal===void 0;if(e.isPoints){let o="PointsMaterial:"+n.uuid,c=this.cache.get(o);c||(c=new Js,Dn.prototype.copy.call(c,n),c.color.copy(n.color),c.map=n.map,c.sizeAttenuation=!1,this.cache.add(o,c)),n=c}else if(e.isLine){let o="LineBasicMaterial:"+n.uuid,c=this.cache.get(o);c||(c=new $s,Dn.prototype.copy.call(c,n),c.color.copy(n.color),c.map=n.map,this.cache.add(o,c)),n=c}if(r||s||a){let o="ClonedMaterial:"+n.uuid+":";r&&(o+="derivative-tangents:"),s&&(o+="vertex-colors:"),a&&(o+="flat-shading:");let c=this.cache.get(o);c||(c=n.clone(),s&&(c.vertexColors=!0),a&&(c.flatShading=!0),r&&(c.normalScale&&(c.normalScale.y*=-1),c.clearcoatNormalScale&&(c.clearcoatNormalScale.y*=-1)),this.cache.add(o,c),this.associations.set(c,this.associations.get(n))),n=c}e.material=n}getMaterialType(){return Yr}loadMaterial(e){let t=this,n=this.json,r=this.extensions,s=n.materials[e],a,o={},c=s.extensions||{},l=[];if(c[bt.KHR_MATERIALS_UNLIT]){let h=r[bt.KHR_MATERIALS_UNLIT];a=h.getMaterialType(),l.push(h.extendParams(o,s,t))}else{let h=s.pbrMetallicRoughness||{};if(o.color=new tt(1,1,1),o.opacity=1,Array.isArray(h.baseColorFactor)){let f=h.baseColorFactor;o.color.setRGB(f[0],f[1],f[2],Nn),o.opacity=f[3]}h.baseColorTexture!==void 0&&l.push(t.assignTexture(o,"map",h.baseColorTexture,Xt)),o.metalness=h.metallicFactor!==void 0?h.metallicFactor:1,o.roughness=h.roughnessFactor!==void 0?h.roughnessFactor:1,h.metallicRoughnessTexture!==void 0&&(l.push(t.assignTexture(o,"metalnessMap",h.metallicRoughnessTexture)),l.push(t.assignTexture(o,"roughnessMap",h.metallicRoughnessTexture))),a=this._invokeOne(function(f){return f.getMaterialType&&f.getMaterialType(e)}),l.push(Promise.all(this._invokeAll(function(f){return f.extendMaterialParams&&f.extendMaterialParams(e,o)})))}s.doubleSided===!0&&(o.side=_n);let u=s.alphaMode||ff.OPAQUE;if(u===ff.BLEND?(o.transparent=!0,o.depthWrite=!1):(o.transparent=!1,u===ff.MASK&&(o.alphaTest=s.alphaCutoff!==void 0?s.alphaCutoff:.5)),s.normalTexture!==void 0&&a!==pn&&(l.push(t.assignTexture(o,"normalMap",s.normalTexture)),o.normalScale=new ct(1,1),s.normalTexture.scale!==void 0)){let h=s.normalTexture.scale;o.normalScale.set(h,h)}if(s.occlusionTexture!==void 0&&a!==pn&&(l.push(t.assignTexture(o,"aoMap",s.occlusionTexture)),s.occlusionTexture.strength!==void 0&&(o.aoMapIntensity=s.occlusionTexture.strength)),s.emissiveFactor!==void 0&&a!==pn){let h=s.emissiveFactor;o.emissive=new tt().setRGB(h[0],h[1],h[2],Nn)}return s.emissiveTexture!==void 0&&a!==pn&&l.push(t.assignTexture(o,"emissiveMap",s.emissiveTexture,Xt)),Promise.all(l).then(function(){let h=new a(o);return s.name&&(h.name=s.name),Vi(h,s),t.associations.set(h,{materials:e}),s.extensions&&ns(r,h,s),h})}createUniqueName(e){let t=kt.sanitizeNodeName(e||"");return t in this.nodeNamesUsed?t+"_"+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){let t=this,n=this.extensions,r=this.primitiveCache;function s(o){return n[bt.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(o,t).then(function(c){return xg(c,o,t)})}let a=[];for(let o=0,c=e.length;o<c;o++){let l=e[o],u=DM(l),h=r[u];if(h)a.push(h.promise);else{let f;l.extensions&&l.extensions[bt.KHR_DRACO_MESH_COMPRESSION]?f=s(l):f=xg(new dn,l,t),l.mode===ui.TRIANGLE_STRIP?f=f.then(p=>uf(p,fo)):l.mode===ui.TRIANGLE_FAN&&(f=f.then(p=>uf(p,la))),r[u]={primitive:l,promise:f},a.push(f)}}return Promise.all(a)}loadMesh(e){let t=this,n=this.json,r=this.extensions,s=n.meshes[e],a=s.primitives,o=[];for(let c=0,l=a.length;c<l;c++){let u=a[c].material===void 0?PM(this.cache):this.getDependency("material",a[c].material);o.push(u)}return o.push(t.loadGeometries(a)),Promise.all(o).then(async function(c){let l=c.slice(0,c.length-1),u=c[c.length-1],h=[];for(let p=0,g=u.length;p<g;p++){let _=u[p],m=a[p],d,b=l[p];if(m.mode===ui.TRIANGLES||m.mode===ui.TRIANGLE_STRIP||m.mode===ui.TRIANGLE_FAN||m.mode===void 0){let v=s.isSkinnedMesh===!0,y=_.hasAttribute("skinIndex")&&_.hasAttribute("skinWeight");v&&y===!1&&console.warn("THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled."),d=v&&y?new Va(_,b):new Vt(_,b),d.isSkinnedMesh===!0&&d.normalizeSkinWeights()}else if(m.mode===ui.LINES)d=new Xa(_,b);else if(m.mode===ui.LINE_STRIP)d=new qr(_,b);else if(m.mode===ui.LINE_LOOP)d=new qa(_,b);else if(m.mode===ui.POINTS)d=new Ya(_,b);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+m.mode);Object.keys(d.geometry.morphAttributes).length>0&&NM(d,s),d.name=t.createUniqueName(s.name||"mesh_"+e),Vi(d,s),m.extensions&&ns(r,d,m),t.assignFinalMaterial(d),h.push(d)}for(let p=0,g=h.length;p<g;p++)t.associations.set(h[p],{meshes:e,primitives:p});if(h.length===1)return s.extensions&&ns(r,h[0],s),h[0];let f=new Jt;s.extensions&&ns(r,f,s),t.associations.set(f,{meshes:e});for(let p=0,g=h.length;p<g;p++)f.add(h[p]);return f})}loadCamera(e){let t,n=this.json.cameras[e],r=n[n.type];if(!r){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return n.type==="perspective"?t=new an(be.radToDeg(r.yfov),r.aspectRatio||1,r.znear||1,r.zfar||2e6):n.type==="orthographic"&&(t=new Bi(-r.xmag,r.xmag,r.ymag,-r.ymag,r.znear,r.zfar)),n.name&&(t.name=this.createUniqueName(n.name)),Vi(t,n),Promise.resolve(t)}loadSkin(e){let t=this.json.skins[e],n=[];for(let r=0,s=t.joints.length;r<s;r++)n.push(this._loadNodeShallow(t.joints[r]));return t.inverseBindMatrices!==void 0?n.push(this.getDependency("accessor",t.inverseBindMatrices)):n.push(null),Promise.all(n).then(function(r){let s=r.pop(),a=r,o=[],c=[];for(let l=0,u=a.length;l<u;l++){let h=a[l];if(h){o.push(h);let f=new Ke;s!==null&&f.fromArray(s.array,l*16),c.push(f)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',t.joints[l])}return new Ga(o,c)})}loadAnimation(e){let t=this.json,n=this,r=t.animations[e],s=r.name?r.name:"animation_"+e,a=[],o=[],c=[],l=[],u=[];for(let h=0,f=r.channels.length;h<f;h++){let p=r.channels[h],g=r.samplers[p.sampler],_=p.target,m=_.node,d=r.parameters!==void 0?r.parameters[g.input]:g.input,b=r.parameters!==void 0?r.parameters[g.output]:g.output;_.node!==void 0&&(a.push(this.getDependency("node",m)),o.push(this.getDependency("accessor",d)),c.push(this.getDependency("accessor",b)),l.push(g),u.push(_))}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(c),Promise.all(l),Promise.all(u)]).then(function(h){let f=h[0],p=h[1],g=h[2],_=h[3],m=h[4],d=[];for(let v=0,y=f.length;v<y;v++){let S=f[v],M=p[v],E=g[v],x=_[v],T=m[v];if(S===void 0)continue;S.updateMatrix&&S.updateMatrix();let A=n._createAnimationTracks(S,M,E,x,T);if(A)for(let O=0;O<A.length;O++)d.push(A[O])}let b=new ea(s,void 0,d);return Vi(b,r),b})}createNodeMesh(e){let t=this.json,n=this,r=t.nodes[e];return r.mesh===void 0?null:n.getDependency("mesh",r.mesh).then(function(s){let a=n._getNodeRef(n.meshCache,r.mesh,s);return r.weights!==void 0&&a.traverse(function(o){if(o.isMesh)for(let c=0,l=r.weights.length;c<l;c++)o.morphTargetInfluences[c]=r.weights[c]}),a})}loadNode(e){let t=this.json,n=this,r=t.nodes[e],s=n._loadNodeShallow(e),a=[],o=r.children||[];for(let l=0,u=o.length;l<u;l++)a.push(n.getDependency("node",o[l]));let c=r.skin===void 0?Promise.resolve(null):n.getDependency("skin",r.skin);return Promise.all([s,Promise.all(a),c]).then(function(l){let u=l[0],h=l[1],f=l[2];f!==null&&u.traverse(function(p){p.isSkinnedMesh&&p.bind(f,FM)});for(let p=0,g=h.length;p<g;p++)u.add(h[p]);if(u.userData.pivot!==void 0&&h.length>0){let p=u.userData.pivot,g=h[0];u.pivot=new F().fromArray(p),u.position.x-=p[0],u.position.y-=p[1],u.position.z-=p[2],g.position.set(0,0,0),delete u.userData.pivot}return u})}_loadNodeShallow(e){let t=this.json,n=this.extensions,r=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let s=t.nodes[e],a=s.name?r.createUniqueName(s.name):"",o=[],c=r._invokeOne(function(l){return l.createNodeMesh&&l.createNodeMesh(e)});return c&&o.push(c),s.camera!==void 0&&o.push(r.getDependency("camera",s.camera).then(function(l){return r._getNodeRef(r.cameraCache,s.camera,l)})),r._invokeAll(function(l){return l.createNodeAttachment&&l.createNodeAttachment(e)}).forEach(function(l){o.push(l)}),this.nodeCache[e]=Promise.all(o).then(function(l){let u;if(s.isBone===!0?u=new Zs:l.length>1?u=new Jt:l.length===1?u=l[0]:u=new Gt,u!==l[0])for(let h=0,f=l.length;h<f;h++)u.add(l[h]);if(s.name&&(u.userData.name=s.name,u.name=a),Vi(u,s),s.extensions&&ns(n,u,s),s.matrix!==void 0){let h=new Ke;h.fromArray(s.matrix),u.applyMatrix4(h)}else s.translation!==void 0&&u.position.fromArray(s.translation),s.rotation!==void 0&&u.quaternion.fromArray(s.rotation),s.scale!==void 0&&u.scale.fromArray(s.scale);if(!r.associations.has(u))r.associations.set(u,{});else if(s.mesh!==void 0&&r.meshCache.refs[s.mesh]>1){let h=r.associations.get(u);r.associations.set(u,{...h})}return r.associations.get(u).nodes=e,u}),this.nodeCache[e]}loadScene(e){let t=this.extensions,n=this.json.scenes[e],r=this,s=new Jt;n.name&&(s.name=r.createUniqueName(n.name)),Vi(s,n),n.extensions&&ns(t,s,n);let a=n.nodes||[],o=[];for(let c=0,l=a.length;c<l;c++)o.push(r.getDependency("node",a[c]));return Promise.all(o).then(function(c){for(let u=0,h=c.length;u<h;u++){let f=c[u];f.parent!==null?s.add(fg(f)):s.add(f)}let l=u=>{let h=new Map;for(let[f,p]of r.associations)(f instanceof Dn||f instanceof hn)&&h.set(f,p);return u.traverse(f=>{let p=r.associations.get(f);p!=null&&h.set(f,p)}),h};return r.associations=l(s),s})}_createAnimationTracks(e,t,n,r,s){let a=[],o=e.name?e.name:e.uuid,c=[];function l(p){p.morphTargetInfluences&&c.push(p.name?p.name:p.uuid)}Pr[s.path]===Pr.weights?(l(e),e.isGroup&&e.children.forEach(l)):c.push(o);let u;switch(Pr[s.path]){case Pr.weights:u=lr;break;case Pr.rotation:u=Ui;break;case Pr.translation:case Pr.scale:u=ur;break;default:n.itemSize===1?u=lr:u=ur;break}let h=r.interpolation!==void 0?IM[r.interpolation]:Wr,f=this._getArrayFromAccessor(n);for(let p=0,g=c.length;p<g;p++){let _=new u(c[p]+"."+Pr[s.path],t.array,f,h);r.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(_),a.push(_)}return a}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){let n=Of(t.constructor),r=new Float32Array(t.length);for(let s=0,a=t.length;s<a;s++)r[s]=t[s]*n;t=r}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(n){let r=this instanceof Ui?Uf:kc;return new r(this.times,this.values,this.getValueSize()/3,n)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function OM(i,e,t){let n=e.attributes,r=new en;if(n.POSITION!==void 0){let o=t.json.accessors[n.POSITION],c=o.min,l=o.max;if(c!==void 0&&l!==void 0){if(r.set(new F(c[0],c[1],c[2]),new F(l[0],l[1],l[2])),o.normalized){let u=Of(pa[o.componentType]);r.min.multiplyScalar(u),r.max.multiplyScalar(u)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;let s=e.targets;if(s!==void 0){let o=new F,c=new F;for(let l=0,u=s.length;l<u;l++){let h=s[l];if(h.POSITION!==void 0){let f=t.json.accessors[h.POSITION],p=f.min,g=f.max;if(p!==void 0&&g!==void 0){if(c.setX(Math.max(Math.abs(p[0]),Math.abs(g[0]))),c.setY(Math.max(Math.abs(p[1]),Math.abs(g[1]))),c.setZ(Math.max(Math.abs(p[2]),Math.abs(g[2]))),f.normalized){let _=Of(pa[f.componentType]);c.multiplyScalar(_)}o.max(c)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}r.expandByVector(o)}i.boundingBox=r;let a=new kn;r.getCenter(a.center),a.radius=r.min.distanceTo(r.max)/2,i.boundingSphere=a}function xg(i,e,t){let n=e.attributes,r=[];function s(a,o){return t.getDependency("accessor",a).then(function(c){i.setAttribute(o,c)})}for(let a in n){let o=Ff[a]||a.toLowerCase();o in i.attributes||r.push(s(n[a],o))}if(e.indices!==void 0&&!i.index){let a=t.getDependency("accessor",e.indices).then(function(o){i.setIndex(o)});r.push(a)}return vt.workingColorSpace!==Nn&&"COLOR_0"in n&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${vt.workingColorSpace}" not supported.`),Vi(i,e),OM(i,e,t),Promise.all(r).then(function(){return e.targets!==void 0?LM(i,e.targets,t):i})}function _g({Pitch:i,Yaw:e,Roll:t}){if(![i,e,t].every(Number.isFinite))throw new Error("Invalid rotator");let n=Math.PI/360,r=Math.sin(i*n),s=Math.cos(i*n),a=Math.sin(e*n),o=Math.cos(e*n),c=Math.sin(t*n),l=Math.cos(t*n),u=l*r*a-c*s*o,h=-l*r*o-c*s*a,f=l*s*a-c*r*o,p=l*s*o+c*r*a;return[-u,-f,-h,p]}function vg(i){if(!i.isSkinnedMesh)return()=>null;let e=new Map(i.skeleton.bones.map((f,p)=>[f.name,new F().setFromMatrixPosition(i.skeleton.boneInverses[p].clone().invert())])),t=e.get("Bip001-Pelvis"),n=e.get("Bip001-Neck"),r=e.get("Bip001-L-UpperArm"),s=e.get("Bip001-R-UpperArm");if(!t||!n||!r||!s)return()=>null;let a=n.distanceTo(t);if(a<.05)return()=>null;let o=n.clone().sub(t).normalize(),c=s.clone().sub(r).normalize(),l=new F().crossVectors(c,o).normalize(),u=new F;for(let f of["L","R"]){let p=e.get("Bip001-"+f+"-Foot"),g=e.get("Bip001-"+f+"-Toe0");p&&g&&u.add(g.clone().sub(p))}u.dot(l)<0&&l.negate();let h=i.geometry.getAttribute("position");return(f,p,g)=>{if(!p||!["torso","leg","chest","hips",void 0].includes(g?.id))return null;let _=new F;for(let S=0;S<3;S++)_.addScaledVector(new F().fromBufferAttribute(h,f[S]),p.getComponent(S));let m=_.sub(t),d=Math.abs(m.dot(c))/a,b=m.dot(o)/a,v=m.dot(l)/a;if(d>.72)return null;let y=null;return b>-.38&&b<-.04&&d<.23&&v>.025?y="pelvis_front":b>-.35&&b<.18&&v<-.025?y="hips":b>.43&&b<1.02&&v>.025&&d<.67?y="chest":b>.1&&b<=.43&&v>.025?y=d>.48?"waist":"abdomen":b>.16&&b<1.02&&v<-.025&&(y="back"),y?{id:y,confidence:.85,source:"bind-pose-surface",coordinates:[d,b,v]}:null}}function BM(i=""){let e=i.toLowerCase();return/breast|bust|tit(?:for|_|\b)|oppai/.test(e)?"chest":/butt|glute/.test(e)?"hips":/eye|jaw|cheek|face|lip/.test(e)?"face":/head|hair/.test(e)?"head":/neck/.test(e)?"neck":/hand|finger|thumb|index|middle|ring|pinky/.test(e)?/(?:-l-|_l\b|left)/.test(e)?"left_hand":/(?:-r-|_r\b|right)/.test(e)?"right_hand":"hand":/upperarm|forearm|clavicle/.test(e)?"arm":/foot|toe/.test(e)?"foot":/thigh|calf|knee/.test(e)?"leg":/spine|pelvis|hip/.test(e)?"torso":null}function bg(i){let e=new Map,t=0;for(let{name:r,weight:s}of i){if(!Number.isFinite(s)||s<=0)continue;t+=s;let a=BM(r);a&&e.set(a,(e.get(a)||0)+s)}let n=[...e].sort((r,s)=>s[1]-r[1])[0];return!n||t<=0||n[1]/t<.7?null:{id:n[0],confidence:Math.min(.95,n[1]/t),source:"weighted-skinned-triangle"}}function Mg(i,e,t,n=null){let r=new jr,s=new WeakMap,a=new Map,o=new WeakMap,c=0,l=document.createElement("canvas");l.width=l.height=32;let u=l.getContext("2d",{willReadFrequently:!0});function h(g,_){if(!["torso","leg"].includes(g?.id))return g;let m=z=>i.getObjectByName(z),d=z=>m(z)?.getWorldPosition(new F),b=d("Bip001-Pelvis"),v=d("Bip001-Neck"),y=d("Bip001-L-UpperArm"),S=d("Bip001-R-UpperArm"),M=d("Bip001-Head"),E=d("EyeJoint_L"),x=d("EyeJoint_R");if(!b||!v||!y||!S||!M||!E||!x)return g;let T=v.distanceTo(b);if(T<1e-5)return g;let A=v.clone().sub(b).normalize(),O=S.clone().sub(y).normalize(),P=new F().crossVectors(O,A).normalize(),C=E.add(x).multiplyScalar(.5).sub(M).dot(P);if(Math.abs(C)<T*.002)return g;C<0&&P.negate();let U=_.clone().sub(b),I=U.dot(A)/T,D=U.dot(P)/T;if(Math.abs(U.dot(O))/T>.7)return g;let L=null;return I>-.4&&I<.16&&D<-.025?L="hips":g.id==="torso"&&(I>.45&&I<.95&&D>.06?L="chest":I>.05&&I<.46&&D>.06?L="abdomen":I>.16&&I<.95&&D<-.06&&(L="back")),L?{id:L,confidence:.75,source:"rig-surface-estimate"}:g}function f(g){for(let _=g;_;_=_.parent)if(!_.visible)return!1;return!0}function p(g,_){if(!g||!_)return 1;try{let m=g.image,d=m.width,b=m.height;if(!d||!b||!u)return null;let v=_.clone();g.transformUv(v);let y=Math.min(d-1,Math.max(0,Math.floor(v.x*d))),S=Math.min(b-1,Math.max(0,Math.floor(v.y*b))),M=Math.floor(y/32)*32,E=Math.floor(S/32)*32;s.has(g)||s.set(g,++c);let x=s.get(g)+":"+M+":"+E,T=a.get(x);if(T)a.delete(x),a.set(x,T);else{u.clearRect(0,0,32,32),u.drawImage(m,M,E,Math.min(32,d-M),Math.min(32,b-E),0,0,Math.min(32,d-M),Math.min(32,b-E));let A=u.getImageData(0,0,32,32).data;T=new Uint8Array(1024);for(let O=0;O<1024;O++)T[O]=A[O*4+3];a.set(x,T),a.size>128&&a.delete(a.keys().next().value)}return T[(S-E)*32+y-M]/255}catch{return null}}return(g,_)=>{let m=t.getBoundingClientRect();if(!Number.isFinite(g)||!Number.isFinite(_)||!m.width||!m.height||g<m.left||g>m.right||_<m.top||_>m.bottom)return null;i.updateWorldMatrix(!0,!0),e.updateMatrixWorld();let d=[];i.traverse(v=>{v.isMesh&&f(v)&&(v.isSkinnedMesh&&(v.skeleton.update(),v.computeBoundingSphere(),v.computeBoundingBox()),d.push(v))});let b=new Set;n?.traverse(v=>{v.isMesh&&f(v)&&(d.push(v),b.add(v))}),r.setFromCamera(new ct((g-m.left)/m.width*2-1,-(_-m.top)/m.height*2+1),e);for(let v of r.intersectObjects(d,!1)){let y=v.object,S=y.material,M=p(y.userData.previewMap,v.uv),E=S.alphaTest||(S.transparent?.1:0);if(S.clippingPlanes?.some(D=>D.distanceToPoint(v.point)<0)||M!==null&&M<E)continue;if(b.has(y))return null;let x=[v.face.a,v.face.b,v.face.c],T=x.map(D=>y.getVertexPosition(D,new F)),A=y.worldToLocal(v.point.clone()),O=Ii.getBarycoord(A,...T,new F),P=[],B=y.geometry.getAttribute("skinIndex"),C=y.geometry.getAttribute("skinWeight");if(y.isSkinnedMesh&&B&&C&&O)for(let D=0;D<3;D++)for(let W=0;W<4;W++)P.push({name:y.skeleton.bones[B.getComponent(x[D],W)]?.name,weight:C.getComponent(x[D],W)*O.getComponent(D)});o.has(y)||o.set(y,vg(y));let U=bg(P),I=o.get(y)(x,O,U)||h(U,v.point);return{skinBones:P.filter(D=>D.weight>.05).map(D=>D.name),mesh:y.userData.snowbreakSurfaceKey,triangle:v.faceIndex,barycentric:O?.toArray(),anatomy:I,uv:v.uv?.toArray()||null,point:v.point.toArray(),distance:v.distance,alphaVerified:M!==null,material:y.userData.snowbreakMaterialName}}return null}}var dr={head:"\u5934\u90E8",forehead:"\u989D\u5934",hair:"\u5934\u53D1",left_cheek:"\u5DE6\u8138\u988A",right_cheek:"\u53F3\u8138\u988A",left_shoulder:"\u5DE6\u80A9",right_shoulder:"\u53F3\u80A9",face:"\u8138\u90E8",neck:"\u9888\u90E8",chest:"\u80F8\u90E8",pelvis_front:"\u9AA8\u76C6\u524D\u90E8",hips:"\u81C0\u90E8",torso:"\u8EAF\u5E72",waist:"\u8170\u90E8",abdomen:"\u8179\u90E8",back:"\u80CC\u90E8",arm:"\u624B\u81C2",hand:"\u624B",left_hand:"\u5DE6\u624B",right_hand:"\u53F3\u624B",leg:"\u817F\u90E8",foot:"\u811A"};function _o(i){return!i||typeof i.mesh!="string"||!Number.isInteger(i.triangle)||i.triangle<0?null:i.mesh+":"+i.triangle}function rs(i,e){let t=_o(i),n=t&&e[t],r=typeof n=="string"?n:n?.id;if(!i?.alphaVerified)return null;if(n===void 0&&["weighted-skinned-triangle","rig-surface-estimate","bind-pose-surface"].includes(i.anatomy?.source)&&i.anatomy.confidence>=.7&&Object.hasOwn(dr,i.anatomy.id))return{...i.anatomy,label:dr[i.anatomy.id]+(i.anatomy.source==="rig-surface-estimate"?"\uFF08\u9AA8\u9ABC\u4F30\u8BA1\uFF09":""),group:i.anatomy.id};if(!Object.hasOwn(dr,r))return null;let s=r==="left_hand"?{group:"hand",side:"left"}:r==="right_hand"?{group:"hand",side:"right"}:{group:r};return typeof n=="string"?{id:r,label:dr[r],...s,confidence:1,source:"manual-skinned-triangle"}:n?.source!=="vision-reviewed"||n.visible!==!0||!Number.isFinite(n.confidence)||n.confidence<.7||n.confidence>1?null:{id:r,label:dr[r],...s,confidence:n.confidence,source:"vision-reviewed-skinned-triangle"}}var kf={pelvis_front:11701503,head:16765286,forehead:16765286,hair:14531430,left_cheek:16748451,right_cheek:16748451,left_shoulder:48121,right_shoulder:48121,face:16748451,neck:16041877,chest:15817653,hips:11640025,torso:14262374,waist:15119718,abdomen:16747586,back:10182117,arm:48121,hand:62932,left_hand:54964,right_hand:6553568,leg:9485933,foot:16704576};function Sg(i,e,t){let n=new Jt;n.visible=!1,e.add(n);let r=new Map;i.traverse(d=>{d.isMesh&&d.userData.snowbreakSurfaceKey&&r.set(d.userData.snowbreakSurfaceKey,d)});let s={},a=!1,o=!0,c=[],l=0,u=!1;function h(){for(let d of c)d.overlay.geometry.dispose(),d.overlay.material.dispose(),d.overlay.removeFromParent();c=[],l=0}function f(){h(),u=!1;let d=new Map;for(let[b,v]of Object.entries(s)){let y=/^(surface_\d+):(\d+)$/.exec(b);if(!y)continue;let S=r.get(y[1]),M=Number(y[2]);if(!S)continue;let E=S.geometry,x=E.getAttribute("position"),T=E.index,A=E.getAttribute("uv"),O=rs({mesh:y[1],triangle:M,alphaVerified:!0},{[b]:v});if(!O||M*3+2>=(T?T.count:x.count)||S.userData.previewMap&&!A)continue;if(l>=5e3){u=!0;continue}l++;let P=y[1]+":"+O.id,B=d.get(P);B||(B={source:S,region:O.id,vertices:[],keys:[]},d.set(P,B)),B.keys.push(b);for(let C=0;C<3;C++)B.vertices.push(T?T.getX(M*3+C):M*3+C)}for(let b of d.values()){let v=new dn;v.setAttribute("position",new Zt(new Float32Array(b.vertices.length*3),3).setUsage(Lh));let y=b.source.geometry.getAttribute("uv");if(y){let x=new Float32Array(b.vertices.length*2);b.vertices.forEach((T,A)=>{x[A*2]=y.getX(T),x[A*2+1]=y.getY(T)}),v.setAttribute("uv",new Zt(x,2))}let S=b.source.material,M=new pn({color:kf[b.region],map:b.source.userData.previewMap||null,transparent:!0,opacity:.7,alphaTest:(S.alphaTest||(S.transparent?.1:0))*.7,depthTest:!0,depthWrite:!1,side:S.side,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:!1}),E=new Vt(v,M);E.frustumCulled=!1,E.renderOrder=100,n.add(E),c.push({...b,overlay:E})}o=!1}function p(d){for(let b=d;b;b=b.parent)if(!b.visible)return!1;return!0}function g(){if(n.visible=a,!a)return;o&&f(),i.updateWorldMatrix(!0,!0);let d=new F,b=new Map;for(let v of c){let{source:y,overlay:S}=v;if(S.visible=p(y),!S.visible)continue;y.updateMatrixWorld(!0),y.isSkinnedMesh&&y.skeleton.update();let M=b.get(y);M||(M=new Map,b.set(y,M));let E=S.geometry.getAttribute("position");v.vertices.forEach((x,T)=>{let A=M.get(x);A||(y.getVertexPosition(x,d).applyMatrix4(y.matrixWorld),A=d.toArray(),M.set(x,A)),E.setXYZ(T,...A)}),E.needsUpdate=!0}}function _(){let d=c.find(v=>v.overlay.visible),b=d?.overlay.geometry.getAttribute("position");return{enabled:a,triangles:l,truncated:u,first:d&&b?{key:d.keys[0],vertices:[0,1,2].map(v=>new F().fromBufferAttribute(b,v).toArray()),screen:[0,1,2].map(v=>new F().fromBufferAttribute(b,v).project(t).toArray())}:null}}function m(d){let b=n.visible;n.visible=!1;try{return d()}finally{n.visible=b}}return{set(d,b=a){return s=d,a=!!b,o=!0,a||h(),g(),_()},update:g,snapshot:_,hideForCapture:m,dispose(){h(),n.removeFromParent()}}}function zc(i){let e=(t,n,r)=>Array.isArray(t)&&t.length===n&&t.every(s=>Number.isFinite(s)&&Math.abs(s)<=r);if(!i||!e(i.position,3,1e3)||!e(i.quaternion,4,1.01)||!e(i.scale,3,20)||i.scale.some(t=>t<.001)||Math.abs(i.quaternion.reduce((t,n)=>t+n*n,0)-1)>.001)throw new Error("Invalid scene transform");return new Ke().compose(new F(...i.position),new Ye(...i.quaternion).normalize(),new F(...i.scale))}async function wg(i,e,t){let n=i.getAsset("localScene")?.data;if(!n)return{root:null,setVisible(){},setRoomVisible(){},setCutaway(){},updateView(){},dispose(){},snapshot:()=>({available:!1,originalSceneVerified:!1})};if(!["snowbreak-local-scene/1","snowbreak-local-scene/2"].includes(n.schema)||n.characterId!==i.current.characterId||n.originalSceneVerified!==!1||!/^[a-f0-9]{64}$/.test(n.sourceMapSha256)||!Array.isArray(n.objects)||!n.objects.length||n.objects.length>16)throw new Error("Invalid local scene");let r=zc(n.characterWorld).invert(),s=new Jt,a=new Jt,o=new Set,c=[],l=[],u=[],h=new Map,f=null;if(n.schema==="snowbreak-local-scene/2"){if(!Array.isArray(n.anchors)||!n.anchors.length||n.anchors.length>16)throw new Error("Invalid scene anchors");for(let E of n.anchors){if(typeof E.id!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(E.id)||h.has(E.id)||!Number.isFinite(E.viewYawDegrees)||Math.abs(E.viewYawDegrees)>180)throw new Error("Invalid scene anchor");h.set(E.id,{inverse:zc(E.characterWorld).invert(),viewYawDegrees:E.viewYawDegrees})}if(!h.has(n.defaultAnchorId))throw new Error("Missing default scene anchor")}s.add(a);let p=new Xn,g=!0;for(let E of n.objects){let x=i.getAsset(E.assetRole);if(typeof E.id!="string"||!/^[a-zA-Z0-9_-]{1,96}$/.test(E.id)||o.has(E.id)||x?.kind!=="geometry")throw new Error("Invalid scene object");if(E.group!==void 0&&!["room","furniture"].includes(E.group)||E.cutaway!==void 0&&typeof E.cutaway!="boolean")throw new Error("Invalid scene display group");o.add(E.id);let T=r.clone().multiply(zc(E.world)),A=(await new is().parseAsync(x.bytes.slice().buffer,"")).scene,O=0;A.traverse(B=>{if(B.isSkinnedMesh)throw new Error("Animated scene needs a separate binding");B.isMesh&&(O+=(B.geometry.index?.count||B.geometry.attributes.position.count)/3)});let P=new Jt;P.name=E.id,P.matrixAutoUpdate=!1,P.matrix.copy(T),P.add(A),(E.group==="room"?a:s).add(P),t(A),A.traverse(B=>{B.isMesh&&(E.group==="room"&&(B.material.side=Hn),E.cutaway&&(B.material.clippingPlanes=[p],n.schema==="snowbreak-local-scene/2"&&E.group==="furniture"&&(B.material.side=_n),l.push(B.material)),(E.group==="room"||E.cutaway)&&(B.material.needsUpdate=!0))}),E.group!=="room"&&A.traverse(B=>{B.isMesh&&u.push(B)}),c.push({id:E.id,assetRole:E.assetRole,group:E.group||"furniture",cutaway:!!E.cutaway,triangles:O,matrix:T.toArray(),holder:P,world:zc(E.world)})}e.add(s),s.updateMatrixWorld(!0);function _(E,x){if(!l.length)return;let T=E.position.clone().sub(x),A=T.length();if(A<.001)return;T.divideScalar(A);let O=x.clone().addScaledVector(T,Math.min(n.schema==="snowbreak-local-scene/2"?.08:.65,A*.5));p.setFromNormalAndCoplanarPoint(T.negate(),O)}function m(E){let x=!!E;if(x!==g){g=x;for(let T of l)T.clippingPlanes=g?[p]:null,T.needsUpdate=!0}}let d=new Map,b=new jr,v=new F(0,1,0);function y(E){if(!h.size)return null;let x=h.get(E);if(!x)throw new Error("Unknown source scene anchor");if(f!==E){f=E;for(let T of c)T.holder.matrix.copy(x.inverse).multiply(T.world),T.matrix=T.holder.matrix.toArray();s.updateWorldMatrix(!0,!0),d.clear()}return x.viewYawDegrees}h.size&&y(n.defaultAnchorId);function S(E){if(!s.visible)return null;s.updateWorldMatrix(!0,!0);let x=s.worldToLocal(E.clone()),T=Math.round(x.x/.015)+":"+Math.round(x.z/.015),A=d.get(T);if(A===void 0){let O=new en().setFromObject(s).applyMatrix4(s.matrixWorld.clone().invert()),P=s.localToWorld(new F(x.x,O.max.y+.3,x.z)),B=v.clone().transformDirection(s.matrixWorld).negate();b.set(P,B),A=null;for(let C of b.intersectObjects(u,!1)){let U=C.face?.normal.clone().transformDirection(C.object.matrixWorld);if(U&&Math.abs(U.dot(B))>.65){A=s.worldToLocal(C.point.clone()).y;break}}d.set(T,A),d.size>512&&d.delete(d.keys().next().value)}return A===null?null:{clearance:x.y-A,normal:v.clone().transformDirection(s.matrixWorld),height:A}}function M(){s.removeFromParent(),l.length=0,u.length=0,c.length=0,d.clear(),h.clear()}return{root:s,contactSurface:S,setAnchor:y,hasCutaway:l.length>0,updateView:_,dispose:M,setRoomVisible:E=>{a.visible=!!E},setCutaway:m,setVisible:E=>{s.visible=!!E},snapshot:()=>({available:!0,visible:s.visible,activeAnchor:f,roomAvailable:a.children.length>0,roomVisible:a.visible,cutawayAvailable:l.length>0,cutaway:g,clipPlane:[...p.normal.toArray(),p.constant],objects:c.map(({holder:E,world:x,...T})=>({...T,matrix:[...T.matrix]})),originalSceneVerified:!1})}}var kM=new Set(["head","left_hand","right_hand"]),zM=new Set(["tap","double_tap","long_press","stroke"]);function Eg(i){if(i?.touchBindings===void 0)return[];if(!Array.isArray(i.touchBindings)||i.touchBindings.length>16)throw new Error("Invalid touch reaction bindings");let e=new Set;return i.touchBindings.map(t=>{let n=i.samples.find(r=>r.id===t.sampleId);if(!kM.has(t.region)||e.has(t.region)||!n||t.source!=="local-confirmed-surface"||t.nativeTriggerVerified!==!1||!Array.isArray(t.gestures)||!t.gestures.length||t.gestures.some(r=>!zM.has(r))||new Set(t.gestures).size!==t.gestures.length)throw new Error("Invalid confirmed surface binding");return e.add(t.region),{...t,gestures:[...t.gestures]}})}function Tg(i,e){return i?.schema!=="body-touch/1"||i.source!=="skinned-surface"||!["manual-skinned-triangle","vision-reviewed-skinned-triangle"].includes(i.regionSource)||!Number.isFinite(i.confidence)||i.confidence<.7||i.confidence>1||i.surface?.alphaVerified!==!0||!Number.isInteger(i.surface.triangle)||i.surface.triangle<0?null:e.find(t=>t.region===i.region&&t.gestures.includes(i.gesture))||null}function HM(i,e){if(e<=i[0][0])return i[0][1];if(e>=i.at(-1)[0])return i.at(-1)[1];let t=0,n=i.length-1;for(;n-t>1;){let u=t+n>>1;e<i[u][0]?n=u:t=u}let r=i[t],s=i[n],a=s[0]-r[0],o=(e-r[0])/a;if(r[4]===0)return r[1];if(r[4]===1)return r[1]+(s[1]-r[1])*o;let c=o*o,l=c*o;return(2*l-3*c+1)*r[1]+(l-2*c+o)*a*r[3]+(-2*l+3*c)*s[1]+(l-c)*a*s[2]}function Ag(i,e,t){if(!i)return{apply(){},snapshot:()=>({available:!1,originalExpressionFidelity:!1})};if(i.schema!=="snowbreak-morph-curves/1"||i.characterId!==e.current.characterId||i.originalExpressionFidelity!==!1||!Array.isArray(i.clips)||!i.clips.length||i.clips.length>24||!t)throw new Error("Invalid morph curve config");let n=new Map,r=new WeakMap,s=new Set,a=0;for(let f of i.clips){let p=e.getAsset(f.animationRole),g=e.current.resources.find(d=>d.role===f.animationRole);if(p?.kind!=="animation"||f.sourceSha256!==(p.data.generatorMetadata?.sourceSha256||g?.assetId)||!/^[a-f0-9]{64}$/.test(f.sourceSha256)||f.frames!==p.data.frames||f.fps!==p.data.fps||!Array.isArray(f.curves)||f.curves.length>64)throw new Error("Morph curve animation mismatch");let _=n.get(f.sourceSha256);if(_){if(_.frames!==f.frames||_.fps!==f.fps||JSON.stringify(_.curves)!==JSON.stringify(f.curves))throw new Error("Conflicting morph curve alias");r.set(p.data,f.sourceSha256);continue}let m=new Set;for(let d of f.curves){if(typeof d.name!="string"||!d.name.length||d.name.length>128||m.has(d.name)||!Array.isArray(d.keys)||!d.keys.length||d.keys.length>4096)throw new Error("Invalid morph curve identity");m.add(d.name),s.add(d.name);let b=-1/0;for(let v of d.keys){if(!Array.isArray(v)||v.length!==5||!v.every(Number.isFinite)||v[0]<-120||v[0]>120||v[0]<=b||Math.abs(v[1])>4||Math.abs(v[2])>1e6||Math.abs(v[3])>1e6||![0,1,2].includes(v[4]))throw new Error("Invalid morph curve key");if(b=v[0],++a>1e5)throw new Error("Morph curve key limit")}}n.set(f.sourceSha256,f),r.set(p.data,f.sourceSha256)}let o=[];if(t.traverse(f=>{if(!f.isMesh||!f.morphTargetDictionary||!f.morphTargetInfluences)return;let p=new Map;for(let g of s){let _=f.morphTargetDictionary[g];if(_!==void 0){if(!Number.isInteger(_)||_<0||_>=f.morphTargetInfluences.length)throw new Error("Invalid morph target index");p.set(g,_)}}p.size&&o.push({mesh:f,indices:p})}),[...s].some(f=>!o.some(p=>p.indices.has(f))))throw new Error("Missing exact morph target");let c=null,l=0,u={};function h(f,p){l=p,c=f&&r.get(f)||null,u={};let g=n.get(c);for(let _ of g?.curves||[])u[_.name]=HM(_.keys,p);for(let{mesh:_,indices:m}of o)for(let[d,b]of m)_.morphTargetInfluences[b]=u[d]??0}return{apply:h,snapshot:()=>({available:!0,clips:n.size,targets:s.size,boundMeshes:o.length,totalKeys:a,activeSource:c,time:l,values:{...u},weights:o.map(({mesh:f,indices:p})=>Object.fromEntries([...p].map(([g,_])=>[g,f.morphTargetInfluences[_]]))),originalExpressionFidelity:!1})}}function zf(i){let e=new Map;return{name:"SnowbreakMorphTargetNames",beforeRoot(){for(let[t,n]of(i.json.meshes||[]).entries()){if(typeof n.extras!="string"||!n.extras.trimStart().startsWith("{"))continue;if(n.extras.length>65536)throw new Error("Morph metadata size limit");let r=JSON.parse(n.extras);if(!Object.hasOwn(r,"targetNames"))continue;let s=r.targetNames;if(Array.isArray(s)&&s.length===0&&n.primitives?.length&&n.primitives.every(c=>!c.targets?.length)){let{targetNames:c,...l}=r;n.extras=l;continue}if(!Array.isArray(s)||!s.length||s.length>128||new Set(s).size!==s.length||s.some(c=>typeof c!="string"||!c.length||c.length>128)||!n.primitives?.length||n.primitives.some(c=>(c.targets?.length||0)>s.length))throw new Error("Invalid exported morph names");e.set(t,s);let{targetNames:a,...o}=r;n.extras=o}},afterRoot(t){for(let n of t.scenes)n.traverse(r=>{if(!r.isMesh||!r.morphTargetInfluences)return;let s=i.associations.get(r),a=e.get(s?.meshes);if(!a)return;let o=i.json.meshes[s.meshes].primitives[s.primitives].targets?.length||0;if(r.morphTargetInfluences.length!==o)throw new Error("Morph primitive index mismatch");r.morphTargetDictionary=Object.fromEntries(a.slice(0,o).map((c,l)=>[c,l]))})}}}async function Rg(i,e,{isCurrent:t=()=>!0,universalMotions:n=null,performanceMode:r=null,disablePostFx:s=!1}={}){let a=()=>{if(!t())throw new DOMException("Character selection superseded","AbortError")};a();let o=e.getAsset("viewOrientation")?.data;if(o&&(o.schema!=="snowbreak-view-orientation/1"||!Number.isFinite(o.yawDegrees)||Math.abs(o.yawDegrees)>180))throw new Error("Invalid view orientation");let c=-Math.PI/2+be.degToRad(o?.yawDegrees||0),l=ze=>{try{return localStorage.getItem(ze)}catch{return null}},u=ls(r||l("snowRenderMode")||"adaptive"),h=new Dc({canvas:i,alpha:!0,antialias:!!s,powerPreference:"high-performance"});h.setPixelRatio(_a(globalThis.devicePixelRatio||1));let f=new sr,p=new Jt,g=new Jt,_=new an(32,1,.15,100);p.rotation.y=c,f.add(p),p.add(g);let m=lg(f,h),d=cg(h),b=td();Tu(b,{mode:u},{lighting:m,postFx:d,disablePostFx:s});let v=0,y=0,S=Kd();function M(ze){return Tu(b,ze,{lighting:m,postFx:d,disablePostFx:s}),v=0,yt(),x()}function E(){K||h.renderLists?.dispose?.()}function x(){let ze=A?A.isEffectivePaused():i.dataset.snowbreakPaused==="true"||!!(typeof document<"u"&&document.hidden);return $d({renderer:h,canvas:i,budgetSnap:b.snapshot(),postFxSnap:d.snapshot(),frames:y,probe:S,isPaused:ze,backend:"WebGL2 / GPU skinning",gpuTimingAvailable:!1})}let T=null,A=null,O=null,P,B,C,U,I,D,W=null,L=null,z=null,j=null,K=!1,ae=null,oe=0,V=[],ce=[],k=new Set,Y=new Set,_e=new Set,Pe=new Map,ge=new Map,ke=new Map,ft=new Map,ve=new Map,Te=new Set,Ze=new Map,Re=e.getAsset("rootMotionPolicy")?.data,J=0,ne=0,se=0,fe=0,ye=null,H=null,et=!1,Be=!1,N=!0,w=null,G=null,$=null,re=1.06,ue=.5,pe=0,ie=new vi(8,8);ie.rotateX(-Math.PI/2);let ee=new Ka({opacity:.34,depthWrite:!1}),me=new Vt(ie,ee);me.receiveShadow=!0,me.visible=!1,me.renderOrder=-1,p.add(me),k.add(ie),Y.add(ee);let Se={scale:1,x:0,y:0,yaw:0,pitch:0,roll:0,stretchX:1,stretchY:1},Ee=0,Ae=0,Xe=null;function je(){Be?(p.rotation.set(0,c+Ee,0),g.rotation.set(0,be.degToRad(Ae),0)):(p.rotation.set(be.degToRad(Se.pitch),c+Ee+be.degToRad(Se.yaw),be.degToRad(Se.roll)),g.rotation.set(be.degToRad(st.pitch),be.degToRad(st.yaw+Ae),be.degToRad(st.roll))),p.updateMatrixWorld(!0)}let st={scale:1,x:0,y:0,depth:0,yaw:0,pitch:0,roll:0,stretchX:1,stretchY:1};function q(ze){let we={...st,...ze};if(Object.values(we).some(lt=>!Number.isFinite(lt)))throw new Error("Invalid character placement");for(let lt of["x","y","depth"])we[lt]=be.clamp(we[lt],-1.5,1.5);we.scale=be.clamp(we.scale,.3,4),we.yaw=be.clamp(we.yaw,-180,180),we.pitch=be.clamp(we.pitch,-65,65),we.roll=be.clamp(we.roll,-45,45),we.stretchX=we.stretchY=1,st=we,p.updateWorldMatrix(!0,!1),_.updateMatrixWorld();let ut=new F(we.x,we.y,we.depth).applyQuaternion(_.quaternion),gt=p.matrixWorld.clone().invert();return g.position.copy(ut.transformDirection(gt).multiplyScalar(Math.hypot(we.x,we.y,we.depth))),g.scale.setScalar(we.scale),je(),{...st}}function Ce(ze){let we={...Se,...ze};for(let ut of["scale","x","y","yaw","pitch","roll","stretchX","stretchY"])if(!Number.isFinite(we[ut]))throw new Error("Invalid framing");return Se={scale:be.clamp(we.scale,.3,4),x:be.clamp(we.x,-1.5,1.5),y:be.clamp(we.y,-1.5,1.5),yaw:((we.yaw+180)%360+360)%360-180,pitch:be.clamp(we.pitch,-65,65),roll:be.clamp(we.roll,-45,45),stretchX:be.clamp(we.stretchX,.65,1.5),stretchY:be.clamp(we.stretchY,.65,1.5)},je(),yt(),{...Se}}function he(){if(C){p.rotation.y=c,p.updateMatrixWorld(!0);let ut=C.getObjectByName("Bip001-L-UpperArm"),gt=C.getObjectByName("Bip001-R-UpperArm");if(ut&&gt){let lt=ut.getWorldPosition(new F).sub(gt.getWorldPosition(new F)),zt=new F().crossVectors(lt,new F(0,1,0));if(Math.hypot(zt.x,zt.z)>.02){Ee=-Math.atan2(zt.x,zt.z),je();return}}}if(!Xe)return;p.rotation.y=c,p.updateMatrixWorld(!0);let ze=Xe.bone.getWorldQuaternion(new Ye),we=Xe.axis.clone().applyQuaternion(ze);Math.hypot(we.x,we.z)>.1&&(Ee=Xe.heading-Math.atan2(we.x,we.z)),je()}function Ie(){return Se.yaw=0,he(),yt(),{...Se}}function Le(ze){ze.traverse(we=>{if(we.isBone&&(we.userData.bindLocalQuaternion=we.quaternion.toArray()),!we.isMesh)return;k.add(we.geometry);for(let zt of Array.isArray(we.material)?we.material:[we.material]){Y.add(zt);for(let qt of Object.values(zt))qt?.isTexture&&_e.add(qt)}let ut=we.material.name,gt=Pe.get(ut)||null,lt=ve.get(ut)||{};if(we.userData.snowbreakSurfaceKey="surface_"+ne++,we.userData.snowbreakMaterialName=ut,we.userData.previewMap=gt,lt.transparent!==void 0&&typeof lt.transparent!="boolean")throw new Error("Invalid transparent override");if(lt.renderOrder!==void 0&&(!Number.isInteger(lt.renderOrder)||Math.abs(lt.renderOrder)>100))throw new Error("Invalid material sorting");we.renderOrder=lt.renderOrder||0,we.material=og(ut,gt,ge.get(ut),lt,ke.get(ut)||null,ft.get(ut)||null),Y.add(we.material),we.castShadow=we.isSkinnedMesh&&!lt.transparent,we.receiveShadow=we.material.userData.profile==="cloth-or-room"})}function xe(ze,we){if(!we)return;let ut=new Map(we.tracks.map(gt=>[gt.bone,gt]));ze.traverse(gt=>{if(!gt.isBone)return;let lt=ut.get(gt.name)?.keys?.[0];if(!lt||lt.length!==10||!lt.every(Number.isFinite))throw new Error("\u9AA8\u9ABC\u521D\u59CB\u59FF\u6001\u7F3A\u5931");gt.position.fromArray(lt),gt.quaternion.fromArray(lt,3),gt.scale.fromArray(lt,7)})}function Qe(ze,we,ut=V,gt=!1){if(!we)return;let lt=new Map(we.tracks.map(zt=>[zt.bone,zt]));if(lt.size!==we.tracks.length)throw new Error("Duplicate animation bones");ze.traverse(zt=>{if(!zt.isBone||ze===C&&!Te.has(zt)||gt&&!/^Bip001-(Spine[0-9]*|Neck|Head|[LR]-(Clavicle|UpperArm|Forearm|Hand|Finger[0-9]*))$/.test(zt.name))return;let qt=lt.get(zt.name);if(!(gt&&!qt)){if(!qt||qt.keys.length!==we.frames||qt.keys.some(Qn=>Qn.length!==10||!Qn.every(Number.isFinite)||Math.abs(Qn.slice(3,7).reduce((di,vn)=>di+vn*vn,0)-1)>.05))throw new Error("Invalid bone animation");ut.push({bone:zt,track:qt,clip:we})}})}function $e(){K||(K=!0,removeEventListener("resize",yt),O?.(),O=null,A?.setPaused(!0),Zd({renderer:h,roots:[f,C,U,I?.root],subsystems:[D,P,B,d,m,I],collections:[Pe,ge,ke,ft,ve,_e,Y,k],arrays:[V,ce],detachNodes:[C,U],extraGeometries:k,extraMaterials:Y,extraTextures:_e,extraSkeletons:ce}))}function yt(){if(K||!C)return;let ze=i.clientWidth||innerWidth,we=i.clientHeight||innerHeight;if(Qd({width:ze,height:we,paused:!!A?.isEffectivePaused(),hasViewport:!!ye})){et=!0;return}fe++,et=!1;let ut=_a(globalThis.devicePixelRatio||1),gt=Math.min(2,b.ratio(ze,we,ut));v=gt,(!ye||ye.w!==ze||ye.h!==we||ye.ratio!==gt)&&(h.setPixelRatio(gt),h.setSize(ze,we,!1),ye={w:ze,h:we,ratio:gt},se++),p.updateMatrixWorld(!0),!W&&!H&&(C.traverse(Rn=>{Rn.isSkinnedMesh&&(Rn.skeleton.update(),Rn.computeBoundingBox())}),H=new en().setFromObject(C).applyMatrix4(p.matrixWorld.clone().invert()));let lt=(L||W||H).clone().applyMatrix4(p.matrixWorld),zt=lt.getSize(new F),qt=lt.getCenter(new F);if(m.frame(lt),Be)return;_.aspect=ze/we;let Qn=Math.tan(be.degToRad(16)),di=Math.max(zt.y/(2*Qn),zt.x/(2*Qn*_.aspect))*1.25+zt.z;if(W){di=0;for(let Rn of[lt.min.x,lt.max.x])for(let Xi of[lt.min.y,lt.max.y])for(let It of[lt.min.z,lt.max.z])di=Math.max(di,It-qt.z+Math.max(Math.abs(Rn-qt.x)/(Qn*_.aspect),Math.abs(Xi-qt.y)/Qn)*1.12)}let vn=e.getAsset("localScene")?.data.schema==="snowbreak-local-scene/2",ei=!!I?.snapshot?.().available,Si=!!L&&ei&&!vn;_.position.copy(qt).add(new F(0,0,di)),_.lookAt(qt),_.zoom=Si?1.05:Se.scale,_.setViewOffset(ze,we,Si?0:-Se.x*ze,Si?0:-Se.y*we,ze,we),_.updateProjectionMatrix(),_.projectionMatrix.elements[0]*=Se.stretchX,_.projectionMatrix.elements[5]*=Se.stretchY,_.projectionMatrixInverse.copy(_.projectionMatrix).invert(),I?.updateView(_,qt)}try{let Kc=function(de){let Z=ti.get(de);if(!Z)throw new Error("Unknown sample");Yi=Z.overlay?Rn==="sample"&&Yi?Yi:{bindings:Rn==="standby"?Xi:Lr,duration:Rn==="standby"?vn:qi,time:oe,envelope:L}:null,os=de,Lr=Z.bindings,qi=Z.duration;let Ue=ti.get(Z.sceneOf)||Z,rt=Z.overlay?Yi.envelope:Ue.sceneFraming?Ze.get(Ue.sourceSha256):null;if(Z.sceneFraming&&!rt)throw new Error("Scene framing envelope missing");let Fe=I.setAnchor?.(Ue.id??de),ot=L!==rt;if(Fe!=null){let Et=-Math.PI/2+be.degToRad(Fe);ot||=Math.abs(c-Et)>1e-8,c=Et,Ee=0,je()}return L=rt,Nr(0),Be&&(Ge=!0),!I.snapshot().available&&Ue.sceneFraming&&(he(),ot=!0),ot&&yt(),{id:de,label:Z.label,duration:Z.duration}},Nr=function(de,Z=Lr,Ue=qi){if(K||!Number.isFinite(de))return;let rt=Yi&&Z===Lr?Yi:null;rt&&rt.duration>0&&Nr((rt.time+de)%rt.duration,rt.bindings,rt.duration);let Fe=Rn;j=Z[0]?.clip?.generatorMetadata?.sourceSha256||null,Rn=Z===Xi&&vn>0?"standby":"sample",oe=Math.max(0,Math.min(Ue,de));for(let{bone:ot,track:Et,clip:We}of Z){let jt=oe*We.fps,rn=Math.min(Math.floor(jt),We.frames-1),Kt=Math.min(rn+1,We.frames-1),Wt=jt-rn,bn=Et.keys[rn],Dr=Et.keys[Kt];(!rt||!Te.has(ot))&&ot.position.set(be.lerp(bn[0],Dr[0],Wt),be.lerp(bn[1],Dr[1],Wt),be.lerp(bn[2],Dr[2],Wt)),ot.quaternion.copy(Qn.fromArray(bn,3).slerp(di.fromArray(Dr,3),Wt)),(!rt||!Te.has(ot))&&ot.scale.set(be.lerp(bn[7],Dr[7],Wt),be.lerp(bn[8],Dr[8],Wt),be.lerp(bn[9],Dr[9],Wt))}if(zt.apply((Z.find(ot=>!Te.has(ot.bone))||Z[0])?.clip,oe),Re){C.position.x=C.position.z=0,p.updateMatrixWorld(!0);let ot=C.getObjectByName(Re.bone);if(ot){let Et=ot.getWorldPosition(new F).applyMatrix4(C.matrixWorld.clone().invert());C.position.x=Re.reference[0]-Et.x,C.position.z=Re.reference[1]-Et.z}}p.updateMatrixWorld(!0),J=ce.length;for(let ot of ce)ot.update()},Ne=function(){te();let de=g.position.clone(),Z=g.scale.clone();g.position.set(0,0,0),g.scale.setScalar(1),p.updateMatrixWorld(!0);let Ue=1/0,rt=new F;if(C.traverse(Fe=>{if(!Fe.isSkinnedMesh||!Fe.geometry?.attributes?.position)return;Fe.skeleton.update();let ot=Fe.geometry.attributes.position.count,Et=Math.max(1,Math.floor(ot/900));for(let We=0;We<ot;We+=Et)Fe.getVertexPosition(We,rt).applyMatrix4(Fe.matrixWorld),Number.isFinite(rt.y)&&rt.y<Ue&&(Ue=rt.y)}),!Number.isFinite(Ue)){let Fe=new en().setFromObject(C);Ue=Fe.isEmpty()?0:Fe.min.y}return g.position.copy(de),g.scale.copy(Z),p.updateMatrixWorld(!0),Number.isFinite(Ue)?-Ue:0},Je=function(){!Be||K||(pe=Ne(),g.position.set(0,pe,0),g.scale.setScalar(1),me.position.set(0,0,0),je(),Ge=!1)},pt=function(de,{hideRoom:Z=!0}={}){let Ue=!!de;if(Ue===Be)return Ue&&Z!==N&&(N=!!Z,I?.snapshot?.().available&&(I.setVisible(!N),I.setRoomVisible(!N))),Ue&&Je(),qe();if(Be=Ue,Be){N=!!Z;let rt=I?.snapshot?.();rt?.available&&(G=rt.visible,w=rt.roomVisible,N&&(I.setVisible(!1),I.setRoomVisible(!1))),$=m.snapshot(),re=$.exposure,ue=$.warmth,_.matrixAutoUpdate=!1,_.clearViewOffset?.(),_.zoom=1,me.position.set(0,0,0),me.visible=!0,Je(),Ge=!0;let Fe=new en(new F(-.9,0,-.9),new F(.9,1.8,.9));m.frame(Fe)}else{if(_.matrixAutoUpdate=!0,me.visible=!1,Ge=!1,G!==null&&(I?.setVisible?.(G),G=null),w!==null&&(I?.setRoomVisible?.(w),w=null),$){try{m.set({exposure:$.exposure,warmth:$.warmth})}catch{}$=null}q(st),je(),yt()}return qe()},_t=function(de,Z,Ue,rt){if(!(!Be||K)){if(Array.isArray(de)&&de.length===16&&de.every(Number.isFinite)){let Fe=new Ke().fromArray(de);Math.abs(Fe.determinant())>1e-10&&(_.projectionMatrix.copy(Fe),_.projectionMatrixInverse.copy(Fe).invert())}if(Array.isArray(Z)&&Z.length===16&&Z.every(Number.isFinite)){let Fe=new Ke().fromArray(Z);Math.abs(Fe.determinant())>1e-10&&(_.matrixWorldInverse.copy(Fe),_.matrixWorld.copy(Fe).invert(),_.matrixWorld.decompose(_.position,_.quaternion,_.scale))}if(Number.isFinite(Ue)&&Number.isFinite(rt)){let Fe=be.clamp(Ue,.78,1.32),ot=be.clamp(rt,.12,.88);re+=(Fe-re)*.12,ue+=(ot-ue)*.12;let Et=m.snapshot();if(Math.abs(Et.exposure-re)>.006||Math.abs(Et.warmth-ue)>.008)try{m.set({exposure:re,warmth:ue})}catch{}}}},wt=function(){let de=_a(globalThis.devicePixelRatio||1),Z=Math.min(2,b.ratio(i.clientWidth||innerWidth,i.clientHeight||innerHeight,de));(et||Math.abs(Z-v)>.02)&&yt(),te(),X.restore(),B.restore(),P.restore(),ae?.(),X.tick(),B.tick(),P.tick(),Be&&Ge&&Je(),De(),D.update(),d.render(f,_),y++},Lt=function(de){if(K)return;let Z=A.isEffectivePaused();i.dataset.snowbreakPaused=de?"true":"false",A.setPaused(!!de),!de&&C&&ep({wasPaused:Z,isEffectivePaused:A.isEffectivePaused(),viewportDirty:et,viewport:ye,width:i.clientWidth||innerWidth,height:i.clientHeight||innerHeight,onFit:yt,onRender:wt})},Nt=function(){Lt(!0)},cn=function(){Lt(!1)},Ei=function(de){return Bt=Tt(de),Bt.available()},Ot=function(){let de=[];return C.updateWorldMatrix(!0,!0),C.traverse(Z=>{Z.userData.sourceAttachment&&Z.traverse(Ue=>{if(!Ue.isSkinnedMesh)return;Ue.skeleton.update();let rt=new F,Fe=Ue.geometry.attributes.position.count;for(let ot=0;ot<Fe;ot++)rt.add(Ue.getVertexPosition(ot,new F).applyMatrix4(Ue.matrixWorld));de.push({kind:Z.userData.sourceAttachment,vertices:Fe,center:rt.divideScalar(Fe).toArray(),sharedBones:Ue.skeleton.bones.every(ot=>C.getObjectByName(ot.name)===ot)})})}),de};if(Re&&(Re.schema!=="snowbreak-home-root-lock/1"||Re.bone!=="Bip001"||!Array.isArray(Re.reference)||Re.reference.length!==2||!Re.reference.every(de=>Number.isFinite(de)&&Math.abs(de)<10)))throw new Error("Invalid home root motion policy");let ze=e.getAsset("materials")?.data;if(ze){if(ze.schema!=="snowbreak-material-preview/1"||ze.originalShaderVerified!==!1||!Array.isArray(ze.materials)||ze.materials.length>64)throw new Error("Invalid material preview");T=qd(ze,e,l("snowTextureLimit")==="2048"?2048:4096,b.snapshot().mode);let de=new Map;for(let Z of ze.materials){if(a(),typeof Z.name!="string"||Z.name.length>256||ve.has(Z.name))throw new Error("Invalid material identity");let Ue=Z.renderState||{};if(Ue.alphaCutoff!==void 0&&(!Number.isFinite(Ue.alphaCutoff)||Ue.alphaCutoff<0||Ue.alphaCutoff>1))throw new Error("Invalid material alpha");if(Ue.doubleSided!==void 0&&typeof Ue.doubleSided!="boolean")throw new Error("Invalid material sidedness");if(ve.set(Z.name,Ue),Ue.opacity===0||!Z.diffuseAssetId)continue;let rt=e.getAsset("texture_"+Z.diffuseAssetId);if(rt?.kind!=="texture")throw new Error("Missing local diffuse texture");let Fe=de.get(Z.diffuseAssetId);if(!Fe){let Et=URL.createObjectURL(new Blob([rt.bytes],{type:rt.data?.mime||"image/png"}));try{Fe=await new Oi().loadAsync(Et)}finally{URL.revokeObjectURL(Et)}let We=T.limitFor(Z.diffuseAssetId);if(Fe.image.width>We||Fe.image.height>We){let jt=document.createElement("canvas"),rn=Math.min(We/Fe.image.width,We/Fe.image.height);jt.width=Math.round(Fe.image.width*rn),jt.height=Math.round(Fe.image.height*rn),jt.getContext("2d").drawImage(Fe.image,0,0,jt.width,jt.height);let Kt=Fe.image;Fe.image=jt,Kt.src="",Fe.needsUpdate=!0}Fe.colorSpace=Xt,Fe.anisotropy=h.capabilities.getMaxAnisotropy(),Fe.wrapS=Fe.wrapT=qn,Fe.flipY=!1,de.set(Z.diffuseAssetId,Fe),_e.add(Fe)}if(Pe.set(Z.name,Fe),Z.normalAssetId){if(!/^[a-f0-9]{64}$/.test(Z.normalAssetId)||ze.normalConvention!=="unreal-directx-green-down")throw new Error("Invalid normal texture declaration");let Et=e.getAsset("texture_"+Z.normalAssetId);if(Et?.kind!=="texture")throw new Error("Missing original normal texture");let We=de.get("normal:"+Z.normalAssetId);if(!We){let jt=URL.createObjectURL(new Blob([Et.bytes],{type:Et.data?.mime||"image/png"}));try{We=await new Oi().loadAsync(jt)}finally{URL.revokeObjectURL(jt)}let rn=T.limitFor(Z.normalAssetId,!0);if(We.image.width>rn||We.image.height>rn){let Kt=We.image,Wt=document.createElement("canvas"),bn=rn/Math.max(Kt.width,Kt.height);Wt.width=Math.round(Kt.width*bn),Wt.height=Math.round(Kt.height*bn),Wt.getContext("2d").drawImage(Kt,0,0,Wt.width,Wt.height),We.image=Wt,Kt.src="",We.needsUpdate=!0}We.flipY=!1,We.wrapS=We.wrapT=qn,We.colorSpace=Kn,We.anisotropy=h.capabilities.getMaxAnisotropy(),de.set("normal:"+Z.normalAssetId,We),_e.add(We)}ge.set(Z.name,We)}if(Z.ormAssetId){if(!/^[a-f0-9]{64}$/.test(Z.ormAssetId))throw new Error("Invalid ORM texture declaration");let Et=e.getAsset("texture_"+Z.ormAssetId);if(Et?.kind!=="texture")throw new Error("Missing ORM material texture");let We=de.get("orm:"+Z.ormAssetId);if(!We){let jt=URL.createObjectURL(new Blob([Et.bytes],{type:Et.data?.mime||"image/webp"}));try{We=await new Oi().loadAsync(jt)}finally{URL.revokeObjectURL(jt)}let rn=T.limitFor(Z.ormAssetId,!0);if(We.image.width>rn||We.image.height>rn){let Kt=We.image,Wt=document.createElement("canvas"),bn=rn/Math.max(Kt.width,Kt.height);Wt.width=Math.round(Kt.width*bn),Wt.height=Math.round(Kt.height*bn),Wt.getContext("2d").drawImage(Kt,0,0,Wt.width,Wt.height),We.image=Wt,Kt.src="",We.needsUpdate=!0}We.flipY=!1,We.wrapS=We.wrapT=qn,We.colorSpace=Kn,We.anisotropy=h.capabilities.getMaxAnisotropy(),de.set("orm:"+Z.ormAssetId,We),_e.add(We)}ke.set(Z.name,We)}let ot=Z.hairHighlightAssetId||Z.faceShadowAssetId;if(ot){if(!/^[a-f0-9]{64}$/.test(ot))throw new Error("Invalid auxiliary shader texture declaration");let Et=e.getAsset("texture_"+ot);if(Et?.kind!=="texture")throw new Error("Missing auxiliary shader texture");let We=de.get("extra:"+ot);if(!We){let jt=URL.createObjectURL(new Blob([Et.bytes],{type:Et.data?.mime||"image/webp"}));try{We=await new Oi().loadAsync(jt)}finally{URL.revokeObjectURL(jt)}We.flipY=!1,We.wrapS=We.wrapT=qn,We.colorSpace=Kn,We.anisotropy=h.capabilities.getMaxAnisotropy(),de.set("extra:"+ot,We),_e.add(We)}ft.set(Z.name,We)}}}let we=e.getAsset("body");if(!we)throw new Error("\u7F3A\u5C11\u8EAB\u4F53\u6A21\u578B");let ut=e.getAsset("framingBounds")?.data;if(ut){let de=Z=>Array.isArray(Z)&&Z.length===3&&Z.every(Ue=>Number.isFinite(Ue)&&Math.abs(Ue)<=100);if(ut.schema!=="snowbreak-framing-bounds/1"||ut.coordinateSchema!=="matching-glb-xzy-metres-reflection-v2"||ut.bodySha256!==e.current.resources.find(Z=>Z.role==="body")?.assetId||!de(ut.min)||!de(ut.max)||ut.min.some((Z,Ue)=>Z>=ut.max[Ue])||!Number.isInteger(ut.evaluatedFrames)||ut.evaluatedFrames<1)throw new Error("Invalid framing envelope");if(W=new en(new F(...ut.min),new F(...ut.max)),z=ut,ut.clips){if(!Array.isArray(ut.clips)||ut.clips.length>16)throw new Error("Invalid clip envelopes");for(let Z of ut.clips){if(!/^[a-f0-9]{64}$/.test(Z.sourceSha256)||Ze.has(Z.sourceSha256)||!de(Z.min)||!de(Z.max)||Z.min.some((Ue,rt)=>Ue>=Z.max[rt]))throw new Error("Invalid clip envelope");Ze.set(Z.sourceSha256,new en(new F(...Z.min),new F(...Z.max)))}}}C=(await new is().register(zf).parseAsync(we.bytes.slice().buffer,"")).scene,g.add(C),a(),Le(C),C.traverse(de=>{de.isBone&&Te.add(de)});let gt=e.getAsset("bodyAnimation")?.data;j=gt?.generatorMetadata?.sourceSha256||null,xe(C,gt),Qe(C,gt);let lt=e.getAsset("faceAttachment")?.data;if(lt){if(lt.schema!=="snowbreak-face-attachment/1"||lt.candidateOnly!==!0||lt.originalAssemblyVerified!==!1||lt.boneName!=="Bip001-Head"||lt.socketName!=="socket_face01")throw new Error("Invalid face attachment candidate");let de=C.getObjectByName(lt.boneName),Z=lt.relativeLocationCm;if(!de?.isBone||!Z||![Z.X,Z.Y,Z.Z].every(ot=>Number.isFinite(ot)&&Math.abs(ot)<100))throw new Error("Invalid socket parent or position");let Ue=e.getAsset("face");if(!Ue)throw new Error("Missing face geometry");U=(await new is().register(zf).parseAsync(Ue.bytes.slice().buffer,"")).scene,a(),Le(U),xe(U,e.getAsset("faceAnimation")?.data);let rt=e.getAsset("faceAnimation")?.data;if(!rt||!gt||rt.frames!==gt.frames||rt.fps!==gt.fps)throw new Error("Face/body sample timing mismatch");Qe(U,rt);let Fe=new Jt;if(Fe.position.set(Z.X*.01,Z.Z*.01,Z.Y*.01),Fe.quaternion.fromArray(_g(lt.relativeRotationDegrees)),de.add(Fe),Fe.add(U),lt.defaultVisible!==void 0&&typeof lt.defaultVisible!="boolean")throw new Error("Invalid face visibility");U.visible=lt.defaultVisible===!0}I=await wg(e,p,Le),a(),h.localClippingEnabled=!!I.hasCutaway;let zt=Ag(e.getAsset("morphCurves")?.data,e,U||C);C.traverse(de=>{de.isSkinnedMesh&&!ce.includes(de.skeleton)&&ce.push(de.skeleton),de.isSkinnedMesh&&(de.frustumCulled=!1)});let qt=gt?(gt.frames-1)/gt.fps:0,Qn=new Ye,di=new Ye,vn=0,ei="D\u5F85\u673A",Si=!1,Rn="sample",Xi=[],It=e.getAsset("stateTransition")?.data;if(It){let de=It.schema==="snowbreak-state-preview/1"&&It.show==="Sc01_Hand_A_D"&&It.fromState==="A"&&It.toState==="D",Z=It.schema==="snowbreak-standby-preview/1"&&It.characterId===e.current.characterId&&Number.isInteger(It.standbyConfigId)&&It.standbyConfigId>0&&Number.isInteger(It.sourceSkinId)&&/^[a-f0-9]{64}$/.test(It.sourceTableSha256)&&typeof It.label=="string"&&It.label.length<=40&&typeof It.startAsStandby=="boolean",Ue=It.schema==="snowbreak-standby-preview/2"&&It.stance==="standing"&&It.characterId===e.current.characterId&&It.sourceBodySha256===e.getAsset("standbyBody")?.data.generatorMetadata?.sourceSha256&&It.startAsStandby===!0;if(!de&&!Z&&!Ue||It.nativeInitializationVerified!==!1)throw new Error("Invalid destination state preview");(Z||Ue)&&(ei=It.label,Si=It.startAsStandby);let rt=e.getAsset("standbyBody")?.data,Fe=U?e.getAsset("standbyFace")?.data:null;if(!rt||U&&(!Fe||rt.frames!==Fe.frames||rt.fps!==Fe.fps))throw new Error("Standby clip timing mismatch");let ot=new Map(rt.tracks.map(We=>[We.bone,We])),Et=Fe?new Map(Fe.tracks.map(We=>[We.bone,We])):new Map;Xi=V.map(We=>{let jt=We.clip===gt?rt:Fe,rn=(We.clip===gt?ot:Et).get(We.bone.name);if(!rn||rn.keys.length!==jt.frames||rn.keys.some(Kt=>Kt.length!==10||!Kt.every(Number.isFinite)||Math.abs(Kt.slice(3,7).reduce((Wt,bn)=>Wt+bn*bn,0)-1)>.05))throw new Error("Invalid standby bone");return{bone:We.bone,track:Te.has(We.bone)?lf(rn):rn,clip:jt}}),vn=(rt.frames-1)/rt.fps}let Lr=V,qi=qt,os="default",Yi=null,ti=new Map([["default",{bindings:V,duration:qt,label:"\u539F\u59CB\u52A8\u753B\u6837\u672C"}]]),gn=e.getAsset("sampleCatalog")?.data;if(gn){if(!["snowbreak-sample-catalog/1","snowbreak-sample-catalog/2"].includes(gn.schema)||gn.characterId!==e.current.characterId||gn.originalInteractionVerified!==!1||!Array.isArray(gn.samples)||!gn.samples.length||gn.samples.length>24||!/^[a-f0-9]{64}$/.test(gn.sourceTableSha256))throw new Error("Invalid sample catalog");ti.clear();for(let Z of gn.samples){if(typeof Z.id!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(Z.id)||ti.has(Z.id)||typeof Z.label!="string"||Z.label.length>64||gn.schema.endsWith("/1")&&(!Number.isInteger(Z.sourceShowElementId)||Z.sourceShowElementId<1))throw new Error("Invalid sample identity");let Ue=e.getAsset(Z.bodyRole),rt=Z.faceRole?e.getAsset(Z.faceRole):null;if(Ue?.kind!=="animation"||U&&(rt?.kind!=="animation"||(Ue.data.frames!==rt.data.frames||Ue.data.fps!==rt.data.fps)&&!(Z.independentFaceTiming===!0&&Number.isInteger(Z.sourceShowElementId)&&Z.sourceShowElementId>0)))throw new Error("Sample body/face mismatch");if(gn.schema.endsWith("/2")&&Z.sourceBodySha256!==(Ue.data.generatorMetadata?.sourceSha256||e.current.resources.find(ot=>ot.role===Z.bodyRole)?.assetId))throw new Error("Sample source mismatch");let Fe=V;if((Z.bodyRole!=="bodyAnimation"||U&&Z.faceRole!=="faceAnimation")&&(Fe=[],Qe(C,Ue.data,Fe,Z.overlay==="upper-body"),U)){if(!rt)throw new Error("Sample requires face");Qe(U,rt.data,Fe)}if(Z.persistentState===!0&&e.current.characterId==="Fenny")for(let ot=0;ot<Fe.length;ot++)Te.has(Fe[ot].bone)&&(Fe[ot]={...Fe[ot],track:ag(Fe[ot].track)});if(Z.persistentState!==void 0&&typeof Z.persistentState!="boolean")throw new Error("Invalid persistent scene flag");if(Z.endPolicy!==void 0&&!["hold","loop"].includes(Z.endPolicy))throw new Error("Invalid scene end policy");ti.set(Z.id,{id:Z.id,bindings:Fe,duration:Math.max((Ue.data.frames-1)/Ue.data.fps,rt?(rt.data.frames-1)/rt.data.fps:0),overlay:Z.overlay==="upper-body",label:Z.label,sourceShowElementId:Z.sourceShowElementId,sceneFraming:Z.sceneFraming===!0,sourceSha256:Ue.data.generatorMetadata?.sourceSha256,sceneOf:Z.sceneOf,persistentState:Z.persistentState===!0,endPolicy:Z.endPolicy,afterScene:Z.afterScene})}let de=ti.get(gn.defaultId);if(!de||de.bindings!==V)throw new Error("Default sample must reference primary clip");os=gn.defaultId;for(let Z of ti.values()){if(Z.sceneOf!==void 0&&(typeof Z.sceneOf!="string"||!ti.has(Z.sceneOf)))throw new Error("Missing reaction scene");if(Z.afterScene!==void 0&&(typeof Z.afterScene!="string"||!ti.get(Z.afterScene)?.persistentState))throw new Error("Invalid reaction destination scene")}}let jc=Eg(gn);p.updateMatrixWorld(!0);let R=C.getObjectByName("Bip001-Pelvis")||C.getObjectByName("Bip001");if(R){let de=R.getWorldQuaternion(new Ye),Z=[new F(1,0,0),new F(0,1,0),new F(0,0,1)].sort((rt,Fe)=>{let ot=rt.clone().applyQuaternion(de),Et=Fe.clone().applyQuaternion(de);return Math.hypot(Et.x,Et.z)-Math.hypot(ot.x,ot.z)})[0],Ue=Z.clone().applyQuaternion(de);Xe={bone:R,axis:Z,heading:Math.atan2(Ue.x,Ue.z)}}D=Sg(C,f,_);let X=sg(C,de=>{Ae=de,je()},()=>Se.yaw+st.yaw),le=Mg(C,_,i,I.root);B=ng(C,_,i,le,e.getAsset("sceneInteractions")?.data,I.contactSurface,e.current.characterId),P=rg(C,_,i);let Q=ug(C,p,{isArActive:()=>Be}),te=()=>Q.restore(),De=()=>Q.apply(),Ve=de=>Q.setMode(de),Ge=!1,qe=()=>{let de=Q.state();return{active:Be,roomHidden:N,shadowCatcher:me.visible,groundOffsetY:pe,proportionMode:de.mode,chibiBlend:de.blend}},Yt=()=>{if(K||A.isEffectivePaused())return A.sync();b.begin()&&wt()};A=jd({initialPaused:i.dataset.snowbreakPaused==="true",isDisposed:()=>K,onStart:()=>{b.resetClock(),h.setAnimationLoop(Yt)},onStop:()=>{b.resetClock(),h.setAnimationLoop(null)},onPauseTransition:()=>{S.rebase(y)}}),O=Jd(A),yt(),await h.compileAsync(f,_),a(),addEventListener("resize",yt),A.sync();let He=()=>{let de=[];return C.traverse(Z=>{Z.isMesh&&de.push({name:Z.userData.snowbreakMaterialName,textured:!!Z.userData.previewMap,normalMapped:!!Z.material.normalMap,diffuseSize:Z.material.map?[Z.material.map.image.width,Z.material.map.image.height]:null,normalSize:Z.material.normalMap?[Z.material.normalMap.image.width,Z.material.normalMap.image.height]:null,anisotropy:Z.material.map?.anisotropy||0,profile:Z.material.userData.profile,alphaTest:Z.material.alphaTest})}),de},xn=de=>C.traverse(Z=>{Z.isMesh&&(Z.material.map=de?Z.userData.previewMap:null,Z.material.color.set(Z.material.map?16777215:13289411),Z.material.needsUpdate=!0)}),St=()=>({available:!!U,visible:!!U?.visible,originalAssemblyVerified:!1}),On=de=>(U&&(U.visible=!!de,yt()),St()),ni=(de,Z,Ue)=>{if(K)throw new Error("Renderer disposed");D.hideForCapture(()=>{d.render(f,_),de.drawImage(i,0,0,Z,Ue)})},wi=of(C),mr=of(C,{side:"left"}),Tt=de=>{try{return hg(C,_,e.getAsset("learnedMotions")?.data,It?.stance,de)}catch{return{available:()=>[],apply(){},snapshot:()=>({available:!1})}}},Bt=Tt(n),Ti=()=>{$e()};return{setPaused:Lt,pauseLoop:Nt,kickLoop:cn,setARMode:pt,setARFrame:_t,arState:qe,setProportionMode:Ve,proportionState:()=>Q.state(),textureBudgetState:()=>T?.snapshot(),attachmentState:Ot,performanceState:x,setRenderBudget:M,releaseCache:E,setUniversalMotions:Ei,projectedBone:de=>{let Z=C.getObjectByName(de)?.getWorldPosition(new F).project(_),Ue=i.getBoundingClientRect();return Z?[Ue.left+(Z.x+1)*Ue.width/2,Ue.top+(1-Z.y)*Ue.height/2]:null},modelDragScale:()=>{let de=C.getObjectByName("Bip001-Pelvis")||C.getObjectByName("Bone_pelvis")||C.getObjectByName("Bone_root")||C,Z=Math.max(.05,de.getWorldPosition(new F).sub(_.position).dot(_.getWorldDirection(new F))),Ue=2*Z*Math.tan(be.degToRad(_.fov/2))/_.zoom;return{x:Ue*_.aspect/Se.stretchX,y:Ue/Se.stretchY}},furnitureContacts:de=>Object.fromEntries(de.map(Z=>{let Ue=C.getObjectByName(Z);return[Z,Ue?I.contactSurface?.(Ue.getWorldPosition(new F)):null]})),setModelFrame:q,modelFrameState:()=>({...st}),placementState:()=>({model:g.matrixWorld.toArray(),room:I.root?.matrixWorld.toArray(),camera:_.matrixWorld.toArray()}),embodiment:X,sceneInteractions:B,sensesState:P.snapshot,setGaze:P.gaze,senseTouch:P.touch,resetSenses:P.reset,postureState:()=>Object.fromEntries(["Bip001-Pelvis","Bip001-Head","Bip001-L-Thigh","Bip001-L-Calf","Bip001-L-Foot","Bip001-R-Thigh","Bip001-R-Calf","Bip001-R-Foot"].map(de=>[de,C.getObjectByName(de)?.getWorldPosition(new F).toArray()])),presentationDefault:e.getAsset("presentationDefault")?.data,lightingState:m.snapshot,setLighting:m.set,boneWorldPoints:de=>Object.fromEntries(de.slice(0,32).map(Z=>[Z,C.getObjectByName(Z)?.getWorldPosition(new F).toArray()])),bonePoseState:()=>{let de=[];return C.traverse(Z=>{Z.isBone&&de.push({name:Z.name,position:Z.position.toArray(),quaternion:Z.quaternion.toArray(),scale:Z.scale.toArray()})}),de},cameraState:()=>({position:_.position.toArray(),projection:_.projectionMatrix.toArray()}),learnedOptions:()=>Bt.available(),applyLearnedMotion:(...de)=>Bt.apply(...de),learnedDiagnostics:()=>Bt.snapshot(),presentationDiagnostics:()=>({resizeCount:se,fitCount:fe}),touchBindings:()=>jc.map(de=>({...de,gestures:[...de.gestures]})),setRoomVisible:I.setRoomVisible,setSceneCutaway:I.setCutaway,sceneState:I.snapshot,setSceneVisible:I.setVisible,morphState:zt.snapshot,framingEnvelopeState:()=>({precomputed:!!W,evaluatedFrames:z?.evaluatedFrames||0,perClip:Ze.size,activeSource:j}),resourceState:()=>({sourceTextures:_e.size,drawCalls:h.info.render.calls,triangles:h.info.render.triangles,geometries:h.info.memory.geometries,textures:h.info.memory.textures}),setSurfaceLabels:D.set,surfaceOverlayState:D.snapshot,armPreview:wi,leftArmPreview:mr,dispose:Ti,pickSurface:le,drawSnapshot:ni,faceViewer:Ie,setFrame:Ce,frameState:()=>({...Se}),displayOnly:!0,originalShaderVerified:!1,originalInteractionVerified:!1,materialState:He,setTexturePreview:xn,faceCandidateState:St,showFaceCandidate:On,selectSample:Kc,sampleOptions:()=>[...ti].map(([de,Z])=>({id:de,label:Z.label,duration:Z.duration,sourceShowElementId:Z.sourceShowElementId,persistentState:Z.persistentState,endPolicy:Z.endPolicy,afterScene:Z.afterScene})),get duration(){return qi},seek:Nr,standbyDuration:vn,standbyLabel:ei,startAsStandby:Si,seekStandby:de=>{L&&(L=null,yt());let Z=I.setAnchor?.(gn?.defaultId);Z!=null&&(c=-Math.PI/2+be.degToRad(Z),Ee=0,je()),vn>0&&Nr(de%vn,Xi,vn)},setFrameHandler:de=>ae=de,sampleState:()=>({lastSkeletonUpdates:J,sampleId:os,time:oe,poseMode:Rn,standbyDuration:vn,nativeInitializationVerified:!1,viewYaw:p.rotation.y,autoYaw:Ee,bodyBones:V.filter(de=>de.clip===gt).length,faceBones:V.filter(de=>de.clip!==gt).length,hand:C.getObjectByName("Bip001-R-Hand")?.getWorldPosition(new F).toArray()})}}catch(ze){throw $e(),ze}}var VM="action-plan/1",GM=["nod","shake","tilt","look_at","wave","hug","stretch","hands_on_hips","pet_head","lean_in","lean_back","laugh","shy","close_eyes","smile","think","raise_hand"],WM={wave:"wave",hug:"hug",stretch:"stretch",hands_on_hips:"hips"},XM={pet_head:["headpat","pethead","pathead","petting","strokehead"],hug:["hug","embrace"],wave:["wave","handwave","bye"],stretch:["stretch"],hands_on_hips:["handsonhips","hips"],nod:["nod"],shake:["shake","deny"],laugh:["laugh","giggle"],shy:["shy","blush","embarrass"],smile:["smile","grin"],tilt:["tilt","headtilt"],close_eyes:["closeeyes","eyesclose","blink"],think:["think","ponder"],look_at:["lookat","gaze"],lean_in:["leanin"],lean_back:["leanback"]},qM=/^(tap|touch|special|idle|wait|loop)(body|head|special|face|hair|hand|arm|chest|leg|foot)?\d*$/i,YM={nod:{headY:[[0,0],[.28,-7],[.62,4],[1,0]],eyeSmile:[[0,0],[.5,.25],[1,0]]},shake:{headX:[[0,0],[.2,6],[.45,-6],[.7,4],[1,0]]},tilt:{headZ:[[0,0],[.4,9],[.8,7],[1,0]],browY:[[0,0],[.4,.2],[1,0]]},pet_head:{headY:[[0,0],[.15,-8],[.8,-6],[1,0]],headZ:[[0,0],[.2,5],[.8,4],[1,0]],bodyX:[[0,0],[.2,2.5],[.8,2],[1,0]],cheek:[[0,0],[.2,.65],[1,0]],eyeSmile:[[0,0],[.25,.5],[.9,.45],[1,0]]},hug:{bodyX:[[0,0],[.3,4],[.8,3],[1,0]],eyeSmile:[[0,0],[.4,.5],[1,0]]},wave:{headZ:[[0,0],[.3,-6],[.7,-5],[1,0]],eyeSmile:[[0,0],[.3,.4],[1,0]]},lean_in:{bodyX:[[0,0],[.4,5],[1,0]],headY:[[0,0],[.4,-3],[1,0]]},lean_back:{bodyX:[[0,0],[.4,-5],[1,0]],headY:[[0,0],[.4,4],[1,0]]},laugh:{eyeSmile:[[0,0],[.3,.85],[1,0]],headY:[[0,0],[.25,-4],[.7,3],[1,0]]},shy:{headZ:[[0,0],[.3,-8],[1,0]],cheek:[[0,0],[.3,1],[1,0]]},smile:{eyeSmile:[[0,0],[.2,.9],[1,0]],mouthForm:[[0,0],[.2,.8],[1,0]]},think:{headY:[[0,0],[.4,4],[1,0]],headZ:[[0,0],[.5,8],[1,0]]},look_at:{gazeX:[[0,0],[.4,.6],[1,0]],gazeY:[[0,0],[.4,-.3],[1,0]]}},ZM={nod:900,shake:1e3,tilt:1400,pet_head:1800,hug:2200,wave:2e3,stretch:2200,hands_on_hips:1600,laugh:1500,shy:1600,smile:2e3,close_eyes:3e3,think:2e3,look_at:1200,lean_in:1200,lean_back:1200},Cg={shy:["shy","embarrass","blush","hot"],happy:["happy","smile","joy","fun"],warm:["smile","gentle","warm","normal"],sad:["sad","down","cry"],angry:["angry","mad","anger"],surprised:["surprise","shock"]},Hc=(i,e,t)=>Math.max(e,Math.min(t,i));function jM(i){let e=2166136261;for(let t=0;t<i.length;t++)e^=i.charCodeAt(t),e=Math.imul(e,16777619)>>>0;return e.toString(36)}function KM(i){let e=Object.keys(i.channels||{}).sort().map(r=>r+"="+i.channels[r]).join("|"),t=(i.motions||[]).map(r=>r.group+"#"+r.index).sort().join("|"),n=(i.expressions||[]).map(r=>r.name).sort().join("|");return e+"||"+t+"||"+n+"||"+JSON.stringify(i.localActions||{})}function $M(i){return[i.type,i.target,i.intensity,i.duration,i.priority,i.blend,i.emotion&&i.emotion.name,i.emotion&&i.emotion.intensity,i.speech&&i.speech.text,...i.type==="surface_reaction"?[i.source,i.withOriginalVoice]:[]].join("~")}function Hf(i){let e=i&&typeof i=="object"?i:{},t=String(e.type||e.name||"").trim().toLowerCase(),n=String(e.target||"").trim().toLowerCase();return(t==="raise_left_hand"||t==="raise_right_hand")&&(n=t==="raise_left_hand"?"left":"right",t="raise_hand"),{type:t,target:n,intensity:Hc(Number.isFinite(e.intensity)?e.intensity:.7,0,1),duration:Number.isFinite(e.duration)&&e.duration>0?e.duration:0,priority:Number.isFinite(e.priority)?e.priority:50,blend:e.blend==="queue"||e.blend==="additive"?e.blend:"replace",emotion:e.emotion&&typeof e.emotion=="object"?e.emotion:null,speech:e.speech&&typeof e.speech=="object"?e.speech:null,source:String(e.source||"ai"),...typeof e.withOriginalVoice=="boolean"?{withOriginalVoice:e.withOriginalVoice}:{}}}var Lg=i=>!!i&&qM.test(i);function JM(i,e){let t=Array.isArray(e&&e.motions)?e.motions:[],n=t.find(s=>s&&s.semantic&&s.semantic!=="unknown"&&s.semantic===i.type);if(n)return{motion:n,tier:"confirmed",matchedBy:"semantic",confidence:.95};let r=XM[i.type]||[];for(let s of r){let a=t.find(o=>!o||!o.nameHint||Lg(o.nameHint)?!1:o.nameHint===s||o.nameHint.includes(s));if(a)return{motion:a,tier:"inferred",matchedBy:"name-hint:"+s,confidence:.75}}return null}function Ig(i,e,t){let n=Array.isArray(e&&e.motions)?e.motions:[],r=[];for(let s of n){if(!s||t&&s.group===t.group&&s.index===t.index||s.idle)continue;let a=Lg(s.nameHint),o=s.nameHint?a?"generic-group":"unconfirmed-name":"unnamed-group";if(r.push({group:s.group,index:s.index,nameHint:s.nameHint||"",reason:o,requiresConfirmation:!0}),r.length>=8)break}return r}function Pg(i,e){let t=Array.isArray(e&&e.expressions)?e.expressions:[];if(!t.length)return null;let n=i.emotion&&i.emotion.name?[String(i.emotion.name).toLowerCase()]:[],r=[];for(let s of n)for(let a of Cg[s]||[])r.push(a);for(let s of Cg[i.type]||[])r.push(s);for(let s of r){let a=t.find(o=>{let c=String(o.name||"").toLowerCase(),l=Array.isArray(o.tags)?o.tags:[];return c.includes(s)||l.includes(s)});if(a)return a}return null}function QM(i,e){let t=e&&e.channels||{},n=YM[i.type];if(!n)return[];let r=[];for(let s of Object.keys(n)){let a=t[s];a&&r.push({ch:s,id:a,blend:"add",weight:1,curve:n[s].map(([o,c])=>[o,+(c*i.intensity).toFixed(4)])})}return r}function eS(i,e){let t=i&&i.channels||{},n=i&&i.channelMeta||{},r=.35+.35*Hc(Number.isFinite(e)?e:.7,0,1),s=[];for(let a of["eyeL","eyeR"]){let o=t[a];if(!o)continue;let c=n[a]||null,l=c&&Number.isFinite(c.default)?c.default:1,u=c&&Number.isFinite(c.min)?c.min:0,h=Hc(u+(l-u)*r,Math.min(l,u),Math.max(l,u));s.push({ch:a,id:o,blend:"set",weight:1,from:l,to:h,curve:[[0,l],[.18,h],[.75,h],[1,l]]})}return s}function tS(i){let e=i&&i.channels||{},t=i&&i.channelMeta||{},n=[];for(let r of["eyeL","eyeR"]){let s=e[r];if(!s)continue;let a=t[r]||null,o=a&&Number.isFinite(a.default)?a.default:1,c=a&&Number.isFinite(a.min)?a.min:0,l=c<o?c:o;n.push({ch:r,id:s,blend:"set",weight:1,from:o,to:l,curve:[[0,o],[.12,l],[.88,l],[1,o]]})}return n}function vo(i,e,t={}){let n=Hf(i),r=[],s=[],a=e&&typeof e=="object"?e:null,o={schema:VM,action:n,planId:"",tracks:[],owns:[],candidates:[],semanticStatus:"none",duration:n.duration||ZM[n.type]||1600,fadeIn:150,fadeOut:200,confidence:0,stopped:!1,warnings:r,degraded:s};if(o.planId=typeof t.planId=="string"&&t.planId?t.planId:"plan-"+(n.type||"none")+"-"+jM($M(n)+"||"+(a?KM(a):"")),!n.type)return r.push("\u52A8\u4F5C\u7C7B\u578B\u4E3A\u7A7A"),o.stopped=!0,o;if(!GM.includes(n.type)&&n.type!=="surface_reaction")return r.push('\u672A\u77E5\u8BED\u4E49\u52A8\u4F5C "'+n.type+'"'),o.stopped=!0,o;if(!a||a.ok===!1)return r.push("\u80FD\u529B\u63CF\u8FF0\u4E0D\u53EF\u7528\uFF0C\u964D\u7EA7\u4E3A\u7EAF\u8BED\u97F3"),s.push("speech-only"),n.speech&&o.tracks.push({ch:"speech",text:n.speech.text||"",startAt:0}),o;if(o.candidates=Ig(n,a,null),n.type==="surface_reaction"){let l=a.localActions?.surface_reaction,u=l?.bindings?.[n.target];return a.kind!=="snowbreak"||l?.enabled!==!0||n.source!=="confirmed-surface-touch"||u?.nativeTriggerVerified!==!1||typeof u.sampleId!="string"||!Number.isFinite(u.animationDuration)||u.animationDuration<=0||u.animationDuration>6e4||!Number.isFinite(u.voiceDuration)||u.voiceDuration<0||u.voiceDuration>6e4?(o.stopped=!0,r.push("\u7F3A\u5C11\u672C\u5730\u786E\u8BA4\u7684\u8868\u9762\u53CD\u5E94\u80FD\u529B\u6216\u89E6\u78B0\u6765\u6E90"),o):(o.duration=n.withOriginalVoice===!1?u.animationDuration:Math.max(u.animationDuration,u.voiceDuration),o.fadeIn=0,o.fadeOut=0,o.semanticStatus="local-confirmed-surface",o.confidence=1,o.localReaction={sampleId:u.sampleId,nativeTriggerVerified:!1},o.owns=n.withOriginalVoice===!1?["motion"]:["motion","speech"],o.tracks=[{ch:"motion",group:"surface-reaction",index:0}],o)}if(n.type==="raise_hand"){let l=a.localActions?.raise_hand;return a.kind!=="snowbreak"||l?.enabled!==!0||l.experimental!==!0||!["left","right"].includes(n.target)||!Array.isArray(l.sides)||!l.sides.includes(n.target)?(o.stopped=!0,r.push("\u672C\u5730\u4E3E\u624B\u672A\u542F\u7528\u3001\u4FA7\u522B\u4E0D\u660E\u786E\u6216\u539F\u9AA8\u9ABC\u94FE\u7F3A\u5931"),o):(o.duration=3600,o.fadeIn=0,o.fadeOut=0,o.semanticStatus="experimental",o.confidence=.6,o.owns=["motion",n.target==="left"?"armL":"armR"],o.tracks.push({ch:"pose",name:"snowbreak-raise-hand",side:n.target}),o)}if(n.type==="close_eyes"){let l=tS(a);if(l.length)return s.push("param-set"),o.confidence=.6,o.tracks.push(...l),o.owns=l.map(u=>u.ch),n.speech&&n.speech.text&&o.tracks.push({ch:"speech",text:n.speech.text,startAt:n.speech.startAt||0}),o;r.push("\u6A21\u578B\u6CA1\u6709 eyeL/eyeR \u901A\u9053\uFF0Cclose_eyes \u65E0\u6CD5\u6267\u884C")}let c=JM(n,a);if(c){o.semanticStatus=c.tier,o.confidence=c.confidence,s.push("motion");let l=["motion"],u=a.parameterUsage&&a.parameterUsage.byGroup,h=u&&u[c.motion.group]&&u[c.motion.group][c.motion.index];Array.isArray(h)&&l.push(...h),o.tracks.push({ch:"motion",group:c.motion.group,index:c.motion.index,weight:1,fadeIn:o.fadeIn,fadeOut:o.fadeOut,matchedBy:c.matchedBy,semanticTier:c.tier}),o.owns=Array.from(new Set(l)),o.candidates=Ig(n,a,c.motion)}else{let l=WM[n.type],u=a.poses||{};if(!!l&&(u[l]===!0||Array.isArray(u)&&u.includes(l)))s.push("pose"),o.confidence=.6,o.tracks.push({ch:"pose",name:l,weight:1,fadeIn:200,fadeOut:260}),o.owns=["pose","armL","armR"];else{let f=QM(n,a);if(f.length){if(s.push("param-track"),o.confidence=.45,n.type==="pet_head"){let p=eS(a,n.intensity);p.length&&o.tracks.push(...p)}o.tracks.push(...f),o.owns=o.tracks.filter(p=>p.id).map(p=>p.ch)}else{let p=Pg(n,a);p?(s.push("expression"),o.confidence=.3,o.tracks.push({ch:"expression",name:p.name,index:p.index,weight:n.intensity,hold:o.duration}),o.owns=["expression"]):(s.push("speech-only"),o.confidence=.1)}}}if(n.emotion&&n.emotion.name&&!o.tracks.some(l=>l.ch==="expression")){let l=Pg(n,a);l&&(o.tracks.push({ch:"expression",name:l.name,index:l.index,weight:Hc(Number(n.emotion.intensity)||.6,0,1),hold:Number(n.emotion.holdMs)||2200,blend:"additive"}),o.owns.includes("expression")||o.owns.push("expression"))}return n.speech&&n.speech.text&&o.tracks.push({ch:"speech",text:n.speech.text,startAt:n.speech.startAt||0}),o.tracks.length||r.push("\u8BE5\u80FD\u529B\u4E0B\u6CA1\u6709\u4EFB\u4F55\u53EF\u7528\u8868\u73B0\uFF08\u53EA\u5269\u6587\u672C\uFF09"),o.candidates.length&&r.push("\u5B58\u5728 "+o.candidates.length+" \u4E2A\u672A\u786E\u8BA4\u8BED\u4E49\u7684\u52A8\u4F5C\u7EC4\uFF0C\u672A\u81EA\u52A8\u6267\u884C"),o}var Vc=(i,e,t)=>Math.max(e,Math.min(t,i));function nS(i){return i*i*(3-2*i)}function iS(i,e){if(!Array.isArray(i)||!i.length)return 0;if(e<=i[0][0])return i[0][1];for(let t=1;t<i.length;t++){let[n,r]=i[t];if(e<=n){let[s,a]=i[t-1],o=n===s?0:(e-s)/(n-s);return a+(r-a)*nS(Vc(o,0,1))}}return i[i.length-1][1]}function Ng(i={}){let e=typeof i.now=="function"?i.now:()=>typeof performance<"u"?performance.now():Date.now(),t=i.handlers||{},n=Number.isFinite(i.maxQueue)?i.maxQueue:2,r=[],s=[],a=[],o={t:0,channels:{},actions:[],finished:[]};function c(v,y,S){a.push({at:e(),kind:v,planId:y.planId,type:y.action.type,...S||{}}),a.length>40&&a.shift()}function l(v,y,...S){if(typeof y=="function")try{y(...S)}catch{}}function u(v,y){let S={plan:v,t0:y,done:!1};r.push(S),c("start",v);for(let M of v.tracks)M.ch==="motion"?l("motion",t.onMotion,M.group,M.index,v):M.ch==="pose"?l("pose",t.onPose,M.name,v):M.ch==="expression"?l("expression",t.onExpression,M,v):M.ch==="speech"&&l("speech",t.onSpeech,M.text,v);return S}function h(v,y,S){if(v.done)return;v.done=!0;let M=r.indexOf(v);M>=0&&r.splice(M,1),c("end",v.plan,{reason:S}),l("end",t.onEnd,v.plan,S)}function f(v,y,S){let M=e(),E=S||vo(v,y);if(!E||E.stopped||!E.tracks.length)return{accepted:!1,reason:"no-usable-plan",planId:E&&E.planId};let x=Number.isFinite(E.action.priority)?E.action.priority:50,T=r[0];if(T){let A=Number.isFinite(T.plan.action.priority)?T.plan.action.priority:50;if(x<A)return s.length>=n&&s.shift(),s.push({plan:E,at:M}),c("queued",E,{behind:T.plan.planId}),{accepted:!0,queued:!0,planId:E.planId};h(T,M,"preempted")}return u(E,M),{accepted:!0,queued:!1,planId:E.planId,plan:E}}function p(v,y){let S=Math.max(1,v.duration),M=Math.max(0,Math.min(v.fadeIn||0,S*.5)),E=Math.max(0,Math.min(v.fadeOut||0,S*.5)),x=y*S,T=S-E,A=1;return M>0&&x<M&&(A=x/M),E>0&&x>T&&(A=Math.min(A,(S-x)/E)),Vc(A,0,1)}function g(v,y,S,M){for(let E of y.tracks){if(!E.curve||!E.id)continue;let T=iS(E.curve,S)*(E.weight===void 0?1:E.weight)*M,A=v[E.id];E.blend==="set"?(!A||M>=A.weight)&&(v[E.id]={id:E.id,value:T,blend:"set",weight:M,ch:E.ch}):A&&A.blend==="set"?A.value+=T:v[E.id]={id:E.id,value:(A?A.value:0)+T,blend:"add",weight:Math.max(A?A.weight:0,M),ch:E.ch}}}function _(v){let y=e(),S={t:y,channels:{},actions:[],finished:[]};for(let M of r.slice()){let E=Vc((y-M.t0)/Math.max(1,M.plan.duration),0,1),x=p(M.plan,E);x>0&&g(S.channels,M.plan,E,x),S.actions.push({planId:M.plan.planId,type:M.plan.action.type,progress:E,weight:x}),E>=1&&(S.finished.push(M.plan.planId),h(M,y,"done"))}if(!r.length&&s.length){let M=s.shift();u(M.plan,y),c("dequeued",M.plan)}return o=S,S}function m(v,y){let S=r.find(M=>M.plan.planId===v);return S?(h(S,e(),y||"interrupt"),!0):!1}function d(v){for(let y of r.slice())h(y,e(),v||"clear");s.length=0}function b(){return{active:r.map(v=>({planId:v.plan.planId,type:v.plan.action.type,progress:Vc((e()-v.t0)/Math.max(1,v.plan.duration),0,1)})),queue:s.map(v=>({planId:v.plan.planId,type:v.plan.action.type})),lastFrame:{channels:Object.keys(o.channels).length,actions:o.actions.length},log:a.slice(-10)}}return{dispatch:f,tick:_,interrupt:m,clear:d,snapshot:b,get frame(){return o},get activeCount(){return r.length},get queuedCount(){return s.length}}}var rS={invite_pet:"pet_head",pet:"pet_head",hips:"hands_on_hips",look_media:"look_at",close_eyes:"close_eyes",smile:"smile",nod:"nod",shake:"shake",tilt:"tilt",hug:"hug",wave:"wave",stretch:"stretch",laugh:"laugh",shy:"shy",think:"think",lean_in:"lean_in",lean_back:"lean_back"};function Vf(i,e={}){let t=rS[i]||i;return Hf({type:t,...e})}function Dg(i,{now:e=()=>performance.now(),audio:t=null,audioForSample:n=null,beforeVoice:r=()=>{},onVoiceBusy:s=()=>{},onReactionEvent:a=()=>{}}={}){if(!Number.isFinite(i.duration)||i.duration<=0)throw new Error("Sample clip unavailable");let o=null,c=null,l=null,u=0,h="stopped",f=0,p=!1,g=!1,_=null,m=null,d=null,b=i.touchBindings?.()||[],v=()=>t?Math.max(i.duration,t.duration):i.duration;if(!Number.isFinite(v())||v()<=0)throw new Error("Audio metadata unavailable");let y=()=>p?t.ended?t.duration>=i.duration?v()*1e3:(_||(_={at:e(),time:t.duration*1e3}),Math.min(v()*1e3,_.time+Math.max(0,e()-_.at))):t.currentTime*1e3:e(),S={schema:"character-capability/1",ok:!0,kind:"snowbreak",channels:{},motions:[],expressions:[],localActions:{raise_hand:{enabled:!1,experimental:!0,sides:["left","right"].filter(V=>(V==="left"?i.leftArmPreview:i.armPreview)?.snapshot().available)}}},M=i.sampleOptions?.()||[],E=M.find(V=>V.persistentState)?.id||null;S.localActions.surface_reaction={enabled:b.length>0,bindings:Object.fromEntries(b.map(V=>{let ce=M.find(Y=>Y.id===V.sampleId),k=n?.(V.sampleId);return[V.region,{sampleId:V.sampleId,animationDuration:(ce?.duration||0)*1e3,voiceDuration:(k?.duration||0)*1e3,nativeTriggerVerified:!1}]}))};function x(V,ce,k="",Y=!1){d={schema:"local-surface-reaction/1",id:ce.id,kind:V,sampleId:ce.sampleId,region:ce.touch.region,touch:ce.touch,withOriginalVoice:ce.withVoice,recovered:Y,reason:k,source:"local-confirmed-surface",nativeTriggerVerified:!1};try{a(d)}catch{}}let T=Ng({now:y,handlers:{onMotion:V=>h=V==="local-arm-preview"?"local-arm-preview":V==="standby-D"||V==="standby-local"?"standby-preview":"playing",onPose:(V,ce)=>{if(V!=="snowbreak-raise-hand")return;let k=ce.action.target==="left"?i.leftArmPreview:i.armPreview;try{i.seek(0),k.begin(),o=k,h="local-arm-preview"}catch{k?.restore(),h="arm-failed"}},onEnd:(V,ce)=>{if(f++,V.action.type==="surface_reaction"&&m?.id===V.planId){let k=m;if(m=null,p&&(t.pause(),ce!=="done"&&(t.currentTime=0),p=!1,_=null,s(!1)),ce==="done"){let Y=!1;try{Y=!!C().accepted&&h==="standby-preview"}catch{T.clear("restore-failed"),h="restore-failed"}x(Y?"completed":"failed",k,Y?"local-standby-restored":"local-standby-failed",Y)}else x(ce.startsWith("audio-")?"failed":"cancelled",k,ce);return}if(V.action.type==="snowbreak_standby"&&ce==="done"){C();return}if(V.action.type==="snowbreak_arm_preview"||V.action.type==="raise_hand"){o?.restore(),o=null,h="stopped",i.seek(0),ce==="done"&&i.startAsStandby&&C();return}if(p&&(t.pause(),ce!=="done"&&(t.currentTime=0),p=!1,_=null,s(!1)),ce==="done"&&l){let k=l;l=null,O(k.id,k.time);return}h=ce==="done"?"sample-ended":"stopped",i.seek(ce==="done"?i.duration:0),ce==="done"&&(V.action.type==="snowbreak_standby"||g)&&C()}}});function A(){if(h==="standby-preview"&&U(),T.activeCount)return{accepted:!1,reason:"sample-busy"};let V={type:"snowbreak_sample",source:"manual-preview",priority:80};return T.dispatch(V,S,{schema:"action-plan/1",planId:"snowbreak-sample-"+ ++u,action:V,duration:(p?v():i.duration)*1e3,fadeIn:0,fadeOut:0,tracks:[{ch:"motion",group:"sample-body-face",index:0}]})}function O(V,ce=0){return M.find(k=>k.id===V)?.persistentState&&(E=V),U(),i.selectSample(V),c={id:V,time:ce},h="scene-preview",i.seek(Math.min(ce,i.duration)),{accepted:!0}}async function P(V,{withVoice:ce=!0}={}){let k=c||l;if(!k)return{accepted:!1};U(),i.selectSample(k.id),i.seek(k.time%i.duration),i.selectSample(V),oe(n?.(V));let Y=i.sampleOptions?.().find(_e=>_e.id===V)?.afterScene;return l=Y?{id:Y,time:0}:k,g=!1,ce&&t?j():A()}function B(V){if(c&&h==="scene-preview")return c.time+=Math.max(0,Math.min(100,V))/1e3,i.seek(c.id==="show_03"||i.sampleOptions?.().find(Y=>Y.id===c.id)?.endPolicy==="hold"?Math.min(c.time,i.duration):c.time%i.duration),{actions:[]};let ce=p?y()/1e3:null,k=T.tick(V);if(h==="arm-failed")return U(),h="arm-failed",k;if(k.actions.length){let Y=k.actions[0];if(Y.type==="snowbreak_arm_preview"||Y.type==="raise_hand"){if(h==="local-arm-preview")try{o.apply(Y.progress)}catch{U(),h="arm-failed"}return k}Y.type==="snowbreak_standby"&&h==="standby-preview"?i.seekStandby(Y.progress*i.standbyDuration):h!=="standby-preview"&&i.seek(ce===null?Y.progress*i.duration:Math.min(i.duration,ce))}return k}function C(){if(E)return O(E);if(!(i.standbyDuration>0))return{accepted:!1,reason:"standby-unavailable"};T.clear("standby-switch");let V={type:"snowbreak_standby",source:"manual-preview",priority:10};return i.seekStandby(0),T.dispatch(V,S,{schema:"action-plan/1",planId:"snowbreak-standby-"+ ++u,action:V,duration:i.standbyDuration*1e3,tracks:[{ch:"motion",group:i.startAsStandby?"standby-local":"standby-D",index:0}]})}function U(V="sample-stop"){c=null,l=null,o?.restore(),o=null,f++,T.clear(V),t&&(t.pause(),t.currentTime=0),p=!1,_=null,s(!1),i.startAsStandby?i.seekStandby(0):i.seek(0),h="stopped"}function I(V="right"){if(!["left","right"].includes(V))return{accepted:!1,reason:"invalid-arm-side"};let ce=V==="left"?i.leftArmPreview:i.armPreview;if(!ce?.snapshot().available)return{accepted:!1,reason:"arm-chain-unavailable"};if(h==="standby-preview"&&U(),T.activeCount)return{accepted:!1,reason:"sample-busy"};i.seek(0);try{ce.begin(),o=ce}catch{return ce.restore(),o=null,{accepted:!1,reason:"arm-geometry-unavailable"}}let k={type:"snowbreak_arm_preview",side:V,source:"manual-preview",priority:80};return T.dispatch(k,S,{schema:"action-plan/1",planId:"snowbreak-arm-"+ ++u,action:k,duration:3600,tracks:[{ch:"motion",group:"local-arm-preview",index:0}]})}function D(V){S.localActions.raise_hand.enabled=!!V,!V&&o&&U()}function W(V,ce={}){let k=Vf(V,ce);if(k.type==="surface_reaction")return{accepted:!1,reason:"surface-event-required"};let Y=vo(k,S);if(Y.stopped||!Y.tracks.length)return{accepted:!1,reason:"unsupported-local-action",plan:Y};if(h==="standby-preview"&&U(),T.activeCount)return{accepted:!1,reason:"sample-busy",plan:Y};let _e=T.dispatch(k,S,Y);return h==="arm-failed"?(U(),h="arm-failed",{accepted:!1,reason:"arm-geometry-unavailable",plan:Y}):_e}async function L(V,{withVoice:ce=!0}={}){if(!b.length)return{accepted:!1,handled:!1,reason:"surface-binding-unavailable"};if(T.activeCount&&h!=="standby-preview")return{accepted:!1,handled:!0,reason:"sample-busy"};let k=Tg(V,b);if(!k)return{accepted:!1,handled:!1,reason:"unmapped-confirmed-surface"};if(!Number.isInteger(V.frequency)||V.frequency<1||V.frequency>=4)return{accepted:!1,handled:!0,reason:"touch-frequency"};let Y=n?.(k.sampleId)||null;if(ce&&!Y)return{accepted:!1,handled:!1,reason:"voice-unavailable"};let _e=Vf("surface_reaction",{target:k.region,source:"confirmed-surface-touch",priority:80,withOriginalVoice:!!ce}),Pe=vo(_e,S,{planId:"surface-reaction-"+ ++u});if(Pe.stopped||!Pe.tracks.length)return{accepted:!1,handled:!1,reason:"unsupported-surface-reaction"};U();try{i.selectSample(k.sampleId),oe(Y)}catch{try{C()}catch{}return{accepted:!1,handled:!1,reason:"sample-selection-failed"}}let ge={id:Pe.planId,sampleId:k.sampleId,touch:V,withVoice:!!ce},ke=++f;m=ge,_=null,p=!!ce,ce&&(r(),t.currentTime=0,s(!0));let ft=T.dispatch(_e,S,Pe);if(!ft.accepted)return m=null,p=!1,s(!1),{...ft,handled:!1};if(x("started",ge),!ce)return{...ft,handled:!0};try{return await t.play(),ke!==f?{accepted:!1,handled:!0,reason:"superseded"}:{...ft,handled:!0}}catch{return ke===f&&(U("audio-play-failed"),h="audio-failed"),{accepted:!1,handled:!0,reason:"audio-play-failed"}}}function z(V){if(t&&!n||!i.selectSample)return{accepted:!1,reason:"sample-selection-unavailable"};U();try{let ce=i.selectSample(V);return n&&oe(n(V)),i.startAsStandby&&C(),{accepted:!0,...ce}}catch{return{accepted:!1,reason:"unknown-sample"}}}async function j(){if(!t)return{accepted:!1,reason:"voice-unavailable"};if(h==="standby-preview"&&U(),T.activeCount||p)return{accepted:!1,reason:"sample-busy"};let V=++f;r(),t.currentTime=0,_=null,p=!0,s(!0);let ce=A();try{return await t.play(),V!==f?{accepted:!1,reason:"superseded"}:ce}catch{return V===f&&(U("audio-play-failed"),h="audio-failed"),{accepted:!1,reason:"audio-play-failed"}}}let K=()=>{p&&B(0)},ae=()=>{p&&(U("audio-error"),h="audio-failed")};function oe(V){if(V&&(!Number.isFinite(V.duration)||V.duration<=0))throw new Error("Audio metadata unavailable");t?.removeEventListener("ended",K),t?.removeEventListener("error",ae),t=V||null,_=null,t?.addEventListener("ended",K),t?.addEventListener("error",ae)}return oe(t),{bus:T,capability:S,enterScene:O,playSceneReaction:P,dispatchSurfaceTouch:L,selectSample:z,setLocalActionsEnabled:D,dispatchSemantic:W,playArmPreview:I,playSample:A,playWithVoice:j,tick:B,stop:U,enterStandby:C,setStandbyAfterSample:V=>g=!!V,snapshot:()=>({sceneId:c?.id||l?.id||null,sceneTime:c?.time||0,localReaction:d?{...d,touch:void 0}:null,sampleDuration:i.duration,status:h,active:T.activeCount,voiceMode:p,standbyAfterSample:g,audioTime:t?.currentTime||0,audioDuration:t?.duration||0,audioTail:!!_,originalInteractionVerified:!1})}}async function Ug(i){if(i?.kind!=="audio")throw new Error("Missing original voice");let e=URL.createObjectURL(new Blob([i.bytes],{type:"audio/wav"})),t=new Audio;t.preload="auto";try{if(await new Promise((n,r)=>{let s=setTimeout(()=>{a(),r(new Error("Voice metadata timeout"))},1e4),a=()=>{clearTimeout(s),t.removeEventListener("loadedmetadata",o),t.removeEventListener("error",c)},o=()=>{a(),n()},c=()=>{a(),r(new Error("Voice decode failed"))};t.addEventListener("loadedmetadata",o),t.addEventListener("error",c),t.src=e,t.load()}),!Number.isFinite(t.duration)||t.duration<=0)throw new Error("Invalid voice duration");return{audio:t,dispose(){t.pause(),t.removeAttribute("src"),t.load(),URL.revokeObjectURL(e)}}}catch(n){throw t.removeAttribute("src"),t.load(),URL.revokeObjectURL(e),n}}async function Fg(i){let e=i.getAsset("voiceCatalog")?.data,t=i.getAsset("sampleCatalog")?.data;if(e?.schema==="snowbreak-voice-catalog/2")return sS(i,e,t);if(e?.schema!=="snowbreak-voice-catalog/1"||e.characterId!==i.current.characterId||e.originalSyncVerified!==!1||!Array.isArray(e.samples)||!e.samples.length||e.samples.length>24||!["snowbreak-sample-catalog/1","snowbreak-sample-catalog/2"].includes(t?.schema)||e.defaultId!==t.defaultId||!/^[a-f0-9]{64}$/.test(e.sourceTableSha256)||e.sourceTableSha256!==t.sourceTableSha256)throw new Error("Invalid voice catalog");let n=new Set,r=[];for(let c of e.samples){let l=t.samples.find(h=>h.id===c.id),u=i.getAsset(c.assetRole);if(n.has(c.id)||!l||l.sourceShowElementId!==c.sourceShowElementId||u?.kind!=="audio"||c.language!=="Chinese"||c.originalSyncVerified!==!1||!Number.isInteger(c.eventId)||c.eventId<=0||!Number.isInteger(c.voiceCharacterId)||c.voiceCharacterId<=0||typeof c.voiceId!="string"||c.voiceId.length>64)throw new Error("Voice sample identity mismatch");n.add(c.id),r.push({id:c.id,asset:u})}if(e.events!==void 0){if(!Array.isArray(e.events)||e.events.length>24)throw new Error("Invalid interaction voice events");for(let c of e.events){let l=i.getAsset(c.assetRole);if(n.has(c.id)||l?.kind!=="audio"||!Number.isInteger(c.eventId)||c.eventId<=0||c.language!=="Chinese")throw new Error("Invalid interaction voice");n.add(c.id),r.push({id:c.id,asset:l})}}if(!n.has(e.defaultId))throw new Error("Missing default voice");let s=await Promise.allSettled(r.map(c=>Ug(c.asset))),a=new Map,o=[];for(let c=0;c<s.length;c++){let l=s[c];l.status==="fulfilled"?a.set(r[c].id,l.value):o.push(r[c].id)}return{get audio(){return a.get(e.defaultId)?.audio||null},getAudio:c=>a.get(c)?.audio||null,failures:o,snapshot:()=>({available:[...a.keys()],failures:[...o],originalSyncVerified:!1}),dispose(){for(let c of a.values())c.dispose();a.clear()}}}async function sS(i,e,t){if(e.characterId!==i.current.characterId||e.originalSyncVerified!==!1||!Number.isInteger(e.sourceSkinId)||e.sourceSkinId<=0||!Array.isArray(e.samples)||e.samples.length>64||!["snowbreak-sample-catalog/1","snowbreak-sample-catalog/2"].includes(t?.schema)||e.defaultId!==t.defaultId||!/^[a-f0-9]{64}$/.test(e.sourceTableSha256)||e.sourceTableSha256!==t.sourceTableSha256||!Array.isArray(e.events)||e.events.length>64)throw new Error("Invalid bilingual voice catalog");let n=new Map,r=new Set,s=new Map,a=new Map,o=[];for(let[g,_]of[[e.samples,!0],[e.events,!1]])for(let m of g){let d=t.samples.find(M=>M.id===m.id),b=i.getAsset(m.assetRole),v=i.current.resources.find(M=>M.role===m.assetRole);if(typeof m.id!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(m.id)||b?.kind!=="audio"||!v||!["Chinese","Japanese"].includes(m.language)||m.sourceSkinId!==e.sourceSkinId||m.originalSyncVerified!==!1||!Number.isInteger(m.eventId)||m.eventId<=0||m.eventId>4294967295||typeof m.voiceId!="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(m.voiceId)||!Number.isFinite(m.weight)||m.weight<=0||m.weight>1e6||_&&(!d||d.sourceShowElementId!==void 0&&(!Number.isInteger(m.sourceShowElementId)||m.sourceShowElementId<=0||d.sourceShowElementId!==m.sourceShowElementId)))throw new Error("Bilingual voice identity mismatch");let y=m.language+":"+m.id+":"+m.eventId;if(r.has(y))throw new Error("Duplicate bilingual voice choice");r.add(y);let S=m.language+":"+m.id;n.has(S)||n.set(S,[]),n.get(S).push({hash:v.assetId,weight:m.weight,eventId:m.eventId}),s.set(v.assetId,b)}if(!r.size)throw new Error("Empty bilingual voice catalog");let c=[...s],l=0;await Promise.all(Array.from({length:Math.min(4,c.length)},async()=>{for(;l<c.length;){let[g,_]=c[l++];try{a.set(g,await Ug(_))}catch{o.push(g)}}}));let u="Chinese",h=!1;function f(){for(let g of a.values())g.audio.pause(),g.audio.currentTime=0}function p(g){if(h)return null;let _=(n.get(u+":"+g)||[]).filter(b=>a.has(b.hash)),m=_.reduce((b,v)=>b+v.weight,0);if(!_.length||!Number.isFinite(m)||m<=0)return null;let d=Math.random()*m;for(let b of _)if(d-=b.weight,d<0)return a.get(b.hash).audio;return a.get(_.at(-1).hash).audio}return{get audio(){return p(e.defaultId)},getAudio:p,stop:f,failures:o,setLanguage(g){if(!["Chinese","Japanese"].includes(g))throw new Error("Unsupported original voice language");u!==g&&(f(),u=g)},snapshot:()=>({language:u,available:[...n].filter(([g,_])=>g.startsWith(u+":")&&_.some(m=>a.has(m.hash))).map(([g])=>g.slice(u.length+1)),failures:[...o],originalSyncVerified:!1}),dispose(){h=!0;for(let g of a.values())g.dispose();a.clear()}}}var Og=(i,e)=>JSON.stringify(i)===JSON.stringify(e);function Bg(i={},e=3e4){let t=new Map,n=[],r=[],s=null;function a(p,g){let _=/^(surface_\d+):(\d+)$/.exec(p);return!!_&&!!rs({mesh:_[1],triangle:Number(_[2]),alphaVerified:!0},{[p]:g})}for(let[p,g]of Object.entries(i||{})){if(t.size>=e)break;a(p,g)&&t.set(p,typeof g=="object"?Object.freeze({...g}):g)}function o(p,g){g===void 0?t.delete(p):t.set(p,g)}function c(){if(s)throw new Error("\u5DF2\u6709\u6807\u6CE8\u64CD\u4F5C\u672A\u7ED3\u675F");s=new Map}function l(p,g){if(!s)throw new Error("\u6807\u6CE8\u64CD\u4F5C\u5C1A\u672A\u5F00\u59CB");if(g!==void 0&&!a(p,g))throw new Error("\u65E0\u6548\u8868\u9762\u6807\u7B7E");if(g!==void 0&&!t.has(p)&&t.size>=e)throw new Error("\u6807\u6CE8\u6570\u91CF\u8FBE\u5230\u4E0A\u9650");let _=t.get(p);if(Og(_,g))return!1;g&&typeof g=="object"&&(g=Object.freeze({...g})),s.has(p)?s.get(p).after=g:s.set(p,{key:p,before:_,after:g});let m=s.get(p);return Og(m.before,m.after)&&s.delete(p),o(p,g),!0}function u(){if(!s)return!1;let p=[...s.values()];return s=null,p.length?(n.push(p),n.length>30&&n.shift(),r.length=0,!0):!1}function h(){if(s){for(let p of s.values())o(p.key,p.before);s=null}}function f(p,g,_){if(s)throw new Error("\u8BF7\u5148\u7ED3\u675F\u5F53\u524D\u6807\u6CE8");let m=p.pop();if(!m)return!1;for(let d of m)o(d.key,d[_]);return g.push(m),!0}return{begin:c,set:l,commit:u,cancel:h,undo:()=>f(n,r,"before"),redo:()=>f(r,n,"after"),get:p=>t.get(p),has:p=>t.has(p),snapshot:()=>Object.fromEntries(t),state:()=>({count:t.size,undo:n.length,redo:r.length,editing:!!s})}}function kg(i,e,t,{load:n,save:r,tracker:s,onEvent:a,onInteracting:o,onBlankTap:c,enabled:l}){let u={};try{u=n()}catch{}let h=Bg(u),f=document.createElement("h3");f.textContent="\u7CBE\u7EC6\u89E6\u78B0\u8868\u9762\u6807\u6CE8",t.appendChild(f);let p=document.createElement("label"),g=document.createElement("input");g.type="checkbox",g.id="snowSurfaceEdit",p.append(g,document.createTextNode("\u6807\u6CE8\u6A21\u5F0F\uFF1A\u70B9\u6309\u6216\u62D6\u8FC7\u6A21\u578B\u8868\u9762\u5199\u5165\u90E8\u4F4D")),t.appendChild(p);let _=document.createElement("select");_.id="snowSurfaceRegion";for(let[K,ae]of Object.entries(dr))_.add(new Option(ae,K));_.add(new Option("\u64E6\u9664\u6807\u6CE8","")),t.appendChild(_);let m=document.createElement("label"),d=document.createElement("input");d.type="checkbox",d.id="snowSurfaceShow",m.append(d,document.createTextNode("\u663E\u793A\u5DF2\u6807\u6CE8\u8868\u9762\u989C\u8272\uFF08\u4EC5\u672C\u5730\u7F16\u8F91\u9884\u89C8\uFF09")),t.appendChild(m);let b=document.createElement("div");for(let[K,ae]of Object.entries(dr)){let oe=document.createElement("span");oe.textContent="\u25A0 "+ae+" ",oe.style.color="#"+kf[K].toString(16).padStart(6,"0"),b.appendChild(oe)}t.appendChild(b);let v=document.createElement("button"),y=document.createElement("button");v.id="snowSurfaceUndo",y.id="snowSurfaceRedo",v.textContent="\u64A4\u9500\u6807\u6CE8",y.textContent="\u91CD\u505A\u6807\u6CE8",t.append(v,y);let S=document.createElement("p");S.id="snowSurfaceOverlayInfo",t.appendChild(S);let M=document.createElement("button");M.id="snowSurfaceReset",M.textContent="\u91CD\u65B0\u81EA\u52A8\u8BC6\u522B\u90E8\u4F4D\uFF08\u53EF\u64A4\u9500\uFF09",t.append(M);let E=document.createElement("p");E.id="snowSurfaceStatus",E.textContent="\u989C\u8272\u53EA\u8868\u793A\u5DF2\u786E\u8BA4\u6807\u7B7E\uFF0C\u4E0D\u4EE3\u8868\u81EA\u52A8\u8BC6\u522B\u6B63\u786E\uFF1B\u672A\u6807\u6CE8\u8868\u9762\u6309\u7ED1\u5B9A\u59FF\u6001\u5206\u533A\u53CA\u8499\u76AE\u6743\u91CD\u8BC6\u522B\uFF0C\u4E0D\u786E\u5B9A\u65F6\u4FDD\u6301\u672A\u77E5\u3002",t.appendChild(E);let x=null,T=0,A=!1,O=K=>{let ae=_o(K);return rs(K,ae?{[ae]:h.get(ae)}:{})};function P(){if(A)return;let K=h.state();v.disabled=!K.undo,y.disabled=!K.redo;let ae=i.setSurfaceLabels?.(h.snapshot(),d.checked);S.textContent=d.checked?`\u5DF2\u663E\u793A ${ae?.triangles||0} \u4E2A\u6807\u7B7E\u4E09\u89D2\u5F62${ae?.truncated?"\uFF08\u663E\u793A\u4E0A\u96505000\uFF0C\u5176\u4F59\u6807\u7B7E\u4ECD\u4FDD\u7559\uFF09":""}\uFF1B\u989C\u8272\u4E0D\u662F\u81EA\u52A8\u8BC6\u522B\u51C6\u786E\u7387\u3002`:"\u663E\u793A\u989C\u8272\u9ED8\u8BA4\u5173\u95ED\uFF1B\u64A4\u9500\u5386\u53F2\u4EC5\u4FDD\u7559\u672C\u6B21\u9875\u9762\u6700\u8FD130\u6B21\u64CD\u4F5C\u3002"}function B(){T||(T=requestAnimationFrame(()=>{T=0,P()}))}function C(){r(h.snapshot()),P()}function U(){if(!x)return;x.mode==="paint"?h.cancel():x.known&&o?.(!1),s.cancel();let K=x.id;x=null,e.hasPointerCapture(K)&&e.releasePointerCapture(K),P()}g.onchange=()=>{U(),g.checked&&(d.checked=!0),P()},_.onchange=U,d.onchange=P,v.onclick=()=>{U(),h.undo()&&(C(),E.textContent="\u5DF2\u64A4\u9500\u4E00\u6B21\u6807\u6CE8\u64CD\u4F5C\u3002")},y.onclick=()=>{U(),h.redo()&&(C(),E.textContent="\u5DF2\u91CD\u505A\u4E00\u6B21\u6807\u6CE8\u64CD\u4F5C\u3002")},M.onclick=()=>{U(),h.begin();for(let K of Object.keys(h.snapshot()))h.set(K,void 0);h.commit()&&C(),E.textContent="\u5DF2\u79FB\u9664\u5F53\u524D\u6A21\u578B\u7684\u65E7\u6807\u6CE8\uFF0C\u6539\u7528\u7ED1\u5B9A\u59FF\u6001\u5206\u533A\uFF1B\u53EF\u64A4\u9500\u3002"};function I(K){let ae=_o(K);!ae||!K.alphaVerified||(h.set(ae,x.region||void 0),B(),E.textContent=`\u5F53\u524D\u5171 ${h.state().count} \u4E2A\u8868\u9762\u4E09\u89D2\u5F62\uFF1B${dr[x.region]||"\u64E6\u9664"}\uFF0C\u677E\u624B\u4FDD\u5B58\u3002`)}function D(K){if(x||e.dataset.snowbreakFrameEdit==="true"||!g.checked&&!l())return;K.stopPropagation();let ae=i.pickSurface(K.clientX,K.clientY);x={id:K.pointerId,mode:g.checked?"paint":"touch",region:_.value};try{e.setPointerCapture(K.pointerId)}catch{}if(x.mode==="paint"){h.begin();try{I(ae)}catch(oe){E.textContent=oe.message}}else{let oe=O(ae);i.senseTouch?.(ae,oe),oe?(s.begin({pointerId:K.pointerId,x:K.clientX,y:K.clientY,region:oe,source:"skinned-surface"}),x.known=!0,x.hit=ae,o?.(!0)):ae?.alphaVerified?(s.begin({pointerId:K.pointerId,x:K.clientX,y:K.clientY,region:{id:"body",label:"\u8EAB\u4F53\uFF08\u5177\u4F53\u90E8\u4F4D\u672A\u786E\u8BA4\uFF09",confidence:0,source:"unknown-skinned-triangle"},source:"skinned-surface"}),x.known=!0,x.hit=ae,o?.(!0)):(x.blank={x:K.clientX,y:K.clientY,at:performance.now()},E.textContent="\u80CC\u666F\uFF1A\u672A\u547D\u4E2D\u89D2\u8272\u3002")}}function W(K){if(x?.id===K.pointerId){if(e.dataset.snowbreakFrameEdit==="true"){U();return}if(K.stopPropagation(),x.mode==="paint")try{I(i.pickSurface(K.clientX,K.clientY))}catch(ae){E.textContent=ae.message}else x.known&&s.move({pointerId:K.pointerId,x:K.clientX,y:K.clientY})}}function L(K){if(x?.id!==K.pointerId)return;K.stopPropagation();let ae=x;if(x=null,ae.mode==="paint")h.commit()&&C(),E.textContent=`\u5DF2\u4FDD\u5B58 ${h.state().count} \u4E2A\u8868\u9762\u4E09\u89D2\u5F62\uFF1B\u53EF\u64A4\u9500\u672C\u6B21\u7B14\u5212\u3002`;else if(ae.known&&l()){o?.(!1);let oe=s.finish({pointerId:K.pointerId,x:K.clientX,y:K.clientY});oe&&(oe.surface=ae.hit,E.textContent="\u547D\u4E2D\u5DF2\u786E\u8BA4\u90E8\u4F4D\uFF1A"+oe.regionLabel,a(oe))}else ae.known&&o?.(!1),s.cancel(),ae.blank&&l()&&Math.hypot(K.clientX-ae.blank.x,K.clientY-ae.blank.y)<12&&performance.now()-ae.blank.at<350&&c?.();e.hasPointerCapture(K.pointerId)&&e.releasePointerCapture(K.pointerId)}function z(K){x?.id===K.pointerId&&U()}for(let[K,ae]of[["pointerdown",D],["pointermove",W],["pointerup",L],["pointercancel",z],["lostpointercapture",z]])e.addEventListener(K,ae);function j(K){if(!Array.isArray(K)||K.length>80)throw new Error("\u5019\u9009\u6570\u91CF\u65E0\u6548");U(),h.begin();let ae=0;try{for(let oe of K){let V=_o(oe.hit);if(!V||!oe.hit.alphaVerified||h.has(V)||h.state().count>=3e4)continue;let ce={id:oe.id,source:"vision-reviewed",confidence:oe.confidence,model:String(oe.model||"").slice(0,128),visible:!0};rs(oe.hit,{[V]:ce})&&(h.set(V,ce),ae++)}h.commit()&&C()}catch(oe){throw h.cancel(),P(),oe}return E.textContent=`\u5DF2\u91C7\u7528 ${ae} \u4E2A\u7ECF\u786E\u8BA4\u7684\u89C6\u89C9\u5019\u9009\uFF1B\u4FDD\u7559\u6240\u6709\u5DF2\u6709\u6807\u6CE8\uFF0C\u53EF\u6574\u6279\u64A4\u9500\u3002`,ae}return P(),{applyReviewed:j,classify:O,state:h.state,dispose(){U(),A=!0,T&&cancelAnimationFrame(T);for(let[K,ae]of[["pointerdown",D],["pointermove",W],["pointerup",L],["pointercancel",z],["lostpointercapture",z]])e.removeEventListener(K,ae)}}}var Ft=(i,e,t,n,r,s,a=!1)=>({id:i,label:e,group:t,side:n,priority:r,rect:s,sensitive:a}),Hg=[Ft("head_top","\u5934\u9876","head","",58,[.3,0,.4,.06]),Ft("hair","\u5934\u53D1","head","",40,[.22,.015,.56,.1]),Ft("forehead","\u989D\u5934","face","",64,[.3,.08,.4,.06]),Ft("eyes","\u773C\u775B","face","",76,[.28,.15,.44,.06],!0),Ft("left_cheek","\u5DE6\u8138\u988A","face","L",72,[.57,.175,.14,.065],!0),Ft("right_cheek","\u53F3\u8138\u988A","face","R",72,[.29,.175,.14,.065],!0),Ft("left_ear","\u5DE6\u8033","face","L",68,[.72,.165,.06,.07],!0),Ft("right_ear","\u53F3\u8033","face","R",68,[.22,.165,.06,.07],!0),Ft("mouth","\u5634\u90E8","face","",78,[.43,.235,.14,.05],!0),Ft("face","\u9762\u90E8\uFF08\u6574\u4F53\uFF09","face","",22,[.24,.07,.52,.22]),Ft("neck","\u8116\u9888","neck","",62,[.42,.285,.16,.055],!0),Ft("left_shoulder","\u5DE6\u80A9","arm","L",60,[.62,.315,.23,.065]),Ft("right_shoulder","\u53F3\u80A9","arm","R",60,[.15,.315,.23,.065]),Ft("chest","\u80F8\u524D","torso","",54,[.34,.35,.32,.12],!0),Ft("belly","\u8179\u90E8","torso","",52,[.37,.46,.26,.095],!0),Ft("waist","\u8170\u90E8","torso","",56,[.35,.545,.3,.065],!0),Ft("hips","\u81C0\u90E8","torso","",58,[.31,.6,.38,.09],!0),Ft("left_upper_arm","\u5DE6\u4E0A\u81C2","arm","L",66,[.755,.34,.125,.28]),Ft("right_upper_arm","\u53F3\u4E0A\u81C2","arm","R",66,[.12,.34,.125,.28]),Ft("left_hand","\u5DE6\u624B","arm","L",74,[.79,.61,.12,.095],!0),Ft("right_hand","\u53F3\u624B","arm","R",74,[.09,.61,.12,.095],!0),Ft("left_thigh","\u5DE6\u5927\u817F","leg","L",62,[.525,.675,.145,.135]),Ft("right_thigh","\u53F3\u5927\u817F","leg","R",62,[.33,.675,.145,.135]),Ft("left_knee","\u5DE6\u819D","leg","L",64,[.53,.8,.13,.055]),Ft("right_knee","\u53F3\u819D","leg","R",64,[.34,.8,.13,.055]),Ft("left_calf","\u5DE6\u5C0F\u817F","leg","L",62,[.535,.845,.115,.095]),Ft("right_calf","\u53F3\u5C0F\u817F","leg","R",62,[.35,.845,.115,.095]),Ft("left_foot","\u5DE6\u811A","foot","L",68,[.535,.93,.145,.07],!0),Ft("right_foot","\u53F3\u811A","foot","R",68,[.33,.93,.145,.07],!0)],zg=Object.freeze(Object.fromEntries(Hg.map(i=>[i.id,Object.freeze({...i})]))),sA=Object.freeze(Hg.map(i=>i.id));function Vg(i){return zg[i]&&zg[i].label||String(i||"\u8EAB\u4F53")}var aS="body-touch/1",oS={tapMaxMs:340,doubleGapMs:320,longMinMs:520,strokeMinPx:42,strokeMinMs:110,moveTolerancePx:16,frequencyWindowMs:1600,maxPath:80};function Gg(i={}){let e=typeof i.now=="function"?i.now:()=>typeof performance<"u"?performance.now():Date.now(),t={...oS,...i},n=null,r=null,s=[],a=i.modelId||"",o=i.source||"screen";function c(d){a=String(d||"")}function l(d){o=String(d||"screen")}function u(d){return d?(n={pointerId:d.pointerId,x0:Number(d.x)||0,y0:Number(d.y)||0,x:Number(d.x)||0,y:Number(d.y)||0,t0:e(),path:[[Number(d.x)||0,Number(d.y)||0]],region:d.region||null,confidence:Number(d.confidence)||0,source:d.source||o},{...n}):null}function h(d){if(!n||!d)return null;let b=Number(d.x)||0,v=Number(d.y)||0;return n.x=b,n.y=v,n.path.length<t.maxPath&&n.path.push([b,v]),{x:b,y:v,moved:Math.hypot(b-n.x0,v-n.y0)}}function f(){let d=0;for(let b=1;b<n.path.length;b++)d+=Math.hypot(n.path[b][0]-n.path[b-1][0],n.path[b][1]-n.path[b-1][1]);return{length:d,points:n.path.length}}function p(d,b){if(!n)return null;d&&h(d);let v=e(),y=Math.max(0,v-n.t0),S=n.x-n.x0,M=n.y-n.y0,E=Math.hypot(S,M),x=f(),T=b||"";if(!T)if(y>=t.longMinMs&&E<=t.moveTolerancePx)T="long_press";else if(E>=t.strokeMinPx&&y>=t.strokeMinMs&&x.length>=t.strokeMinPx)T="stroke";else if(E<=t.moveTolerancePx&&y<=t.tapMaxMs){let C=n.region&&(n.region.id||n.region)||"body";r&&v-r.at<=t.doubleGapMs&&r.region===C?(T="double_tap",r=null):(T="tap",r={at:v,region:C})}else T="drag";let A=n.region||{id:"body",label:"\u8EAB\u4F53",confidence:0,source:"fallback"},O=typeof A=="string"?A:A.id||"body";s.push({at:v,region:O}),s=s.filter(C=>v-C.at<=t.frequencyWindowMs);let P=s.filter(C=>C.region===O).length,B={schema:aS,type:"body_touch",modelId:a,region:O,regionLabel:A.label||Vg(O),side:A.side||"",group:A.group||"",gesture:T,durationMs:Math.round(y),confidence:Number(A.confidence)||0,regionSource:A.source||"fallback",source:n.source||o,frequency:P,start:{x:+n.x0.toFixed(1),y:+n.y0.toFixed(1)},end:{x:+n.x.toFixed(1),y:+n.y.toFixed(1)},delta:{x:+S.toFixed(1),y:+M.toFixed(1)},distance:+E.toFixed(1),pathLength:+x.length.toFixed(1),at:Math.round(v)};return n=null,B}function g(){n=null}function _(){n=null,r=null,s=[]}function m(){return{active:!!n,region:n&&n.region&&(n.region.id||n.region)||null,lastTap:r,history:s.slice()}}return{begin:u,move:h,finish:p,cancel:g,reset:_,state:m,setModelId:c,setSource:l,config:t}}var bo=Object.freeze({scale:1,x:0,y:0,yaw:0,pitch:0,roll:0,stretchX:1,stretchY:1}),Gf=Object.freeze({...bo,scale:3,x:-.12,y:-.02});function Wf(i){return i&&Object.keys(bo).every(e=>Number.isFinite(i[e]))&&i.scale>=.3&&i.scale<=4&&Math.abs(i.x)<=1.5&&Math.abs(i.y)<=1.5&&Math.abs(i.yaw)<=180&&Math.abs(i.pitch)<=65&&Math.abs(i.roll)<=45&&i.stretchX>=.65&&i.stretchX<=1.5&&i.stretchY>=.65&&i.stretchY<=1.5}function Xf(i,e,t,{onEditing:n=()=>{},initialFrame:r=Gf,title:s="\u5C55\u793A\u7F16\u8F91",idPrefix:a="presentation",allowDepth:o=!1,allowStretch:c=!0,verticalSign:l=1,dragScale:u=()=>({x:1,y:1})}={}){let h;try{h=JSON.parse(localStorage.getItem(t))}catch{}i.setFrame(Wf(h)&&(!o||Number.isFinite(h.depth)&&Math.abs(h.depth)<=1.5)?h:Wf(r)?r:Gf);let f=document.createElement("section");f.id=a+"Editor",f.hidden=!0,f.style.cssText="position:fixed;bottom:18%;left:4%;right:4%;max-height:28%;overflow:auto;background:#201e29f2;padding:12px;border:1px solid #777;border-radius:18px;z-index:8";let p=document.createElement("button");p.id=a==="presentation"?"finishPresentation":"finishModel",p.textContent="\u5B8C\u6210"+s+"\u8C03\u6574",p.hidden=!0,p.style.cssText="position:fixed;bottom:19%;left:10%;right:10%;z-index:7",document.body.append(f,p);let g=!1,_=null,m=0,d=null,b=null,v=new Map,y=new Map,S=document.createElement("select");S.id=a+"DragMode",S.add(new Option("\u5355\u6307\u79FB\u52A8 / \u53CC\u6307\u7F29\u653E","move")),S.add(new Option("\u5355\u6307\u81EA\u7531\u65CB\u8F6C / \u53CC\u6307\u7F29\u653E","rotate"));let M=document.createElement("div");M.textContent=s,f.append(M,S);let E=(L,z,j)=>{let K=document.createElement("button");return K.textContent=L,K.id=z.replace("presentation",a),K.onclick=j,f.append(K),K};function x(){localStorage.setItem(t,JSON.stringify(i.frameState()))}function T(){let L=i.frameState();for(let[z,j]of y)j.value=L[z]}function A(L){i.setFrame({...i.frameState(),...L}),T()}function O(){m=0,d&&(A(d),d=null)}function P(L){d={...d||{},...L},m||(m=requestAnimationFrame(O))}function B(L){m&&(cancelAnimationFrame(m),O()),!L&&_&&A(_),x(),g=!1,f.hidden=!0,p.hidden=!0;for(let z of v.keys())e.hasPointerCapture(z)&&e.releasePointerCapture(z);v.clear(),b=null,e.dataset.snowbreakFrameEdit="false",n(!1)}E("\u4E3B\u9875\u8FD1\u666F","presentationHome",()=>{A(Wf(r)?r:Gf),x()}),E("\u5B8C\u6574\u5165\u753B","presentationFull",()=>{A(bo),x()}),E("\u6536\u8D77\u5DE5\u5177\uFF0C\u7EE7\u7EED\u624B\u52BF\u8C03\u6574","presentationFold",()=>{f.hidden=!0,p.hidden=!1}),E("\u4FDD\u5B58\u5E76\u9000\u51FA","presentationSave",()=>B(!0)),E("\u53D6\u6D88\u672C\u6B21\u8C03\u6574","presentationCancel",()=>B(!1)),p.onclick=()=>B(!0);for(let[L,z,j,K,ae]of[["scale","\u5927\u5C0F",.3,4,.01],["x","\u5DE6\u53F3\u4F4D\u7F6E",-1.5,1.5,.01],["y","\u4E0A\u4E0B\u4F4D\u7F6E",-1.5,1.5,.01],["yaw","\u5DE6\u53F3\u8F6C\u5411",-180,180,1],["pitch","\u4FEF\u4EF0",-65,65,1],["roll","\u4FA7\u8F6C",-45,45,1],...o?[["depth","\u524D\u540E\u4F4D\u79FB",-1.5,1.5,.01]]:[],...c?[["stretchX","\u6A2A\u5411\u62C9\u4F38",.65,1.5,.01],["stretchY","\u7EB5\u5411\u62C9\u4F38",.65,1.5,.01]]:[]]){let oe=document.createElement("label");oe.textContent=z;let V=document.createElement("input");V.type="range",V.min=j,V.max=K,V.step=ae,V.id=a+"_"+L,V.style.width="100%",V.oninput=()=>P({[L]:Number(V.value)}),V.onchange=()=>{O(),x()},y.set(L,V),oe.append(V),f.append(oe)}let C=L=>({x:L.clientX,y:L.clientY});function U(L){g&&(L.preventDefault(),L.stopImmediatePropagation(),v.set(L.pointerId,C(L)),e.setPointerCapture(L.pointerId),b={frame:i.frameState(),points:[...v.values()]})}function I(L){if(!g||!v.has(L.pointerId)||!b)return;L.preventDefault(),L.stopImmediatePropagation(),v.set(L.pointerId,C(L));let z=[...v.values()],j=b.points,K=b.frame;if(z.length>=2&&j.length>=2){let ae=oe=>Math.hypot(oe[0].x-oe[1].x,oe[0].y-oe[1].y);P({scale:K.scale*ae(z)/Math.max(5,ae(j))})}else if(z.length===1&&j.length===1){let ae=(z[0].x-j[0].x)/e.clientWidth,oe=(z[0].y-j[0].y)/e.clientHeight;P(S.value==="rotate"?{yaw:K.yaw+ae*300,pitch:K.pitch+oe*100}:{x:K.x+ae*u().x,y:K.y+oe*l*u().y})}}function D(L){!g||!v.has(L.pointerId)||(L.preventDefault(),L.stopImmediatePropagation(),v.delete(L.pointerId),e.hasPointerCapture(L.pointerId)&&e.releasePointerCapture(L.pointerId),m&&(cancelAnimationFrame(m),O()),x(),b={frame:i.frameState(),points:[...v.values()]})}let W=[["pointerdown",U],["pointermove",I],["pointerup",D],["pointercancel",D]];for(let[L,z]of W)e.addEventListener(L,z,!0);return{get active(){return g},toggle(){if(g){B(!0);return}g=!0,_=i.frameState(),T(),f.hidden=!1,p.hidden=!0,e.dataset.snowbreakFrameEdit="true",n(!0)},close:()=>{g&&B(!0)},dispose(){g&&B(!0);for(let[L,z]of W)e.removeEventListener(L,z,!0);f.remove(),p.remove()},state:()=>i.frameState()}}var Zg=!0,Wc=!1,Yf=!0,Xc="normal",Zf=!0,Mo=0;function Wg(i){try{return localStorage.getItem(i)}catch{return null}}function qc(i,e){try{localStorage.setItem(i,e)}catch{}}var fi=document.querySelector("#stage"),Xg=document.querySelector("#status"),pr=document.querySelector("#editor"),Jn=null,So=null,ga=null,qg=Promise.resolve(),wo={},jf="Chinese",Kf=null,hi=0,ss="",$f,Me,at,Vn,Yc,$n,Gi,To,Ct,Gc=0,mn=!1,Eo=!0;function Yg(i){let e=Mo>0;Mo=Math.max(0,Mo+(i?1:-1));let t=Mo>0;e!==t&&nn({type:"interacting",active:t})}function Jf(){let i=Wc||!Me?.sceneState?.().available?"transparent":"#201d29";document.body.style.background=i,document.documentElement.style.background=i}var as=ed(i=>Qf(Ct,i.tempo,performance.now())),Wi=document.createElement("button");Wi.id="finishPaint";Wi.hidden=!0;Wi.style.cssText="position:fixed;bottom:23%;left:8%;right:8%;z-index:5";document.body.appendChild(Wi);function ya(){let i=document.querySelector("#snowSurfaceEdit"),e=document.querySelector("#snowSurfaceShow");i&&(i.checked=!1,i.dispatchEvent(new Event("change"))),e&&(e.checked=!1,e.dispatchEvent(new Event("change"))),Wi.hidden=!0,pr.classList.remove("open")}Wi.onclick=ya;var nn=i=>{let e={...i,nonce:ss};window.webkit?.messageHandlers?.snowbreak?.postMessage(e),window.dispatchEvent(new CustomEvent("snowbreak-event",{detail:e}))},qf=i=>{Xg.textContent=i,Xg.hidden=!i};function Zc(){Mo=0,window.__snowbreakMigration=null,ga=null,Gi?.dispose(),Gi=null,as.close(),Ct=null,Wi.hidden=!0,$n?.dispose(),To?.dispose(),Yc?.dispose(),at?.stop("renderer-close"),Vn?.dispose(),Me?.dispose(),$f?.dispose(),To=$n=Yc=at=Vn=Me=$f=null,pr.replaceChildren()}function ma(i,e,t,n,r){typeof r=="boolean"&&(mn=r,fi.dataset.snowbreakPaused=mn?"true":"false");let s=++hi,a=qg.catch(()=>{}).then(()=>s===hi?lS(i,e,t,s,n):void 0);return qg=a,a}async function lS(i,e,t,n,r){if(ss=e,fi.dataset.snowbreakPaused=mn?"true":"false",t&&Jn?.manifest?.characterId)try{localStorage.setItem(Jn.manifest.characterId.toLowerCase()+"-collection-selection",t)}catch{}if(Zc(),qf("\u6B63\u5728\u52A0\u8F7D\u672C\u5730\u89D2\u8272\u2026"),t&&await new Promise(c=>setTimeout(c,120)),n!==hi)return;let s,a,o;try{if(t){if(!Jn)throw new Error("\u8BF7\u5148\u5BFC\u5165\u89D2\u8272\u6574\u5408\u5305");s=await Jn.selectVariant(t)}else{Jn=null,So=i;let y=typeof i=="string"?i.match(/^companion-snowbreak:\/\/local\/package\/([A-Za-z0-9._-]+)$/):null,S=!y&&typeof i=="string"?i.match(/^\/package\/([A-Za-z0-9._-]+\.snowbreak)$/):null;if(y)s=await wu(y[1],"companion-snowbreak://local");else if(S)try{s=await wu(S[1],"")}catch(M){if(M?.status!==404)throw M;let E=await fetch(i);if(!E.ok)throw new Error("\u672C\u5730\u89D2\u8272\u5305\u8BFB\u53D6\u5931\u8D25");s=await Eu(new Uint8Array(await E.arrayBuffer()))}else{let M=await fetch(i);if(!M.ok)throw new Error("\u672C\u5730\u89D2\u8272\u5305\u8BFB\u53D6\u5931\u8D25");s=await Eu(new Uint8Array(await M.arrayBuffer()))}r&&s.variants?.some(M=>M.id===r)&&s.selection?.id!==r&&(s.runtime.dispose(),s=await s.selectVariant(r))}if(!/^[A-Za-z0-9_-]{1,64}$/.test(s.manifest.characterId))throw new Error("\u4E0D\u652F\u6301\u7684\u672C\u5730\u89D2\u8272\u5305");if(a=await Rg(fi,s.runtime,{isCurrent:()=>n===hi,universalMotions:Kf,performanceMode:wo.mode||null}),o=s.runtime.getAsset("voiceCatalog")?await Fg(s.runtime):{getAudio:()=>null,snapshot:()=>({available:[]}),dispose(){}},n!==hi){a.dispose(),o.dispose(),s.runtime.dispose();return}Jn=s.variants.length?s:null,s.selection&&qc(s.manifest.characterId.toLowerCase()+"-collection-selection",s.selection.id),$f=s.runtime,Me=a,Vn=o,Me.setPaused?.(mn),Me.setRenderBudget(wo),Vn.setLanguage?.(jf),Jf(),at=Dg(Me,{audioForSample:y=>Vn.getAudio(y)}),Me.sceneInteractions.setDeferredFeedback?.(Zf),Me.sceneInteractions.configure({beforeDrag:()=>{Ct=null,Me.embodiment.releaseHands(),Me.resetSenses()},interacting:Yg,scene:()=>at.snapshot().sceneId||Me.editingScene,reaction:y=>{at.playSceneReaction(y,{withVoice:Eo})},voice:y=>{if(Eo){let S=Vn.getAudio(y);S&&(S.currentTime=0,S.play().catch(()=>{}))}},event:nn}),Me.showFaceCandidate(!0);let c=Me.sampleOptions().find(y=>y.id===Me.sampleState().sampleId),l="resting-scene:"+s.manifest.characterId+":"+s.selection?.mode,u=Wg(l);c?.persistentState?at.enterScene(Me.sampleOptions().some(y=>y.id===u&&y.persistentState)?u:c.id):at.enterStandby(),Me.sceneSelectionKey=l,Me.faceViewer(),Xc!=="normal"&&Me.setProportionMode?.(Xc),Wc&&(Me.setARMode?.(!0,{hideRoom:Yf}),Jf()),Gc=performance.now();let h=null,f=y=>{if(nn({type:"editing",active:y}),y){let S=at.snapshot();h=S.sceneId?{id:S.sceneId,time:S.sceneTime}:null,Me.editingScene=h?.id||null,Me.sceneInteractions.cancel(),at.stop("placement-edit"),h&&(Me.selectSample(h.id),Me.seek(h.time%Me.duration)),ya()}else mn||(h?at.enterScene(h.id,h.time):at.enterStandby(),h=null,Me.editingScene=null)},p=()=>{Gi?.dispose();let y=s.manifest.characterId==="Enya"?"":s.manifest.characterId.toLowerCase()+":";Gi=Xf({setFrame:Me.setModelFrame,frameState:Me.modelFrameState},fi,"model-placement:"+y+s.selection?.mode+":"+(at.snapshot().sceneId||"main"),{initialFrame:{...bo,depth:0},title:"\u4EC5\u79FB\u52A8\u89D2\u8272",idPrefix:"model",allowDepth:!0,allowStretch:!1,verticalSign:-1,dragScale:Me.modelDragScale,onEditing:f})};Me.setupModelEditor=p,p(),$n=Xf(Me,fi,"presentation:"+(s.selection?s.manifest.characterId.toLowerCase()+"-"+s.selection.mode:s.manifest.skinId),{initialFrame:Me.presentationDefault,onEditing:f}),To=nd(Me,"lighting:"+(s.selection?s.manifest.characterId.toLowerCase()+"-"+s.selection.mode:s.manifest.skinId));let g="";Me.setFrameHandler(()=>{let y=performance.now();if(mn||at.tick(Math.min(100,Math.max(0,y-Gc))),Gc=y,!mn&&Ct){let x=Ao(Ct,y),T=Ct.duration,A=Ct.stop===void 0?1:Math.max(0,1-(y-Ct.stop)/300);if(x>=T||A===0)Ct=null;else{let O=Math.max(0,Math.min(1,x/.3,(T-x)/(.3*Ct.rate),A)),P=O*O*(3-2*O);Me.applyLearnedMotion(Ct.id,x,P,{amplitude:as.get().amplitude})}}let S=at.snapshot(),M=Ct?"learned:"+Ct.id:S.status,E=M+":"+(S.sceneId||"")+":"+Me.sampleState().sampleId;E!==g&&(g=E,nn({type:"selfState",state:xa()}),nn({type:"playback",active:!!Ct||["playing","scene-preview","local-arm-preview"].includes(S.status),status:M,label:Ct?Me.learnedOptions().find(x=>x.id===Ct.id)?.label:Me.sampleOptions().find(x=>x.id===Me.sampleState().sampleId)?.label}))});let _=s.manifest.resources.filter(y=>y.kind==="geometry").map(y=>y.assetId).join("-"),m="surface:"+s.manifest.skinId+":"+_;Yc=kg(Me,fi,pr,{load:()=>{try{return JSON.parse(Wg(m)||"{}")}catch{return{}}},save:y=>qc(m,JSON.stringify(y)),tracker:Gg({modelId:s.manifest.skinId,source:"skinned-surface"}),enabled:()=>!mn,onInteracting:Yg,onBlankTap:()=>{n===hi&&!mn&&nn({type:"blankTap"})},onEvent:async y=>{n!==hi||mn||(nn({type:"touch",region:y.region,label:y.regionLabel,gesture:y.gesture,confidence:y.confidence,source:y.regionSource,durationMs:y.durationMs,frequency:y.frequency,completed:!0}),Zg||await at.dispatchSurfaceTouch(y,{withVoice:Eo}))}});let d=document.createElement("button");d.textContent="\u5173\u95ED\u5DE5\u5177",d.onclick=ya,pr.prepend(d);let b=pr.querySelector("#snowSurfaceRegion"),v=pr.querySelector("#snowSurfaceEdit");v.addEventListener("change",()=>{v.checked&&(pr.classList.remove("open"),Wi.textContent="\u5B8C\u6210"+b.selectedOptions[0].textContent+"\u6807\u6CE8",Wi.hidden=!1)}),qf(""),nn({type:"ready",bodyActions:[...Me.embodiment.snapshot().available,...Me.sceneInteractions.available()],selection:s.selection,variants:s.variants,characterId:s.manifest.characterId,skinId:s.manifest.skinId,stance:s.runtime.getAsset("stateTransition")?.data.stance||"seated",samples:Me.sampleOptions().map(y=>y.id),sampleLabels:Object.fromEntries(Me.sampleOptions().map(y=>[y.id,y.label])),voices:Vn.snapshot().available,learned:Me.learnedOptions().map(y=>y.id),learnedLabels:Object.fromEntries(Me.learnedOptions().map(y=>[y.id,y.label]))}),window.__snowbreakMigration={display:Me,adapter:at,voices:Vn,editor:Yc,presentation:$n,manifest:s.manifest}}catch(c){if(n!==hi){a?.dispose(),o?.dispose(),s?.runtime.dispose();return}Zc(),a?.dispose(),o?.dispose(),s?.runtime.dispose(),qf("\u89D2\u8272\u52A0\u8F7D\u5931\u8D25\uFF1A"+String(c.message||c)),nn({type:"error",message:String(c.message||c)})}}async function cS(i){if(i.type==="hardwareBudget"){let e=ls(wo.mode||Me?.performanceState?.()?.mode||"adaptive"),t=i.mode?ls(i.mode):e;if(wo={thermal:i.thermal,lowPower:i.lowPower,...i.mode?{mode:i.mode}:{}},i.mode&&qc("snowRenderMode",i.mode),Me?.setRenderBudget(wo),Me&&i.reloadOnTierChange&&i.mode&&e!==t){if(Jn?.selection?.id)return ma(null,ss,Jn.selection.id);if(So)return ma(So,ss)}return}if(i.type==="releaseMemory"){if(Vn?.stop?.(),Me?.releaseCache?.(),i.reload){if(Jn?.selection?.id)return ma(null,ss,Jn.selection.id);if(So)return ma(So,ss)}return}if(i.type==="universalMotions"){if(Kf=i.catalog||null,Me){let e=Me.setUniversalMotions(Kf);nn({type:"universalReady",learned:e.map(t=>t.id),learnedLabels:Object.fromEntries(e.map(t=>[t.id,t.label]))})}return}if(i.type==="arMode"){if(Wc=!!i.enabled,i.hideRoom!==void 0&&(Yf=!!i.hideRoom),Me){let e=Me.setARMode(Wc,{hideRoom:Yf});Jf(),nn({type:"arState",...e})}return}if(i.type==="proportionMode"){if(Xc=i.mode==="chibi"?"chibi":"normal",Me){let e=Me.setProportionMode(Xc);nn({type:"proportionState",...e})}return}if(i.type==="deferredFeedback"){Zf=!!i.enabled,Me?.sceneInteractions.setDeferredFeedback?.(Zf);return}if(i.type==="pause"){let e=mn;if(mn=!0,fi.dataset.snowbreakPaused="true",Me?.pauseLoop?.(),Vn?.stop?.(),Gi?.close(),as.close(),To?.close(),$n?.close(),ya(),!e&&at){let t=at.snapshot();ga=t.sceneId?{id:t.sceneId,time:t.sceneTime}:null,Me?.sceneInteractions.suspend(),Me?.embodiment.reset(),Me?.resetSenses(),Ct=null,at.stop("background")}return}if(i.type==="resume"){let e=mn;mn=!1,fi.dataset.snowbreakPaused="false",Gc=performance.now(),at&&(e||at.snapshot().status==="stopped")&&(ga?(at.enterScene(ga.id,ga.time),ga=null):at.enterStandby()),Me?.kickLoop?.();return}if(i.type==="dispose"){hi++,Zc();return}if(i.type==="load")return ma(i.url,i.nonce,null,i.preferredVariant||null,i.paused);if(i.type==="variant")return Jn?.variants.some(e=>e.id===i.id)?ma(null,ss,i.id):void 0;if(i.type==="voiceLanguage"){if(!["zh","ja"].includes(i.language))throw new Error("\u4E0D\u652F\u6301\u7684\u539F\u58F0\u8BED\u8A00");if(jf=i.language==="ja"?"Japanese":"Chinese",at){let e=at.snapshot();at.stop("voice-language-change"),Vn?.setLanguage?.(jf),e.sceneId?at.enterScene(e.sceneId,e.sceneTime):at.enterStandby()}return}if(at){if(["body","gesture","sample","learned","stop"].includes(i.type)){Vn?.stop?.();let e=Me.sceneInteractions.snapshot();if(i.automatic&&(Gi?.active||$n?.active||e.active||e.recovering)){nn({type:"notice",message:"\u7F16\u8F91\u671F\u95F4\u5DF2\u6682\u505C\u81EA\u52A8\u52A8\u4F5C\uFF0C\u8BF7\u5B8C\u6210\u8C03\u6574\u540E\u518D\u4E92\u52A8\u3002"});return}Gi?.close(),$n?.close()}if(i.type==="body"){if(mn)throw new Error("\u6A21\u578B\u6682\u505C\u4E2D");if(Me.sceneInteractions.available().includes(i.id)){Me.sceneInteractions.command(i.id),nn({type:"selfState",state:xa(),requestId:i.requestId});return}let e=hi;if(Ct=null,at.snapshot().sceneId||(at.stop("body-command"),at.enterStandby()),Me.embodiment.command(i.id),await new Promise(t=>setTimeout(t,750)),e!==hi)return;nn({type:"selfState",state:xa(),requestId:i.requestId});return}if(i.type==="gesture"){if(mn)throw new Error("\u6A21\u578B\u6682\u505C\u4E2D");Ct=null,at.snapshot().sceneId||(at.stop("ai-gesture"),at.enterStandby()),Me.embodiment.playGesture(i.id,i.plan),nn({type:"selfState",state:xa()});return}if(i.type==="touchPolicy"){Zg=!!i.aiControlled;return}if(i.type==="danceSettings"){as.set(i);return}if(i.type==="danceEdit"){as.toggle();return}if(i.type==="speechLevel"){Me.embodiment.setSpeechLevel(i.value);return}if(i.type==="gaze"){Me.setGaze(i.x,i.y);return}if(i.type==="stop"){if(Me.embodiment.reset(),Ct){Ct.stop=performance.now();return}at.stop(),at.enterStandby();return}if(i.type==="officialTouchPoints"){Me.sceneInteractions.togglePoints()||nn({type:"notice",message:"\u5F53\u524D\u5305\uFF0F\u573A\u666F\u6CA1\u6709\u5DF2\u79FB\u690D\u7684\u539F\u4F5C\u89E6\u70B9\uFF1B\u4E92\u52A84\u30015\u9700\u4F7F\u7528\u65B0\u7248\u4E92\u52A8\u5305\u3002"});return}if(i.type==="edit"){Ct=null,$n.close(),pr.classList.contains("open")||!Wi.hidden?ya():pr.classList.add("open");return}if(i.type==="lightingEdit"){$n.close(),ya(),To.toggle();return}if(i.type==="modelEdit"){Ct=null,$n.close(),Gi.toggle();return}if(i.type==="modelFrame"){Me.setModelFrame(i.frame);return}if(i.type==="frameEdit"){Ct=null,Gi.close(),$n.toggle();return}if(i.type==="scene")return Me.setSceneVisible(!!i.visible);if(i.type==="room")return Me.setRoomVisible(!!i.visible);if(i.type==="voice"){if(Eo=!!i.enabled,!Eo){Vn?.stop?.();let e=at.snapshot().sceneId;at.stop("voice-disabled"),e?at.enterScene(e):at.enterStandby()}return}if(i.type==="sample"&&Me.sampleOptions().some(e=>e.id===i.id)){if(Me.sceneInteractions.cancel(),/^show_0[2345]$/.test(i.id)||Me.sampleOptions().find(t=>t.id===i.id)?.persistentState){Ct=null,Gi.close(),Me.embodiment.reset(),at.enterScene(i.id),Me.sampleOptions().find(t=>t.id===i.id)?.persistentState&&qc(Me.sceneSelectionKey,i.id),Me.setupModelEditor(),nn({type:"selfState",state:xa()});return}if(at.snapshot().sceneId){let t=i.id==="head"?Me.sceneInteractions.headReaction():null;await at.playSceneReaction(t||i.id,{withVoice:!!i.withVoice});return}if(mn)return;Me.embodiment.releaseHands(),Ct=null,$n.close(),at.stop(),at.selectSample(i.id),at.setStandbyAfterSample(!0),(i.withVoice&&Vn.getAudio(i.id)?await at.playWithVoice():at.playSample()).accepted||nn({type:"notice",message:"\u52A8\u4F5C\u6216\u539F\u58F0\u6682\u65F6\u65E0\u6CD5\u64AD\u653E\uFF0C\u53EF\u5173\u95ED\u539F\u58F0\u540E\u91CD\u8BD5\u3002"})}if(i.type==="learned"){Me.embodiment.releaseHands();let e=Me.learnedOptions().find(t=>t.id===i.id);if(!e)return;$n.close(),at.stop("learned-motion"),at.enterStandby(),Ct={id:e.id,kind:e.kind,duration:e.duration,start:performance.now(),offset:0,rate:e.kind==="standing-dance"?as.get().tempo:1}}}}function xa(){if(!Me)return null;let i=Me.embodiment.snapshot(),e=at?.snapshot(),t=Me.sampleOptions().find(r=>r.id===Me.sampleState().sampleId),n=Me.sceneInteractions.legState();return{...i,legs:n.legs,available:[...i.available,...n.available],lastResult:e?.status==="playing"&&t?"\u6B63\u5728\u64AD\u653E\u539F\u4F5C\u52A8\u4F5C\uFF1A"+t.label:i.lastResult,legResult:n.lastResult,sourceAction:e?.status==="playing"?t?.id:null,learnedMotion:Ct?{id:Ct.id,time:Ao(Ct,performance.now()),rate:Ct.rate,amplitude:as.get().amplitude}:null,interactionScene:e?.sceneId||null,outfit:Jn?.selection?.outfit||"unknown",mode:Jn?.selection?.mode||"unknown"}}function uS(){if(!Me||mn)throw new Error("\u6A21\u578B\u5C1A\u672A\u5C31\u7EEA");let i=document.createElement("canvas"),e=1024/Math.max(fi.width,fi.height);i.width=Math.round(fi.width*e),i.height=Math.round(fi.height*e);let t=i.getContext("2d");return t.fillStyle="#22202a",t.fillRect(0,0,i.width,i.height),Me.drawSnapshot(t,i.width,i.height),i.toDataURL("image/jpeg",.65)}window.SnowbreakHost={inspect:xa,portrait:uS,performance:()=>Me?.performanceState(),textureBudgetState:()=>Me?.textureBudgetState?.()||null,arFrame:(i,e,t,n)=>Me?.setARFrame?.(i,e,t,n),receive:i=>{cS(i).catch(e=>nn({type:"notice",message:String(e.message||e)}))}};addEventListener("pagehide",()=>{hi++,Zc()});nn({type:"pageReady"});})();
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
